-- TASK-055: life-simulation needs (Hunger, Thirst, Energy) and café food.
--
-- Needs values are owned by the game server, not by the browser. The room (a Cloudflare Durable
-- Object) computes them from its own timestamps and writes them through the service-role-only
-- SECURITY DEFINER functions below, using a server-side secret that never reaches the browser.
-- A signed-in account can only SELECT its own row.
--
-- Café food mirrors the TASK-041 drink flow: order_food debits the wallet and writes a receipt.
-- Drinks and food become consumable exactly once: consume_order stamps consumed_at with an
-- atomic conditional update, so a replayed or forged consume never restores a need twice.
-- The food seed below must match FOODS in packages/game-config/src/cafe.ts and the hold window
-- must match CONSUMABLE_HOLD_MS (cafe.test.ts fails on drift).

-- ---------------------------------------------------------------------------
-- Needs
-- ---------------------------------------------------------------------------

create table public.character_needs (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  hunger numeric(6, 2) not null default 100,
  thirst numeric(6, 2) not null default 100,
  energy numeric(6, 2) not null default 100,
  -- Server time the values describe. A save older than this is ignored, so two rooms of the same
  -- account (a map transition) can never write an older snapshot over a newer one.
  observed_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint character_needs_hunger_range check (hunger between 0 and 100),
  constraint character_needs_thirst_range check (thirst between 0 and 100),
  constraint character_needs_energy_range check (energy between 0 and 100)
);

alter table public.character_needs enable row level security;

revoke all privileges on table public.character_needs from anon;
revoke all privileges on table public.character_needs from authenticated;
grant select on table public.character_needs to authenticated;

create policy character_needs_select_own on public.character_needs
for select
to authenticated
using ((select auth.uid()) = user_id);

-- ---------------------------------------------------------------------------
-- Food menu and receipts
-- ---------------------------------------------------------------------------

create table public.cafe_foods (
  id text primary key,
  price_coins integer not null,
  active boolean not null default true,
  constraint cafe_foods_price_positive check (price_coins > 0)
);

-- Seed: 3 foods, 45-90 coins.
insert into public.cafe_foods (id, price_coins) values
  ('sandwich', 80),
  ('croissant', 45),
  ('salad', 90);

create table public.food_orders (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  idempotency_key uuid not null,
  cafe_id text not null,
  food_id text not null references public.cafe_foods (id),
  price_coins integer not null,
  created_at timestamptz not null default now(),
  consumed_at timestamptz,
  constraint food_orders_cafe_id_check check (cafe_id in ('mercat', 'terraza')),
  constraint food_orders_price_positive check (price_coins > 0),
  constraint food_orders_user_key_unique unique (user_id, idempotency_key)
);

create index food_orders_food_id_idx on public.food_orders (food_id);

-- Drinks become consumable once. Existing receipts stay unconsumed; they are older than the hold
-- window, so they can never be consumed either.
alter table public.drink_orders add column consumed_at timestamptz;

alter table public.cafe_foods enable row level security;
alter table public.food_orders enable row level security;

revoke all privileges on table public.cafe_foods from anon;
revoke all privileges on table public.cafe_foods from authenticated;
revoke all privileges on table public.food_orders from anon;
revoke all privileges on table public.food_orders from authenticated;

grant select on table public.cafe_foods to authenticated;
grant select on table public.food_orders to authenticated;

create policy cafe_foods_select_active on public.cafe_foods
for select
to authenticated
using (active);

create policy food_orders_select_own on public.food_orders
for select
to authenticated
using ((select auth.uid()) = user_id);

-- ---------------------------------------------------------------------------
-- order_food: debits a wallet for one food item (same contract as order_drink)
-- ---------------------------------------------------------------------------

-- Error codes (SQLSTATE P0001, whole call rolled back):
--   not_authenticated, missing_idempotency_key, unknown_cafe, unknown_food, inactive_food,
--   price_changed, idempotency_key_reused, insufficient_funds
create or replace function public.order_food(
  p_cafe_id text,
  p_food_id text,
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
  v_existing public.food_orders%rowtype;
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

  select f.price_coins, f.active
    into v_price, v_active
    from public.cafe_foods f
   where f.id = p_food_id;

  if not found then
    raise exception 'unknown_food';
  end if;
  if not v_active then
    raise exception 'inactive_food';
  end if;

  insert into public.food_orders (user_id, idempotency_key, cafe_id, food_id, price_coins)
  values (v_uid, p_idempotency_key, p_cafe_id, p_food_id, v_price)
  on conflict (user_id, idempotency_key) do nothing
  returning id into v_order_id;

  if v_order_id is null then
    select o.*
      into v_existing
      from public.food_orders o
     where o.user_id = v_uid
       and o.idempotency_key = p_idempotency_key;

    if v_existing.cafe_id <> p_cafe_id or v_existing.food_id <> p_food_id then
      raise exception 'idempotency_key_reused';
    end if;

    return jsonb_build_object(
      'order_id', v_existing.id,
      'cafe_id', v_existing.cafe_id,
      'food_id', v_existing.food_id,
      'price_coins', v_existing.price_coins,
      'coins_after', (select w.coins from public.wallets w where w.user_id = v_uid),
      'replayed', true
    );
  end if;

  if p_expected_price is distinct from v_price then
    raise exception 'price_changed';
  end if;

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
    'food_id', p_food_id,
    'price_coins', v_price,
    'coins_after', v_coins_after,
    'replayed', false
  );
end;
$$;

revoke all on function public.order_food(text, text, integer, uuid)
  from public, anon, authenticated;
grant execute on function public.order_food(text, text, integer, uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- Game-server functions (service_role only)
-- ---------------------------------------------------------------------------
--
-- The browser can never call these: EXECUTE is revoked from public, anon and authenticated and
-- granted to service_role alone. The room passes the verified account id it took from the socket
-- token (never a client field).

-- needs_load: the saved needs of one account, or null values when none exist yet.
create or replace function public.needs_load(p_user uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_row public.character_needs%rowtype;
begin
  if p_user is null then
    raise exception 'missing_user';
  end if;

  select n.* into v_row from public.character_needs n where n.user_id = p_user;
  if not found then
    return jsonb_build_object('found', false);
  end if;

  return jsonb_build_object(
    'found', true,
    'hunger', v_row.hunger,
    'thirst', v_row.thirst,
    'energy', v_row.energy,
    'observed_at', v_row.observed_at
  );
end;
$$;

-- needs_save: upserts one account's needs. Values are clamped to [0, 100]; a save that is older
-- than the stored observation is ignored (returns saved = false). An unknown profile is skipped.
create or replace function public.needs_save(
  p_user uuid,
  p_hunger numeric,
  p_thirst numeric,
  p_energy numeric,
  p_observed_at timestamptz
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_hunger numeric(6, 2);
  v_thirst numeric(6, 2);
  v_energy numeric(6, 2);
  v_saved boolean;
begin
  if p_user is null then
    raise exception 'missing_user';
  end if;
  if p_observed_at is null then
    raise exception 'missing_observed_at';
  end if;
  if p_hunger is null or p_thirst is null or p_energy is null
    or p_hunger = 'NaN'::numeric or p_thirst = 'NaN'::numeric or p_energy = 'NaN'::numeric then
    raise exception 'invalid_needs';
  end if;

  if not exists (select 1 from public.profiles p where p.id = p_user) then
    return jsonb_build_object('saved', false, 'reason', 'no_profile');
  end if;

  v_hunger := least(100, greatest(0, p_hunger));
  v_thirst := least(100, greatest(0, p_thirst));
  v_energy := least(100, greatest(0, p_energy));

  insert into public.character_needs as n (user_id, hunger, thirst, energy, observed_at, updated_at)
  values (p_user, v_hunger, v_thirst, v_energy, p_observed_at, now())
  on conflict (user_id) do update
     set hunger = excluded.hunger,
         thirst = excluded.thirst,
         energy = excluded.energy,
         observed_at = excluded.observed_at,
         updated_at = now()
   where n.observed_at <= excluded.observed_at
  returning true into v_saved;

  return jsonb_build_object('saved', coalesce(v_saved, false));
end;
$$;

-- consume_order: marks one owned, unconsumed, unexpired drink or food receipt consumed and returns
-- the item id. The conditional update is atomic, so two concurrent consumes of the same order can
-- never both succeed. Error codes (raised, nothing changes):
--   missing_user, unknown_kind, order_not_found, already_consumed, order_expired
create or replace function public.consume_order(p_user uuid, p_kind text, p_order_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  -- Must equal CONSUMABLE_HOLD_MS in packages/game-config/src/cafe.ts.
  v_hold interval := interval '600 seconds';
  v_item text;
  v_created timestamptz;
  v_consumed timestamptz;
begin
  if p_user is null or p_order_id is null then
    raise exception 'missing_user';
  end if;

  if p_kind = 'drink' then
    update public.drink_orders o
       set consumed_at = now()
     where o.id = p_order_id
       and o.user_id = p_user
       and o.consumed_at is null
       and o.created_at > now() - v_hold
    returning o.drink_id into v_item;

    if v_item is null then
      select o.created_at, o.consumed_at into v_created, v_consumed
        from public.drink_orders o
       where o.id = p_order_id and o.user_id = p_user;
    end if;
  elsif p_kind = 'food' then
    update public.food_orders o
       set consumed_at = now()
     where o.id = p_order_id
       and o.user_id = p_user
       and o.consumed_at is null
       and o.created_at > now() - v_hold
    returning o.food_id into v_item;

    if v_item is null then
      select o.created_at, o.consumed_at into v_created, v_consumed
        from public.food_orders o
       where o.id = p_order_id and o.user_id = p_user;
    end if;
  else
    raise exception 'unknown_kind';
  end if;

  if v_item is not null then
    return jsonb_build_object('kind', p_kind, 'item_id', v_item);
  end if;

  -- Another account's order looks exactly like a missing one.
  if v_created is null then
    raise exception 'order_not_found';
  end if;
  if v_consumed is not null then
    raise exception 'already_consumed';
  end if;
  raise exception 'order_expired';
end;
$$;

revoke all on function public.needs_load(uuid) from public, anon, authenticated;
revoke all on function public.needs_save(uuid, numeric, numeric, numeric, timestamptz)
  from public, anon, authenticated;
revoke all on function public.consume_order(uuid, text, uuid) from public, anon, authenticated;

grant execute on function public.needs_load(uuid) to service_role;
grant execute on function public.needs_save(uuid, numeric, numeric, numeric, timestamptz)
  to service_role;
grant execute on function public.consume_order(uuid, text, uuid) to service_role;
