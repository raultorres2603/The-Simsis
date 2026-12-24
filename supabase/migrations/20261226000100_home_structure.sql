-- TASK-077: the inner walls, floors, paint and ceilings of each home, and paying for the works.
--
-- A home keeps its structure in six strings of fixed length, one character per cell or per edge
-- between two cells; packages/game-config/src/homeStructure.ts says in which order. The room checks
-- that the result can be walked and home_commit charges for what changes. Prices, the starter flat
-- and the area of a cell must match packages/game-config (homeFinishes.test.ts and
-- homeStructure.test.ts fail on drift).

-- Prices, like furniture_items: no grant and no policy.
create table public.home_works (
  -- 'work' for what is done to the walls, or the surface a finish covers.
  surface text not null,
  -- The work, or the character of the finish in its layer.
  code text not null,
  -- Euro cents: per edge of 25 cm or per door, and per square metre for a finish.
  price_coins integer not null,
  primary key (surface, code),
  constraint home_works_price_positive check (price_coins > 0)
);

alter table public.home_works enable row level security;
revoke all privileges on table public.home_works from anon, authenticated;

insert into public.home_works (surface, code, price_coins) values
  ('work', 'build', 2750),
  ('work', 'demolish', 1125),
  ('work', 'door', 24000),
  ('wall', 'a', 600),
  ('wall', 'b', 600),
  ('wall', 'c', 600),
  ('wall', 'd', 600),
  ('wall', 'e', 600),
  ('wall', 'f', 600),
  ('wall', 'g', 600),
  ('wall', 'h', 600),
  ('wall', 'i', 600),
  ('wall', 'j', 600),
  ('wall', 'k', 700),
  ('wall', 'l', 700),
  ('wall', 'm', 700),
  ('wall', 'n', 700),
  ('wall', 'o', 700),
  ('wall', 'p', 700),
  ('wall', 'q', 700),
  ('wall', 'r', 700),
  ('wall', 's', 700),
  ('wall', 't', 700),
  ('wall', 'A', 800),
  ('wall', 'B', 800),
  ('wall', 'C', 800),
  ('wall', 'D', 800),
  ('wall', 'E', 800),
  ('wall', 'F', 800),
  ('wall', 'G', 800),
  ('wall', 'H', 800),
  ('wall', 'I', 800),
  ('wall', 'J', 800),
  ('wall', 'K', 2800),
  ('wall', 'L', 2800),
  ('wall', 'M', 2800),
  ('wall', 'N', 2800),
  ('wall', 'O', 2800),
  ('wall', 'P', 2800),
  ('wall', 'Q', 2800),
  ('wall', 'R', 2800),
  ('wall', 'S', 2800),
  ('wall', 'T', 2800),
  ('wall', 'u', 4200),
  ('wall', 'v', 4200),
  ('wall', 'w', 4200),
  ('wall', 'x', 1800),
  ('wall', 'y', 1800),
  ('wall', 'z', 1800),
  ('wall', 'U', 1800),
  ('wall', 'V', 6500),
  ('wall', 'W', 6500),
  ('wall', 'X', 6500),
  ('wall', 'Y', 3200),
  ('wall', 'Z', 3200),
  ('wall', '+', 3200),
  ('wall', '-', 3200),
  ('wall', '*', 4800),
  ('wall', '=', 4800),
  ('wall', '~', 4800),
  ('floor', 'a', 3800),
  ('floor', 'b', 4600),
  ('floor', 'c', 6200),
  ('floor', 'd', 2900),
  ('floor', 'e', 2900),
  ('floor', 'f', 2900),
  ('floor', 'g', 2900),
  ('floor', 'h', 5500),
  ('floor', 'i', 4800),
  ('floor', 'j', 4800),
  ('floor', 'k', 4800),
  ('floor', 'l', 9500),
  ('floor', 'm', 9500),
  ('floor', 'n', 9500),
  ('floor', 'o', 2200),
  ('floor', 'p', 2200),
  ('floor', 'q', 2200),
  ('ceiling', 'a', 600),
  ('ceiling', 'b', 600),
  ('ceiling', 'c', 600),
  ('ceiling', 'd', 2400),
  ('ceiling', 'e', 7500),
  ('ceiling', 'f', 7500),
  ('ceiling', 'g', 9000),
  ('ceiling', 'h', 9000);

-- The flat as the landlord leaves it.
create or replace function public.starter_structure()
returns jsonb
language sql
immutable
set search_path = ''
as $$
  select jsonb_build_object(
    'wallsX', '................................................................................................................................................................................................................................................................................................................................wwwwwwwwwwwwww..........................................................................................................................................................................................................................................................................................................................................................................................................................................................................................................................................................................................................................................................................................',
    'wallsZ', '................................................................................................................................................................................................................wwwwwDddd..................................................................................................................................Ddddwwwwwwwwwwwww..........................................................................................................................................................................................................................................................................................................................................................................................................................................................................................................................................................................................................................................................................',
    'floor', 'lllllllllaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaalllllllllaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaalllllllllaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaalllllllllaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaalllllllllaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaalllllllllaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaalllllllllaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaalllllllllaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaalllllllllaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa',
    'ceiling', 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa',
    'facesX', 'YYYYYYYYYbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb........................................................................................................................................................................................................................................................................................YYYYYYYYYbbbbb..........................bbbbbbbbbbbbbb..................................................................................................................................................................................................................................................................................................................................................................................................................................................................................................................................................................................................................................................bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb',
    'facesZ', 'Y.......Yb.............................bY.......Yb.............................bY.......Yb.............................bY.......Yb.............................bY.......Yb.............................bY.......Yb.............................bY.......Yb.............................bY.......Yb.............................bY.......Yb.............................bb............bb........................bb............bb........................bb............bb........................bb............bb........................bb............bb........................bb............bb........................bb............bb........................bb............bb........................bb............bb........................bb............bb........................bb............bb........................bb............bb........................bb............bb........................bb............bb........................bb............bb........................bb............bb........................bb............bb........................b'
  );
$$;

revoke all on function public.starter_structure() from public, anon, authenticated;

-- Six layers of the right length. What is in them is checked by the room and by home_works_cost.
create or replace function public.is_home_structure(p_structure jsonb)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select jsonb_typeof(p_structure) = 'object'
    and (select count(*) from jsonb_object_keys(p_structure)) = 6
    and coalesce(length(p_structure ->> 'wallsX') = 1000, false)
    and coalesce(length(p_structure ->> 'wallsZ') = 1014, false)
    and coalesce(length(p_structure ->> 'floor') = 1040, false)
    and coalesce(length(p_structure ->> 'ceiling') = 1040, false)
    and coalesce(length(p_structure ->> 'facesX') = 1040, false)
    and coalesce(length(p_structure ->> 'facesZ') = 1040, false);
$$;

revoke all on function public.is_home_structure(jsonb) from public, anon, authenticated;

-- The default gives the landlord's walls to every home there already is.
alter table public.homes
  add column structure jsonb not null default public.starter_structure(),
  add constraint homes_structure_whole check (public.is_home_structure(structure));

alter table public.home_orders
  add column works_coins integer not null default 0,
  add constraint home_orders_works_non_negative check (works_coins >= 0);

-- 'a12b3' as twelve 'a' and three 'b'.
create or replace function public.decode_home_layer(p_encoded text)
returns text
language sql
immutable
set search_path = ''
as $$
  select string_agg(
    repeat(run.part[1], least(coalesce(nullif(run.part[2], ''), '1')::integer, 1041)), ''
    order by run.position
  )
    from regexp_matches(p_encoded, '([^0-9])([0-9]{0,4})', 'g') with ordinality as run (part, position);
$$;

revoke all on function public.decode_home_layer(text) from public, anon, authenticated;

-- What it costs to go from one structure to another. Works are never paid back.
-- Error codes (SQLSTATE P0001): unknown_finish
create or replace function public.home_works_cost(p_old jsonb, p_new jsonb)
returns bigint
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_total bigint;
  v_unpriced bigint;
begin
  with changed as (
    select l.surface, c.was, c.now
      from (values
        ('work', 'wallsX'), ('work', 'wallsZ'), ('wall', 'facesX'), ('wall', 'facesZ'),
        ('floor', 'floor'), ('ceiling', 'ceiling')
      ) as l (surface, layer)
      cross join lateral unnest(
        string_to_array(p_old ->> l.layer, null),
        string_to_array(p_new ->> l.layer, null)
      ) as c (was, now)
     where c.was is distinct from c.now
  ), needed as (
    -- Edges: pulled down, or built, closing a door included.
    select 'work' as surface,
           case when c.now = '.' then 'demolish' else 'build' end as code,
           count(*) as units
      from changed c
     where c.surface = 'work' and (c.now in ('.', 'w') or c.was = '.')
     group by 2
    union all
    select 'work', 'door', count(*)
      from changed c
     where c.surface = 'work' and c.now = 'D'
    having count(*) > 0
    union all
    -- Finishes, without the white paint a new wall comes with.
    select c.surface, c.now, count(*)
      from changed c
     where c.surface <> 'work'
       and c.now <> '.'
       and not (c.surface = 'wall' and c.was = '.' and c.now = 'a')
     group by c.surface, c.now
  )
  select coalesce(sum(case
           when n.surface = 'work' then p.price_coins::bigint * n.units
           -- Twice the thousandths of a square metre of a cell, rounded to the nearest cent.
           else (p.price_coins::bigint * n.units
                 * case n.surface when 'wall' then 1350 else 125 end + 1000) / 2000
         end), 0),
         count(*) filter (where p.price_coins is null)
    into v_total, v_unpriced
    from needed n
    left join public.home_works p on p.surface = n.surface and p.code = n.code;
  if v_unpriced > 0 then
    raise exception 'unknown_finish';
  end if;
  return v_total;
end;
$$;

revoke all on function public.home_works_cost(jsonb, jsonb) from public, anon, authenticated;

-- home_layout (service_role only): the pieces and the walls of one home, as the room reads them.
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

revoke all on function public.home_layout(uuid) from public, anon, authenticated;
grant execute on function public.home_layout(uuid) to service_role;

-- home_commit (service_role only): one save of the home editor, all or nothing. The room has
-- already checked the layout; this function decides who owns what and who pays what.
-- p_changes: {"moves": [{"id", "at"}], "sells": [id], "buys": [{"sku", "at"}]}, where "at" is
-- {"x", "z", "rotation"} or null for a stored piece. "structure", if there, has the layers that
-- change, whole and run-length encoded.
-- It is the only function besides work_settle that credits coins: 95 % of the price paid for a
-- piece. Works give nothing back.
-- Error codes (SQLSTATE P0001): no_home, idempotency_key_reused, stale_layout, unknown_item,
-- not_sellable, unknown_sku, too_many_items, invalid_structure, unknown_finish, price_changed,
-- insufficient_funds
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
    insert into public.home_items (user_id, sku, x, z, rotation, paid_coins)
    select p_user, f.sku,
           (b.at ->> 'x')::smallint, (b.at ->> 'z')::smallint, (b.at ->> 'rotation')::smallint,
           f.price_coins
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

  return public.home_layout(p_user) || jsonb_build_object('coinsAfter', v_coins_after);
end;
$$;

revoke all on function public.home_commit(uuid, uuid, integer, bigint, jsonb)
  from public, anon, authenticated;
grant execute on function public.home_commit(uuid, uuid, integer, bigint, jsonb) to service_role;
