-- TASK-087: cooking at home, the food that comes out of it, and the plates.
--
-- The room of a home is the only caller: it checks the furniture with the shared rules and counts the time
-- of the work. This file decides what things cost, that there was time for them, how many servings are
-- left and when food goes off. The browser has no grant here: the room tells it what there is.
--
-- The recipes, the limits and the times must match packages/game-config/src/recipes.ts
-- (recipes.test.ts fails on drift).

create table public.recipes (
  id text primary key,
  -- Of one serving, in euro cents.
  price_coins integer not null,
  -- All the steps together.
  cook_seconds integer not null,
  -- How long it keeps in the fridge, counting only the time the player is connected.
  keeps_seconds integer not null,
  -- Eating it leaves a plate to wash.
  on_plate boolean not null,
  constraint recipes_price_positive check (price_coins > 0),
  constraint recipes_times_positive check (cook_seconds > 0 and keeps_seconds > 0)
);

insert into public.recipes (id, price_coins, cook_seconds, keeps_seconds, on_plate) values
  ('ham-baguette', 160, 32, 7200, false),
  ('garden-salad', 190, 32, 7200, true),
  ('potato-omelette', 130, 46, 14400, true),
  ('tomato-pasta', 120, 46, 14400, true),
  ('grilled-salmon', 450, 46, 10800, true),
  ('roast-chicken', 280, 53, 14400, true),
  ('vegetable-lasagna', 240, 67, 18000, true),
  ('margherita-pizza', 210, 53, 14400, true);

-- How long each account has been connected, in any room. Food goes off by this clock.
create table public.player_clocks (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  online_ms bigint not null default 0,
  -- The last sign of the player; null once they have left.
  seen_at timestamptz,
  constraint player_clocks_non_negative check (online_ms >= 0)
);

-- What was paid for ingredients.
create table public.home_cook_orders (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  idempotency_key uuid not null,
  recipe_id text not null references public.recipes (id),
  servings smallint not null,
  -- Of all the servings.
  paid_coins integer not null,
  created_at timestamptz not null default now(),
  constraint home_cook_orders_paid_positive check (paid_coins > 0),
  constraint home_cook_orders_user_key_unique unique (user_id, idempotency_key)
);

-- The dish that is paid and not done yet: one in each home.
create table public.home_cooking (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  recipe_id text not null references public.recipes (id),
  servings smallint not null,
  -- Work that is finished, in whole steps.
  done_ms integer not null default 0,
  -- When the work after that began; null while nobody is at it.
  started_at timestamptz,
  constraint home_cooking_servings_known check (servings in (1, 2, 4, 6, 8)),
  constraint home_cooking_done_non_negative check (done_ms >= 0)
);

create table public.home_dishes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  recipe_id text not null references public.recipes (id),
  servings smallint not null,
  -- How many it was made with.
  cooked_servings smallint not null,
  place text not null,
  -- By the clock of the player.
  goes_off_at_ms bigint not null,
  constraint home_dishes_servings_range check (servings between 1 and cooked_servings),
  constraint home_dishes_cooked_known check (cooked_servings in (1, 2, 4, 6, 8)),
  constraint home_dishes_place_known check (place in ('worktop', 'fridge'))
);

create index home_dishes_user_idx on public.home_dishes (user_id);
-- One dish at a time on the worktop.
create unique index home_dishes_worktop_unique on public.home_dishes (user_id) where place = 'worktop';

-- A serving in the hands: a receipt that is eaten once, as the ones of the cafés.
create table public.home_servings (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  recipe_id text not null references public.recipes (id),
  created_at timestamptz not null default now(),
  consumed_at timestamptz
);

create index home_servings_user_idx on public.home_servings (user_id);

-- A dirty plate has the id of the serving that was eaten from it.
create table public.home_plates (
  id uuid primary key,
  user_id uuid not null references public.profiles (id) on delete cascade,
  recipe_id text not null references public.recipes (id),
  -- Metres in the home. The height follows from the furniture that is there.
  x real not null,
  z real not null,
  constraint home_plates_place_range check (x between -20 and 20 and z between -20 and 20)
);

create index home_plates_user_idx on public.home_plates (user_id);

alter table public.recipes enable row level security;
alter table public.player_clocks enable row level security;
alter table public.home_cook_orders enable row level security;
alter table public.home_cooking enable row level security;
alter table public.home_dishes enable row level security;
alter table public.home_servings enable row level security;
alter table public.home_plates enable row level security;

revoke all privileges on table
  public.recipes, public.player_clocks, public.home_cook_orders, public.home_cooking,
  public.home_dishes, public.home_servings, public.home_plates
from anon, authenticated;

-- ---------------------------------------------------------------------------
-- The clock of each player
-- ---------------------------------------------------------------------------

-- Time since the last sign of a player that still counts as connected. The rooms call online_tick about once
-- a minute; a longer silence is a room that ended without saying so.
create or replace function public.online_since(p_seen_at timestamptz)
returns bigint
language sql
stable
set search_path = ''
as $$
  -- greatest and least pass over nulls: away is a case of its own.
  select case when p_seen_at is null then 0 else
    greatest(0, least(180000, floor(extract(epoch from now() - p_seen_at) * 1000)))
  end::bigint;
$$;

create or replace function public.online_ms(p_user uuid)
returns bigint
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((
    select c.online_ms + public.online_since(c.seen_at)
      from public.player_clocks c
     where c.user_id = p_user
  ), 0);
$$;

-- online_tick (service_role only): the player is connected, or has just left.
create or replace function public.online_tick(p_user uuid, p_leaving boolean)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.player_clocks as c (user_id, seen_at)
  select p.id, case when p_leaving then null else now() end
    from public.profiles p
   where p.id = p_user
  on conflict (user_id) do update
     set online_ms = c.online_ms + public.online_since(c.seen_at),
         seen_at = excluded.seen_at;
$$;

-- ---------------------------------------------------------------------------
-- The kitchen
-- ---------------------------------------------------------------------------

-- home_kitchen (service_role only): the dish that is being cooked, the food and the dirty plates.
create or replace function public.home_kitchen(p_user uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'cooking', (
      select jsonb_build_object(
        'recipeId', c.recipe_id, 'servings', c.servings, 'doneMs', c.done_ms, 'playerId', null
      )
        from public.home_cooking c
       where c.user_id = p_user
    ),
    'dishes', coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'id', d.id,
          'recipeId', d.recipe_id,
          'servings', d.servings,
          'cookedServings', d.cooked_servings,
          'place', d.place,
          'keepsMs', greatest(0, d.goes_off_at_ms - clock.ms)
        ) order by d.goes_off_at_ms, d.id
      )
        from public.home_dishes d
       cross join (select public.online_ms(p_user) as ms) clock
       where d.user_id = p_user
    ), '[]'::jsonb),
    'plates', coalesce((
      select jsonb_agg(
        jsonb_build_object('id', s.id, 'recipeId', s.recipe_id, 'x', s.x, 'z', s.z) order by s.id
      )
        from public.home_plates s
       where s.user_id = p_user
    ), '[]'::jsonb)
  );
$$;

-- One change at a time in each kitchen.
create or replace function public.lock_kitchen(p_user uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform 1 from public.homes h where h.user_id = p_user for update;
  if not found then
    raise exception 'no_home';
  end if;
end;
$$;

-- home_cook_start (service_role only): pays for the ingredients of a recipe. It is the only function here that
-- moves money, and nothing gives it back. A repeated key returns the kitchen as it is, with no second charge.
-- Error codes (SQLSTATE P0001): no_home, idempotency_key_reused, unknown_recipe, invalid_servings, busy,
-- price_changed, insufficient_funds
create or replace function public.home_cook_start(
  p_user uuid,
  p_key uuid,
  p_recipe text,
  p_servings integer,
  p_expected_coins bigint
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_order public.home_cook_orders;
  v_price integer;
  v_total integer;
  v_coins_after bigint;
begin
  perform public.lock_kitchen(p_user);

  select * into v_order
    from public.home_cook_orders o
   where o.user_id = p_user and o.idempotency_key = p_key;
  if found then
    if (v_order.recipe_id, v_order.servings::integer) is distinct from (p_recipe, p_servings) then
      raise exception 'idempotency_key_reused';
    end if;
    select w.coins into v_coins_after from public.wallets w where w.user_id = p_user;
    return public.home_kitchen(p_user) || jsonb_build_object('coinsAfter', v_coins_after);
  end if;

  select r.price_coins into v_price from public.recipes r where r.id = p_recipe;
  if not found then
    raise exception 'unknown_recipe';
  end if;
  if p_servings is null or p_servings not in (1, 2, 4, 6, 8) then
    raise exception 'invalid_servings';
  end if;
  if exists (select 1 from public.home_cooking c where c.user_id = p_user)
    or exists (
      select 1 from public.home_dishes d where d.user_id = p_user and d.place = 'worktop'
    )
  then
    raise exception 'busy';
  end if;

  v_total := v_price * p_servings;
  if p_expected_coins is distinct from v_total then
    raise exception 'price_changed';
  end if;
  update public.wallets
     set coins = coins - v_total
   where user_id = p_user and coins >= v_total
  returning coins into v_coins_after;
  if not found then
    raise exception 'insufficient_funds';
  end if;

  insert into public.home_cook_orders (user_id, idempotency_key, recipe_id, servings, paid_coins)
  values (p_user, p_key, p_recipe, p_servings, v_total);
  insert into public.home_cooking (user_id, recipe_id, servings)
  values (p_user, p_recipe, p_servings);

  return public.home_kitchen(p_user) || jsonb_build_object('coinsAfter', v_coins_after);
end;
$$;

-- home_cook_resume (service_role only): somebody begins, or goes on from the work already done.
-- Error codes (SQLSTATE P0001): no_home, gone
create or replace function public.home_cook_resume(p_user uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.lock_kitchen(p_user);
  update public.home_cooking c set started_at = now() where c.user_id = p_user;
  if not found then
    raise exception 'gone';
  end if;
  return public.home_kitchen(p_user);
end;
$$;

-- home_cook_save (service_role only): the work that is finished, counted by the room, which knows when they
-- stopped. The clock of the database has to agree that there was time for it. p_working says whether they go on.
-- With all of it done, the dish is on the worktop.
-- Error codes (SQLSTATE P0001): no_home, not_cooking, too_fast
create or replace function public.home_cook_save(
  p_user uuid,
  p_done_ms integer,
  p_working boolean
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  -- Must equal WORKTOP_KEEPS_SECONDS in recipes.ts.
  v_worktop_seconds constant integer := 1800;
  v_cooking public.home_cooking;
  v_total integer;
begin
  perform public.lock_kitchen(p_user);
  select * into v_cooking from public.home_cooking c where c.user_id = p_user;
  if v_cooking.started_at is null then
    raise exception 'not_cooking';
  end if;
  select r.cook_seconds * 1000 into v_total
    from public.recipes r where r.id = v_cooking.recipe_id;
  if p_done_ms is null or p_working is null
    or p_done_ms not between v_cooking.done_ms and v_total
    -- Half a second of grace: the room counts the time on its own.
    or v_cooking.started_at + make_interval(secs => (p_done_ms - v_cooking.done_ms) / 1000.0)
         > now() + interval '0.5 seconds'
  then
    raise exception 'too_fast';
  end if;

  if p_done_ms = v_total then
    delete from public.home_cooking c where c.user_id = p_user;
    insert into public.home_dishes
      (user_id, recipe_id, servings, cooked_servings, place, goes_off_at_ms)
    values (
      p_user, v_cooking.recipe_id, v_cooking.servings, v_cooking.servings, 'worktop',
      public.online_ms(p_user) + v_worktop_seconds * 1000
    );
  else
    update public.home_cooking c
       set done_ms = p_done_ms,
           started_at = case when p_working
             then c.started_at + make_interval(secs => (p_done_ms - v_cooking.done_ms) / 1000.0)
           end
     where c.user_id = p_user;
  end if;
  return public.home_kitchen(p_user);
end;
$$;

-- home_cook_discard (service_role only): throws away what is half done. What was paid is lost.
-- Error codes (SQLSTATE P0001): no_home, gone
create or replace function public.home_cook_discard(p_user uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.lock_kitchen(p_user);
  delete from public.home_cooking c where c.user_id = p_user;
  if not found then
    raise exception 'gone';
  end if;
  return public.home_kitchen(p_user);
end;
$$;

-- home_dish_store (service_role only): from the worktop to the fridge, where it keeps for longer.
-- Error codes (SQLSTATE P0001): no_home, gone, gone_off, fridge_full
create or replace function public.home_dish_store(p_user uuid, p_dish uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  -- Must equal MAX_FRIDGE_DISHES in recipes.ts.
  v_max_dishes constant integer := 8;
  v_now bigint;
  v_dish public.home_dishes;
begin
  perform public.lock_kitchen(p_user);
  v_now := public.online_ms(p_user);
  select * into v_dish
    from public.home_dishes d
   where d.id = p_dish and d.user_id = p_user and d.place = 'worktop';
  if not found then
    raise exception 'gone';
  end if;
  if v_dish.goes_off_at_ms <= v_now then
    raise exception 'gone_off';
  end if;
  if (
    select count(*) from public.home_dishes d where d.user_id = p_user and d.place = 'fridge'
  ) >= v_max_dishes then
    raise exception 'fridge_full';
  end if;
  update public.home_dishes d
     set place = 'fridge', goes_off_at_ms = v_now + r.keeps_seconds::bigint * 1000
    from public.recipes r
   where d.id = p_dish and r.id = d.recipe_id;
  return public.home_kitchen(p_user);
end;
$$;

-- home_dish_discard (service_role only): throws a dish away, whatever is left of it.
-- Error codes (SQLSTATE P0001): no_home, gone
create or replace function public.home_dish_discard(p_user uuid, p_dish uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.lock_kitchen(p_user);
  delete from public.home_dishes d where d.id = p_dish and d.user_id = p_user;
  if not found then
    raise exception 'gone';
  end if;
  return public.home_kitchen(p_user);
end;
$$;

-- home_dish_serve (service_role only): takes a serving, as a receipt that consume_order spends once.
-- Error codes (SQLSTATE P0001): no_home, gone, gone_off, no_plates
create or replace function public.home_dish_serve(p_user uuid, p_dish uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  -- Must equal PLATE_COUNT in recipes.ts.
  v_plates constant integer := 8;
  v_dish public.home_dishes;
  v_order uuid;
begin
  perform public.lock_kitchen(p_user);
  select * into v_dish from public.home_dishes d where d.id = p_dish and d.user_id = p_user;
  if not found then
    raise exception 'gone';
  end if;
  if v_dish.goes_off_at_ms <= public.online_ms(p_user) then
    raise exception 'gone_off';
  end if;
  if (select r.on_plate from public.recipes r where r.id = v_dish.recipe_id)
    and (select count(*) from public.home_plates s where s.user_id = p_user) >= v_plates
  then
    raise exception 'no_plates';
  end if;

  if v_dish.servings = 1 then
    delete from public.home_dishes d where d.id = p_dish;
  else
    update public.home_dishes d set servings = d.servings - 1 where d.id = p_dish;
  end if;
  -- Old receipts are of no use: they last ten minutes.
  delete from public.home_servings s
   where s.user_id = p_user and s.created_at < now() - interval '1 day';
  insert into public.home_servings (user_id, recipe_id)
  values (p_user, v_dish.recipe_id)
  returning id into v_order;
  return public.home_kitchen(p_user)
    || jsonb_build_object('orderId', v_order, 'recipeId', v_dish.recipe_id);
end;
$$;

-- home_plate_leave (service_role only): the plate of a serving that has been eaten, where it was eaten. Nothing
-- happens for food that goes on no plate, or a second time.
create or replace function public.home_plate_leave(p_user uuid, p_serving uuid, p_x real, p_z real)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.lock_kitchen(p_user);
  insert into public.home_plates (id, user_id, recipe_id, x, z)
  select s.id, s.user_id, s.recipe_id, p_x, p_z
    from public.home_servings s
    join public.recipes r on r.id = s.recipe_id and r.on_plate
   where s.id = p_serving and s.user_id = p_user and s.consumed_at is not null
     and (select count(*) from public.home_plates o where o.user_id = p_user) < 8
  on conflict (id) do nothing;
  return public.home_kitchen(p_user);
end;
$$;

-- home_plate_wash (service_role only): a clean plate is one of the pile again.
-- Error codes (SQLSTATE P0001): no_home, gone
create or replace function public.home_plate_wash(p_user uuid, p_plate uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.lock_kitchen(p_user);
  delete from public.home_plates s where s.id = p_plate and s.user_id = p_user;
  if not found then
    raise exception 'gone';
  end if;
  return public.home_kitchen(p_user);
end;
$$;

-- ---------------------------------------------------------------------------
-- Eating
-- ---------------------------------------------------------------------------

-- consume_order: as in 20261216000100, and a serving of the kitchen is food too. The conditional updates are
-- atomic, so two concurrent consumes of the same receipt can never both succeed.
-- Error codes (raised, nothing changes): missing_user, unknown_kind, order_not_found, already_consumed,
-- order_expired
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
      update public.home_servings s
         set consumed_at = now()
       where s.id = p_order_id
         and s.user_id = p_user
         and s.consumed_at is null
         and s.created_at > now() - v_hold
      returning s.recipe_id into v_item;
    end if;

    if v_item is null then
      select o.created_at, o.consumed_at into v_created, v_consumed
        from (
          select f.id, f.user_id, f.created_at, f.consumed_at from public.food_orders f
          union all
          select s.id, s.user_id, s.created_at, s.consumed_at from public.home_servings s
        ) o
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

-- ---------------------------------------------------------------------------
-- Who may call what
-- ---------------------------------------------------------------------------

-- Helpers of the functions above: no runtime role calls them.
revoke all on function public.online_since(timestamptz) from public, anon, authenticated, service_role;
revoke all on function public.online_ms(uuid) from public, anon, authenticated, service_role;
revoke all on function public.lock_kitchen(uuid) from public, anon, authenticated, service_role;

revoke all on function public.online_tick(uuid, boolean) from public, anon, authenticated;
revoke all on function public.home_kitchen(uuid) from public, anon, authenticated;
revoke all on function public.home_cook_start(uuid, uuid, text, integer, bigint)
  from public, anon, authenticated;
revoke all on function public.home_cook_resume(uuid) from public, anon, authenticated;
revoke all on function public.home_cook_save(uuid, integer, boolean)
  from public, anon, authenticated;
revoke all on function public.home_cook_discard(uuid) from public, anon, authenticated;
revoke all on function public.home_dish_store(uuid, uuid) from public, anon, authenticated;
revoke all on function public.home_dish_discard(uuid, uuid) from public, anon, authenticated;
revoke all on function public.home_dish_serve(uuid, uuid) from public, anon, authenticated;
revoke all on function public.home_plate_leave(uuid, uuid, real, real)
  from public, anon, authenticated;
revoke all on function public.home_plate_wash(uuid, uuid) from public, anon, authenticated;

grant execute on function public.online_tick(uuid, boolean) to service_role;
grant execute on function public.home_kitchen(uuid) to service_role;
grant execute on function public.home_cook_start(uuid, uuid, text, integer, bigint) to service_role;
grant execute on function public.home_cook_resume(uuid) to service_role;
grant execute on function public.home_cook_save(uuid, integer, boolean) to service_role;
grant execute on function public.home_cook_discard(uuid) to service_role;
grant execute on function public.home_dish_store(uuid, uuid) to service_role;
grant execute on function public.home_dish_discard(uuid, uuid) to service_role;
grant execute on function public.home_dish_serve(uuid, uuid) to service_role;
grant execute on function public.home_plate_leave(uuid, uuid, real, real) to service_role;
grant execute on function public.home_plate_wash(uuid, uuid) to service_role;
