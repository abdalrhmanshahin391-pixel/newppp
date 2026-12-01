-- ===== 20261130090000_emith_rate_limit_own_budget.sql
-- Emith request speed limit, and voice time read with the learner's own sign-in (Nov 2026):
-- * Emith (Groq) requests: at most 15 in any minute and 250 in any hour for each account, besides
--   the plan's monthly number. Checked inside groq_request_take_for, under a per-account lock, so
--   requests sent at the same moment cannot slip past it. A request turned away for speed is not
--   counted against the month. Admins have no limit, as before.
--   Refusal: 'groq_requests_slow_down', with the seconds to wait in the error's detail.
-- * free_talk_budget_mine(): the signed-in learner's voice time, called with their own token (as
--   groq_request_status() is), so the top bar shows it without the server's service key. Admins
--   get "unlimited" from free_talk_budget itself.
-- Needs 20261128020000_groq_voice_plan_quotas.sql. Idempotent: safe to run more than once.

-- One row per Emith request, kept for an hour (the longest window).
create table if not exists public.groq_request_log (
  user_id uuid not null references auth.users(id) on delete cascade,
  at timestamptz not null default clock_timestamp()
);
create index if not exists groq_request_log_user_at on public.groq_request_log (user_id, at);
alter table public.groq_request_log enable row level security;
revoke all on public.groq_request_log from public, anon, authenticated;
grant all on public.groq_request_log to service_role;

-- The limits, in one place.
create or replace function public.groq_request_rate_limits() returns jsonb
language sql immutable set search_path = '' as $$
  select jsonb_build_object('perMinute', 15, 'perHour', 250)
$$;

-- One Emith request: speed limit, then the plan's monthly number.
create or replace function public.groq_request_take_for(p_user uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_now timestamptz := clock_timestamp();
  v_period text := to_char(v_now at time zone 'Asia/Amman', 'YYYY-MM');
  v_reset timestamptz := (date_trunc('month', v_now at time zone 'Asia/Amman') + interval '1 month') at time zone 'Asia/Amman';
  v_per_minute integer := (public.groq_request_rate_limits()->>'perMinute')::integer;
  v_per_hour integer := (public.groq_request_rate_limits()->>'perHour')::integer;
  v_slug text; v_cap integer; v_used integer;
  v_minute integer; v_hour integer; v_oldest timestamptz; v_wait integer;
begin
  if p_user is null then raise exception 'groq_requests_signed_out'; end if;
  if coalesce(public.has_role(p_user, 'admin'), false) then
    return jsonb_build_object('unlimited', true, 'plan', 'admin', 'used', null, 'limit', null,
      'left', null, 'period', v_period, 'resetsAt', v_reset);
  end if;
  -- One request of an account at a time from here on, so simultaneous ones are counted in turn.
  perform pg_advisory_xact_lock(hashtextextended('groq_request_take:' || p_user::text, 0));
  delete from public.groq_request_log where user_id = p_user and at <= v_now - interval '1 hour';
  select count(*) filter (where at > v_now - interval '1 minute'), count(*)
    into v_minute, v_hour
    from public.groq_request_log where user_id = p_user;
  if v_minute >= v_per_minute or v_hour >= v_per_hour then
    -- Wait until the oldest request in the full window leaves it.
    if v_minute >= v_per_minute then
      select min(at) into v_oldest from public.groq_request_log
        where user_id = p_user and at > v_now - interval '1 minute';
      v_wait := ceil(extract(epoch from (v_oldest + interval '1 minute' - v_now)));
    end if;
    if v_hour >= v_per_hour then
      select min(at) into v_oldest from public.groq_request_log where user_id = p_user;
      v_wait := greatest(coalesce(v_wait, 0),
        ceil(extract(epoch from (v_oldest + interval '1 hour' - v_now)))::integer);
    end if;
    raise exception 'groq_requests_slow_down' using detail = greatest(1, v_wait)::text;
  end if;
  v_slug := public.quota_plan_slug(p_user);
  select max_groq_requests into v_cap from public.plans where slug = v_slug;
  if not found then raise exception 'groq_requests_unavailable'; end if;
  if v_cap is not null and v_cap <= 0 then raise exception 'groq_requests_used'; end if;
  insert into public.groq_request_usage as u (user_id, period, used) values (p_user, v_period, 1)
  on conflict (user_id, period) do update set used = u.used + 1, updated_at = clock_timestamp()
    where v_cap is null or u.used < v_cap
  returning u.used into v_used;
  if v_used is null then raise exception 'groq_requests_used'; end if;
  insert into public.groq_request_log (user_id, at) values (p_user, v_now);
  return jsonb_build_object('unlimited', false, 'plan', v_slug, 'used', v_used, 'limit', v_cap,
    'left', case when v_cap is null then null else greatest(0, v_cap - v_used) end,
    'period', v_period, 'resetsAt', v_reset);
end $$;

-- The signed-in learner's voice time, with their own token.
create or replace function public.free_talk_budget_mine() returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'free_talk_signed_out'; end if;
  return public.free_talk_budget(auth.uid());
end $$;

revoke all on function public.groq_request_rate_limits() from public, anon;
grant execute on function public.groq_request_rate_limits() to authenticated, service_role;
revoke all on function public.groq_request_take_for(uuid) from public, anon, authenticated;
grant execute on function public.groq_request_take_for(uuid) to service_role;
revoke all on function public.free_talk_budget_mine() from public, anon;
grant execute on function public.free_talk_budget_mine() to authenticated, service_role;


-- ===== 20261130190000_emith_request_amounts.sql
-- Emith requests that count more than once (Nov 2026): «ترجم الصفحة» in the book reader translates
-- a whole page and counts as 10 requests, however long the page is.
-- * groq_request_take_for(user, amount): the same checks as one request (15 a minute, 250 an
--   hour, the plan's monthly number; admins have no limit), with `amount` requests at once: all of
--   them go ahead or none does. A refusal for speed waits until there is room for all of them.
-- * groq_request_take_for(user) is now that with 1, unchanged for every other caller.
-- * groq_request_take_many(amount): the signed-in learner's own, called with their token, as
--   groq_request_take() is. Amounts from 1 to 20.
-- Needs 20261130090000_emith_rate_limit_own_budget.sql. Idempotent: safe to run more than once.

create or replace function public.groq_request_take_for(p_user uuid, p_amount integer) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_now timestamptz := clock_timestamp();
  v_period text := to_char(v_now at time zone 'Asia/Amman', 'YYYY-MM');
  v_reset timestamptz := (date_trunc('month', v_now at time zone 'Asia/Amman') + interval '1 month') at time zone 'Asia/Amman';
  v_per_minute integer := (public.groq_request_rate_limits()->>'perMinute')::integer;
  v_per_hour integer := (public.groq_request_rate_limits()->>'perHour')::integer;
  v_slug text; v_cap integer; v_used integer;
  v_minute integer; v_hour integer; v_oldest timestamptz; v_wait integer;
begin
  if p_user is null then raise exception 'groq_requests_signed_out'; end if;
  if p_amount is null or p_amount < 1 or p_amount > 20 then
    raise exception 'groq_requests_bad_amount';
  end if;
  if coalesce(public.has_role(p_user, 'admin'), false) then
    return jsonb_build_object('unlimited', true, 'plan', 'admin', 'used', null, 'limit', null,
      'left', null, 'period', v_period, 'resetsAt', v_reset, 'taken', p_amount);
  end if;
  -- One request of an account at a time from here on, so simultaneous ones are counted in turn.
  perform pg_advisory_xact_lock(hashtextextended('groq_request_take:' || p_user::text, 0));
  delete from public.groq_request_log where user_id = p_user and at <= v_now - interval '1 hour';
  select count(*) filter (where at > v_now - interval '1 minute'), count(*)
    into v_minute, v_hour
    from public.groq_request_log where user_id = p_user;
  if v_minute + p_amount > v_per_minute or v_hour + p_amount > v_per_hour then
    -- Wait until enough of the oldest requests leave the full window for all of these to fit.
    if v_minute + p_amount > v_per_minute then
      select at into v_oldest from public.groq_request_log
        where user_id = p_user and at > v_now - interval '1 minute'
        order by at offset greatest(0, v_minute + p_amount - v_per_minute - 1) limit 1;
      v_wait := ceil(extract(epoch from (coalesce(v_oldest, v_now) + interval '1 minute' - v_now)));
    end if;
    if v_hour + p_amount > v_per_hour then
      select at into v_oldest from public.groq_request_log where user_id = p_user
        order by at offset greatest(0, v_hour + p_amount - v_per_hour - 1) limit 1;
      v_wait := greatest(coalesce(v_wait, 0),
        ceil(extract(epoch from (coalesce(v_oldest, v_now) + interval '1 hour' - v_now)))::integer);
    end if;
    raise exception 'groq_requests_slow_down' using detail = greatest(1, v_wait)::text;
  end if;
  v_slug := public.quota_plan_slug(p_user);
  select max_groq_requests into v_cap from public.plans where slug = v_slug;
  if not found then raise exception 'groq_requests_unavailable'; end if;
  if v_cap is not null and v_cap < p_amount then raise exception 'groq_requests_used'; end if;
  insert into public.groq_request_usage as u (user_id, period, used) values (p_user, v_period, p_amount)
  on conflict (user_id, period) do update set used = u.used + p_amount, updated_at = clock_timestamp()
    where v_cap is null or u.used + p_amount <= v_cap
  returning u.used into v_used;
  if v_used is null then raise exception 'groq_requests_used'; end if;
  insert into public.groq_request_log (user_id, at) select p_user, v_now from generate_series(1, p_amount);
  return jsonb_build_object('unlimited', false, 'plan', v_slug, 'used', v_used, 'limit', v_cap,
    'left', case when v_cap is null then null else greatest(0, v_cap - v_used) end,
    'period', v_period, 'resetsAt', v_reset, 'taken', p_amount);
end $$;

-- One request, as before.
create or replace function public.groq_request_take_for(p_user uuid) returns jsonb
language sql security definer set search_path = '' as $$
  select public.groq_request_take_for(p_user, 1)
$$;

-- The signed-in learner's own, several at once.
create or replace function public.groq_request_take_many(p_amount integer) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'groq_requests_signed_out'; end if;
  return public.groq_request_take_for(auth.uid(), p_amount);
end $$;

revoke all on function public.groq_request_take_for(uuid, integer) from public, anon, authenticated;
grant execute on function public.groq_request_take_for(uuid, integer) to service_role;
revoke all on function public.groq_request_take_for(uuid) from public, anon, authenticated;
grant execute on function public.groq_request_take_for(uuid) to service_role;
revoke all on function public.groq_request_take_many(integer) from public, anon;
grant execute on function public.groq_request_take_many(integer) to authenticated, service_role;


-- ===== 20261130120000_books_reader_highlights.sql
create table if not exists public.book_highlights (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  book_id uuid not null references public.books (id) on delete cascade,
  page integer not null check (page between 1 and 5000),
  start_at integer not null check (start_at >= 0),
  end_at integer not null,
  quote text not null check (char_length(quote) between 1 and 5000),
  color text not null default 'yellow' check (color in ('yellow', 'green', 'blue', 'pink')),
  note text check (note is null or char_length(note) <= 2000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint book_highlights_span check (end_at > start_at and end_at - start_at <= 6000)
);

create index if not exists book_highlights_reader_page
  on public.book_highlights (user_id, book_id, page);
create index if not exists book_highlights_reader_recent
  on public.book_highlights (user_id, updated_at desc);
create index if not exists book_highlights_book on public.book_highlights (book_id);

drop trigger if exists book_highlights_updated_at on public.book_highlights;
create trigger book_highlights_updated_at before update on public.book_highlights
  for each row execute function public.set_updated_at();

create or replace function public.book_highlights_limit()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  perform pg_advisory_xact_lock(
    hashtextextended('book_highlights:' || new.user_id::text || ':' || new.book_id::text, 0));
  if (select count(*) from public.book_highlights
      where user_id = new.user_id and book_id = new.book_id) >= 2000 then
    raise exception 'book_highlights_full' using errcode = 'P0001';
  end if;
  return new;
end;
$$;

drop trigger if exists book_highlights_limit on public.book_highlights;
create trigger book_highlights_limit before insert on public.book_highlights
  for each row execute function public.book_highlights_limit();

alter table public.book_highlights enable row level security;

drop policy if exists "readers read their highlights" on public.book_highlights;
create policy "readers read their highlights" on public.book_highlights
  for select to authenticated
  using (user_id = auth.uid());

drop policy if exists "readers add highlights" on public.book_highlights;
create policy "readers add highlights" on public.book_highlights
  for insert to authenticated
  with check (user_id = auth.uid() and public.book_is_published(book_id));

drop policy if exists "readers change their highlights" on public.book_highlights;
create policy "readers change their highlights" on public.book_highlights
  for update to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

drop policy if exists "readers remove their highlights" on public.book_highlights;
create policy "readers remove their highlights" on public.book_highlights
  for delete to authenticated
  using (user_id = auth.uid());

revoke all on public.book_highlights from anon, authenticated;
grant select, insert, delete on public.book_highlights to authenticated;
grant update (color, note) on public.book_highlights to authenticated;

create or replace function public.book_highlights_put(
  p_book uuid,
  p_page integer,
  p_start integer,
  p_end integer,
  p_quote text,
  p_color text,
  p_note text,
  p_replace uuid[] default '{}'
)
returns public.book_highlights
language plpgsql
set search_path = public
as $$
declare
  saved public.book_highlights;
  first_at timestamptz;
begin
  if auth.uid() is null then
    raise exception 'not signed in' using errcode = '42501';
  end if;
  with gone as (
    delete from public.book_highlights
    where id = any(coalesce(p_replace, '{}'))
      and user_id = auth.uid()
      and book_id = p_book
      and page = p_page
    returning created_at
  )
  select min(created_at) into first_at from gone;

  insert into public.book_highlights (book_id, page, start_at, end_at, quote, color, note, created_at)
  values (
    p_book, p_page, p_start, p_end, p_quote, coalesce(p_color, 'yellow'),
    nullif(btrim(coalesce(p_note, '')), ''), coalesce(first_at, now())
  )
  returning * into saved;
  return saved;
end;
$$;

revoke all on function public.book_highlights_put(uuid, integer, integer, integer, text, text, text, uuid[])
  from public, anon;
grant execute on function public.book_highlights_put(uuid, integer, integer, integer, text, text, text, uuid[])
  to authenticated;


-- ===== 20261201100000_free_talk_grammar_mark.sql
alter table public.rita_free_conversation_messages
  add column if not exists grammar text;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'rita_free_messages_grammar_check'
      and conrelid = 'public.rita_free_conversation_messages'::regclass
  ) then
    alter table public.rita_free_conversation_messages
      add constraint rita_free_messages_grammar_check
      check (grammar is null or (grammar in ('ok', 'fix') and role = 'user'));
  end if;
end $$;

notify pgrst, 'reload schema';