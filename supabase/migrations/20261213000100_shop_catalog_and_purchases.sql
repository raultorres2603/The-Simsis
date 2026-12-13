-- TASK-040 slice 40A: shop catalog, ownership, purchases and equipment.
--
-- Everything here is server-owned. The browser reads (catalog, its own
-- ownership, receipts and equipment) and changes state only through the two
-- SECURITY DEFINER functions at the bottom: purchase_items and set_equipment.
-- There is no INSERT, UPDATE or DELETE grant or policy on any table, so a
-- direct PATCH/POST/DELETE is refused before RLS runs.
--
-- purchase_items is now the only path that debits public.wallets.
--
-- shop_items is reference data, not user data. Its read policy
-- (shop_items_select_active) is the only policy that is not an ownership
-- check. The catalog prices in the seed below must match SHOP_ITEMS in
-- packages/game-config/src/shop.ts (shop.test.ts fails on drift).

-- ---------------------------------------------------------------------------
-- Catalog
-- ---------------------------------------------------------------------------

create table public.shop_items (
  id text primary key,
  shop_id text not null,
  slot text not null,
  price_coins integer not null,
  active boolean not null default true,
  constraint shop_items_shop_id_check
    check (shop_id in ('kinetik', 'strideLab', 'atelierNorte', 'olaStreet', 'barber')),
  constraint shop_items_slot_check
    check (slot in ('top', 'bottom', 'shoes', 'head', 'face', 'bag', 'hairColor', 'hairStyle')),
  constraint shop_items_price_positive check (price_coins > 0),
  -- Item ids are <slot>.<shop>.<name>; the slot prefix cannot drift from the column.
  constraint shop_items_id_matches_slot check (split_part(id, '.', 1) = slot)
);

-- Seed: 30 items, 150-900 coins, invented brands only.
insert into public.shop_items (id, shop_id, slot, price_coins) values
  ('top.kinetik.track-tee', 'kinetik', 'top', 350),
  ('top.kinetik.zip-hoodie', 'kinetik', 'top', 600),
  ('bottom.kinetik.sprint-shorts', 'kinetik', 'bottom', 300),
  ('shoes.kinetik.pulse-runners', 'kinetik', 'shoes', 700),
  ('head.kinetik.sport-cap', 'kinetik', 'head', 200),
  ('bag.kinetik.gym-sack', 'kinetik', 'bag', 250),
  ('shoes.stridelab.canvas-lows', 'strideLab', 'shoes', 400),
  ('shoes.stridelab.trail-boots', 'strideLab', 'shoes', 800),
  ('shoes.stridelab.neon-kicks', 'strideLab', 'shoes', 550),
  ('bag.stridelab.crossbody', 'strideLab', 'bag', 450),
  ('face.stridelab.round-specs', 'strideLab', 'face', 300),
  ('head.stridelab.knit-beanie', 'strideLab', 'head', 180),
  ('top.ateliernorte.linen-shirt', 'atelierNorte', 'top', 550),
  ('top.ateliernorte.wool-sweater', 'atelierNorte', 'top', 750),
  ('bottom.ateliernorte.tailored-trousers', 'atelierNorte', 'bottom', 650),
  ('bottom.ateliernorte.pleated-skirt', 'atelierNorte', 'bottom', 600),
  ('head.ateliernorte.felt-hat', 'atelierNorte', 'head', 500),
  ('bag.ateliernorte.leather-satchel', 'atelierNorte', 'bag', 900),
  ('top.olastreet.graffiti-tee', 'olaStreet', 'top', 280),
  ('top.olastreet.varsity-jacket', 'olaStreet', 'top', 850),
  ('bottom.olastreet.cargo-pants', 'olaStreet', 'bottom', 480),
  ('face.olastreet.mirror-shades', 'olaStreet', 'face', 350),
  ('head.olastreet.bucket-hat', 'olaStreet', 'head', 220),
  ('bag.olastreet.mini-backpack', 'olaStreet', 'bag', 380),
  ('hairColor.barber.copper', 'barber', 'hairColor', 150),
  ('hairColor.barber.platinum', 'barber', 'hairColor', 200),
  ('hairColor.barber.teal', 'barber', 'hairColor', 250),
  ('hairStyle.barber.crop', 'barber', 'hairStyle', 300),
  ('hairStyle.barber.quiff', 'barber', 'hairStyle', 450),
  ('hairStyle.barber.bun', 'barber', 'hairStyle', 500);

-- ---------------------------------------------------------------------------
-- Receipts, ownership and equipment
-- ---------------------------------------------------------------------------

create table public.purchases (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  idempotency_key uuid not null,
  total_coins bigint not null,
  created_at timestamptz not null default now(),
  constraint purchases_total_non_negative check (total_coins >= 0),
  constraint purchases_user_key_unique unique (user_id, idempotency_key)
);

create table public.purchase_lines (
  purchase_id uuid not null references public.purchases (id) on delete cascade,
  item_id text not null references public.shop_items (id),
  -- Price at purchase time; later catalog price changes never rewrite history.
  price_coins integer not null,
  primary key (purchase_id, item_id),
  constraint purchase_lines_price_positive check (price_coins > 0)
);

create index purchase_lines_item_id_idx on public.purchase_lines (item_id);

create table public.owned_items (
  user_id uuid not null references public.profiles (id) on delete cascade,
  item_id text not null references public.shop_items (id),
  purchase_id uuid not null references public.purchases (id),
  acquired_at timestamptz not null default now(),
  primary key (user_id, item_id)
);

create index owned_items_purchase_id_idx on public.owned_items (purchase_id);

-- Equipment hangs off the character: deleting a character clears what it wore,
-- while owned_items survive (the account keeps what it bought).
create table public.character_equipment (
  user_id uuid primary key references public.characters (user_id) on delete cascade,
  top text references public.shop_items (id),
  bottom text references public.shop_items (id),
  shoes text references public.shop_items (id),
  head text references public.shop_items (id),
  face text references public.shop_items (id),
  bag text references public.shop_items (id),
  hair_color text references public.shop_items (id),
  hair_style text references public.shop_items (id),
  updated_at timestamptz not null default now()
);

create trigger character_equipment_set_updated_at
before update on public.character_equipment
for each row
execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- RLS and grants: SELECT only, no write grant anywhere.
-- ---------------------------------------------------------------------------

alter table public.shop_items enable row level security;
alter table public.owned_items enable row level security;
alter table public.purchases enable row level security;
alter table public.purchase_lines enable row level security;
alter table public.character_equipment enable row level security;

-- Supabase grants new public tables to anon/authenticated with the full
-- default privilege set. Strip it back to the read-only contract first.
revoke all privileges on table public.shop_items from anon;
revoke all privileges on table public.shop_items from authenticated;
revoke all privileges on table public.owned_items from anon;
revoke all privileges on table public.owned_items from authenticated;
revoke all privileges on table public.purchases from anon;
revoke all privileges on table public.purchases from authenticated;
revoke all privileges on table public.purchase_lines from anon;
revoke all privileges on table public.purchase_lines from authenticated;
revoke all privileges on table public.character_equipment from anon;
revoke all privileges on table public.character_equipment from authenticated;

grant select on table public.shop_items to authenticated;
grant select on table public.owned_items to authenticated;
grant select on table public.purchases to authenticated;
grant select on table public.purchase_lines to authenticated;
grant select on table public.character_equipment to authenticated;

-- Reference data: any signed-in account may read the active catalog.
create policy shop_items_select_active on public.shop_items
for select
to authenticated
using (active);

create policy owned_items_select_own on public.owned_items
for select
to authenticated
using (auth.uid() = user_id);

create policy purchases_select_own on public.purchases
for select
to authenticated
using (auth.uid() = user_id);

create policy purchase_lines_select_own on public.purchase_lines
for select
to authenticated
using (
  exists (
    select 1
      from public.purchases p
     where p.id = purchase_lines.purchase_id
       and p.user_id = auth.uid()
  )
);

create policy character_equipment_select_own on public.character_equipment
for select
to authenticated
using (auth.uid() = user_id);

-- ---------------------------------------------------------------------------
-- Internal helpers (no browser EXECUTE)
-- ---------------------------------------------------------------------------

-- The equipment of one account as a slot -> item id (or null) object.
create or replace function public.shop_equipment_json(p_user_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'top', e.top,
    'bottom', e.bottom,
    'shoes', e.shoes,
    'head', e.head,
    'face', e.face,
    'bag', e.bag,
    'hairColor', e.hair_color,
    'hairStyle', e.hair_style
  )
  from (select 1) as one
  left join public.character_equipment e on e.user_id = p_user_id;
$$;

revoke all on function public.shop_equipment_json(uuid) from public, anon, authenticated;

-- The stored receipt of one purchase. coins_after is the current balance.
create or replace function public.shop_purchase_receipt(p_purchase_id uuid, p_replayed boolean)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'purchase_id', p.id,
    'total_coins', p.total_coins,
    'coins_after', (select w.coins from public.wallets w where w.user_id = p.user_id),
    'items', coalesce(
      (
        select jsonb_agg(
                 jsonb_build_object('item_id', l.item_id, 'price_coins', l.price_coins)
                 order by l.item_id
               )
          from public.purchase_lines l
         where l.purchase_id = p.id
      ),
      '[]'::jsonb
    ),
    'equipment', public.shop_equipment_json(p.user_id),
    'replayed', p_replayed
  )
  from public.purchases p
  where p.id = p_purchase_id;
$$;

revoke all on function public.shop_purchase_receipt(uuid, boolean) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- purchase_items: the only path that debits a wallet
-- ---------------------------------------------------------------------------

-- Error codes are raised as the exception message (SQLSTATE P0001) and roll the
-- whole call back, including the receipt row inserted in step 1:
--   not_authenticated, missing_idempotency_key, empty_cart, cart_too_large,
--   unknown_item, inactive_item, duplicate_slot, already_owned, price_changed,
--   insufficient_funds, no_character
create or replace function public.purchase_items(
  p_item_ids text[],
  p_expected_total bigint,
  p_idempotency_key uuid,
  p_equip boolean default false
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_purchase_id uuid;
  v_count integer;
  v_total bigint;
  v_coins_after bigint;
begin
  if v_uid is null then
    raise exception 'not_authenticated';
  end if;

  if p_idempotency_key is null then
    raise exception 'missing_idempotency_key';
  end if;

  v_count := coalesce(cardinality(p_item_ids), 0);
  if v_count = 0 then
    raise exception 'empty_cart';
  end if;
  if v_count > 10 then
    raise exception 'cart_too_large';
  end if;

  -- 1. Claim the idempotency key. A conflict means this purchase already ran
  --    (or is running in a concurrent call that holds the unique key): replay
  --    the stored receipt with no debit.
  insert into public.purchases (user_id, idempotency_key, total_coins)
  values (v_uid, p_idempotency_key, 0)
  on conflict (user_id, idempotency_key) do nothing
  returning id into v_purchase_id;

  if v_purchase_id is null then
    select p.id
      into v_purchase_id
      from public.purchases p
     where p.user_id = v_uid
       and p.idempotency_key = p_idempotency_key;

    return public.shop_purchase_receipt(v_purchase_id, true);
  end if;

  -- 2. Validate the cart.
  if exists (select 1 from unnest(p_item_ids) as x(id) where x.id is null) then
    raise exception 'unknown_item';
  end if;

  if (select count(*) from public.shop_items s where s.id = any (p_item_ids))
     <> (select count(distinct x.id) from unnest(p_item_ids) as x(id)) then
    raise exception 'unknown_item';
  end if;

  if exists (
    select 1 from public.shop_items s where s.id = any (p_item_ids) and not s.active
  ) then
    raise exception 'inactive_item';
  end if;

  -- One item per slot; a repeated id is a repeated slot too.
  if (select count(distinct s.slot) from public.shop_items s where s.id = any (p_item_ids))
     <> v_count then
    raise exception 'duplicate_slot';
  end if;

  if exists (
    select 1
      from public.owned_items o
     where o.user_id = v_uid
       and o.item_id = any (p_item_ids)
  ) then
    raise exception 'already_owned';
  end if;

  if p_equip and not exists (select 1 from public.characters c where c.user_id = v_uid) then
    raise exception 'no_character';
  end if;

  -- 3. The database price is the only price. The client total is a guard.
  select sum(s.price_coins)::bigint
    into v_total
    from public.shop_items s
   where s.id = any (p_item_ids);

  if p_expected_total is distinct from v_total then
    raise exception 'price_changed';
  end if;

  -- 4. Conditional debit. The row lock serializes concurrent debits and the
  --    predicate means the balance can never go negative. A missing wallet row
  --    updates nothing and also reports insufficient_funds.
  update public.wallets
     set coins = coins - v_total
   where user_id = v_uid
     and coins >= v_total
  returning coins into v_coins_after;

  if not found then
    raise exception 'insufficient_funds';
  end if;

  -- 5. Receipt lines, ownership and optional equip.
  update public.purchases
     set total_coins = v_total
   where id = v_purchase_id;

  insert into public.purchase_lines (purchase_id, item_id, price_coins)
  select v_purchase_id, s.id, s.price_coins
    from public.shop_items s
   where s.id = any (p_item_ids);

  begin
    insert into public.owned_items (user_id, item_id, purchase_id)
    select v_uid, s.id, v_purchase_id
      from public.shop_items s
     where s.id = any (p_item_ids);
  exception when unique_violation then
    -- A concurrent purchase of the same item with another key won the race.
    raise exception 'already_owned';
  end;

  if p_equip then
    insert into public.character_equipment as e (
      user_id, top, bottom, shoes, head, face, bag, hair_color, hair_style
    )
    select
      v_uid,
      max(s.id) filter (where s.slot = 'top'),
      max(s.id) filter (where s.slot = 'bottom'),
      max(s.id) filter (where s.slot = 'shoes'),
      max(s.id) filter (where s.slot = 'head'),
      max(s.id) filter (where s.slot = 'face'),
      max(s.id) filter (where s.slot = 'bag'),
      max(s.id) filter (where s.slot = 'hairColor'),
      max(s.id) filter (where s.slot = 'hairStyle')
      from public.shop_items s
     where s.id = any (p_item_ids)
    on conflict (user_id) do update
      set top = coalesce(excluded.top, e.top),
          bottom = coalesce(excluded.bottom, e.bottom),
          shoes = coalesce(excluded.shoes, e.shoes),
          head = coalesce(excluded.head, e.head),
          face = coalesce(excluded.face, e.face),
          bag = coalesce(excluded.bag, e.bag),
          hair_color = coalesce(excluded.hair_color, e.hair_color),
          hair_style = coalesce(excluded.hair_style, e.hair_style);
  end if;

  return public.shop_purchase_receipt(v_purchase_id, false);
end;
$$;

revoke all on function public.purchase_items(text[], bigint, uuid, boolean)
  from public, anon, authenticated;
grant execute on function public.purchase_items(text[], bigint, uuid, boolean)
  to authenticated;

-- ---------------------------------------------------------------------------
-- set_equipment: change what the character wears, owned items only
-- ---------------------------------------------------------------------------

-- p_slots is a JSON object of slot -> owned item id of that slot, or null to
-- unequip. Slots that are absent keep their value. Error codes: not_authenticated,
-- invalid_payload, unknown_slot, not_owned, wrong_slot, no_character.
create or replace function public.set_equipment(p_slots jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_key text;
  v_value jsonb;
  v_item_slot text;
begin
  if v_uid is null then
    raise exception 'not_authenticated';
  end if;

  if p_slots is null or jsonb_typeof(p_slots) <> 'object' then
    raise exception 'invalid_payload';
  end if;

  for v_key, v_value in select e.key, e.value from jsonb_each(p_slots) as e loop
    if not (v_key = any (array['top', 'bottom', 'shoes', 'head', 'face', 'bag', 'hairColor', 'hairStyle'])) then
      raise exception 'unknown_slot';
    end if;

    if jsonb_typeof(v_value) = 'null' then
      continue;
    end if;

    if jsonb_typeof(v_value) <> 'string' then
      raise exception 'invalid_payload';
    end if;

    select s.slot
      into v_item_slot
      from public.owned_items o
      join public.shop_items s on s.id = o.item_id
     where o.user_id = v_uid
       and o.item_id = (p_slots ->> v_key);

    if v_item_slot is null then
      raise exception 'not_owned';
    end if;
    if v_item_slot <> v_key then
      raise exception 'wrong_slot';
    end if;
  end loop;

  if not exists (select 1 from public.characters c where c.user_id = v_uid) then
    raise exception 'no_character';
  end if;

  insert into public.character_equipment (user_id)
  values (v_uid)
  on conflict (user_id) do nothing;

  update public.character_equipment e
     set top = case when p_slots ? 'top' then p_slots ->> 'top' else e.top end,
         bottom = case when p_slots ? 'bottom' then p_slots ->> 'bottom' else e.bottom end,
         shoes = case when p_slots ? 'shoes' then p_slots ->> 'shoes' else e.shoes end,
         head = case when p_slots ? 'head' then p_slots ->> 'head' else e.head end,
         face = case when p_slots ? 'face' then p_slots ->> 'face' else e.face end,
         bag = case when p_slots ? 'bag' then p_slots ->> 'bag' else e.bag end,
         hair_color = case when p_slots ? 'hairColor' then p_slots ->> 'hairColor' else e.hair_color end,
         hair_style = case when p_slots ? 'hairStyle' then p_slots ->> 'hairStyle' else e.hair_style end
   where e.user_id = v_uid;

  return public.shop_equipment_json(v_uid);
end;
$$;

revoke all on function public.set_equipment(jsonb) from public, anon, authenticated;
grant execute on function public.set_equipment(jsonb) to authenticated;
