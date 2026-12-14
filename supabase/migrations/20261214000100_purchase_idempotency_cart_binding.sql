-- Review follow-up (TASK-040): bind an idempotency key to the cart it was first used for.
-- Replaying a key with a different cart now raises idempotency_key_reused instead of
-- returning the first receipt. Existing rows keep request_items null and replay unchanged.

alter table public.purchases add column request_items text[];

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
