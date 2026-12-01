-- Emith requests that count more than once (Nov 2026): «ترجم الصفحة» in the book reader translates
-- a whole page and counts as 10 requests, however long the page is.
-- * groq_request_take_for(user, amount): the same checks as one request (15 a minute, 250 an
--   hour, the plan's monthly number; admins have no limit), with `amount` requests at once: all of
--   them go ahead or none does. A refusal for speed waits until there is room for all of them.
-- * groq_request_take_for(user) is now that with 1, unchanged for every other caller.
-- * groq_request_take_many(amount): the signed-in learner's own, called with their token, as
--   groq_request_take() is. Amounts from 1 to 20.
-- Needs 20261130090000_emith_rate_limit_own_budget.sql. Idempotent: safe to run more than once.
begin;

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

commit;
