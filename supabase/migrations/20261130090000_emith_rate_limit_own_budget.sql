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
begin;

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

commit;
