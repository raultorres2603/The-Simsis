-- TASK-062: wardrobe slots for MakeHuman jewellery, gloves and watches.
--
-- Adds neck, ears and hands to the catalog and to what a character wears. Additive: every
-- existing row, receipt and signature keeps working, and a browser built before this
-- migration ignores the three new keys. Apply it before the game server and the web app
-- that use the new slots; see docs/technical/persistence.md.
--
-- purchase_items and set_equipment are the bodies of 20261214000100 and 20261213000100 with
-- the three slots added and nothing else changed. No policy or table grant changes.

alter table public.shop_items drop constraint shop_items_slot_check;
alter table public.shop_items add constraint shop_items_slot_check
  check (slot in ('top', 'bottom', 'shoes', 'head', 'face', 'bag', 'neck', 'ears', 'hands', 'hairColor', 'hairStyle'));

alter table public.character_equipment
  add column neck text references public.shop_items (id),
  add column ears text references public.shop_items (id),
  add column hands text references public.shop_items (id);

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
    'neck', e.neck,
    'ears', e.ears,
    'hands', e.hands,
    'hairColor', e.hair_color,
    'hairStyle', e.hair_style
  )
  from (select 1) as one
  left join public.character_equipment e on e.user_id = p_user_id;
$$;

revoke all on function public.shop_equipment_json(uuid) from public, anon, authenticated;
grant execute on function public.shop_equipment_json(uuid) to service_role;

-- Error codes: the original set plus idempotency_key_reused.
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
  v_stored_items text[];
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
  insert into public.purchases (user_id, idempotency_key, total_coins, request_items)
  values (
    v_uid,
    p_idempotency_key,
    0,
    array(select x.id from unnest(p_item_ids) as x(id) order by x.id)
  )
  on conflict (user_id, idempotency_key) do nothing
  returning id into v_purchase_id;

  if v_purchase_id is null then
    select p.id, p.request_items
      into v_purchase_id, v_stored_items
      from public.purchases p
     where p.user_id = v_uid
       and p.idempotency_key = p_idempotency_key;

    -- A key names one cart. Reusing it for a different cart is a client bug and
    -- must not return a receipt for items the caller did not ask for. Rows
    -- written before request_items existed carry null and replay as before.
    if v_stored_items is not null
       and v_stored_items is distinct from
           array(select x.id from unnest(p_item_ids) as x(id) order by x.id) then
      raise exception 'idempotency_key_reused';
    end if;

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
      user_id, top, bottom, shoes, head, face, bag, neck, ears, hands, hair_color, hair_style
    )
    select
      v_uid,
      max(s.id) filter (where s.slot = 'top'),
      max(s.id) filter (where s.slot = 'bottom'),
      max(s.id) filter (where s.slot = 'shoes'),
      max(s.id) filter (where s.slot = 'head'),
      max(s.id) filter (where s.slot = 'face'),
      max(s.id) filter (where s.slot = 'bag'),
      max(s.id) filter (where s.slot = 'neck'),
      max(s.id) filter (where s.slot = 'ears'),
      max(s.id) filter (where s.slot = 'hands'),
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
          neck = coalesce(excluded.neck, e.neck),
          ears = coalesce(excluded.ears, e.ears),
          hands = coalesce(excluded.hands, e.hands),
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
    if not (v_key = any (array['top', 'bottom', 'shoes', 'head', 'face', 'bag', 'neck', 'ears', 'hands', 'hairColor', 'hairStyle'])) then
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
         neck = case when p_slots ? 'neck' then p_slots ->> 'neck' else e.neck end,
         ears = case when p_slots ? 'ears' then p_slots ->> 'ears' else e.ears end,
         hands = case when p_slots ? 'hands' then p_slots ->> 'hands' else e.hands end,
         hair_color = case when p_slots ? 'hairColor' then p_slots ->> 'hairColor' else e.hair_color end,
         hair_style = case when p_slots ? 'hairStyle' then p_slots ->> 'hairStyle' else e.hair_style end
   where e.user_id = v_uid;

  return public.shop_equipment_json(v_uid);
end;
$$;

revoke all on function public.set_equipment(jsonb) from public, anon, authenticated;
grant execute on function public.set_equipment(jsonb) to authenticated;
