-- Cloud compatibility: plain user UUIDs; explicit grants immediately after table creation.
-- Transaction boundaries are managed by the migration tool.
-- Emith top-ups in any amount (Dec 2026): a learner picks how many steps of a pack to buy in one
-- payment (250 requests for $3 a step: 250 for $3, 500 for $6 … 5,000 for $60), and may buy again
-- whenever they like; every payment adds on top.
-- * emith_packs.max_quantity: the most steps in one payment (20). Change it here, no code needed.
-- * emith_pack_purchases.quantity: how many steps a payment bought; requests = steps × pack.
-- * emith_pack_grant(user, pack, transaction, environment, quantity default 1): still once per
--   payment; a quantity outside 1..max_quantity is refused. The old four-argument form is replaced
--   (calls without a quantity still work and buy one step).
-- Needs 20261204100000_emith_topups_board_requests.sql. Idempotent: safe to run more than once.

alter table public.emith_packs
  add column if not exists max_quantity integer not null default 20;
alter table public.emith_packs drop constraint if exists emith_packs_max_quantity_check;
alter table public.emith_packs
  add constraint emith_packs_max_quantity_check check (max_quantity between 1 and 100);

alter table public.emith_pack_purchases
  add column if not exists quantity integer not null default 1;
alter table public.emith_pack_purchases drop constraint if exists emith_pack_purchases_quantity_check;
alter table public.emith_pack_purchases
  add constraint emith_pack_purchases_quantity_check check (quantity between 1 and 100);

-- The old form would make a four-argument call ambiguous next to the new one.
drop function if exists public.emith_pack_grant(uuid, text, text, text);

-- A top-up paid for: `quantity` steps of the pack, once per payment.
create or replace function public.emith_pack_grant(
  p_user uuid, p_pack text, p_transaction text, p_environment text, p_quantity integer default 1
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
  if p_quantity is null or p_quantity < 1 or p_quantity > v_pack.max_quantity then
    raise exception 'emith_pack_bad_quantity';
  end if;
  insert into public.emith_pack_purchases
    (user_id, pack_slug, requests, quantity, transaction_id, environment)
  values (p_user, v_pack.slug, v_pack.requests * p_quantity, p_quantity, p_transaction, p_environment)
  on conflict (transaction_id) do nothing;
  get diagnostics v_rows = row_count;
  return jsonb_build_object('granted', v_rows > 0, 'requests', v_pack.requests * p_quantity,
    'quantity', p_quantity, 'bought', public.emith_bought_left(p_user));
end $$;

-- Server only (the payment webhook).
revoke all on function public.emith_pack_grant(uuid, text, text, text, integer)
  from public, anon, authenticated;
grant execute on function public.emith_pack_grant(uuid, text, text, text, integer) to service_role;
