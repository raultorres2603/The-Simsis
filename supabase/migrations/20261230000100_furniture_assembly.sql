-- TASK-084: bought furniture comes in a box, and somebody puts it together; and more products.
--
-- The player ticks on the receipt which pieces the workers put together, for a fee. The box of any other
-- piece is left in its place and the player builds it, or calls workers later. Everything that homes have
-- or have on order when this runs comes whole, as it did. The steps, the prices, the fee and the pace
-- must match packages/game-config (furniture.test.ts and homeAssembly.test.ts fail on drift).

-- 0 for what comes whole.
alter table public.furniture_items
  add column assembly_steps smallint not null default 0,
  add constraint furniture_items_assembly_range check (assembly_steps between 0 and 40);

insert into public.furniture_items (sku, price_coins) values
  ('cube-shelf', 6995),
  ('desk', 11900),
  ('office-chair', 8995),
  ('dresser', 14900),
  ('waste-bin', 2995),
  ('toaster', 2995),
  ('bathroom-cabinet', 9995),
  ('laundry-basket', 2495),
  ('shoe-cabinet', 7995),
  ('coat-rack', 3995),
  ('floor-mirror', 7995),
  ('wall-shelf', 2495),
  ('picture-abstract', 3495),
  ('picture-botanical', 2995);

update public.furniture_items f
   set assembly_steps = s.steps
  from (values
    ('sofa-grey', 8),
    ('sofa-terracotta', 8),
    ('armchair-green', 6),
    ('armchair-sand', 6),
    ('coffee-table', 8),
    ('tv-unit', 10),
    ('bookshelf', 10),
    ('dining-table', 8),
    ('dining-table-long', 8),
    ('dining-chair', 6),
    ('cube-shelf', 10),
    ('desk', 8),
    ('office-chair', 6),
    ('bed-single', 14),
    ('bed-double', 14),
    ('nightstand', 8),
    ('wardrobe', 20),
    ('dresser', 10),
    ('kitchen-base', 10),
    ('kitchen-sink', 10),
    ('bathroom-cabinet', 10),
    ('shoe-cabinet', 10),
    ('coat-rack', 6)
  ) as s (sku, steps)
 where f.sku = s.sku;

alter table public.home_items
  -- Who puts it together: null for what comes whole and for what the player has finished.
  add column assembly_by text,
  -- Steps finished by the player.
  add column assembly_done smallint,
  -- When the step after those began, by the clock of the database; null while nobody is at it.
  add column assembly_started_at timestamptz,
  add constraint home_items_assembly_known check (assembly_by in ('player', 'workers', 'called-workers')),
  add constraint home_items_assembly_whole check (num_nulls(assembly_by, assembly_done) in (0, 2)),
  add constraint home_items_assembly_range check (assembly_done between 0 and 40),
  add constraint home_items_assembly_player check (assembly_started_at is null or assembly_by = 'player');

alter table public.home_orders
  add column assembly_coins integer not null default 0,
  add constraint home_orders_assembly_non_negative check (assembly_coins >= 0);

-- 15 % of the price of the piece, to the nearest cent, and 10 euros at least. Must equal
-- ASSEMBLY_PERCENT and ASSEMBLY_MIN_COINS in furniture.ts.
create or replace function public.assembly_fee(p_price_coins integer)
returns bigint
language sql
immutable
set search_path = ''
as $$
  select greatest(1000, (p_price_coins::bigint * 15 + 50) / 100);
$$;

revoke all on function public.assembly_fee(integer) from public, anon, authenticated;

-- home_layout (service_role only): the pieces, the walls, the delivery and the boxes of one home.
-- What is left to put together goes apart from the pieces, which a room of before does not expect there.
create or replace function public.home_layout(p_user uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'revision', h.layout_revision,
    'structure', h.structure,
    'delivery', public.home_delivery(p_user),
    'items', coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'id', i.id,
          'sku', i.sku,
          'at', case when i.x is not null
            then jsonb_build_object('x', i.x, 'z', i.z, 'rotation', i.rotation)
          end,
          'paidCoins', i.paid_coins
        ) order by i.id
      )
        from public.home_items i
       where i.user_id = p_user
    ), '[]'::jsonb),
    'assembly', coalesce((
      select jsonb_object_agg(i.id, jsonb_build_object('by', i.assembly_by, 'done', i.assembly_done))
        from public.home_items i
       where i.user_id = p_user and i.assembly_by is not null
    ), '{}'::jsonb)
  )
    from public.homes h
   where h.user_id = p_user;
$$;

-- home_assembly_start (service_role only): the player begins, or goes on, with a box that is in its
-- place. The room has checked that they stand by it. One at a time: any other stops where it was saved.
-- Returns the steps already done.
-- Error codes (SQLSTATE P0001): nothing_to_assemble
create or replace function public.home_assembly_start(p_user uuid, p_item uuid)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_done integer;
begin
  perform 1 from public.homes h where h.user_id = p_user for update;
  update public.home_items i
     set assembly_started_at = null
   where i.user_id = p_user and i.assembly_started_at is not null and i.id <> p_item;
  update public.home_items i
     set assembly_started_at = now()
   where i.id = p_item
     and i.user_id = p_user
     and i.assembly_by = 'player'
     and i.x is not null
     and i.installed_at <= now()
  returning i.assembly_done into v_done;
  if not found then
    raise exception 'nothing_to_assemble';
  end if;
  return v_done;
end;
$$;

revoke all on function public.home_assembly_start(uuid, uuid) from public, anon, authenticated;
grant execute on function public.home_assembly_start(uuid, uuid) to service_role;

-- home_assembly_save (service_role only): the steps the player has finished, counted by the room, which
-- knows when they stopped. The clock of the database has to agree that there was time for them. p_working
-- says whether they go on. A piece with all its steps can be used, and is like any other from then on.
-- Error codes (SQLSTATE P0001): not_assembling, too_fast
create or replace function public.home_assembly_save(
  p_user uuid,
  p_item uuid,
  p_done integer,
  p_working boolean
)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  -- Must equal PLAYER_STEP_SECONDS in homeAssembly.ts.
  v_step constant interval := '7.5 seconds';
  v_item public.home_items;
  v_steps integer;
begin
  perform 1 from public.homes h where h.user_id = p_user for update;
  select * into v_item from public.home_items i where i.id = p_item and i.user_id = p_user;
  if v_item.assembly_started_at is null then
    raise exception 'not_assembling';
  end if;
  select f.assembly_steps into v_steps from public.furniture_items f where f.sku = v_item.sku;
  if p_done is null or p_working is null
    or p_done not between v_item.assembly_done and v_steps
    -- Half a second of grace: the room counts the time on its own.
    or v_item.assembly_started_at + (p_done - v_item.assembly_done) * v_step
         > now() + interval '0.5 seconds'
  then
    raise exception 'too_fast';
  end if;
  update public.home_items i
     set assembly_by = case when p_done < v_steps then i.assembly_by end,
         assembly_done = case when p_done < v_steps then p_done end,
         assembly_started_at = case
           when p_done < v_steps and p_working
           then i.assembly_started_at + (p_done - v_item.assembly_done) * v_step
         end
   where i.id = p_item;
  return p_done;
end;
$$;

revoke all on function public.home_assembly_save(uuid, uuid, integer, boolean)
  from public, anon, authenticated;
grant execute on function public.home_assembly_save(uuid, uuid, integer, boolean) to service_role;

-- home_assembly_call (service_role only): workers come to finish a box that is at home, and the fee is
-- paid now. They go on from the step the player left. It is another visit, or joins the one on its way.
-- A repeated key returns the home as it is, with no second charge.
-- Error codes (SQLSTATE P0001): no_home, idempotency_key_reused, delivery_running, nothing_to_assemble,
-- price_changed, insufficient_funds
create or replace function public.home_assembly_call(
  p_user uuid,
  p_key uuid,
  p_item uuid,
  p_expected_coins bigint
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_travel_time constant interval := '10 seconds';
  v_hash constant text := md5(concat_ws('|', 'assembly', p_item, p_expected_coins));
  v_stored text;
  v_fee bigint;
  v_coins_after bigint;
begin
  perform 1 from public.homes h where h.user_id = p_user for update;
  if not found then
    raise exception 'no_home';
  end if;

  select o.request_hash into v_stored
    from public.home_orders o
   where o.user_id = p_user and o.idempotency_key = p_key;
  if found then
    if v_stored is distinct from v_hash then
      raise exception 'idempotency_key_reused';
    end if;
    select w.coins into v_coins_after from public.wallets w where w.user_id = p_user;
    return public.home_layout(p_user) || jsonb_build_object('coinsAfter', v_coins_after);
  end if;

  if exists (
    select 1 from public.home_items i where i.user_id = p_user and i.installed_at > now()
  ) then
    raise exception 'delivery_running';
  end if;
  update public.home_items i
     set assembly_by = 'called-workers',
         assembly_started_at = null,
         installed_at = null
    from public.furniture_items f
   where i.id = p_item
     and i.user_id = p_user
     and i.assembly_by = 'player'
     and i.x is not null
     and i.installed_at is not null
     and f.sku = i.sku
  returning public.assembly_fee(f.price_coins) into v_fee;
  if not found then
    raise exception 'nothing_to_assemble';
  end if;

  if p_expected_coins is distinct from v_fee then
    raise exception 'price_changed';
  end if;
  update public.wallets
     set coins = coins - v_fee
   where user_id = p_user and coins >= v_fee
  returning coins into v_coins_after;
  if not found then
    raise exception 'insufficient_funds';
  end if;
  insert into public.home_orders (user_id, idempotency_key, request_hash, assembly_coins)
  values (p_user, p_key, v_hash, v_fee);
  update public.homes h
     set layout_revision = h.layout_revision + 1,
         delivery_started_at = null,
         delivery_arrives_at = now() + v_travel_time
   where h.user_id = p_user;

  return public.home_layout(p_user) || jsonb_build_object('coinsAfter', v_coins_after);
end;
$$;

revoke all on function public.home_assembly_call(uuid, uuid, uuid, bigint)
  from public, anon, authenticated;
grant execute on function public.home_assembly_call(uuid, uuid, uuid, bigint) to service_role;

-- home_commit (service_role only): one save of the home editor, all or nothing. The room has
-- already checked the layout; this function decides who owns what and who pays what.
-- p_changes: {"moves": [{"id", "at"}], "sells": [id], "buys": [{"sku", "at"}]}, where "at" is
-- {"x", "z", "rotation"} or null for a stored piece. "assembly", if there, says which of the "buys",
-- from 0, the workers put together, for a fee that is never paid back. "structure", if there, has the
-- layers that change, whole and run-length encoded.
-- What is bought is on order until the workers install it (home_delivery_start).
-- It is the only function besides work_settle that credits coins: 95 % of the price paid for a
-- piece. Works give nothing back.
-- Error codes (SQLSTATE P0001): no_home, idempotency_key_reused, stale_layout, unknown_item,
-- delivery_running, not_sellable, unknown_sku, nothing_to_assemble, too_many_items, invalid_structure,
-- unknown_finish, price_changed, insufficient_funds
create or replace function public.home_commit(
  p_user uuid,
  p_key uuid,
  p_revision integer,
  p_expected_total bigint,
  p_changes jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  -- Must equal RESALE_PERCENT and MAX_HOME_ITEMS in furniture.ts.
  v_resale_percent constant integer := 95;
  v_max_items constant integer := 75;
  v_travel_time constant interval := '10 seconds';
  v_hash constant text := md5(concat_ws('|', p_revision, p_expected_total, p_changes));
  v_moves constant jsonb := coalesce(p_changes -> 'moves', '[]'::jsonb);
  v_ordered constant jsonb := coalesce(p_changes -> 'assembly', '[]'::jsonb);
  v_sells constant jsonb := coalesce(p_changes -> 'sells', '[]'::jsonb);
  v_buys constant jsonb := coalesce(p_changes -> 'buys', '[]'::jsonb);
  v_revision integer;
  v_old jsonb;
  v_new jsonb;
  v_works bigint := 0;
  v_order uuid;
  v_stored text;
  v_count integer;
  v_bought bigint;
  v_assembly bigint;
  v_whole bigint;
  v_sold bigint;
  v_coins_after bigint;
begin
  -- One save at a time per home; a repeated one waits here and then finds its key.
  select h.layout_revision, h.structure into v_revision, v_old
    from public.homes h where h.user_id = p_user for update;
  if not found then
    raise exception 'no_home';
  end if;

  select o.request_hash into v_stored
    from public.home_orders o
   where o.user_id = p_user and o.idempotency_key = p_key;
  if found then
    if v_stored is distinct from v_hash then
      raise exception 'idempotency_key_reused';
    end if;
    -- Already paid. The home and the balance as they are now, with no second charge.
    select w.coins into v_coins_after from public.wallets w where w.user_id = p_user;
    return public.home_layout(p_user) || jsonb_build_object('coinsAfter', v_coins_after);
  end if;

  if p_revision is distinct from v_revision then
    raise exception 'stale_layout';
  end if;
  if exists (
    select 1 from public.home_items i where i.user_id = p_user and i.installed_at > now()
  ) then
    raise exception 'delivery_running';
  end if;

  insert into public.home_orders (user_id, idempotency_key, request_hash)
  values (p_user, p_key, v_hash)
  returning id into v_order;
  -- The room has stopped whoever was putting something together: it may be moved or sold now.
  update public.home_items i
     set assembly_started_at = null
   where i.user_id = p_user and i.assembly_started_at is not null;

  update public.home_items i
     set x = (m.at ->> 'x')::smallint,
         z = (m.at ->> 'z')::smallint,
         rotation = (m.at ->> 'rotation')::smallint
    from jsonb_to_recordset(v_moves) as m (id uuid, at jsonb)
   where i.id = m.id and i.user_id = p_user;
  get diagnostics v_count = row_count;
  if v_count <> jsonb_array_length(v_moves) then
    raise exception 'unknown_item';
  end if;

  if exists (
    select 1 from public.home_items i
     where i.user_id = p_user
       and i.paid_coins is null
       and i.id in (select s.id::uuid from jsonb_array_elements_text(v_sells) as s (id))
  ) then
    raise exception 'not_sellable';
  end if;
  with gone as (
    delete from public.home_items i
     where i.user_id = p_user
       and i.id in (select s.id::uuid from jsonb_array_elements_text(v_sells) as s (id))
    returning i.paid_coins
  )
  select count(*), coalesce(sum(floor(g.paid_coins::bigint * v_resale_percent / 100)), 0)
    into v_count, v_sold
    from gone g;
  if v_count <> jsonb_array_length(v_sells) then
    raise exception 'unknown_item';
  end if;

  with bought as (
    select f.sku, f.price_coins, f.assembly_steps, b.piece -> 'at' as at,
           v_ordered @> to_jsonb(b.position - 1) as is_ordered
      from jsonb_array_elements(v_buys) with ordinality as b (piece, position)
      join public.furniture_items f on f.sku = b.piece ->> 'sku'
  ), added as (
    insert into public.home_items
      (user_id, sku, x, z, rotation, paid_coins, installed_at, assembly_by, assembly_done)
    select p_user, b.sku,
           (b.at ->> 'x')::smallint, (b.at ->> 'z')::smallint, (b.at ->> 'rotation')::smallint,
           b.price_coins, null,
           case when b.assembly_steps > 0 then case when b.is_ordered then 'workers' else 'player' end end,
           case when b.assembly_steps > 0 then 0 end
      from bought b
  )
  select count(*), coalesce(sum(b.price_coins), 0),
         coalesce(sum(public.assembly_fee(b.price_coins)) filter (where b.is_ordered), 0),
         count(*) filter (where b.is_ordered and b.assembly_steps = 0)
    into v_count, v_bought, v_assembly, v_whole
    from bought b;
  if v_count <> jsonb_array_length(v_buys) then
    raise exception 'unknown_sku';
  end if;
  if v_whole > 0 then
    raise exception 'nothing_to_assemble';
  end if;
  if (select count(*) from public.home_items i where i.user_id = p_user) > v_max_items then
    raise exception 'too_many_items';
  end if;

  if p_changes ? 'structure' then
    select v_old || coalesce(jsonb_object_agg(l.key, public.decode_home_layer(l.value)), '{}'::jsonb)
      into v_new
      from jsonb_each_text(p_changes -> 'structure') as l;
    if not public.is_home_structure(v_new) then
      raise exception 'invalid_structure';
    end if;
    v_works := public.home_works_cost(v_old, v_new);
    update public.homes set structure = v_new where user_id = p_user;
  end if;

  if p_expected_total is distinct from v_bought + v_assembly + v_works - v_sold then
    raise exception 'price_changed';
  end if;
  update public.wallets
     set coins = coins - (v_bought + v_assembly + v_works - v_sold)
   where user_id = p_user
     and coins >= v_bought + v_assembly + v_works - v_sold
  returning coins into v_coins_after;
  if not found then
    raise exception 'insufficient_funds';
  end if;

  update public.home_orders
     set bought_coins = v_bought, assembly_coins = v_assembly, sold_coins = v_sold,
         works_coins = v_works
   where id = v_order;
  update public.homes set layout_revision = v_revision + 1 where user_id = p_user;

  -- Something on order has a place: a visit of the workers, later when there is more to load.
  update public.homes h
     set delivery_started_at = null,
         delivery_arrives_at = case
           when h.delivery_started_at is null
             and h.delivery_arrives_at is not null
             and jsonb_array_length(v_buys) = 0
           then h.delivery_arrives_at
           else now() + v_travel_time
         end
   where h.user_id = p_user
     and exists (
       select 1 from public.home_items i
        where i.user_id = p_user and i.installed_at is null and i.x is not null
     );

  return public.home_layout(p_user) || jsonb_build_object('coinsAfter', v_coins_after);
end;
$$;
