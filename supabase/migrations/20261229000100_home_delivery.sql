-- TASK-082: what is bought is brought by workers.
--
-- A piece is on order while installed_at is null and being unpacked while it is in the future, so
-- nothing has to run when the work ends. The room works out how long each piece takes, with the shared
-- plan of packages/game-config/src/homeDelivery.ts, and this file keeps the clock.

-- Everything there is already counts as installed, and so does what the landlord leaves.
alter table public.home_items add column installed_at timestamptz default now();

alter table public.homes
  -- When the workers of the last order are at the door.
  add column delivery_arrives_at timestamptz,
  -- When the player opened to them; null until then.
  add column delivery_started_at timestamptz;

-- home_delivery: the visit of the workers to one home, in milliseconds from now, or null when there is
-- none or the last one is over. It runs with the rights of who calls it: RLS leaves each player their
-- own home, and the room reads it through home_layout.
create or replace function public.home_delivery(p_user uuid)
returns jsonb
language sql
stable
security invoker
set search_path = ''
as $$
  select jsonb_build_object(
    'arrivesInMs', greatest(0, ceil(extract(epoch from h.delivery_arrives_at - now()) * 1000))::bigint,
    'elapsedMs', floor(extract(epoch from now() - h.delivery_started_at) * 1000)::bigint,
    'items', jsonb_agg(
      jsonb_build_object(
        'id', i.id,
        'readyInMs', ceil(extract(epoch from i.installed_at - now()) * 1000)::bigint
      ) order by i.id
    )
  )
    from public.homes h
    join public.home_items i on i.user_id = h.user_id
   where h.user_id = p_user
     and i.x is not null
     and (i.installed_at is null or i.installed_at > h.delivery_started_at)
   group by h.user_id
  -- A minute more, for the last worker to leave.
  having bool_or(i.installed_at is null) or max(i.installed_at) > now() - interval '1 minute';
$$;

revoke all on function public.home_delivery(uuid) from public, anon;
grant execute on function public.home_delivery(uuid) to authenticated, service_role;

-- home_layout (service_role only): the pieces, the walls and the delivery of one home.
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
    ), '[]'::jsonb)
  )
    from public.homes h
   where h.user_id = p_user;
$$;

-- home_delivery_start (service_role only): the player opened the door. p_ready is
-- [{"id", "seconds"}], how long after now each piece is installed, and must name exactly what is on
-- order. Opening twice changes nothing.
-- Error codes (SQLSTATE P0001): no_delivery, workers_on_the_way, wrong_items
create or replace function public.home_delivery_start(p_user uuid, p_ready jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_home public.homes;
  v_count integer;
begin
  select * into v_home from public.homes h where h.user_id = p_user for update;
  if not found then
    raise exception 'no_delivery';
  end if;
  if v_home.delivery_started_at is not null then
    return public.home_layout(p_user);
  end if;
  if not exists (
    select 1 from public.home_items i
     where i.user_id = p_user and i.installed_at is null and i.x is not null
  ) then
    raise exception 'no_delivery';
  end if;
  -- A second of grace: the browser counts the time on its own.
  if v_home.delivery_arrives_at > now() + interval '1 second' then
    raise exception 'workers_on_the_way';
  end if;

  update public.home_items i
     set installed_at = now() + make_interval(secs => r.seconds)
    from jsonb_to_recordset(p_ready) as r (id uuid, seconds double precision)
   where i.id = r.id
     and i.user_id = p_user
     and i.installed_at is null
     and i.x is not null
     and r.seconds between 1 and 3600;
  get diagnostics v_count = row_count;
  if v_count <> jsonb_array_length(p_ready) or exists (
    select 1 from public.home_items i
     where i.user_id = p_user and i.installed_at is null and i.x is not null
  ) then
    raise exception 'wrong_items';
  end if;

  update public.homes set delivery_started_at = now() where user_id = p_user;
  return public.home_layout(p_user);
end;
$$;

revoke all on function public.home_delivery_start(uuid, jsonb) from public, anon, authenticated;
grant execute on function public.home_delivery_start(uuid, jsonb) to service_role;

-- home_commit (service_role only): one save of the home editor, all or nothing. The room has
-- already checked the layout; this function decides who owns what and who pays what.
-- p_changes: {"moves": [{"id", "at"}], "sells": [id], "buys": [{"sku", "at"}]}, where "at" is
-- {"x", "z", "rotation"} or null for a stored piece. "structure", if there, has the layers that
-- change, whole and run-length encoded.
-- What is bought is on order until the workers install it (home_delivery_start).
-- It is the only function besides work_settle that credits coins: 95 % of the price paid for a
-- piece. Works give nothing back.
-- Error codes (SQLSTATE P0001): no_home, idempotency_key_reused, stale_layout, unknown_item,
-- delivery_running, not_sellable, unknown_sku, too_many_items, invalid_structure, unknown_finish,
-- price_changed, insufficient_funds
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

  with added as (
    insert into public.home_items (user_id, sku, x, z, rotation, paid_coins, installed_at)
    select p_user, f.sku,
           (b.at ->> 'x')::smallint, (b.at ->> 'z')::smallint, (b.at ->> 'rotation')::smallint,
           f.price_coins, null
      from jsonb_to_recordset(v_buys) as b (sku text, at jsonb)
      join public.furniture_items f on f.sku = b.sku
    returning paid_coins
  )
  select count(*), coalesce(sum(a.paid_coins), 0) into v_count, v_bought from added a;
  if v_count <> jsonb_array_length(v_buys) then
    raise exception 'unknown_sku';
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

  if p_expected_total is distinct from v_bought + v_works - v_sold then
    raise exception 'price_changed';
  end if;
  update public.wallets
     set coins = coins - (v_bought + v_works - v_sold)
   where user_id = p_user
     and coins >= v_bought + v_works - v_sold
  returning coins into v_coins_after;
  if not found then
    raise exception 'insufficient_funds';
  end if;

  update public.home_orders
     set bought_coins = v_bought, sold_coins = v_sold, works_coins = v_works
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
