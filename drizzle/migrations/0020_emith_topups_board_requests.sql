-- Cloud compatibility: plain user UUIDs; explicit grants immediately after table creation.
-- Transaction boundaries are managed by the migration tool.
-- Emith top-ups, and boards in calls counted as Emith requests (Dec 2026):
-- * The call plans' Emith requests a month are halved: Uzywa 500, Plus 750, Pro 1,000, Max 1,500.
--   Books Reader keeps 10,000 and the free plan 30.
-- * A top-up (emith_packs): 250 Emith requests for $3, bought once, for subscribers. Bought requests
--   never expire; they are used only after the month's own requests run out. As for plans, only
--   live payments count (a sandbox purchase is recorded but adds nothing).
--   emith_pack_grant(user, pack, transaction, environment) records a purchase once per payment.
-- * A board Uzywa writes in a free conversation (a rule or a list of words) takes 5 requests:
--   emith_board_take(session, ref, amount), called by the voice worker through the site. Once per
--   board, with no speed limit, and it takes only what is left: a board already written is never
--   refused. 'boardsOff' says nothing is left, so the worker stops writing boards in that call.
-- * groq_request_take_for(user, amount) takes from the month first, then from bought requests;
--   groq_request_status_for(user) also says how many bought requests are left ('bought').
-- Needs 20261130190000_emith_request_amounts.sql. Idempotent: safe to run more than once.

update public.plans set max_groq_requests = case slug
    when 'uzyra' then 500
    when 'uzyra_plus' then 750
    when 'uzyra_pro' then 1000
    when 'uzyra_max' then 1500
  end
where slug in ('uzyra', 'uzyra_plus', 'uzyra_pro', 'uzyra_max');

-- What can be bought. Read by the site's server (the pricing page and the checkout).
create table if not exists public.emith_packs (
  slug text primary key check (slug ~ '^[a-z0-9_]{3,40}$'),
  name text not null,
  requests integer not null check (requests between 1 and 100000),
  price_cents integer not null check (price_cents >= 0),
  currency text not null default 'USD',
  paddle_price_once text unique,
  active boolean not null default true,
  sort integer not null default 0,
  updated_at timestamptz not null default clock_timestamp()
);
grant all on public.emith_packs to service_role;
alter table public.emith_packs enable row level security;
revoke all on public.emith_packs from public, anon, authenticated;
insert into public.emith_packs (slug, name, requests, price_cents, currency, sort)
values ('emith_250', 'Emith top-up', 250, 300, 'USD', 1)
on conflict (slug) do nothing;

-- Every top-up bought, once per payment.
create table if not exists public.emith_pack_purchases (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  pack_slug text not null,
  requests integer not null check (requests > 0),
  transaction_id text not null unique,
  environment text not null check (environment in ('live', 'sandbox')),
  created_at timestamptz not null default clock_timestamp()
);
grant all on public.emith_pack_purchases to service_role;
create index if not exists emith_pack_purchases_user on public.emith_pack_purchases (user_id);
alter table public.emith_pack_purchases enable row level security;
revoke all on public.emith_pack_purchases from public, anon, authenticated;

-- How many bought requests each learner has used (they never expire, so no month here).
create table if not exists public.emith_bought_usage (
  user_id uuid primary key,
  used integer not null default 0 check (used >= 0),
  updated_at timestamptz not null default clock_timestamp()
);
grant all on public.emith_bought_usage to service_role;
alter table public.emith_bought_usage enable row level security;
revoke all on public.emith_bought_usage from public, anon, authenticated;

-- Every board charged, once each (the worker names each board).
create table if not exists public.emith_board_charges (
  ref text primary key check (length(ref) between 8 and 120),
  user_id uuid not null,
  session_id uuid not null,
  amount integer not null check (amount between 0 and 20),
  created_at timestamptz not null default clock_timestamp()
);
grant all on public.emith_board_charges to service_role;
create index if not exists emith_board_charges_user on public.emith_board_charges (user_id, created_at);
alter table public.emith_board_charges enable row level security;
revoke all on public.emith_board_charges from public, anon, authenticated;

-- Bought requests left: live purchases, less what was used.
create or replace function public.emith_bought_left(p_user uuid) returns integer
language sql stable security definer set search_path = '' as $$
  select greatest(0,
    coalesce((select sum(requests) from public.emith_pack_purchases
              where user_id = p_user and environment = 'live'), 0)
    - coalesce((select used from public.emith_bought_usage where user_id = p_user), 0))::integer
$$;

-- Emith requests: speed limit (unchanged), then the month's own, then bought ones.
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
  v_bought integer; v_from_month integer; v_from_bought integer;
begin
  if p_user is null then raise exception 'groq_requests_signed_out'; end if;
  if p_amount is null or p_amount < 1 or p_amount > 20 then
    raise exception 'groq_requests_bad_amount';
  end if;
  if coalesce(public.has_role(p_user, 'admin'), false) then
    return jsonb_build_object('unlimited', true, 'plan', 'admin', 'used', null, 'limit', null,
      'left', null, 'bought', null, 'period', v_period, 'resetsAt', v_reset, 'taken', p_amount);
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
  select coalesce((select used from public.groq_request_usage
                   where user_id = p_user and period = v_period), 0) into v_used;
  v_bought := public.emith_bought_left(p_user);
  -- The month's own first; bought requests only for what the month cannot give.
  v_from_month := case when v_cap is null then p_amount else least(p_amount, greatest(0, v_cap - v_used)) end;
  v_from_bought := p_amount - v_from_month;
  if v_from_bought > v_bought then raise exception 'groq_requests_used'; end if;
  if v_from_month > 0 then
    insert into public.groq_request_usage as u (user_id, period, used) values (p_user, v_period, v_from_month)
    on conflict (user_id, period) do update set used = u.used + v_from_month, updated_at = clock_timestamp()
    returning u.used into v_used;
  end if;
  if v_from_bought > 0 then
    insert into public.emith_bought_usage as b (user_id, used) values (p_user, v_from_bought)
    on conflict (user_id) do update set used = b.used + v_from_bought, updated_at = clock_timestamp();
  end if;
  insert into public.groq_request_log (user_id, at) select p_user, v_now from generate_series(1, p_amount);
  return jsonb_build_object('unlimited', false, 'plan', v_slug, 'used', v_used, 'limit', v_cap,
    'left', case when v_cap is null then null else greatest(0, v_cap - v_used) end,
    'bought', v_bought - v_from_bought,
    'period', v_period, 'resetsAt', v_reset, 'taken', p_amount);
end $$;

-- What is left this month, and of bought requests, without taking any.
create or replace function public.groq_request_status_for(p_user uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_now timestamptz := clock_timestamp();
  v_period text := to_char(v_now at time zone 'Asia/Amman', 'YYYY-MM');
  v_reset timestamptz := (date_trunc('month', v_now at time zone 'Asia/Amman') + interval '1 month') at time zone 'Asia/Amman';
  v_slug text; v_cap integer; v_used integer;
begin
  if p_user is null then raise exception 'groq_requests_signed_out'; end if;
  if coalesce(public.has_role(p_user, 'admin'), false) then
    return jsonb_build_object('unlimited', true, 'plan', 'admin', 'used', null, 'limit', null,
      'left', null, 'bought', null, 'period', v_period, 'resetsAt', v_reset);
  end if;
  v_slug := public.quota_plan_slug(p_user);
  select max_groq_requests into v_cap from public.plans where slug = v_slug;
  if not found then raise exception 'groq_requests_unavailable'; end if;
  select used into v_used from public.groq_request_usage where user_id = p_user and period = v_period;
  v_used := coalesce(v_used, 0);
  return jsonb_build_object('unlimited', false, 'plan', v_slug, 'used', v_used, 'limit', v_cap,
    'left', case when v_cap is null then null else greatest(0, v_cap - v_used) end,
    'bought', public.emith_bought_left(p_user),
    'period', v_period, 'resetsAt', v_reset);
end $$;

-- A board in a free conversation: `amount` requests (the site sends 5), once per board.
create or replace function public.emith_board_take(p_session uuid, p_ref text, p_amount integer)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_now timestamptz := clock_timestamp();
  v_period text := to_char(v_now at time zone 'Asia/Amman', 'YYYY-MM');
  v_user uuid; v_slug text; v_cap integer; v_used integer; v_bought integer;
  v_from_month integer := 0; v_from_bought integer := 0; v_taken integer;
begin
  if p_amount is null or p_amount < 1 or p_amount > 20 then
    raise exception 'groq_requests_bad_amount';
  end if;
  if p_ref is null or length(p_ref) < 8 or length(p_ref) > 120 then
    raise exception 'emith_board_bad_ref';
  end if;
  select user_id into v_user from public.free_talk_sessions where id = p_session;
  if v_user is null then raise exception 'emith_board_no_session'; end if;
  if coalesce(public.has_role(v_user, 'admin'), false) then
    return jsonb_build_object('unlimited', true, 'taken', 0, 'left', null, 'bought', null,
      'boardsOff', false, 'repeated', false);
  end if;
  perform pg_advisory_xact_lock(hashtextextended('groq_request_take:' || v_user::text, 0));
  select amount into v_taken from public.emith_board_charges where ref = p_ref;
  v_slug := public.quota_plan_slug(v_user);
  select max_groq_requests into v_cap from public.plans where slug = v_slug;
  if not found then v_cap := 0; end if;
  select coalesce((select used from public.groq_request_usage
                   where user_id = v_user and period = v_period), 0) into v_used;
  v_bought := public.emith_bought_left(v_user);
  if v_taken is null then
    v_from_month := case when v_cap is null then p_amount else least(p_amount, greatest(0, v_cap - v_used)) end;
    v_from_bought := least(p_amount - v_from_month, v_bought);
    if v_from_month > 0 then
      insert into public.groq_request_usage as u (user_id, period, used) values (v_user, v_period, v_from_month)
      on conflict (user_id, period) do update set used = u.used + v_from_month, updated_at = clock_timestamp()
      returning u.used into v_used;
    end if;
    if v_from_bought > 0 then
      insert into public.emith_bought_usage as b (user_id, used) values (v_user, v_from_bought)
      on conflict (user_id) do update set used = b.used + v_from_bought, updated_at = clock_timestamp();
      v_bought := v_bought - v_from_bought;
    end if;
    insert into public.emith_board_charges (ref, user_id, session_id, amount)
      values (p_ref, v_user, p_session, v_from_month + v_from_bought);
  end if;
  return jsonb_build_object('unlimited', false,
    'taken', coalesce(v_taken, v_from_month + v_from_bought),
    'left', case when v_cap is null then null else greatest(0, v_cap - v_used) end,
    'bought', v_bought,
    'boardsOff', v_cap is not null and greatest(0, v_cap - v_used) + v_bought <= 0,
    'repeated', v_taken is not null);
end $$;

-- A top-up paid for: its requests, once per payment.
create or replace function public.emith_pack_grant(
  p_user uuid, p_pack text, p_transaction text, p_environment text
) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_pack public.emith_packs%rowtype; v_rows integer;
begin
  if p_user is null or p_transaction is null or length(p_transaction) < 4 then
    raise exception 'emith_pack_bad_request';
  end if;
  if p_environment is null or p_environment not in ('live', 'sandbox') then
    raise exception 'emith_pack_bad_environment';
  end if;
  select * into v_pack from public.emith_packs where slug = p_pack;
  if not found then raise exception 'emith_pack_unknown'; end if;
  insert into public.emith_pack_purchases (user_id, pack_slug, requests, transaction_id, environment)
  values (p_user, v_pack.slug, v_pack.requests, p_transaction, p_environment)
  on conflict (transaction_id) do nothing;
  get diagnostics v_rows = row_count;
  return jsonb_build_object('granted', v_rows > 0, 'requests', v_pack.requests,
    'bought', public.emith_bought_left(p_user));
end $$;

-- Server only; the learner's own two (groq_request_take, groq_request_status) are unchanged.
revoke all on function public.emith_bought_left(uuid) from public, anon, authenticated;
grant execute on function public.emith_bought_left(uuid) to service_role;
revoke all on function public.groq_request_take_for(uuid, integer) from public, anon, authenticated;
grant execute on function public.groq_request_take_for(uuid, integer) to service_role;
revoke all on function public.groq_request_status_for(uuid) from public, anon, authenticated;
grant execute on function public.groq_request_status_for(uuid) to service_role;
revoke all on function public.emith_board_take(uuid, text, integer) from public, anon, authenticated;
grant execute on function public.emith_board_take(uuid, text, integer) to service_role;
revoke all on function public.emith_pack_grant(uuid, text, text, text) from public, anon, authenticated;
grant execute on function public.emith_pack_grant(uuid, text, text, text) to service_role;
