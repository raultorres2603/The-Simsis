-- TASK-041: coffee shops of the shopping center.
--
-- A drink is a consumable, not an owned item: the order debits the wallet and writes a receipt,
-- nothing else. The browser reads the drink menu and its own orders and changes state only through
-- the SECURITY DEFINER function order_drink, the second path (after purchase_items) that debits
-- public.wallets. The seed below must match DRINKS in packages/game-config/src/cafe.ts
-- (cafe.test.ts fails on drift).

-- ---------------------------------------------------------------------------
-- Menu
-- ---------------------------------------------------------------------------

create table public.cafe_drinks (
  id text primary key,
  price_coins integer not null,
  active boolean not null default true,
  constraint cafe_drinks_price_positive check (price_coins > 0)
);

-- Seed: 8 drinks, 35-75 coins.
insert into public.cafe_drinks (id, price_coins) values
  ('espresso', 35),
  ('cortado', 45),
  ('latte', 60),
  ('cappuccino', 60),
  ('iced-coffee', 70),
  ('matcha', 75),
  ('hot-chocolate', 65),
  ('orange-juice', 55);

-- ---------------------------------------------------------------------------
-- Receipts
-- ---------------------------------------------------------------------------

create table public.drink_orders (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  idempotency_key uuid not null,
  cafe_id text not null,
  drink_id text not null references public.cafe_drinks (id),
  -- Price at order time; later menu price changes never rewrite history.
  price_coins integer not null,
  created_at timestamptz not null default now(),
  constraint drink_orders_cafe_id_check check (cafe_id in ('mercat', 'terraza')),
  constraint drink_orders_price_positive check (price_coins > 0),
  constraint drink_orders_user_key_unique unique (user_id, idempotency_key)
);

create index drink_orders_drink_id_idx on public.drink_orders (drink_id);

-- ---------------------------------------------------------------------------
-- RLS and grants: SELECT only, no write grant anywhere.
-- ---------------------------------------------------------------------------

alter table public.cafe_drinks enable row level security;
alter table public.drink_orders enable row level security;

revoke all privileges on table public.cafe_drinks from anon;
revoke all privileges on table public.cafe_drinks from authenticated;
revoke all privileges on table public.drink_orders from anon;
revoke all privileges on table public.drink_orders from authenticated;

grant select on table public.cafe_drinks to authenticated;
grant select on table public.drink_orders to authenticated;

-- Reference data: any signed-in account may read the active menu.
create policy cafe_drinks_select_active on public.cafe_drinks
for select
to authenticated
using (active);

create policy drink_orders_select_own on public.drink_orders
for select
to authenticated
using ((select auth.uid()) = user_id);

-- ---------------------------------------------------------------------------
-- order_drink: debits a wallet for one drink
-- ---------------------------------------------------------------------------

-- Error codes are raised as the exception message (SQLSTATE P0001) and roll the whole call back,
-- including the receipt row inserted in step 1:
--   not_authenticated, missing_idempotency_key, unknown_cafe, unknown_drink, inactive_drink,
--   price_changed, idempotency_key_reused, insufficient_funds
create or replace function public.order_drink(
  p_cafe_id text,
  p_drink_id text,
  p_expected_price integer,
  p_idempotency_key uuid
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_order_id uuid;
  v_price integer;
  v_active boolean;
  v_coins_after bigint;
  v_existing public.drink_orders%rowtype;
begin
  if v_uid is null then
    raise exception 'not_authenticated';
  end if;

  if p_idempotency_key is null then
    raise exception 'missing_idempotency_key';
  end if;

  if p_cafe_id is null or p_cafe_id not in ('mercat', 'terraza') then
    raise exception 'unknown_cafe';
  end if;

  select d.price_coins, d.active
    into v_price, v_active
    from public.cafe_drinks d
   where d.id = p_drink_id;

  if not found then
    raise exception 'unknown_drink';
  end if;
  if not v_active then
    raise exception 'inactive_drink';
  end if;

  -- 1. Claim the idempotency key. A conflict means this order already ran (or is running in a
  --    concurrent call that holds the unique key): replay the stored receipt with no debit.
  insert into public.drink_orders (user_id, idempotency_key, cafe_id, drink_id, price_coins)
  values (v_uid, p_idempotency_key, p_cafe_id, p_drink_id, v_price)
  on conflict (user_id, idempotency_key) do nothing
  returning id into v_order_id;

  if v_order_id is null then
    select o.*
      into v_existing
      from public.drink_orders o
     where o.user_id = v_uid
       and o.idempotency_key = p_idempotency_key;

    -- A key is bound to the order it first named.
    if v_existing.cafe_id <> p_cafe_id or v_existing.drink_id <> p_drink_id then
      raise exception 'idempotency_key_reused';
    end if;

    return jsonb_build_object(
      'order_id', v_existing.id,
      'cafe_id', v_existing.cafe_id,
      'drink_id', v_existing.drink_id,
      'price_coins', v_existing.price_coins,
      'coins_after', (select w.coins from public.wallets w where w.user_id = v_uid),
      'replayed', true
    );
  end if;

  -- 2. The database price is the only price. The client price is a guard.
  if p_expected_price is distinct from v_price then
    raise exception 'price_changed';
  end if;

  -- 3. Conditional debit. The row lock serializes concurrent debits and the predicate means the
  --    balance can never go negative. A missing wallet row updates nothing and also reports
  --    insufficient_funds.
  update public.wallets
     set coins = coins - v_price
   where user_id = v_uid
     and coins >= v_price
  returning coins into v_coins_after;

  if not found then
    raise exception 'insufficient_funds';
  end if;

  return jsonb_build_object(
    'order_id', v_order_id,
    'cafe_id', p_cafe_id,
    'drink_id', p_drink_id,
    'price_coins', v_price,
    'coins_after', v_coins_after,
    'replayed', false
  );
end;
$$;

revoke all on function public.order_drink(text, text, integer, uuid)
  from public, anon, authenticated;
grant execute on function public.order_drink(text, text, integer, uuid) to authenticated;
