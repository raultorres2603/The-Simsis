-- TASK-076: the furniture of each home, and paying for its changes.
--
-- The browser edits a draft. The room checks that the result can be walked (shared TypeScript
-- rules) and calls home_commit, which only service_role may execute: it checks who owns each piece,
-- takes the prices from furniture_items, and moves the money. Prices, the starter furniture, the
-- resale share and the piece limit must match packages/game-config (furniture.test.ts fails on
-- drift).

-- Prices are nobody's secret, but the browser has its own copy: no grant and no policy.
create table public.furniture_items (
  sku text primary key,
  -- Euro cents.
  price_coins integer not null,
  constraint furniture_items_price_positive check (price_coins > 0)
);

alter table public.furniture_items enable row level security;
revoke all privileges on table public.furniture_items from anon, authenticated;

insert into public.furniture_items (sku, price_coins) values
  ('sofa-grey', 44900),
  ('sofa-terracotta', 47900),
  ('armchair-green', 17900),
  ('armchair-sand', 17900),
  ('coffee-table', 8995),
  ('tv-unit', 14900),
  ('bookshelf', 11900),
  ('dining-table', 12900),
  ('dining-table-long', 24900),
  ('dining-chair', 4995),
  ('bed-single', 24900),
  ('bed-double', 44900),
  ('nightstand', 4995),
  ('wardrobe', 29900),
  ('kitchen-base', 15900),
  ('kitchen-sink', 24900),
  ('kitchen-wall-unit', 7900),
  ('fridge-white', 54900),
  ('fridge-steel', 79900),
  ('oven-hob', 59900),
  ('extractor-hood', 18900),
  ('dishwasher', 42900),
  ('washing-machine', 39900),
  ('microwave', 8995),
  ('coffee-machine', 11900),
  ('television', 37900),
  ('shower', 44900),
  ('toilet', 18900),
  ('washbasin', 22900),
  ('rug-large', 12900),
  ('rug-small', 5995),
  ('plant', 3995),
  ('floor-lamp', 6995),
  ('table-lamp', 2495);

-- Goes up with every save, so changes made on an old layout are refused.
alter table public.homes add column layout_revision integer not null default 0;

create table public.home_items (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  sku text not null references public.furniture_items (sku),
  -- Cells of 25 cm and quarter turns; all three are null while the piece is stored.
  x smallint,
  z smallint,
  rotation smallint,
  -- What the player paid; null for what the landlord left, which cannot be sold.
  paid_coins integer,
  constraint home_items_place_whole check (num_nulls(x, z, rotation) in (0, 3)),
  constraint home_items_place_range check (
    x between 0 and 39 and z between 0 and 25 and rotation between 0 and 3
  ),
  constraint home_items_paid_positive check (paid_coins > 0)
);

create index home_items_user_idx on public.home_items (user_id);

alter table public.home_items enable row level security;
revoke all privileges on table public.home_items from anon, authenticated;
grant select on table public.home_items to authenticated;

create policy home_items_select_own on public.home_items
for select
to authenticated
using ((select auth.uid()) = user_id);

-- One row per save: the receipt, and what makes a retry harmless.
create table public.home_orders (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  idempotency_key uuid not null,
  -- Hash of the request the key was first used for.
  request_hash text not null,
  bought_coins integer not null default 0,
  sold_coins integer not null default 0,
  created_at timestamptz not null default now(),
  constraint home_orders_key_unique unique (user_id, idempotency_key),
  constraint home_orders_coins_non_negative check (bought_coins >= 0 and sold_coins >= 0)
);

alter table public.home_orders enable row level security;
revoke all privileges on table public.home_orders from anon, authenticated;
grant select on table public.home_orders to authenticated;

create policy home_orders_select_own on public.home_orders
for select
to authenticated
using ((select auth.uid()) = user_id);

-- What the landlord leaves in a flat.
create or replace function public.furnish_home(p_user uuid)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.home_items (user_id, sku, x, z, rotation)
  select p_user, s.sku, s.x, s.z, s.rotation
    from (values
      ('shower', 0, 0, 0),
      ('toilet', 0, 6, 1),
      ('washbasin', 5, 0, 0),
      ('fridge-white', 9, 0, 0),
      ('kitchen-base', 12, 0, 0),
      ('kitchen-sink', 15, 0, 0),
      ('oven-hob', 18, 0, 0),
      ('kitchen-base', 21, 0, 0),
      ('kitchen-wall-unit', 12, 0, 0),
      ('kitchen-wall-unit', 15, 0, 0),
      ('extractor-hood', 18, 0, 0),
      ('kitchen-wall-unit', 21, 0, 0),
      ('dining-table', 20, 9, 0),
      ('dining-chair', 21, 6, 0),
      ('dining-chair', 21, 14, 2),
      ('bed-single', 0, 13, 0),
      ('nightstand', 0, 11, 1),
      ('table-lamp', 0, 11, 1),
      ('wardrobe', 0, 20, 1),
      ('rug-small', 4, 18, 0),
      ('bookshelf', 26, 0, 0),
      ('tv-unit', 14, 18, 1),
      ('television', 14, 19, 1),
      ('rug-large', 17, 17, 0),
      ('coffee-table', 20, 19, 1),
      ('sofa-grey', 26, 17, 3),
      ('plant', 37, 23, 0),
      ('plant', 37, 13, 0)
    ) as s (sku, x, z, rotation);
$$;

revoke all on function public.furnish_home(uuid) from public, anon, authenticated;

create or replace function public.furnish_new_home()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.furnish_home(new.user_id);
  return new;
end;
$$;

revoke all on function public.furnish_new_home() from public, anon, authenticated;

create trigger homes_furnish
after insert on public.homes
for each row
execute function public.furnish_new_home();

-- Homes from before this migration.
select public.furnish_home(h.user_id) from public.homes h;

-- home_layout (service_role only): the pieces of one home, as the room and the browser read them.
create or replace function public.home_layout(p_user uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'revision', h.layout_revision,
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
-- {"x", "z", "rotation"} or null for a stored piece.
-- It is the only function besides work_settle that credits coins: 95 % of the price paid.
-- Error codes (SQLSTATE P0001): no_home, idempotency_key_reused, stale_layout, unknown_item,
-- not_sellable, unknown_sku, too_many_items, price_changed, insufficient_funds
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
  v_order uuid;
  v_stored text;
  v_count integer;
  v_bought bigint;
  v_sold bigint;
  v_coins_after bigint;
begin
  -- One save at a time per home; a repeated one waits here and then finds its key.
  select h.layout_revision into v_revision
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

  if p_expected_total is distinct from v_bought - v_sold then
    raise exception 'price_changed';
  end if;
  update public.wallets
     set coins = coins - (v_bought - v_sold)
   where user_id = p_user
     and coins >= v_bought - v_sold
  returning coins into v_coins_after;
  if not found then
    raise exception 'insufficient_funds';
  end if;

  update public.home_orders set bought_coins = v_bought, sold_coins = v_sold where id = v_order;
  update public.homes set layout_revision = v_revision + 1 where user_id = p_user;

  return public.home_layout(p_user) || jsonb_build_object('coinsAfter', v_coins_after);
end;
$$;

revoke all on function public.home_commit(uuid, uuid, integer, bigint, jsonb)
  from public, anon, authenticated;
grant execute on function public.home_commit(uuid, uuid, integer, bigint, jsonb) to service_role;
