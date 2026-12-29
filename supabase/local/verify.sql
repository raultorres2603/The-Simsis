-- Local-only verification for the Supabase-native initial migration.
-- Fails the migration container if the expected tables, RLS, policies,
-- updated-at triggers, grants, or auth.uid() are missing.
\echo 'Verifying local schema, RLS, triggers, grants, and auth.uid()...'

do $$
begin
  if to_regclass('public.profiles') is null then
    raise exception 'Missing table public.profiles';
  end if;
  if to_regclass('public.characters') is null then
    raise exception 'Missing table public.characters';
  end if;
  if to_regclass('public.local_schema_migrations') is null then
    raise exception 'Missing local migration ledger public.local_schema_migrations';
  end if;

  if not exists (
    select 1
    from pg_catalog.pg_class c
    join pg_catalog.pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relname = 'profiles' and c.relrowsecurity
  ) then
    raise exception 'Row level security is not enabled on public.profiles';
  end if;

  if not exists (
    select 1
    from pg_catalog.pg_class c
    join pg_catalog.pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relname = 'characters' and c.relrowsecurity
  ) then
    raise exception 'Row level security is not enabled on public.characters';
  end if;

  if to_regprocedure('public.set_updated_at()') is null then
    raise exception 'Missing trigger function public.set_updated_at()';
  end if;

  if not exists (
    select 1
    from pg_catalog.pg_trigger t
    join pg_catalog.pg_class c on c.oid = t.tgrelid
    join pg_catalog.pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public'
      and c.relname = 'profiles'
      and t.tgname = 'profiles_set_updated_at'
      and not t.tgisinternal
      and t.tgfoid = 'public.set_updated_at()'::regprocedure
  ) then
    raise exception 'Missing updated-at trigger on public.profiles';
  end if;

  if not exists (
    select 1
    from pg_catalog.pg_trigger t
    join pg_catalog.pg_class c on c.oid = t.tgrelid
    join pg_catalog.pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public'
      and c.relname = 'characters'
      and t.tgname = 'characters_set_updated_at'
      and not t.tgisinternal
      and t.tgfoid = 'public.set_updated_at()'::regprocedure
  ) then
    raise exception 'Missing updated-at trigger on public.characters';
  end if;

  if not exists (
    select 1
    from pg_catalog.pg_proc p
    join pg_catalog.pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'auth'
      and p.proname = 'uid'
      and p.pronargs = 0
      and pg_catalog.pg_get_function_result(p.oid) = 'uuid'
  ) then
    raise exception 'Missing local auth.uid() function returning uuid';
  end if;

  if not exists (
    select 1 from pg_catalog.pg_policies
    where schemaname = 'public' and tablename = 'profiles'
      and policyname = 'profiles_select_own'
      and cmd = 'SELECT'
      and 'authenticated' = any(roles)
      and qual like '%auth.uid()%'
  ) then
    raise exception 'Missing own-row profiles SELECT policy';
  end if;

  if not exists (
    select 1 from pg_catalog.pg_policies
    where schemaname = 'public' and tablename = 'profiles'
      and policyname = 'profiles_insert_own'
      and cmd = 'INSERT'
      and 'authenticated' = any(roles)
      and with_check like '%auth.uid()%'
  ) then
    raise exception 'Missing own-row profiles INSERT policy';
  end if;

  if not exists (
    select 1 from pg_catalog.pg_policies
    where schemaname = 'public' and tablename = 'profiles'
      and policyname = 'profiles_update_own'
      and cmd = 'UPDATE'
      and 'authenticated' = any(roles)
      and qual like '%auth.uid()%'
      and with_check like '%auth.uid()%'
  ) then
    raise exception 'Missing own-row profiles UPDATE policy';
  end if;

  if not exists (
    select 1 from pg_catalog.pg_policies
    where schemaname = 'public' and tablename = 'characters'
      and policyname = 'characters_select_own'
      and cmd = 'SELECT'
      and 'authenticated' = any(roles)
      and qual like '%auth.uid()%'
  ) then
    raise exception 'Missing own-row characters SELECT policy';
  end if;

  if not exists (
    select 1 from pg_catalog.pg_policies
    where schemaname = 'public' and tablename = 'characters'
      and policyname = 'characters_insert_own'
      and cmd = 'INSERT'
      and 'authenticated' = any(roles)
      and with_check like '%auth.uid()%'
  ) then
    raise exception 'Missing own-row characters INSERT policy';
  end if;

  if not exists (
    select 1 from pg_catalog.pg_policies
    where schemaname = 'public' and tablename = 'characters'
      and policyname = 'characters_update_own'
      and cmd = 'UPDATE'
      and 'authenticated' = any(roles)
      and qual like '%auth.uid()%'
      and with_check like '%auth.uid()%'
  ) then
    raise exception 'Missing own-row characters UPDATE policy';
  end if;

  if not exists (
    select 1 from pg_catalog.pg_policies
    where schemaname = 'public' and tablename = 'characters'
      and policyname = 'characters_delete_own'
      and cmd = 'DELETE'
      and 'authenticated' = any(roles)
      and qual like '%auth.uid()%'
  ) then
    raise exception 'Missing own-row characters DELETE policy';
  end if;

  if exists (
    select 1 from pg_catalog.pg_policies
    where schemaname = 'public'
      and tablename in ('profiles', 'characters')
      and ('anon' = any(roles) or 'public' = any(roles))
  ) then
    raise exception 'Anonymous or public RLS policy found on a user-owned table';
  end if;

  if (select count(*) from pg_catalog.pg_policies
      where schemaname = 'public' and tablename = 'profiles') <> 3 then
    raise exception 'public.profiles must have exactly three own-row policies';
  end if;

  if (select count(*) from pg_catalog.pg_policies
      where schemaname = 'public' and tablename = 'characters') <> 4 then
    raise exception 'public.characters must have exactly four own-row policies';
  end if;

  if exists (
    select 1 from pg_catalog.pg_policies
    where schemaname = 'public' and tablename = 'profiles' and cmd = 'DELETE'
  ) then
    raise exception 'public.profiles must not have a DELETE policy';
  end if;

  if has_table_privilege('anon', 'public.profiles', 'SELECT')
    or has_table_privilege('anon', 'public.profiles', 'INSERT')
    or has_table_privilege('anon', 'public.profiles', 'UPDATE')
    or has_table_privilege('anon', 'public.profiles', 'DELETE')
    or has_table_privilege('anon', 'public.characters', 'SELECT')
    or has_table_privilege('anon', 'public.characters', 'INSERT')
    or has_table_privilege('anon', 'public.characters', 'UPDATE')
    or has_table_privilege('anon', 'public.characters', 'DELETE')
  then
    raise exception 'anon must have no privileges on public.profiles or public.characters';
  end if;

  if not has_table_privilege('authenticated', 'public.profiles', 'SELECT')
    or not has_table_privilege('authenticated', 'public.profiles', 'INSERT')
    or not has_table_privilege('authenticated', 'public.profiles', 'UPDATE')
  then
    raise exception 'authenticated is missing profiles privileges';
  end if;

  if not has_table_privilege('authenticated', 'public.characters', 'SELECT')
    or not has_table_privilege('authenticated', 'public.characters', 'INSERT')
    or not has_table_privilege('authenticated', 'public.characters', 'UPDATE')
    or not has_table_privilege('authenticated', 'public.characters', 'DELETE')
  then
    raise exception 'authenticated is missing characters privileges';
  end if;

  if to_regclass('public.wallets') is null then
    raise exception 'Missing table public.wallets';
  end if;

  if not exists (
    select 1
    from pg_catalog.pg_class c
    join pg_catalog.pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relname = 'wallets' and c.relrowsecurity
  ) then
    raise exception 'Row level security is not enabled on public.wallets';
  end if;

  if not exists (
    select 1
    from pg_catalog.pg_trigger t
    join pg_catalog.pg_class c on c.oid = t.tgrelid
    join pg_catalog.pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public'
      and c.relname = 'wallets'
      and t.tgname = 'wallets_set_updated_at'
      and not t.tgisinternal
      and t.tgfoid = 'public.set_updated_at()'::regprocedure
  ) then
    raise exception 'Missing updated-at trigger on public.wallets';
  end if;

  if not exists (
    select 1
    from pg_catalog.pg_trigger t
    join pg_catalog.pg_class c on c.oid = t.tgrelid
    join pg_catalog.pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public'
      and c.relname = 'profiles'
      and t.tgname = 'profiles_create_wallet'
      and not t.tgisinternal
      and t.tgfoid = 'public.create_wallet_for_profile()'::regprocedure
  ) then
    raise exception 'Missing wallet seed trigger on public.profiles';
  end if;

  if not exists (
    select 1 from pg_catalog.pg_constraint
    where conrelid = 'public.wallets'::regclass
      and conname = 'wallets_coins_non_negative'
      and contype = 'c'
  ) or not exists (
    select 1 from pg_catalog.pg_constraint
    where conrelid = 'public.wallets'::regclass
      and conname = 'wallets_gems_non_negative'
      and contype = 'c'
  ) then
    raise exception 'Missing non-negative check constraints on public.wallets';
  end if;

  if (
    select pg_catalog.pg_get_expr(d.adbin, d.adrelid)
    from pg_catalog.pg_attribute a
    join pg_catalog.pg_attrdef d on d.adrelid = a.attrelid and d.adnum = a.attnum
    where a.attrelid = 'public.wallets'::regclass and a.attname = 'coins'
  ) <> '200000' then
    raise exception 'public.wallets.coins default must be 200000';
  end if;

  if (
    select pg_catalog.pg_get_expr(d.adbin, d.adrelid)
    from pg_catalog.pg_attribute a
    join pg_catalog.pg_attrdef d on d.adrelid = a.attrelid and d.adnum = a.attnum
    where a.attrelid = 'public.wallets'::regclass and a.attname = 'gems'
  ) <> '0' then
    raise exception 'public.wallets.gems default must be 0';
  end if;

  if (select count(*) from pg_catalog.pg_policies
      where schemaname = 'public' and tablename = 'wallets') <> 1 then
    raise exception 'public.wallets must have exactly one own-row SELECT policy';
  end if;

  if exists (
    select 1 from pg_catalog.pg_policies
    where schemaname = 'public' and tablename = 'wallets' and cmd <> 'SELECT'
  ) then
    raise exception 'public.wallets must not have a write policy';
  end if;

  if not exists (
    select 1 from pg_catalog.pg_policies
    where schemaname = 'public' and tablename = 'wallets'
      and policyname = 'wallets_select_own'
      and cmd = 'SELECT'
      and 'authenticated' = any(roles)
      and qual like '%auth.uid()%'
  ) then
    raise exception 'Missing own-row wallets SELECT policy';
  end if;

  if exists (
    select 1 from pg_catalog.pg_policies
    where schemaname = 'public' and tablename = 'wallets'
      and ('anon' = any(roles) or 'public' = any(roles))
  ) then
    raise exception 'Anonymous or public RLS policy found on public.wallets';
  end if;

  if not has_table_privilege('authenticated', 'public.wallets', 'SELECT')
    or has_table_privilege('authenticated', 'public.wallets', 'INSERT')
    or has_table_privilege('authenticated', 'public.wallets', 'UPDATE')
    or has_table_privilege('authenticated', 'public.wallets', 'DELETE')
    or has_table_privilege('authenticated', 'public.wallets', 'TRUNCATE')
    or has_table_privilege('authenticated', 'public.wallets', 'REFERENCES')
    or has_table_privilege('authenticated', 'public.wallets', 'TRIGGER')
  then
    raise exception 'authenticated must have only SELECT on public.wallets';
  end if;

  if has_table_privilege('anon', 'public.wallets', 'SELECT')
    or has_table_privilege('anon', 'public.wallets', 'INSERT')
    or has_table_privilege('anon', 'public.wallets', 'UPDATE')
    or has_table_privilege('anon', 'public.wallets', 'DELETE')
  then
    raise exception 'anon must have no privileges on public.wallets';
  end if;

  raise notice 'Local schema verification passed.';
end
$$;

\echo 'Verifying wallet defaults, backfill and read-only RLS behavior...'
begin;

insert into auth.users (id, email, email_confirmed_at)
values
  ('00000000-0000-4000-8000-000000000033', 'task033-trigger@example.test', now()),
  ('00000000-0000-4000-8000-000000000034', 'task033-backfill@example.test', now());

-- The real client path: authenticated inserts its own profile, and the
-- security-definer trigger seeds the wallet without any wallet write grant.
set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-4000-8000-000000000033';

insert into public.profiles (id, display_name)
values ('00000000-0000-4000-8000-000000000033', 'Task 033 trigger');

do $$
declare
  wallet_count integer;
  wallet_coins bigint;
  wallet_gems integer;
begin
  select count(*), coalesce(max(coins), -1), coalesce(max(gems), -1)
    into wallet_count, wallet_coins, wallet_gems
    from public.wallets
   where user_id = '00000000-0000-4000-8000-000000000033';

  if wallet_count <> 1 or wallet_coins <> 200000 or wallet_gems <> 0 then
    raise exception 'Profile insert must create exactly one 200000/0 wallet, got count=% coins=% gems=%',
      wallet_count, wallet_coins, wallet_gems;
  end if;
end
$$;

-- Authenticated UPDATE, INSERT and DELETE must all be refused.
do $$
begin
  begin
    update public.wallets set coins = 999999
     where user_id = '00000000-0000-4000-8000-000000000033';
    raise exception 'authenticated UPDATE on public.wallets was not refused';
  exception when insufficient_privilege then
    null;
  end;

  begin
    insert into public.wallets (user_id, coins, gems)
    values ('00000000-0000-4000-8000-000000000033', 1, 1);
    raise exception 'authenticated INSERT on public.wallets was not refused';
  exception when insufficient_privilege then
    null;
  end;

  begin
    delete from public.wallets
     where user_id = '00000000-0000-4000-8000-000000000033';
    raise exception 'authenticated DELETE on public.wallets was not refused';
  exception when insufficient_privilege then
    null;
  end;
end
$$;

reset role;

-- Backfill: an old profile without a wallet gets one default row, and a second
-- run does not duplicate it.
insert into public.profiles (id, display_name)
values ('00000000-0000-4000-8000-000000000034', 'Task 033 backfill');

delete from public.wallets where user_id = '00000000-0000-4000-8000-000000000034';

insert into public.wallets (user_id)
select id from public.profiles
where id = '00000000-0000-4000-8000-000000000034'
on conflict (user_id) do nothing;

insert into public.wallets (user_id)
select id from public.profiles
where id = '00000000-0000-4000-8000-000000000034'
on conflict (user_id) do nothing;

do $$
declare
  wallet_count integer;
  wallet_coins bigint;
  wallet_gems integer;
begin
  select count(*), coalesce(max(coins), -1), coalesce(max(gems), -1)
    into wallet_count, wallet_coins, wallet_gems
    from public.wallets
   where user_id = '00000000-0000-4000-8000-000000000034';

  if wallet_count <> 1 or wallet_coins <> 200000 or wallet_gems <> 0 then
    raise exception 'Backfill must create exactly one 200000/0 wallet, got count=% coins=% gems=%',
      wallet_count, wallet_coins, wallet_gems;
  end if;
end
$$;

-- Negative balances are rejected by the check constraints even for the owner.
do $$
begin
  begin
    update public.wallets set coins = -1
     where user_id = '00000000-0000-4000-8000-000000000033';
    raise exception 'Negative coins were accepted';
  exception when check_violation then
    null;
  end;

  begin
    update public.wallets set gems = -1
     where user_id = '00000000-0000-4000-8000-000000000033';
    raise exception 'Negative gems were accepted';
  exception when check_violation then
    null;
  end;
end
$$;

-- Anonymous clients cannot read a wallet.
set local role anon;
set local request.jwt.claim.sub = '';

do $$
begin
  begin
    perform 1 from public.wallets
     where user_id = '00000000-0000-4000-8000-000000000033';
    raise exception 'anon SELECT on public.wallets was not refused';
  exception when insufficient_privilege then
    null;
  end;
end
$$;

reset role;
rollback;

\echo 'Wallet verification passed.'

\echo 'Verifying shop schema, grants and function privileges...'
do $$
declare
  shop_table text;
  shop_policy_count integer;
  fn text;
begin
  foreach shop_table in array array[
    'shop_items', 'owned_items', 'purchases', 'purchase_lines', 'character_equipment'
  ] loop
    if to_regclass('public.' || shop_table) is null then
      raise exception 'Missing table public.%', shop_table;
    end if;

    if not (select relrowsecurity from pg_class where oid = ('public.' || shop_table)::regclass) then
      raise exception 'Row level security is not enabled on public.%', shop_table;
    end if;

    if not has_table_privilege('authenticated', 'public.' || shop_table, 'SELECT')
      or has_table_privilege('authenticated', 'public.' || shop_table, 'INSERT')
      or has_table_privilege('authenticated', 'public.' || shop_table, 'UPDATE')
      or has_table_privilege('authenticated', 'public.' || shop_table, 'DELETE')
      or has_table_privilege('authenticated', 'public.' || shop_table, 'TRUNCATE')
      or has_table_privilege('authenticated', 'public.' || shop_table, 'REFERENCES')
      or has_table_privilege('authenticated', 'public.' || shop_table, 'TRIGGER')
    then
      raise exception 'authenticated must have only SELECT on public.%', shop_table;
    end if;

    if has_table_privilege('anon', 'public.' || shop_table, 'SELECT')
      or has_table_privilege('anon', 'public.' || shop_table, 'INSERT')
      or has_table_privilege('anon', 'public.' || shop_table, 'UPDATE')
      or has_table_privilege('anon', 'public.' || shop_table, 'DELETE')
    then
      raise exception 'anon must have no privileges on public.%', shop_table;
    end if;
  end loop;

  select count(*) into shop_policy_count
    from pg_policies
   where schemaname = 'public'
     and policyname in (
       'shop_items_select_active', 'owned_items_select_own', 'purchases_select_own',
       'purchase_lines_select_own', 'character_equipment_select_own'
     )
     and cmd = 'SELECT';
  if shop_policy_count <> 5 then
    raise exception 'Expected 5 shop SELECT policies, found %', shop_policy_count;
  end if;

  if (select count(*) from pg_policies where schemaname = 'public' and tablename in
      ('shop_items', 'owned_items', 'purchases', 'purchase_lines', 'character_equipment')) <> 5 then
    raise exception 'The shop tables must have exactly the five SELECT policies';
  end if;

  if (select count(*) from public.shop_items) <> 402 then
    raise exception 'Expected 402 seeded shop items';
  end if;

  foreach fn in array array[
    'public.purchase_items(text[],bigint,uuid,boolean)',
    'public.set_equipment(jsonb)'
  ] loop
    if not has_function_privilege('authenticated', fn, 'EXECUTE')
      or has_function_privilege('anon', fn, 'EXECUTE')
    then
      raise exception '% must be executable by authenticated only', fn;
    end if;
  end loop;

  foreach fn in array array[
    'public.shop_equipment_json(uuid)',
    'public.shop_purchase_receipt(uuid,boolean)'
  ] loop
    if has_function_privilege('authenticated', fn, 'EXECUTE')
      or has_function_privilege('anon', fn, 'EXECUTE')
    then
      raise exception 'Helper % must not be executable by browser roles', fn;
    end if;
  end loop;

  -- TASK-060: the game server reads equipment to show it to other players.
  if not has_function_privilege('service_role', 'public.shop_equipment_json(uuid)', 'EXECUTE') then
    raise exception 'service_role must execute shop_equipment_json';
  end if;

  if exists (
    select 1
      from pg_proc p
     where p.oid in (
       'public.purchase_items(text[],bigint,uuid,boolean)'::regprocedure,
       'public.set_equipment(jsonb)'::regprocedure,
       'public.shop_equipment_json(uuid)'::regprocedure,
       'public.shop_purchase_receipt(uuid,boolean)'::regprocedure
     )
       and (not p.prosecdef or p.proconfig is null or not ('search_path=""' = any (p.proconfig)))
  ) then
    raise exception 'Shop functions must be security definer with search_path = ""';
  end if;
end
$$;

\echo 'Verifying shop purchase and equipment behavior...'
begin;

-- Helper: run a statement and require a specific stable error code.
create function pg_temp.expect_error(p_sql text, p_code text)
returns void
language plpgsql
as $$
begin
  execute p_sql;
  raise exception 'Expected error % but the statement succeeded: %', p_code, p_sql;
exception when others then
  if sqlerrm <> p_code then
    raise exception 'Expected error % but got "%" for: %', p_code, sqlerrm, p_sql;
  end if;
end
$$;
grant execute on function pg_temp.expect_error(text, text) to public;

insert into auth.users (id, email, email_confirmed_at)
values
  ('00000000-0000-4000-8000-000000000040', 'task040-a@example.test', now()),
  ('00000000-0000-4000-8000-000000000041', 'task040-b@example.test', now());

-- Account A has a profile, wallet (200000 coins = 2,000 EUR) and character; account B has no character.
set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-4000-8000-000000000040';
insert into public.profiles (id, display_name) values ('00000000-0000-4000-8000-000000000040', 'Task 040 A');
insert into public.characters (user_id) values ('00000000-0000-4000-8000-000000000040');

set local request.jwt.claim.sub = '00000000-0000-4000-8000-000000000041';
insert into public.profiles (id, display_name) values ('00000000-0000-4000-8000-000000000041', 'Task 040 B');

-- AC-04 atomic purchase with equip, and AC-05 replay.
set local request.jwt.claim.sub = '00000000-0000-4000-8000-000000000040';
do $$
declare
  receipt jsonb;
  replay jsonb;
begin
  receipt := public.purchase_items(
    array['top.kinetik.track-tee', 'shoes.kinetik.pulse-runners'], 8790,
    '40000000-0000-4000-8000-000000000001', true);

  if (receipt ->> 'total_coins')::bigint <> 8790
    or (receipt ->> 'coins_after')::bigint <> 191210
    or (receipt ->> 'replayed')::boolean
    or jsonb_array_length(receipt -> 'items') <> 2
    or receipt -> 'equipment' ->> 'top' <> 'top.kinetik.track-tee'
    or receipt -> 'equipment' ->> 'shoes' <> 'shoes.kinetik.pulse-runners'
    or receipt -> 'equipment' ->> 'bag' is not null
  then
    raise exception 'Unexpected purchase receipt: %', receipt;
  end if;

  if (select coins from public.wallets) <> 191210
    or (select count(*) from public.owned_items) <> 2
    or (select count(*) from public.purchases) <> 1
    or (select count(*) from public.purchase_lines) <> 2
  then
    raise exception 'Purchase must debit 8790 and write 2 owned rows, 1 purchase, 2 lines';
  end if;

  replay := public.purchase_items(
    array['top.kinetik.track-tee', 'shoes.kinetik.pulse-runners'], 8790,
    '40000000-0000-4000-8000-000000000001', true);

  if not (replay ->> 'replayed')::boolean
    or replay ->> 'purchase_id' <> receipt ->> 'purchase_id'
    or (replay ->> 'coins_after')::bigint <> 191210
    or (select coins from public.wallets) <> 191210
    or (select count(*) from public.purchases) <> 1
  then
    raise exception 'Replay must return the stored receipt without a second debit: %', replay;
  end if;
end
$$;

-- Review follow-up: an idempotency key is bound to the cart it first named.
select pg_temp.expect_error(
  $q$select public.purchase_items(array['top.ateliernorte.linen-shirt'], 1, '40000000-0000-4000-8000-000000000001', false)$q$,
  'idempotency_key_reused');

-- AC-06: every refusal returns its code and changes nothing.
select pg_temp.expect_error(
  $q$select public.purchase_items(array['hands.ateliernorte.diamond-ring-and-wedding-band','bag.ateliernorte.leather-satchel','top.ateliernorte.duffle-coat','shoes.stridelab.trail-boots'], 196985, '40000000-0000-4000-8000-000000000010', false)$q$,
  'insufficient_funds');
select pg_temp.expect_error(
  $q$select public.purchase_items(array['top.kinetik.track-tee'], 2195, '40000000-0000-4000-8000-000000000011', false)$q$,
  'already_owned');
select pg_temp.expect_error(
  $q$select public.purchase_items(array['top.ateliernorte.linen-shirt'], 1, '40000000-0000-4000-8000-000000000012', false)$q$,
  'price_changed');
select pg_temp.expect_error(
  $q$select public.purchase_items(array['top.ateliernorte.linen-shirt'], null, '40000000-0000-4000-8000-000000000013', false)$q$,
  'price_changed');
select pg_temp.expect_error(
  $q$select public.purchase_items(array['top.nope.nothing'], 100, '40000000-0000-4000-8000-000000000014', false)$q$,
  'unknown_item');
select pg_temp.expect_error(
  $q$select public.purchase_items(array['top.ateliernorte.linen-shirt', null], 4395, '40000000-0000-4000-8000-000000000015', false)$q$,
  'unknown_item');
select pg_temp.expect_error(
  $q$select public.purchase_items(array['top.ateliernorte.linen-shirt','top.ateliernorte.wool-sweater'], 11790, '40000000-0000-4000-8000-000000000016', false)$q$,
  'duplicate_slot');
select pg_temp.expect_error(
  $q$select public.purchase_items(array['top.ateliernorte.linen-shirt','top.ateliernorte.linen-shirt'], 8790, '40000000-0000-4000-8000-000000000017', false)$q$,
  'duplicate_slot');
select pg_temp.expect_error(
  $q$select public.purchase_items(array['a','b','c','d','e','f','g','h','i','j','k'], 1, '40000000-0000-4000-8000-000000000018', false)$q$,
  'cart_too_large');
select pg_temp.expect_error(
  $q$select public.purchase_items(array[]::text[], 0, '40000000-0000-4000-8000-000000000019', false)$q$,
  'empty_cart');
select pg_temp.expect_error(
  $q$select public.purchase_items(null, 0, '40000000-0000-4000-8000-00000000001a', false)$q$,
  'empty_cart');
select pg_temp.expect_error(
  $q$select public.purchase_items(array['top.ateliernorte.linen-shirt'], 4395, null, false)$q$,
  'missing_idempotency_key');

do $$
begin
  if (select coins from public.wallets) <> 191210
    or (select count(*) from public.owned_items) <> 2
    or (select count(*) from public.purchases) <> 1
    or (select count(*) from public.purchase_lines) <> 2
    or (select top from public.character_equipment) <> 'top.kinetik.track-tee'
  then
    raise exception 'Refused purchases must leave wallet, purchases, ownership and equipment unchanged';
  end if;
end
$$;

-- AC-08: equipment authority.
select pg_temp.expect_error(
  $q$select public.set_equipment('{"top":"top.ateliernorte.linen-shirt"}'::jsonb)$q$, 'not_owned');
select pg_temp.expect_error(
  $q$select public.set_equipment('{"top":"shoes.kinetik.pulse-runners"}'::jsonb)$q$, 'wrong_slot');
select pg_temp.expect_error(
  $q$select public.set_equipment('{"cape":null}'::jsonb)$q$, 'unknown_slot');
select pg_temp.expect_error(
  $q$select public.set_equipment('[]'::jsonb)$q$, 'invalid_payload');
select pg_temp.expect_error(
  $q$select public.set_equipment('{"top":5}'::jsonb)$q$, 'invalid_payload');

do $$
declare
  equipment jsonb;
begin
  -- A valid slot next to an invalid one must change nothing.
  begin
    perform public.set_equipment('{"top":null,"bottom":"bottom.kinetik.sprint-shorts"}'::jsonb);
    raise exception 'unowned bottom was accepted';
  exception when others then
    if sqlerrm <> 'not_owned' then raise; end if;
  end;
  if (select top from public.character_equipment) <> 'top.kinetik.track-tee' then
    raise exception 'A refused set_equipment call must not clear the top';
  end if;

  equipment := public.set_equipment('{"top":null}'::jsonb);
  if equipment ->> 'top' is not null or equipment ->> 'shoes' <> 'shoes.kinetik.pulse-runners' then
    raise exception 'null must clear only the named slot: %', equipment;
  end if;

  equipment := public.set_equipment('{"top":"top.kinetik.track-tee"}'::jsonb);
  if equipment ->> 'top' <> 'top.kinetik.track-tee' then
    raise exception 'An owned item must be equippable: %', equipment;
  end if;
end
$$;

-- Equip-on-purchase with a later purchase keeps slots the cart did not touch.
do $$
declare
  receipt jsonb;
begin
  receipt := public.purchase_items(array['head.kinetik.sport-cap'], 995,
    '40000000-0000-4000-8000-000000000002', true);
  if receipt -> 'equipment' ->> 'head' <> 'head.kinetik.sport-cap'
    or receipt -> 'equipment' ->> 'top' <> 'top.kinetik.track-tee'
    or (receipt ->> 'coins_after')::bigint <> 190215
  then
    raise exception 'A later equip purchase must keep other slots: %', receipt;
  end if;
end
$$;

-- AC-07: no direct writes on any shop table, and anon cannot even read them.
do $$
declare
  shop_table text;
begin
  foreach shop_table in array array[
    'shop_items', 'owned_items', 'purchases', 'purchase_lines', 'character_equipment'
  ] loop
    begin
      execute format('delete from public.%I', shop_table);
      raise exception 'authenticated DELETE on % was not refused', shop_table;
    exception when insufficient_privilege then
      null;
    end;
  end loop;

  begin
    update public.owned_items set item_id = 'top.kinetik.zip-hoodie';
    raise exception 'authenticated UPDATE on owned_items was not refused';
  exception when insufficient_privilege then
    null;
  end;

  begin
    insert into public.owned_items (user_id, item_id, purchase_id)
    select user_id, 'top.kinetik.zip-hoodie', id from public.purchases limit 1;
    raise exception 'authenticated INSERT on owned_items was not refused';
  exception when insufficient_privilege then
    null;
  end;

  begin
    update public.shop_items set price_coins = 1;
    raise exception 'authenticated UPDATE on shop_items was not refused';
  exception when insufficient_privilege then
    null;
  end;

  begin
    update public.character_equipment set top = null;
    raise exception 'authenticated UPDATE on character_equipment was not refused';
  exception when insufficient_privilege then
    null;
  end;
end
$$;

-- Account B: sees the catalog, none of A's rows, and cannot equip A's items.
set local request.jwt.claim.sub = '00000000-0000-4000-8000-000000000041';
do $$
begin
  if (select count(*) from public.shop_items) <> 402 then
    raise exception 'B must read the 402-item catalog';
  end if;
  if (select count(*) from public.owned_items) <> 0
    or (select count(*) from public.purchases) <> 0
    or (select count(*) from public.purchase_lines) <> 0
    or (select count(*) from public.character_equipment) <> 0
  then
    raise exception 'B must not read A rows';
  end if;
end
$$;

select pg_temp.expect_error(
  $q$select public.set_equipment('{"top":"top.kinetik.track-tee"}'::jsonb)$q$, 'not_owned');

-- No character: ownership works, equipping reports no_character and rolls back.
select pg_temp.expect_error(
  $q$select public.purchase_items(array['top.olastreet.graffiti-tee'], 1595, '40000000-0000-4000-8000-000000000020', true)$q$,
  'no_character');

do $$
declare
  receipt jsonb;
begin
  if (select coins from public.wallets) <> 200000 or (select count(*) from public.purchases) <> 0 then
    raise exception 'A no_character refusal must not debit or leave a purchase';
  end if;

  receipt := public.purchase_items(array['top.olastreet.graffiti-tee'], 1595,
    '40000000-0000-4000-8000-000000000021', false);
  if (receipt ->> 'coins_after')::bigint <> 198405 or receipt -> 'equipment' ->> 'top' is not null then
    raise exception 'Buying without equipping must work without a character: %', receipt;
  end if;
end
$$;

select pg_temp.expect_error(
  $q$select public.set_equipment('{"top":"top.olastreet.graffiti-tee"}'::jsonb)$q$, 'no_character');

-- Same key, different account: keys are scoped per user.
set local request.jwt.claim.sub = '00000000-0000-4000-8000-000000000040';
do $$
begin
  if (public.purchase_items(array['top.ateliernorte.linen-shirt'], 4395,
      '40000000-0000-4000-8000-000000000021', false) ->> 'replayed')::boolean
  then
    raise exception 'An idempotency key must be scoped to its owner';
  end if;
end
$$;

-- An unauthenticated database role session cannot call the RPCs.
set local request.jwt.claim.sub = '';
select pg_temp.expect_error(
  $q$select public.purchase_items(array['top.kinetik.track-tee'], 2195, '40000000-0000-4000-8000-000000000030', false)$q$,
  'not_authenticated');
select pg_temp.expect_error(
  $q$select public.set_equipment('{}'::jsonb)$q$, 'not_authenticated');

set local role anon;
do $$
begin
  begin
    perform 1 from public.shop_items;
    raise exception 'anon SELECT on shop_items was not refused';
  exception when insufficient_privilege then
    null;
  end;
  begin
    perform public.purchase_items(array['top.kinetik.track-tee'], 2195,
      '40000000-0000-4000-8000-000000000031', false);
    raise exception 'anon EXECUTE on purchase_items was not refused';
  exception when insufficient_privilege then
    null;
  end;
end
$$;

reset role;

-- Catalog changes: an inactive item is refused and hidden; old receipts keep their price.
update public.shop_items set active = false where id = 'bag.kinetik.gym-sack';
set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-4000-8000-000000000040';
do $$
begin
  if exists (select 1 from public.shop_items where id = 'bag.kinetik.gym-sack') then
    raise exception 'An inactive item must be hidden from the catalog read';
  end if;
end
$$;
select pg_temp.expect_error(
  $q$select public.purchase_items(array['bag.kinetik.gym-sack'], 1295, '40000000-0000-4000-8000-000000000040', false)$q$,
  'inactive_item');
reset role;
update public.shop_items set active = true where id = 'bag.kinetik.gym-sack';
update public.shop_items set price_coins = 2995 where id = 'top.kinetik.track-tee';
update public.wallets set coins = 5094 where user_id = '00000000-0000-4000-8000-000000000040';

set local role authenticated;
do $$
begin
  if (select price_coins from public.purchase_lines where item_id = 'top.kinetik.track-tee') <> 2195 then
    raise exception 'A receipt line must keep its price at purchase time';
  end if;
end
$$;
select pg_temp.expect_error(
  $q$select public.purchase_items(array['top.kinetik.zip-hoodie'], 5095, '40000000-0000-4000-8000-000000000041', false)$q$,
  'insufficient_funds');
reset role;

-- TASK-062: neck, ears and hands are bought, worn, kept and taken off like any other slot.
update public.wallets set coins = 3085 where user_id = '00000000-0000-4000-8000-000000000040';
set local role authenticated;
do $$
declare
  receipt jsonb;
  equipment jsonb;
  hat_before text := (select head from public.character_equipment);
begin
  receipt := public.purchase_items(
    array['neck.stridelab.white-snood', 'ears.olastreet.small-hoops', 'hands.kinetik.wristbands'],
    3085, '40000000-0000-4000-8000-000000000062', true);
  if receipt -> 'equipment' ->> 'neck' is distinct from 'neck.stridelab.white-snood'
    or receipt -> 'equipment' ->> 'ears' is distinct from 'ears.olastreet.small-hoops'
    or receipt -> 'equipment' ->> 'hands' is distinct from 'hands.kinetik.wristbands'
    or receipt -> 'equipment' ->> 'head' is distinct from hat_before
    or (receipt ->> 'coins_after')::bigint is distinct from 0
  then
    raise exception 'The new slots must be worn after the purchase: %', receipt;
  end if;

  equipment := public.set_equipment('{"ears":null}'::jsonb);
  if not (equipment ? 'ears') or equipment ->> 'ears' is not null
    or equipment ->> 'neck' is distinct from 'neck.stridelab.white-snood'
    or equipment ->> 'hands' is distinct from 'hands.kinetik.wristbands'
  then
    raise exception 'Taking off earrings must leave neck and hands alone: %', equipment;
  end if;
end
$$;
select pg_temp.expect_error(
  $q$select public.set_equipment('{"neck":"ears.olastreet.small-hoops"}'::jsonb)$q$, 'wrong_slot');
reset role;

update public.wallets set coins = 3995 where user_id = '00000000-0000-4000-8000-000000000040';
set local role authenticated;
do $$
declare
  receipt jsonb;
  replay jsonb;
  dress_id constant text := 'top.olastreet.mint-dress';
  purchase_key constant uuid := '40000000-0000-4000-8000-000000000063';
begin
  receipt := public.purchase_items(array[dress_id], 3995, purchase_key, true);
  replay := public.purchase_items(array[dress_id], 3995, purchase_key, true);
  if receipt -> 'equipment' ->> 'top' is distinct from dress_id
    or (select top from public.character_equipment) is distinct from dress_id
    or (select coins from public.wallets) is distinct from 0
    or receipt ->> 'purchase_id' is null
    or replay ->> 'purchase_id' is distinct from receipt ->> 'purchase_id'
    or not exists (select 1 from public.owned_items where item_id = dress_id)
  then
    raise exception 'A dress purchase must debit once and persist its ownership and equipment';
  end if;
end
$$;
reset role;

-- Deleting the character clears equipment and keeps ownership; deleting the
-- account cascades through every shop table and leaves the catalog intact.
set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-4000-8000-000000000040';
delete from public.characters where user_id = '00000000-0000-4000-8000-000000000040';
do $$
begin
  if (select count(*) from public.character_equipment) <> 0 or (select count(*) from public.owned_items) < 3 then
    raise exception 'Deleting the character must clear equipment and keep ownership';
  end if;
end
$$;
reset role;

delete from auth.users where id in (
  '00000000-0000-4000-8000-000000000040', '00000000-0000-4000-8000-000000000041');
do $$
begin
  if exists (select 1 from public.owned_items)
    or exists (select 1 from public.purchases)
    or exists (select 1 from public.purchase_lines)
    or exists (select 1 from public.character_equipment)
  then
    raise exception 'Account deletion must cascade through every shop table';
  end if;
  if (select count(*) from public.shop_items) <> 402 then
    raise exception 'Account deletion must not touch the catalog';
  end if;
end
$$;

rollback;

\echo 'Shop verification passed.'

\echo 'Verifying café schema, grants and drink orders (TASK-041)...'
do $$
declare
  cafe_table text;
begin
  foreach cafe_table in array array['cafe_drinks', 'drink_orders'] loop
    if to_regclass('public.' || cafe_table) is null then
      raise exception 'Missing table public.%', cafe_table;
    end if;
    if not (select relrowsecurity from pg_class where oid = ('public.' || cafe_table)::regclass) then
      raise exception 'Row level security is not enabled on public.%', cafe_table;
    end if;
    if not has_table_privilege('authenticated', 'public.' || cafe_table, 'SELECT')
      or has_table_privilege('authenticated', 'public.' || cafe_table, 'INSERT')
      or has_table_privilege('authenticated', 'public.' || cafe_table, 'UPDATE')
      or has_table_privilege('authenticated', 'public.' || cafe_table, 'DELETE')
      or has_table_privilege('anon', 'public.' || cafe_table, 'SELECT')
      or has_table_privilege('anon', 'public.' || cafe_table, 'INSERT')
    then
      raise exception 'authenticated must have only SELECT and anon nothing on public.%', cafe_table;
    end if;
  end loop;

  if (select count(*) from public.cafe_drinks) <> 8 then
    raise exception 'Expected 8 seeded drinks';
  end if;
  if not has_function_privilege('authenticated', 'public.order_drink(text,text,integer,uuid)', 'EXECUTE')
    or has_function_privilege('anon', 'public.order_drink(text,text,integer,uuid)', 'EXECUTE')
  then
    raise exception 'order_drink must be executable by authenticated only';
  end if;
  if exists (
    select 1 from pg_proc p
     where p.oid = 'public.order_drink(text,text,integer,uuid)'::regprocedure
       and (not p.prosecdef or p.proconfig is null or not ('search_path=""' = any (p.proconfig)))
  ) then
    raise exception 'order_drink must be security definer with search_path = ""';
  end if;
end
$$;

begin;

create function pg_temp.expect_error(p_sql text, p_code text)
returns void
language plpgsql
as $$
begin
  execute p_sql;
  raise exception 'Expected error % but the statement succeeded: %', p_code, p_sql;
exception when others then
  if sqlerrm <> p_code then
    raise exception 'Expected error % but got "%" for: %', p_code, sqlerrm, p_sql;
  end if;
end
$$;
grant execute on function pg_temp.expect_error(text, text) to public;

insert into auth.users (id, email, email_confirmed_at)
values ('00000000-0000-4000-8000-000000000050', 'task041-a@example.test', now());

set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-4000-8000-000000000050';
insert into public.profiles (id, display_name) values ('00000000-0000-4000-8000-000000000050', 'Task 041 A');

do $$
declare
  receipt jsonb;
  replay jsonb;
begin
  -- The wallet starts at 200000. An espresso costs 160.
  receipt := public.order_drink('mercat', 'espresso', 160, '41000000-0000-4000-8000-000000000001');
  if (receipt ->> 'price_coins')::int <> 160
    or (receipt ->> 'coins_after')::bigint <> 199840
    or (receipt ->> 'replayed')::boolean
    or (select coins from public.wallets) <> 199840
    or (select count(*) from public.drink_orders) <> 1
  then
    raise exception 'Unexpected drink receipt: %', receipt;
  end if;

  -- Replaying the same key returns the stored receipt without a second debit.
  replay := public.order_drink('mercat', 'espresso', 160, '41000000-0000-4000-8000-000000000001');
  if not (replay ->> 'replayed')::boolean
    or replay ->> 'order_id' <> receipt ->> 'order_id'
    or (select coins from public.wallets) <> 199840
    or (select count(*) from public.drink_orders) <> 1
  then
    raise exception 'A replayed order must not debit twice: %', replay;
  end if;

  -- A second, different order with a new key debits again (drinks are consumable).
  receipt := public.order_drink('terraza', 'matcha', 450, '41000000-0000-4000-8000-000000000002');
  if (receipt ->> 'coins_after')::bigint <> 199390 or (select count(*) from public.drink_orders) <> 2 then
    raise exception 'A second drink must debit again: %', receipt;
  end if;
end
$$;

select pg_temp.expect_error(
  $q$select public.order_drink('mercat', 'espresso', 1, '41000000-0000-4000-8000-000000000010')$q$,
  'price_changed');
select pg_temp.expect_error(
  $q$select public.order_drink('mercat', 'espresso', null, '41000000-0000-4000-8000-000000000011')$q$,
  'price_changed');
select pg_temp.expect_error(
  $q$select public.order_drink('mercat', 'whisky', 100, '41000000-0000-4000-8000-000000000012')$q$,
  'unknown_drink');
select pg_temp.expect_error(
  $q$select public.order_drink('plaza', 'espresso', 160, '41000000-0000-4000-8000-000000000013')$q$,
  'unknown_cafe');
select pg_temp.expect_error(
  $q$select public.order_drink('mercat', 'espresso', 160, null)$q$,
  'missing_idempotency_key');
select pg_temp.expect_error(
  $q$select public.order_drink('mercat', 'latte', 260, '41000000-0000-4000-8000-000000000001')$q$,
  'idempotency_key_reused');

-- Funds: drain the wallet through a privileged update, then expect a refusal that changes nothing.
reset role;
update public.wallets set coins = 20 where user_id = '00000000-0000-4000-8000-000000000050';
set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-4000-8000-000000000050';
select pg_temp.expect_error(
  $q$select public.order_drink('mercat', 'espresso', 160, '41000000-0000-4000-8000-000000000014')$q$,
  'insufficient_funds');

do $$
begin
  if (select coins from public.wallets) <> 20 or (select count(*) from public.drink_orders) <> 2 then
    raise exception 'A refused order must leave the wallet and the receipts unchanged';
  end if;
end
$$;

-- No direct writes on the café tables.
do $$
declare
  cafe_table text;
begin
  foreach cafe_table in array array['cafe_drinks', 'drink_orders'] loop
    begin
      execute format('delete from public.%I', cafe_table);
      raise exception 'authenticated DELETE on % was not refused', cafe_table;
    exception when insufficient_privilege then
      null;
    end;
  end loop;
  begin
    insert into public.drink_orders (user_id, idempotency_key, cafe_id, drink_id, price_coins)
    values ('00000000-0000-4000-8000-000000000050', '41000000-0000-4000-8000-000000000099', 'mercat', 'espresso', 1);
    raise exception 'authenticated INSERT on drink_orders was not refused';
  exception when insufficient_privilege then
    null;
  end;
end
$$;

reset role;
delete from auth.users where id = '00000000-0000-4000-8000-000000000050';
do $$
begin
  if exists (select 1 from public.drink_orders) then
    raise exception 'Account deletion must cascade through drink_orders';
  end if;
  if (select count(*) from public.cafe_drinks) <> 8 then
    raise exception 'Account deletion must not touch the menu';
  end if;
end
$$;

rollback;

\echo 'Café verification passed.'

\echo 'Verifying needs, café food and single consumption (TASK-055)...'
do $$
declare
  needs_table text;
  fn text;
begin
  foreach needs_table in array array['character_needs', 'cafe_foods', 'food_orders'] loop
    if to_regclass('public.' || needs_table) is null then
      raise exception 'Missing table public.%', needs_table;
    end if;
    if not (select relrowsecurity from pg_class where oid = ('public.' || needs_table)::regclass) then
      raise exception 'Row level security is not enabled on public.%', needs_table;
    end if;
    if not has_table_privilege('authenticated', 'public.' || needs_table, 'SELECT')
      or has_table_privilege('authenticated', 'public.' || needs_table, 'INSERT')
      or has_table_privilege('authenticated', 'public.' || needs_table, 'UPDATE')
      or has_table_privilege('authenticated', 'public.' || needs_table, 'DELETE')
      or has_table_privilege('anon', 'public.' || needs_table, 'SELECT')
      or has_table_privilege('anon', 'public.' || needs_table, 'INSERT')
    then
      raise exception 'authenticated must have only SELECT and anon nothing on public.%', needs_table;
    end if;
  end loop;

  if (select count(*) from public.cafe_foods) <> 3 then
    raise exception 'Expected 3 seeded foods';
  end if;

  if not has_function_privilege('authenticated', 'public.order_food(text,text,integer,uuid)', 'EXECUTE')
    or has_function_privilege('anon', 'public.order_food(text,text,integer,uuid)', 'EXECUTE')
  then
    raise exception 'order_food must be executable by authenticated only';
  end if;

  foreach fn in array array[
    'public.needs_load(uuid)',
    'public.needs_save(uuid,numeric,numeric,numeric,timestamptz,numeric,numeric)',
    'public.consume_order(uuid,text,uuid)'
  ] loop
    if not has_function_privilege('service_role', fn, 'EXECUTE')
      or has_function_privilege('authenticated', fn, 'EXECUTE')
      or has_function_privilege('anon', fn, 'EXECUTE')
    then
      raise exception '% must be executable by service_role only', fn;
    end if;
  end loop;

  foreach fn in array array[
    'public.order_food(text,text,integer,uuid)',
    'public.needs_load(uuid)',
    'public.needs_save(uuid,numeric,numeric,numeric,timestamptz,numeric,numeric)',
    'public.consume_order(uuid,text,uuid)'
  ] loop
    if exists (
      select 1 from pg_proc p
       where p.oid = fn::regprocedure
         and (not p.prosecdef or p.proconfig is null or not ('search_path=""' = any (p.proconfig)))
    ) then
      raise exception '% must be security definer with search_path = ""', fn;
    end if;
  end loop;
end
$$;

begin;

create function pg_temp.expect_error(p_sql text, p_code text)
returns void
language plpgsql
as $$
begin
  execute p_sql;
  raise exception 'Expected error % but the statement succeeded: %', p_code, p_sql;
exception when others then
  if sqlerrm <> p_code then
    raise exception 'Expected error % but got "%" for: %', p_code, sqlerrm, p_sql;
  end if;
end
$$;
grant execute on function pg_temp.expect_error(text, text) to public;

insert into auth.users (id, email, email_confirmed_at) values
  ('00000000-0000-4000-8000-000000000055', 'task055-a@example.test', now()),
  ('00000000-0000-4000-8000-000000000056', 'task055-b@example.test', now());

set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-4000-8000-000000000055';
insert into public.profiles (id, display_name) values ('00000000-0000-4000-8000-000000000055', 'Task 055 A');
set local request.jwt.claim.sub = '00000000-0000-4000-8000-000000000056';
insert into public.profiles (id, display_name) values ('00000000-0000-4000-8000-000000000056', 'Task 055 B');
set local request.jwt.claim.sub = '00000000-0000-4000-8000-000000000055';

-- The browser cannot call the game-server functions or write needs.
select pg_temp.expect_error(
  $q$select public.needs_save('00000000-0000-4000-8000-000000000055', 100, 100, 100, now())$q$,
  'permission denied for function needs_save');
select pg_temp.expect_error(
  $q$select public.needs_load('00000000-0000-4000-8000-000000000055')$q$,
  'permission denied for function needs_load');
select pg_temp.expect_error(
  $q$select public.consume_order('00000000-0000-4000-8000-000000000055', 'drink', gen_random_uuid())$q$,
  'permission denied for function consume_order');

do $$
begin
  begin
    insert into public.character_needs (user_id) values ('00000000-0000-4000-8000-000000000055');
    raise exception 'authenticated INSERT on character_needs was not refused';
  exception when insufficient_privilege then
    null;
  end;
  begin
    update public.food_orders set consumed_at = null;
    raise exception 'authenticated UPDATE on food_orders was not refused';
  exception when insufficient_privilege then
    null;
  end;
  begin
    update public.drink_orders set consumed_at = null;
    raise exception 'authenticated UPDATE on drink_orders was not refused';
  exception when insufficient_privilege then
    null;
  end;
end
$$;

-- Food orders debit like drinks: the wallet starts at 200000, a sandwich costs 590.
do $$
declare
  receipt jsonb;
  replay jsonb;
begin
  receipt := public.order_food('terraza', 'sandwich', 590, '55000000-0000-4000-8000-000000000001');
  if (receipt ->> 'coins_after')::bigint <> 199410 or (receipt ->> 'replayed')::boolean then
    raise exception 'Unexpected food receipt: %', receipt;
  end if;
  replay := public.order_food('terraza', 'sandwich', 590, '55000000-0000-4000-8000-000000000001');
  if not (replay ->> 'replayed')::boolean or (select coins from public.wallets) <> 199410 then
    raise exception 'A replayed food order must not debit twice: %', replay;
  end if;
  perform public.order_drink('terraza', 'espresso', 160, '55000000-0000-4000-8000-000000000002');
end
$$;

select pg_temp.expect_error(
  $q$select public.order_food('terraza', 'sandwich', 1, '55000000-0000-4000-8000-000000000010')$q$,
  'price_changed');
select pg_temp.expect_error(
  $q$select public.order_food('terraza', 'pizza', 80, '55000000-0000-4000-8000-000000000011')$q$,
  'unknown_food');
select pg_temp.expect_error(
  $q$select public.order_food('plaza', 'salad', 950, '55000000-0000-4000-8000-000000000012')$q$,
  'unknown_cafe');

-- Account B buys a croissant; A must not see it.
set local request.jwt.claim.sub = '00000000-0000-4000-8000-000000000056';
select public.order_food('mercat', 'croissant', 180, '55000000-0000-4000-8000-000000000020');
set local request.jwt.claim.sub = '00000000-0000-4000-8000-000000000055';
do $$
begin
  if (select count(*) from public.food_orders) <> 1 then
    raise exception 'RLS must hide other accounts'' food orders';
  end if;
end
$$;

-- The game server (service_role) saves, loads and consumes. The ids are read first as the
-- migration owner: service_role holds no table grants in the local shim.
reset role;
create temp table task055_ids as
  select
    (select id from public.food_orders where user_id = '00000000-0000-4000-8000-000000000055') as a_food,
    (select id from public.drink_orders where user_id = '00000000-0000-4000-8000-000000000055') as a_drink,
    (select id from public.food_orders where user_id = '00000000-0000-4000-8000-000000000056') as b_food;
grant select on task055_ids to public;
set local role service_role;
do $$
declare
  saved jsonb;
  loaded jsonb;
  a_food uuid;
  a_drink uuid;
  b_food uuid;
  consumed jsonb;
begin
  loaded := public.needs_load('00000000-0000-4000-8000-000000000055');
  if (loaded ->> 'found')::boolean then
    raise exception 'A new account must have no saved needs: %', loaded;
  end if;

  saved := public.needs_save('00000000-0000-4000-8000-000000000055', 80.5, 140, -3, '2026-12-16T10:00:00Z');
  loaded := public.needs_load('00000000-0000-4000-8000-000000000055');
  if not (saved ->> 'saved')::boolean
    or (loaded ->> 'hunger')::numeric <> 80.5
    or (loaded ->> 'thirst')::numeric <> 100
    or (loaded ->> 'energy')::numeric <> 0
  then
    raise exception 'needs_save must clamp and persist: % / %', saved, loaded;
  end if;

  -- An older observation never overwrites a newer one.
  saved := public.needs_save('00000000-0000-4000-8000-000000000055', 10, 10, 10, '2026-12-16T09:59:00Z');
  loaded := public.needs_load('00000000-0000-4000-8000-000000000055');
  if (saved ->> 'saved')::boolean or (loaded ->> 'hunger')::numeric <> 80.5 then
    raise exception 'A stale needs save must be ignored: % / %', saved, loaded;
  end if;

  saved := public.needs_save('00000000-0000-4000-8000-000000000055', 70, 60, 50, '2026-12-16T10:01:00Z');
  if not (saved ->> 'saved')::boolean then
    raise exception 'A newer needs save must apply: %', saved;
  end if;

  -- TASK-091: a server that knows three needs leaves the other two as they were.
  loaded := public.needs_load('00000000-0000-4000-8000-000000000055');
  if (loaded ->> 'bladder')::numeric <> 100 or (loaded ->> 'hygiene')::numeric <> 100 then
    raise exception 'New needs must begin satisfied: %', loaded;
  end if;
  perform public.needs_save(
    '00000000-0000-4000-8000-000000000055', 70, 60, 50, '2026-12-16T10:02:00Z', 30.25, 400);
  perform public.needs_save('00000000-0000-4000-8000-000000000055', 70, 60, 50, '2026-12-16T10:03:00Z');
  loaded := public.needs_load('00000000-0000-4000-8000-000000000055');
  if (loaded ->> 'bladder')::numeric <> 30.25 or (loaded ->> 'hygiene')::numeric <> 100 then
    raise exception 'needs_save must clamp and keep bladder and hygiene: %', loaded;
  end if;
  perform pg_temp.expect_error(
    $q$select public.needs_save('00000000-0000-4000-8000-000000000055', 1, 1, 1, now(), 'NaN')$q$,
    'invalid_needs');

  saved := public.needs_save('00000000-0000-4000-8000-0000000000ff', 70, 60, 50, now());
  if (saved ->> 'saved')::boolean then
    raise exception 'A save for an unknown profile must be skipped: %', saved;
  end if;

  select t.a_food, t.a_drink, t.b_food into a_food, a_drink, b_food from task055_ids t;

  consumed := public.consume_order('00000000-0000-4000-8000-000000000055', 'food', a_food);
  if consumed ->> 'item_id' <> 'sandwich' then
    raise exception 'Unexpected consume result: %', consumed;
  end if;
  consumed := public.consume_order('00000000-0000-4000-8000-000000000055', 'drink', a_drink);
  if consumed ->> 'item_id' <> 'espresso' then
    raise exception 'Unexpected drink consume result: %', consumed;
  end if;

  perform pg_temp.expect_error(
    format($q$select public.consume_order('00000000-0000-4000-8000-000000000055', 'food', %L)$q$, a_food),
    'already_consumed');
  -- Another account's order, a wrong kind and a random id all look missing.
  perform pg_temp.expect_error(
    format($q$select public.consume_order('00000000-0000-4000-8000-000000000055', 'food', %L)$q$, b_food),
    'order_not_found');
  perform pg_temp.expect_error(
    format($q$select public.consume_order('00000000-0000-4000-8000-000000000056', 'drink', %L)$q$, b_food),
    'order_not_found');
  perform pg_temp.expect_error(
    $q$select public.consume_order('00000000-0000-4000-8000-000000000055', 'food', gen_random_uuid())$q$,
    'order_not_found');
  perform pg_temp.expect_error(
    format($q$select public.consume_order('00000000-0000-4000-8000-000000000056', 'potion', %L)$q$, b_food),
    'unknown_kind');
end
$$;

-- An order older than the hold window has expired.
reset role;
update public.food_orders set created_at = now() - interval '601 seconds'
 where user_id = '00000000-0000-4000-8000-000000000056';
set local role service_role;
do $$
declare
  b_food uuid;
begin
  select t.b_food into b_food from task055_ids t;
  perform pg_temp.expect_error(
    format($q$select public.consume_order('00000000-0000-4000-8000-000000000056', 'food', %L)$q$, b_food),
    'order_expired');
end
$$;

-- The owner can read their own needs and nobody else's.
reset role;
set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-4000-8000-000000000056';
do $$
begin
  if exists (select 1 from public.character_needs) then
    raise exception 'RLS must hide other accounts'' needs';
  end if;
end
$$;
set local request.jwt.claim.sub = '00000000-0000-4000-8000-000000000055';
do $$
begin
  if (select count(*) from public.character_needs) <> 1
    or (select energy from public.character_needs) <> 50
  then
    raise exception 'The owner must read their own needs';
  end if;
end
$$;

reset role;
delete from auth.users where id in (
  '00000000-0000-4000-8000-000000000055',
  '00000000-0000-4000-8000-000000000056'
);
do $$
begin
  if exists (select 1 from public.character_needs) or exists (select 1 from public.food_orders) then
    raise exception 'Account deletion must cascade through needs and food orders';
  end if;
end
$$;

rollback;

\echo 'Needs and café food verification passed.'

-- ---------------------------------------------------------------------------
-- TASK-071: jobs and pay
-- ---------------------------------------------------------------------------

\echo 'Verifying jobs and pay...'

do $$
declare
  job_table text;
  sig text;
begin
  foreach job_table in array array['job_levels', 'character_jobs', 'payslips', 'job_promotions'] loop
    if not (select relrowsecurity from pg_class where oid = format('public.%I', job_table)::regclass) then
      raise exception 'Row level security is not enabled on %', job_table;
    end if;
    if not has_table_privilege('authenticated', format('public.%I', job_table), 'SELECT')
      or has_table_privilege('authenticated', format('public.%I', job_table), 'INSERT, UPDATE, DELETE, TRUNCATE')
      or has_table_privilege('anon', format('public.%I', job_table), 'SELECT, INSERT, UPDATE, DELETE')
    then
      raise exception '% must be SELECT-only for authenticated and closed to anon', job_table;
    end if;
  end loop;

  foreach sig in array array[
    'public.take_job(text)', 'public.work_settle(uuid)', 'public.promote_job(text, smallint, integer)'
  ] loop
    if exists (
      select 1 from pg_proc p
       where p.oid = sig::regprocedure
         and (not p.prosecdef or p.proconfig is null or not ('search_path=""' = any (p.proconfig)))
    ) then
      raise exception '% must be security definer with search_path = ""', sig;
    end if;
  end loop;
  if has_function_privilege('authenticated', 'public.work_settle(uuid)', 'EXECUTE')
    or has_function_privilege('anon', 'public.work_settle(uuid)', 'EXECUTE')
    or has_function_privilege('anon', 'public.take_job(text)', 'EXECUTE')
    or has_function_privilege('anon', 'public.promote_job(text, smallint, integer)', 'EXECUTE')
  then
    raise exception 'work_settle is service_role only; take_job and promote_job are authenticated only';
  end if;
end
$$;

begin;

create function pg_temp.expect_error(p_sql text, p_code text)
returns void
language plpgsql
as $$
begin
  execute p_sql;
  raise exception 'Expected error % but the statement succeeded: %', p_code, p_sql;
exception when others then
  if sqlerrm <> p_code then
    raise exception 'Expected error % but got "%" for: %', p_code, sqlerrm, p_sql;
  end if;
end
$$;
grant execute on function pg_temp.expect_error(text, text) to public;

insert into auth.users (id, email, email_confirmed_at)
values
  ('00000000-0000-4000-8000-000000000071', 'task071-a@example.test', now()),
  ('00000000-0000-4000-8000-000000000072', 'task071-b@example.test', now());

set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-4000-8000-000000000071';
select pg_temp.expect_error($q$select public.take_job('retail')$q$, 'no_profile');
insert into public.profiles (id, display_name) values ('00000000-0000-4000-8000-000000000071', 'Task 071 A');
set local request.jwt.claim.sub = '00000000-0000-4000-8000-000000000072';
insert into public.profiles (id, display_name) values ('00000000-0000-4000-8000-000000000072', 'Task 071 B');
set local request.jwt.claim.sub = '00000000-0000-4000-8000-000000000071';

select pg_temp.expect_error($q$select public.take_job('piracy')$q$, 'unknown_career');
select pg_temp.expect_error($q$select public.take_job(null)$q$, 'unknown_career');
select pg_temp.expect_error(
  $q$select public.work_settle('00000000-0000-4000-8000-000000000071')$q$,
  'permission denied for function work_settle');
do $$
declare
  job jsonb := public.take_job('hospitality');
begin
  if job <> '{"career_id": "hospitality", "level": 1, "month_seconds": 0}'::jsonb then
    raise exception 'Unexpected new job: %', job;
  end if;
  if (select count(*) from public.job_levels) <> 30 then
    raise exception 'authenticated must read the 30 job levels';
  end if;
  begin
    update public.character_jobs set level = 5, last_seen_at = now() - interval '1 day';
    raise exception 'authenticated UPDATE on character_jobs was not refused';
  exception when insufficient_privilege then
    null;
  end;
  begin
    insert into public.payslips (user_id, career_id, level, net_coins)
    values ('00000000-0000-4000-8000-000000000071', 'hospitality', 1, 999999);
    raise exception 'authenticated INSERT on payslips was not refused';
  exception when insufficient_privilege then
    null;
  end;
end
$$;

-- Moves the last contact into the past, then settles as the game server does.
reset role;
create function pg_temp.settle_after(p_away interval)
returns jsonb
language plpgsql
as $$
begin
  update public.character_jobs set last_seen_at = clock_timestamp() - p_away
   where user_id = '00000000-0000-4000-8000-000000000071';
  return public.work_settle('00000000-0000-4000-8000-000000000071');
end
$$;

do $$
declare
  a constant uuid := '00000000-0000-4000-8000-000000000071';
  slip jsonb;
  job public.character_jobs%rowtype;
begin
  if (public.work_settle('00000000-0000-4000-8000-000000000072') ->> 'paid')::boolean then
    raise exception 'An account without a job must not be paid';
  end if;

  -- Playing (short checks) and being away both count; one absence adds at most 24 hours.
  if (pg_temp.settle_after(interval '5 minutes') ->> 'paid')::boolean
    or (pg_temp.settle_after(interval '10 days') ->> 'paid')::boolean
    or (pg_temp.settle_after(interval '40 hours') ->> 'paid')::boolean
  then
    raise exception 'Nothing is paid before 72 hours';
  end if;
  select * into job from public.character_jobs where user_id = a;
  if job.month_seconds not between 173100 and 173105
    or job.last_seen_at < clock_timestamp() - interval '2 seconds'
    or (select coins from public.wallets where user_id = a) <> 200000
  then
    raise exception 'Expected 48 hours and 5 minutes, unpaid: %', job;
  end if;
  -- The same time never counts twice.
  perform public.work_settle(a);
  if (select month_seconds from public.character_jobs where user_id = a) > job.month_seconds + 2 then
    raise exception 'A second settle must find no time left';
  end if;

  -- 72 hours pay the whole month and keep the five extra minutes. Working never promotes (TASK-072).
  slip := pg_temp.settle_after(interval '24 hours');
  if not (slip ->> 'paid')::boolean
    or (slip ->> 'level')::int <> 1
    or (slip ->> 'net_coins')::int <> 150000
    or (slip ->> 'rent_coins')::int <> 89000
    or (slip ->> 'coins_after')::bigint <> 261000
  then
    raise exception 'Unexpected first payslip: %', slip;
  end if;
  select * into job from public.character_jobs where user_id = a;
  if job.level <> 1 or job.month_seconds not between 300 and 310 then
    raise exception 'A payday must keep the position and the extra time: %', job;
  end if;
  update public.character_jobs set month_seconds = 259199 where user_id = a;
  slip := pg_temp.settle_after(interval '1 minute');
  if (slip ->> 'net_coins')::int <> 150000
    or (select level from public.character_jobs where user_id = a) <> 1
  then
    raise exception 'More paid months must not promote: %', slip;
  end if;

  -- The top position is paid like any other.
  update public.character_jobs set level = 5, month_seconds = 259199 where user_id = a;
  slip := pg_temp.settle_after(interval '1 minute');
  if (slip ->> 'net_coins')::int <> 250000 or (slip ->> 'rent_coins')::int <> 89000 then
    raise exception 'The top position must be paid: %', slip;
  end if;
  update public.character_jobs set level = 1 where user_id = a;

  if (select sum(net_coins - rent_coins) + 200000 from public.payslips where user_id = a)
    <> (select coins from public.wallets where user_id = a)
  then
    raise exception 'The payslips must add up to the wallet';
  end if;
end
$$;

-- TASK-072: a promotion costs gems, goes one position up and is charged once.
update public.character_jobs set month_seconds = 7200 where user_id = '00000000-0000-4000-8000-000000000071';
set local role authenticated;
select pg_temp.expect_error($q$select public.promote_job('hospitality', 2::smallint, 10)$q$, 'insufficient_gems');
reset role;
update public.wallets set gems = 75 where user_id = '00000000-0000-4000-8000-000000000071';
set local role authenticated;
select pg_temp.expect_error($q$select public.promote_job('hospitality', 3::smallint, 10)$q$, 'position_changed');
select pg_temp.expect_error($q$select public.promote_job('technology', 2::smallint, 20)$q$, 'position_changed');
select pg_temp.expect_error($q$select public.promote_job(null, null, null)$q$, 'position_changed');
select pg_temp.expect_error($q$select public.promote_job('hospitality', 2::smallint, 1)$q$, 'price_changed');
do $$
declare
  job jsonb := public.promote_job('hospitality', 2::smallint, 10);
begin
  if job <> '{"career_id": "hospitality", "level": 2, "month_seconds": 7200, "gems_after": 65}'::jsonb then
    raise exception 'Unexpected promotion: %', job;
  end if;
end
$$;
-- The same request again: nothing is charged.
select pg_temp.expect_error($q$select public.promote_job('hospitality', 2::smallint, 10)$q$, 'position_changed');
select public.promote_job('hospitality', 3::smallint, 10);
select public.promote_job('hospitality', 4::smallint, 20);
select public.promote_job('hospitality', 5::smallint, 30);
select pg_temp.expect_error($q$select public.promote_job('hospitality', 6::smallint, 30)$q$, 'position_changed');
do $$
begin
  if (select gems from public.wallets) <> 5
    or (select count(*) from public.job_promotions) <> 4
    or (select sum(gems) from public.job_promotions) <> 70
    or (select coins from public.wallets) <> 483000
  then
    raise exception 'Promotions must add up to the gems spent and never touch the money';
  end if;
  begin
    update public.wallets set gems = 1000;
    raise exception 'authenticated UPDATE on wallets was not refused';
  exception when insufficient_privilege then
    null;
  end;
end
$$;

-- Only a real switch resets the position; the hours towards the payday are kept.
do $$
begin
  if (public.take_job('hospitality') ->> 'level')::int <> 5 then
    raise exception 'Taking the current career again must change nothing';
  end if;
  if public.take_job('health')
    <> '{"career_id": "health", "level": 1, "month_seconds": 7200}'::jsonb
  then
    raise exception 'A new career must start at the first level and keep the hours';
  end if;
end
$$;

-- B reads none of A's rows.
set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-4000-8000-000000000072';
select pg_temp.expect_error($q$select public.promote_job('hospitality', 2::smallint, 10)$q$, 'no_job');
do $$
begin
  if exists (select 1 from public.character_jobs) or exists (select 1 from public.payslips)
    or exists (select 1 from public.job_promotions)
  then
    raise exception 'RLS must hide other accounts'' jobs and payslips';
  end if;
end
$$;

reset role;
delete from auth.users where id in (
  '00000000-0000-4000-8000-000000000071',
  '00000000-0000-4000-8000-000000000072'
);
do $$
begin
  -- Only the two test accounts: a kept database has other players.
  if exists (
    select 1
      from (
        select user_id from public.character_jobs
        union all select user_id from public.payslips
        union all select user_id from public.job_promotions
      ) leftover
     where user_id in (
       '00000000-0000-4000-8000-000000000071', '00000000-0000-4000-8000-000000000072'
     )
  ) then
    raise exception 'Account deletion must cascade through jobs and payslips';
  end if;
end
$$;

rollback;

\echo 'Jobs and pay verification passed.'

-- ---------------------------------------------------------------------------
-- TASK-073: homes and rent
-- ---------------------------------------------------------------------------

\echo 'Verifying homes and rent...'

do $$
declare
  sig text;
begin
  if not (select relrowsecurity from pg_class where oid = 'public.homes'::regclass)
    or not has_table_privilege('authenticated', 'public.homes', 'SELECT')
    or has_table_privilege('authenticated', 'public.homes', 'INSERT, UPDATE, DELETE, TRUNCATE')
    or has_table_privilege('anon', 'public.homes', 'SELECT, INSERT, UPDATE, DELETE')
  then
    raise exception 'homes must have RLS, be SELECT-only for authenticated and closed to anon';
  end if;
  foreach sig in array array[
    'public.assign_home(uuid)', 'public.assign_home_for_profile()', 'public.street_residents()'
  ] loop
    if exists (
      select 1 from pg_proc p
       where p.oid = sig::regprocedure
         and (not p.prosecdef or p.proconfig is null or not ('search_path=""' = any (p.proconfig)))
    ) then
      raise exception '% must be security definer with search_path = ""', sig;
    end if;
    if has_function_privilege('anon', sig, 'EXECUTE') then
      raise exception '% must be closed to anon', sig;
    end if;
  end loop;
  if has_function_privilege('authenticated', 'public.assign_home(uuid)', 'EXECUTE')
    or not has_function_privilege('authenticated', 'public.street_residents()', 'EXECUTE')
  then
    raise exception 'authenticated must only read its street, never assign a home';
  end if;
  if exists (
    select 1 from public.profiles p
     where not exists (select 1 from public.homes h where h.user_id = p.id)
  ) then
    raise exception 'Every account must have a home';
  end if;
end
$$;

begin;

-- A kept database has other players. Inside this rolled-back transaction the test starts empty.
delete from public.homes;

insert into auth.users (id, email, email_confirmed_at)
select format('00000000-0000-4000-8000-0000000073%s', lpad(n::text, 2, '0'))::uuid,
       format('task073-%s@example.test', n), now()
  from generate_series(1, 12) n;
-- One by one, as real players arrive.
do $$
begin
  for n in 1..12 loop
    insert into public.profiles (id, display_name)
    values (format('00000000-0000-4000-8000-0000000073%s', lpad(n::text, 2, '0'))::uuid, 'Vecino ' || n);
  end loop;
end
$$;

do $$
declare
  addresses text;
begin
  select string_agg(building || '-' || unit, ' ' order by user_id) into addresses from public.homes;
  if addresses <> '1-1 1-2 1-3 1-4 1-5 2-1 2-2 2-3 2-4 2-5 3-1 3-2' then
    raise exception 'Buildings must fill up in order, five flats each: %', addresses;
  end if;

  -- A flat left empty goes to the next player, and nobody else moves.
  delete from auth.users where id = '00000000-0000-4000-8000-000000007303';
  insert into auth.users (id, email, email_confirmed_at)
  values ('00000000-0000-4000-8000-000000007313', 'task073-13@example.test', now());
  insert into public.profiles (id, display_name)
  values ('00000000-0000-4000-8000-000000007313', 'Vecino 13');
  select string_agg(building || '-' || unit, ' ' order by user_id) into addresses from public.homes;
  if addresses <> '1-1 1-2 1-4 1-5 2-1 2-2 2-3 2-4 2-5 3-1 3-2 1-3' then
    raise exception 'The free flat must be reused and the others kept: %', addresses;
  end if;

  -- Asking again changes nothing.
  perform public.assign_home('00000000-0000-4000-8000-000000007313');
  if (select count(*) from public.homes) <> 12 then
    raise exception 'An account must have one home';
  end if;
end
$$;

-- Player 1 sees the ten neighbours of buildings 1 and 2, and only its own row of the table.
set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-4000-8000-000000007301';
do $$
begin
  if (select count(*) from public.street_residents()) <> 10
    or (select max(building) from public.street_residents()) <> 2
    or (select display_name from public.street_residents() where building = 1 and unit = 3) <> 'Vecino 13'
  then
    raise exception 'street_residents must list the two buildings of the street';
  end if;
  if (select count(*) from public.homes) <> 1 then
    raise exception 'RLS must hide the homes of others';
  end if;
  begin
    update public.homes set rent_coins = 0;
    raise exception 'authenticated UPDATE on homes was not refused';
  exception when insufficient_privilege then
    null;
  end;
end
$$;
set local request.jwt.claim.sub = '00000000-0000-4000-8000-000000007312';
do $$
begin
  if (select count(*) from public.street_residents()) <> 2 then
    raise exception 'The next street must start with building 3';
  end if;
end
$$;

-- The rent never takes more than the salary.
reset role;
insert into public.character_jobs (user_id, career_id, month_seconds, last_seen_at)
values ('00000000-0000-4000-8000-000000007301', 'technology', 259199, clock_timestamp() - interval '1 minute');
update public.homes set rent_coins = 999999 where user_id = '00000000-0000-4000-8000-000000007301';
do $$
declare
  slip jsonb := public.work_settle('00000000-0000-4000-8000-000000007301');
begin
  if (slip ->> 'net_coins')::int <> 140000
    or (slip ->> 'rent_coins')::int <> 140000
    or (slip ->> 'coins_after')::bigint <> 200000
  then
    raise exception 'A payday must not take savings: %', slip;
  end if;
end
$$;

rollback;

\echo 'Homes and rent verification passed.'

-- ---------------------------------------------------------------------------
-- TASK-074: wall view
-- ---------------------------------------------------------------------------

\echo 'Verifying the wall view...'

begin;

insert into auth.users (id, email, email_confirmed_at) values
  ('00000000-0000-4000-8000-000000007401', 'task074-1@example.test', now()),
  ('00000000-0000-4000-8000-000000007402', 'task074-2@example.test', now());
insert into public.profiles (id, display_name) values
  ('00000000-0000-4000-8000-000000007401', 'Pared 1'),
  ('00000000-0000-4000-8000-000000007402', 'Pared 2');

set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-4000-8000-000000007401';
do $$
begin
  if (select wall_view from public.profiles) <> 'half' then
    raise exception 'A new account must start with half walls';
  end if;
  update public.profiles set wall_view = 'full';
  begin
    update public.profiles set wall_view = 'none';
    raise exception 'An unknown wall view was not refused';
  exception when check_violation then
    null;
  end;
end
$$;
reset role;
do $$
begin
  if (select string_agg(wall_view, ' ' order by id) from public.profiles
       where id in ('00000000-0000-4000-8000-000000007401', '00000000-0000-4000-8000-000000007402'))
    <> 'full half'
  then
    raise exception 'A player must change only their own wall view';
  end if;
end
$$;

rollback;

\echo 'Wall view verification passed.'

-- ---------------------------------------------------------------------------
-- TASK-076: home furniture
-- ---------------------------------------------------------------------------

\echo 'Verifying home furniture...'

do $$
declare
  sig text;
  tab text;
begin
  foreach tab in array array['public.home_items', 'public.home_orders'] loop
    if not (select relrowsecurity from pg_class where oid = tab::regclass)
      or not has_table_privilege('authenticated', tab, 'SELECT')
      or has_table_privilege('authenticated', tab, 'INSERT, UPDATE, DELETE, TRUNCATE')
      or has_table_privilege('anon', tab, 'SELECT, INSERT, UPDATE, DELETE')
    then
      raise exception '% must have RLS, be SELECT-only for authenticated and closed to anon', tab;
    end if;
  end loop;
  if not (select relrowsecurity from pg_class where oid = 'public.furniture_items'::regclass)
    or has_table_privilege('authenticated', 'public.furniture_items', 'SELECT, INSERT, UPDATE, DELETE')
    or has_table_privilege('anon', 'public.furniture_items', 'SELECT, INSERT, UPDATE, DELETE')
  then
    raise exception 'furniture_items must be closed to the browser';
  end if;
  foreach sig in array array[
    'public.furnish_home(uuid)', 'public.furnish_new_home()', 'public.home_layout(uuid)',
    'public.home_commit(uuid, uuid, integer, bigint, jsonb)'
  ] loop
    if exists (
      select 1 from pg_proc p
       where p.oid = sig::regprocedure
         and (not p.prosecdef or p.proconfig is null or not ('search_path=""' = any (p.proconfig)))
    ) then
      raise exception '% must be security definer with search_path = ""', sig;
    end if;
    if has_function_privilege('anon', sig, 'EXECUTE')
      or has_function_privilege('authenticated', sig, 'EXECUTE')
    then
      raise exception '% must be closed to the browser', sig;
    end if;
  end loop;
  if not has_function_privilege('service_role', 'public.home_layout(uuid)', 'EXECUTE')
    or not has_function_privilege(
      'service_role', 'public.home_commit(uuid, uuid, integer, bigint, jsonb)', 'EXECUTE')
  then
    raise exception 'The room must be able to read and save homes';
  end if;
  if exists (
    select 1 from public.homes h
     where h.layout_revision = 0
       and not exists (select 1 from public.home_items i where i.user_id = h.user_id)
  ) then
    raise exception 'Every home must be furnished';
  end if;
end
$$;

begin;

insert into auth.users (id, email, email_confirmed_at) values
  ('00000000-0000-4000-8000-000000007601', 'task076-1@example.test', now()),
  ('00000000-0000-4000-8000-000000007602', 'task076-2@example.test', now());
insert into public.profiles (id, display_name) values
  ('00000000-0000-4000-8000-000000007601', 'Mueble 1'),
  ('00000000-0000-4000-8000-000000007602', 'Mueble 2');

do $$
declare
  ana constant uuid := '00000000-0000-4000-8000-000000007601';
  bea constant uuid := '00000000-0000-4000-8000-000000007602';
  key1 constant uuid := '00000000-0000-4000-9000-000000000001';
  key2 constant uuid := '00000000-0000-4000-9000-000000000002';
  key3 constant uuid := '00000000-0000-4000-9000-000000000003';
  starter integer;
  coins_before bigint;
  buy constant jsonb := '{"moves": [], "sells": [], "buys": [
    {"sku": "microwave", "at": null}, {"sku": "plant", "at": {"x": 30, "z": 10, "rotation": 1}}]}';
  bought uuid;
  landlord uuid;
  result jsonb;

  -- [revision, total, changes, expected error]
  wrong jsonb;
begin
  select count(*) into starter from public.home_items where user_id = ana;
  if starter < 20 or exists (
    select 1 from public.home_items where user_id = ana and (x is null or paid_coins is not null)
  ) then
    raise exception 'A new home must come with the landlord''s furniture, all of it placed';
  end if;
  select coins into coins_before from public.wallets where user_id = ana;

  -- Buying: the price is the database's, and the pieces remember it.
  result := public.home_commit(ana, key1, 0, 8995 + 3995, buy);
  if (result ->> 'revision')::int <> 1
    or (result ->> 'coinsAfter')::bigint <> coins_before - 12990
    or jsonb_array_length(result -> 'items') <> starter + 2
    or (select paid_coins from public.home_items where user_id = ana and sku = 'microwave') <> 8995
    or (select x is not null from public.home_items where user_id = ana and sku = 'microwave')
    or not result -> 'items' @> '[{"sku": "plant", "at": {"x": 30, "z": 10, "rotation": 1}, "paidCoins": 3995}]'
  then
    raise exception 'home_commit must charge and place what was bought: %', result;
  end if;

  -- The same request again: the same answer and no second charge.
  result := public.home_commit(ana, key1, 0, 8995 + 3995, buy);
  if (result ->> 'coinsAfter')::bigint <> coins_before - 12990
    or jsonb_array_length(result -> 'items') <> starter + 2
  then
    raise exception 'A repeated save must not charge twice: %', result;
  end if;

  select id into bought from public.home_items where user_id = ana and sku = 'microwave';
  select id into landlord from public.home_items where user_id = ana and paid_coins is null limit 1;

  -- Everything refused leaves the home and the wallet as they were.
  for wrong in select * from jsonb_array_elements(jsonb_build_array(
    jsonb_build_array(0, 3995, '{"buys": [{"sku": "plant", "at": null}]}'::jsonb, 'stale_layout'),
    jsonb_build_array(1, 1, '{"buys": [{"sku": "plant", "at": null}]}'::jsonb, 'price_changed'),
    jsonb_build_array(1, 0, '{"buys": [{"sku": "gold", "at": null}]}'::jsonb, 'unknown_sku'),
    jsonb_build_array(1, 0, jsonb_build_object('sells', jsonb_build_array(landlord)), 'not_sellable'),
    jsonb_build_array(1, -8545, jsonb_build_object('sells', jsonb_build_array(bought, bought)), 'unknown_item'),
    jsonb_build_array(1, 0, jsonb_build_object('sells', jsonb_build_array(gen_random_uuid())), 'unknown_item'),
    jsonb_build_array(1, 0, jsonb_build_object('moves', jsonb_build_array(
      jsonb_build_object('id', gen_random_uuid(), 'at', null))), 'unknown_item'),
    jsonb_build_array(1, 79900 * 4, jsonb_build_object('buys', (
      select jsonb_agg(jsonb_build_object('sku', 'fridge-steel', 'at', null)) from generate_series(1, 4)
    )), 'insufficient_funds'),
    jsonb_build_array(1, 2495 * 75, jsonb_build_object('buys', (
      select jsonb_agg(jsonb_build_object('sku', 'table-lamp', 'at', null)) from generate_series(1, 75)
    )), 'too_many_items')
  )) loop
    begin
      perform public.home_commit(
        ana, key2, (wrong ->> 0)::int, (wrong ->> 1)::bigint, wrong -> 2);
      raise exception 'not refused';
    exception when raise_exception then
      if sqlerrm <> wrong ->> 3 then
        raise exception 'home_commit raised % instead of %', sqlerrm, wrong ->> 3;
      end if;
    end;
  end loop;
  begin
    perform public.home_commit(ana, key1, 1, 0, '{"moves": []}');
    raise exception 'not refused';
  exception when raise_exception then
    if sqlerrm <> 'idempotency_key_reused' then
      raise exception 'A key must name one request: %', sqlerrm;
    end if;
  end;
  -- Another player's piece is not there for Bea.
  begin
    perform public.home_commit(
      bea, key2, 0, -8545, jsonb_build_object('sells', jsonb_build_array(bought)));
    raise exception 'not refused';
  exception when raise_exception then
    if sqlerrm <> 'unknown_item' then
      raise exception 'Bea must not sell the furniture of Ana: %', sqlerrm;
    end if;
  end;
  if (select coins from public.wallets where user_id = ana) <> coins_before - 12990
    or (select count(*) from public.home_items where user_id = ana) <> starter + 2
    or (select layout_revision from public.homes where user_id = ana) <> 1
    or (select count(*) from public.home_orders where user_id = ana) <> 1
  then
    raise exception 'A refused save must change nothing';
  end if;

  -- Selling gives back 95 % of the price paid, whatever the piece costs today; moving is free.
  update public.furniture_items set price_coins = 50000 where sku = 'microwave';
  result := public.home_commit(ana, key3, 1, -8545, jsonb_build_object(
    'sells', jsonb_build_array(bought),
    'moves', jsonb_build_array(jsonb_build_object('id', landlord, 'at', null))));
  if (result ->> 'coinsAfter')::bigint <> coins_before - 12990 + 8545
    or exists (select 1 from public.home_items where id = bought)
    or (select x is not null from public.home_items where id = landlord)
    or (select sold_coins from public.home_orders where user_id = ana and idempotency_key = key3) <> 8545
  then
    raise exception 'Selling must credit 95 %% of the price paid: %', result;
  end if;
end
$$;

-- Each player reads its own furniture, and writes none.
set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-4000-8000-000000007602';
do $$
begin
  if exists (select 1 from public.home_items where user_id <> '00000000-0000-4000-8000-000000007602')
    or not exists (select 1 from public.home_items)
    or exists (select 1 from public.home_orders)
  then
    raise exception 'RLS must show each player its own furniture only';
  end if;
  begin
    update public.home_items set paid_coins = 999999;
    raise exception 'authenticated UPDATE on home_items was not refused';
  exception when insufficient_privilege then
    null;
  end;
end
$$;

rollback;

\echo 'Home furniture verification passed.'

-- ---------------------------------------------------------------------------
-- TASK-077: walls and finishes
-- ---------------------------------------------------------------------------

\echo 'Verifying walls and finishes...'

do $$
declare
  sig text;
begin
  if not (select relrowsecurity from pg_class where oid = 'public.home_works'::regclass)
    or has_table_privilege('authenticated', 'public.home_works', 'SELECT, INSERT, UPDATE, DELETE')
    or has_table_privilege('anon', 'public.home_works', 'SELECT, INSERT, UPDATE, DELETE')
  then
    raise exception 'home_works must be closed to the browser';
  end if;
  foreach sig in array array[
    'public.starter_structure()', 'public.is_home_structure(jsonb)',
    'public.decode_home_layer(text)', 'public.home_works_cost(jsonb, jsonb)'
  ] loop
    if has_function_privilege('anon', sig, 'EXECUTE')
      or has_function_privilege('authenticated', sig, 'EXECUTE')
    then
      raise exception '% must be closed to the browser', sig;
    end if;
  end loop;
  if exists (select 1 from public.homes where layout_revision = 0
               and structure is distinct from public.starter_structure())
  then
    raise exception 'Every home must start with the walls of the landlord';
  end if;
  if public.decode_home_layer('a3b.2') <> 'aaab..' then
    raise exception 'decode_home_layer must undo encodeLayer';
  end if;
end
$$;

begin;

insert into auth.users (id, email, email_confirmed_at) values
  ('00000000-0000-4000-8000-000000007701', 'task077-1@example.test', now());
insert into public.profiles (id, display_name) values
  ('00000000-0000-4000-8000-000000007701', 'Obra 1');

do $$
declare
  ana constant uuid := '00000000-0000-4000-8000-000000007701';
  key1 constant uuid := '00000000-0000-4000-9000-000000000071';
  key2 constant uuid := '00000000-0000-4000-9000-000000000072';
  old constant jsonb := public.starter_structure();
  coins_before bigint;
  walls text := old ->> 'wallsZ';
  faces text := old ->> 'facesZ';
  floor_after text;
  -- A wall on line 26 from row 14 to 26: brick on its east side and new paint on the other.
  first constant integer := (26 - 1) * 26 + 14 + 1;
  cost bigint;
  changes jsonb;
  result jsonb;
  wrong jsonb;
begin
  walls := overlay(walls placing 'wwwwDdddwwww' from first for 12);
  for z in 14..25 loop
    faces := overlay(faces placing 'au' from z * 40 + 25 + 1 for 2);
  end loop;
  -- 81 cells of white marble, which are 5.0625 square metres.
  floor_after := replace(old ->> 'floor', 'l', 'm');
  changes := jsonb_build_object('structure', jsonb_build_object(
    'wallsZ', walls, 'facesZ', faces, 'floor', floor_after));
  cost := 12 * 2750 + 24000 + round(4200 * 12 * 0.675) + 48094;

  update public.wallets set coins = 200000 where user_id = ana returning coins into coins_before;
  result := public.home_commit(ana, key1, 0, cost, changes);
  if (result ->> 'coinsAfter')::bigint <> coins_before - cost
    or (result ->> 'revision')::int <> 1
    or result -> 'structure' ->> 'wallsZ' <> walls
    or result -> 'structure' ->> 'wallsX' <> old ->> 'wallsX'
    or (select works_coins from public.home_orders where user_id = ana) <> cost
  then
    raise exception 'home_commit must charge for the works: % of %', result ->> 'coinsAfter', cost;
  end if;
  result := public.home_commit(ana, key1, 0, cost, changes);
  if (result ->> 'coinsAfter')::bigint <> coins_before - cost then
    raise exception 'Repeated works must not be charged twice';
  end if;

  -- Refused: a price that is not the one, a finish nobody sells, a layer cut short, no money.
  for wrong in select * from jsonb_array_elements(jsonb_build_array(
    jsonb_build_array(0, '{"structure": {"floor": "a1040"}}'::jsonb, 'price_changed'),
    jsonb_build_array(0, '{"structure": {"floor": "?1040"}}'::jsonb, 'unknown_finish'),
    jsonb_build_array(0, '{"structure": {"floor": "a1039"}}'::jsonb, 'invalid_structure'),
    jsonb_build_array(0, '{"structure": {"ceiling": "a1040"}}'::jsonb, 'invalid_structure'),
    jsonb_build_array(9500 * 65, '{"structure": {"floor": "n1040"}}'::jsonb, 'insufficient_funds')
  )) loop
    begin
      perform public.home_commit(ana, key2, 1, (wrong ->> 0)::bigint, wrong -> 1);
      raise exception 'not refused';
    exception when raise_exception then
      if sqlerrm <> wrong ->> 2 then
        raise exception 'home_commit raised % instead of %', sqlerrm, wrong ->> 2;
      end if;
    end;
  end loop;
  if (select structure ->> 'floor' from public.homes where user_id = ana) <> floor_after
    or (select coins from public.wallets where user_id = ana) <> coins_before - cost
  then
    raise exception 'Refused works must change nothing';
  end if;

  -- Pulling the wall down is paid too, and nothing comes back.
  result := public.home_commit(ana, key2, 1, 12 * 1125, jsonb_build_object(
    'structure', jsonb_build_object('wallsZ', old ->> 'wallsZ', 'facesZ', old ->> 'facesZ')));
  if (result ->> 'coinsAfter')::bigint <> coins_before - cost - 12 * 1125 then
    raise exception 'Demolition must be charged: %', result ->> 'coinsAfter';
  end if;
end
$$;

rollback;

\echo 'Walls and finishes verification passed.'

-- ---------------------------------------------------------------------------
-- TASK-080: what an account writes about itself is bounded
-- ---------------------------------------------------------------------------

\echo 'Verifying the limits of what an account writes...'

begin;

insert into auth.users (id, email, email_confirmed_at) values
  ('00000000-0000-4000-8000-000000008001', 'task080-1@example.test', now());

set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-4000-8000-000000008001';

do $$
declare
  ana constant uuid := '00000000-0000-4000-8000-000000008001';
  bad text;
begin
  insert into public.profiles (id, display_name) values (ana, 'Núria Peña-2');
  insert into public.characters (user_id) values (ana);
  foreach bad in array array[
    E'An\u202Ea', E'An\u200Ba', E'An\u0007a', E'An\nna', '<b>Ana</b>'
  ] loop
    begin
      update public.profiles set display_name = bad where id = ana;
      raise exception 'not refused: %', bad;
    exception when check_violation then
      null;
    end;
  end loop;
  begin
    update public.characters
       set appearance = jsonb_build_object('x', repeat('a', 3000))
     where user_id = ana;
    raise exception 'An appearance of any size must not be stored';
  exception when check_violation then
    null;
  end;
end
$$;

rollback;

\echo 'Limits of what an account writes verified.'

-- ---------------------------------------------------------------------------
-- TASK-082: workers bring what is bought
-- ---------------------------------------------------------------------------

\echo 'Verifying home delivery...'

do $$
begin
  if has_function_privilege('anon', 'public.home_delivery(uuid)', 'EXECUTE')
    or not has_function_privilege('authenticated', 'public.home_delivery(uuid)', 'EXECUTE')
    or (select prosecdef from pg_proc where oid = 'public.home_delivery(uuid)'::regprocedure)
  then
    raise exception 'home_delivery must run with the rights of the player who calls it';
  end if;
  if has_function_privilege('anon', 'public.home_delivery_start(uuid, jsonb)', 'EXECUTE')
    or has_function_privilege('authenticated', 'public.home_delivery_start(uuid, jsonb)', 'EXECUTE')
    or not has_function_privilege('service_role', 'public.home_delivery_start(uuid, jsonb)', 'EXECUTE')
  then
    raise exception 'Only the room may let the workers in';
  end if;
  if exists (select 1 from public.home_items where paid_coins is null and installed_at is null) then
    raise exception 'What the landlord leaves is never on order';
  end if;
end
$$;

begin;

insert into auth.users (id, email, email_confirmed_at) values
  ('00000000-0000-4000-8000-000000008201', 'task082-1@example.test', now()),
  ('00000000-0000-4000-8000-000000008202', 'task082-2@example.test', now());
insert into public.profiles (id, display_name) values
  ('00000000-0000-4000-8000-000000008201', 'Pedido 1'),
  ('00000000-0000-4000-8000-000000008202', 'Pedido 2');

do $$
declare
  ana constant uuid := '00000000-0000-4000-8000-000000008201';
  plant uuid;
  lamp uuid;
  result jsonb;
  wrong jsonb;
begin
  if public.home_layout(ana) -> 'delivery' <> 'null'::jsonb then
    raise exception 'A new home expects nobody';
  end if;
  result := public.home_commit(ana, gen_random_uuid(), 0, 3995 + 2495, '{"buys": [
    {"sku": "plant", "at": {"x": 30, "z": 10, "rotation": 0}}, {"sku": "table-lamp", "at": null}]}');
  select id into plant from public.home_items where user_id = ana and sku = 'plant' and paid_coins is not null;
  select id into lamp from public.home_items where user_id = ana and sku = 'table-lamp' and paid_coins is not null;
  -- What is stored on order waits for a place.
  if result -> 'delivery' <> jsonb_build_object('arrivesInMs', 10000, 'elapsedMs', null,
       'items', jsonb_build_array(jsonb_build_object('id', plant, 'readyInMs', null)))
  then
    raise exception 'Buying must send the workers: %', result -> 'delivery';
  end if;

  begin
    perform public.home_delivery_start(ana, jsonb_build_array(jsonb_build_object('id', plant, 'seconds', 30)));
    raise exception 'not refused';
  exception when raise_exception then
    if sqlerrm <> 'workers_on_the_way' then
      raise exception 'Nobody can come in before arriving: %', sqlerrm;
    end if;
  end;
  -- Moving what is on order, or taking the other piece out, does not delay who is already there.
  update public.homes set delivery_arrives_at = now() - interval '1 hour' where user_id = ana;
  result := public.home_commit(ana, gen_random_uuid(), 1, 0, jsonb_build_object('moves', jsonb_build_array(
    jsonb_build_object('id', lamp, 'at', '{"x": 0, "z": 11, "rotation": 0}'::jsonb),
    jsonb_build_object('id', plant, 'at', '{"x": 30, "z": 11, "rotation": 0}'::jsonb))));
  if (result -> 'delivery' ->> 'arrivesInMs')::bigint <> 0
    or jsonb_array_length(result -> 'delivery' -> 'items') <> 2
  then
    raise exception 'The workers must keep waiting: %', result -> 'delivery';
  end if;

  for wrong in select * from jsonb_array_elements(jsonb_build_array(
    '[]'::jsonb,
    jsonb_build_array(jsonb_build_object('id', plant, 'seconds', 30)),
    jsonb_build_array(jsonb_build_object('id', plant, 'seconds', 30), jsonb_build_object('id', lamp, 'seconds', 0)),
    jsonb_build_array(jsonb_build_object('id', plant, 'seconds', 30), jsonb_build_object('id', lamp, 'seconds', 40),
      jsonb_build_object('id', gen_random_uuid(), 'seconds', 40))
  )) loop
    begin
      perform public.home_delivery_start(ana, wrong);
      raise exception 'not refused';
    exception when raise_exception then
      if sqlerrm <> 'wrong_items' then
        raise exception 'home_delivery_start raised % for %', sqlerrm, wrong;
      end if;
    end;
  end loop;

  result := public.home_delivery_start(ana, jsonb_build_array(
    jsonb_build_object('id', plant, 'seconds', 30.25), jsonb_build_object('id', lamp, 'seconds', 40)));
  if result -> 'delivery' ->> 'elapsedMs' <> '0'
    or not result -> 'delivery' -> 'items' @> jsonb_build_array(jsonb_build_object('id', plant, 'readyInMs', 30250))
    or public.home_delivery_start(ana, '[]') -> 'delivery' <> result -> 'delivery'
  then
    raise exception 'The work must start once: %', result -> 'delivery';
  end if;
  begin
    perform public.home_commit(ana, gen_random_uuid(), 2, 0, '{"moves": []}');
    raise exception 'not refused';
  exception when raise_exception then
    if sqlerrm <> 'delivery_running' then
      raise exception 'Nothing is saved while they work: %', sqlerrm;
    end if;
  end;

  -- An hour later it is all there, with nothing to run, and the home can change again.
  update public.home_items set installed_at = installed_at - interval '1 hour' where user_id = ana;
  update public.homes set delivery_started_at = delivery_started_at - interval '1 hour' where user_id = ana;
  if public.home_layout(ana) -> 'delivery' <> 'null'::jsonb then
    raise exception 'A finished delivery must end: %', public.home_layout(ana) -> 'delivery';
  end if;
  begin
    perform public.home_delivery_start('00000000-0000-4000-8000-000000008202', '[]');
    raise exception 'not refused';
  exception when raise_exception then
    if sqlerrm <> 'no_delivery' then
      raise exception 'Without an order nobody comes: %', sqlerrm;
    end if;
  end;
  result := public.home_commit(ana, gen_random_uuid(), 2, 3995,
    '{"buys": [{"sku": "plant", "at": {"x": 30, "z": 20, "rotation": 0}}]}');
  if jsonb_array_length(result -> 'delivery' -> 'items') <> 1
    or result -> 'delivery' -> 'elapsedMs' <> 'null'::jsonb
    or result -> 'delivery' ->> 'arrivesInMs' <> '10000'
  then
    raise exception 'The next purchase must be another visit: %', result -> 'delivery';
  end if;
end
$$;

-- Each player sees their own workers only.
set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-4000-8000-000000008202';
do $$
begin
  if public.home_delivery('00000000-0000-4000-8000-000000008201') is not null then
    raise exception 'RLS must hide the delivery of another player';
  end if;
end
$$;
set local request.jwt.claim.sub = '00000000-0000-4000-8000-000000008201';
do $$
begin
  if public.home_delivery('00000000-0000-4000-8000-000000008201') is null then
    raise exception 'A player must see their own delivery';
  end if;
end
$$;

rollback;

\echo 'Home delivery verification passed.'

-- ---------------------------------------------------------------------------
-- TASK-084: furniture is put together, by workers for a fee or by the player
-- ---------------------------------------------------------------------------

\echo 'Verifying furniture assembly...'

do $$
declare
  name text;
begin
  foreach name in array array[
    'public.home_assembly_start(uuid, uuid)',
    'public.home_assembly_save(uuid, uuid, integer, boolean)',
    'public.home_assembly_call(uuid, uuid, uuid, bigint)'
  ] loop
    if has_function_privilege('anon', name, 'EXECUTE')
      or has_function_privilege('authenticated', name, 'EXECUTE')
      or not has_function_privilege('service_role', name, 'EXECUTE')
    then
      raise exception 'Only the room may call %', name;
    end if;
    if not (select p.prosecdef and p.proconfig @> array['search_path=""']
              from pg_proc p where p.oid = name::regprocedure)
    then
      raise exception '% needs a fixed search_path', name;
    end if;
  end loop;
  if has_function_privilege('authenticated', 'public.assembly_fee(integer)', 'EXECUTE') then
    raise exception 'The fee is worked out by the server only';
  end if;
  if public.assembly_fee(44900) <> 6735 or public.assembly_fee(4995) <> 1000
    or public.assembly_fee(8995) <> 1349
  then
    raise exception 'The assembly costs 15 per cent, and 10 euros at least';
  end if;
  -- What there was before has nothing to put together.
  if exists (select 1 from public.home_items where paid_coins is null and assembly_by is not null) then
    raise exception 'What the landlord leaves is built';
  end if;
end
$$;

begin;

insert into auth.users (id, email, email_confirmed_at) values
  ('00000000-0000-4000-8000-000000008401', 'task084-1@example.test', now()),
  ('00000000-0000-4000-8000-000000008402', 'task084-2@example.test', now());
insert into public.profiles (id, display_name) values
  ('00000000-0000-4000-8000-000000008401', 'Montaje 1'),
  ('00000000-0000-4000-8000-000000008402', 'Montaje 2');

-- What a call raises, or 'nothing'.
create function pg_temp.error_of(p_call text)
returns text
language plpgsql
as $$
begin
  execute p_call;
  return 'nothing';
exception when raise_exception then
  return sqlerrm;
end;
$$;

do $$
declare
  ana constant uuid := '00000000-0000-4000-8000-000000008401';
  eva constant uuid := '00000000-0000-4000-8000-000000008402';
  key constant uuid := gen_random_uuid();
  call_key constant uuid := gen_random_uuid();
  buys constant jsonb := '[
    {"sku": "dining-chair", "at": {"x": 30, "z": 10, "rotation": 0}},
    {"sku": "coffee-table", "at": {"x": 30, "z": 14, "rotation": 0}},
    {"sku": "plant", "at": {"x": 34, "z": 10, "rotation": 0}}]';
  coins_before bigint;
  coins_now bigint;
  chair uuid;
  tab uuid;
  plant uuid;
  result jsonb;
  raised text;
begin
  update public.wallets set coins = 100000 where user_id in (ana, eva);
  coins_before := 100000;

  -- The fee is part of the total, only for what is asked, and never for what comes whole.
  raised := pg_temp.error_of(format('select public.home_commit(%L, gen_random_uuid(), 0, %s, %L)',
    ana, 4995 + 8995 + 3995, jsonb_build_object('buys', buys, 'assembly', '[0]'::jsonb)));
  if raised <> 'price_changed' then
    raise exception 'A ticket without the fee must be refused: %', raised;
  end if;
  raised := pg_temp.error_of(format('select public.home_commit(%L, gen_random_uuid(), 0, %s, %L)',
    ana, 4995 + 8995 + 3995 + 1000, jsonb_build_object('buys', buys, 'assembly', '[2]'::jsonb)));
  if raised <> 'nothing_to_assemble' then
    raise exception 'A plant comes whole: %', raised;
  end if;
  result := public.home_commit(ana, key, 0, 4995 + 8995 + 3995 + 1000,
    jsonb_build_object('buys', buys, 'assembly', '[0]'::jsonb));
  if (result ->> 'coinsAfter')::bigint <> coins_before - 18985
    or (select (bought_coins, assembly_coins) from public.home_orders where idempotency_key = key)
         is distinct from (17985, 1000)
  then
    raise exception 'The chair and its assembly must be charged: %', result ->> 'coinsAfter';
  end if;
  select id into chair from public.home_items where user_id = ana and sku = 'dining-chair' and paid_coins is not null;
  select id into tab from public.home_items where user_id = ana and sku = 'coffee-table' and paid_coins is not null;
  select id into plant from public.home_items where user_id = ana and sku = 'plant' and paid_coins is not null;
  if result -> 'assembly' <> jsonb_build_object(
       chair, '{"by": "workers", "done": 0}'::jsonb, tab, '{"by": "player", "done": 0}'::jsonb)
  then
    raise exception 'Each piece must know who builds it: %', result -> 'assembly';
  end if;

  -- Nobody works on a box that has not come.
  if pg_temp.error_of(format('select public.home_assembly_start(%L, %L)', ana, tab)) <> 'nothing_to_assemble'
    or pg_temp.error_of(format('select public.home_assembly_call(%L, gen_random_uuid(), %L, 1349)', ana, tab))
         <> 'nothing_to_assemble'
  then
    raise exception 'A box on the road cannot be built';
  end if;
  update public.homes set delivery_arrives_at = now() - interval '1 minute' where user_id = ana;
  perform public.home_delivery_start(ana, jsonb_build_array(
    jsonb_build_object('id', chair, 'seconds', 30), jsonb_build_object('id', tab, 'seconds', 8),
    jsonb_build_object('id', plant, 'seconds', 30)));
  if pg_temp.error_of(format('select public.home_assembly_call(%L, gen_random_uuid(), %L, 1349)', ana, tab))
       <> 'delivery_running'
  then
    raise exception 'The workers finish first';
  end if;
  update public.home_items set installed_at = now() - interval '1 minute' where user_id = ana;

  -- Only the owner, only a box, and only with time for each step.
  if pg_temp.error_of(format('select public.home_assembly_start(%L, %L)', eva, tab)) <> 'nothing_to_assemble'
    or pg_temp.error_of(format('select public.home_assembly_start(%L, %L)', ana, chair)) <> 'nothing_to_assemble'
    or pg_temp.error_of(format('select public.home_assembly_start(%L, %L)', ana, plant)) <> 'nothing_to_assemble'
    or pg_temp.error_of(format('select public.home_assembly_save(%L, %L, 1, true)', ana, tab)) <> 'not_assembling'
  then
    raise exception 'Only a box of the player can be built';
  end if;
  if public.home_assembly_start(ana, tab) <> 0 then
    raise exception 'A new box has no steps done';
  end if;
  if pg_temp.error_of(format('select public.home_assembly_save(%L, %L, 1, true)', ana, tab)) <> 'too_fast' then
    raise exception 'A step takes its time';
  end if;
  update public.home_items set assembly_started_at = now() - interval '16 seconds' where id = tab;
  if pg_temp.error_of(format('select public.home_assembly_save(%L, %L, 3, true)', ana, tab)) <> 'too_fast'
    or pg_temp.error_of(format('select public.home_assembly_save(%L, %L, 9, true)', ana, tab)) <> 'too_fast'
    or pg_temp.error_of(format('select public.home_assembly_save(%L, %L, null, true)', ana, tab)) <> 'too_fast'
    or pg_temp.error_of(format('select public.home_assembly_save(%L, %L, 2, true)', eva, tab)) <> 'not_assembling'
  then
    raise exception 'The database must count the time too';
  end if;
  perform public.home_assembly_save(ana, tab, 2, true);
  -- The second that was left counts for the third step, and what was done cannot be undone.
  if (select now() - assembly_started_at from public.home_items where id = tab) <> interval '1 second'
    or pg_temp.error_of(format('select public.home_assembly_save(%L, %L, 1, true)', ana, tab)) <> 'too_fast'
  then
    raise exception 'The clock must go on from the last step';
  end if;
  perform public.home_assembly_save(ana, tab, 2, false);
  if (select (assembly_by, assembly_done, assembly_started_at is null) from public.home_items where id = tab)
       is distinct from ('player'::text, 2::smallint, true)
  then
    raise exception 'Stopping must keep the steps';
  end if;

  -- Calling workers later is paid once, with the fee of the database, and goes on from there.
  if pg_temp.error_of(format('select public.home_assembly_call(%L, gen_random_uuid(), %L, 1)', ana, tab))
       <> 'price_changed'
    or pg_temp.error_of(format('select public.home_assembly_call(%L, gen_random_uuid(), %L, 1349)', eva, tab))
       <> 'nothing_to_assemble'
  then
    raise exception 'The fee is the one of the database';
  end if;
  update public.wallets set coins = 1348 where user_id = ana;
  if pg_temp.error_of(format('select public.home_assembly_call(%L, gen_random_uuid(), %L, 1349)', ana, tab))
       <> 'insufficient_funds'
    or (select assembly_by from public.home_items where id = tab) <> 'player'
  then
    raise exception 'Without money nothing changes';
  end if;
  update public.wallets set coins = 5000 where user_id = ana;
  result := public.home_assembly_call(ana, call_key, tab, 1349);
  if (result ->> 'coinsAfter')::bigint <> 3651
    or (result ->> 'revision')::integer <> 2
    or result -> 'assembly' -> tab::text <> '{"by": "called-workers", "done": 2}'::jsonb
    or result -> 'delivery' <> jsonb_build_object('arrivesInMs', 10000, 'elapsedMs', null,
         'items', jsonb_build_array(jsonb_build_object('id', tab, 'readyInMs', null)))
  then
    raise exception 'Workers must come for the rest: %', result;
  end if;
  if (public.home_assembly_call(ana, call_key, tab, 1349) ->> 'coinsAfter')::bigint <> 3651
    or pg_temp.error_of(format('select public.home_assembly_call(%L, %L, %L, 1348)', ana, call_key, tab))
         <> 'idempotency_key_reused'
    or pg_temp.error_of(format('select public.home_assembly_call(%L, gen_random_uuid(), %L, 1349)', ana, tab))
         <> 'nothing_to_assemble'
    or pg_temp.error_of(format('select public.home_assembly_start(%L, %L)', ana, tab)) <> 'nothing_to_assemble'
  then
    raise exception 'It must be charged once, and left to the workers';
  end if;
  select coins into coins_now from public.wallets where user_id = ana;
  if coins_now <> 3651 then
    raise exception 'A repeated call must not be charged: %', coins_now;
  end if;

  -- Selling gives back 95 per cent of the piece and nothing of the assembly.
  result := public.home_commit(ana, gen_random_uuid(), 2, -(4745 + 8545),
    jsonb_build_object('sells', jsonb_build_array(chair, tab)));
  if (result ->> 'coinsAfter')::bigint <> 3651 + 4745 + 8545 then
    raise exception 'The assembly is never paid back: %', result ->> 'coinsAfter';
  end if;
end
$$;

-- The player builds a chair to the end, and it is like any other from then on.
do $$
declare
  eva constant uuid := '00000000-0000-4000-8000-000000008402';
  chair uuid;
  other uuid;
begin
  perform public.home_commit(eva, gen_random_uuid(), 0, 2 * 4995, '{"buys": [
    {"sku": "dining-chair", "at": {"x": 30, "z": 10, "rotation": 0}},
    {"sku": "dining-chair", "at": {"x": 33, "z": 10, "rotation": 0}}]}');
  select min(id::text)::uuid, max(id::text)::uuid into chair, other
    from public.home_items where user_id = eva and paid_coins is not null;
  update public.home_items set installed_at = now() where user_id = eva;
  perform public.home_assembly_start(eva, other);
  perform public.home_assembly_start(eva, chair);
  if (select count(*) from public.home_items where user_id = eva and assembly_started_at is not null) <> 1 then
    raise exception 'One box at a time';
  end if;
  update public.home_items set assembly_started_at = now() - interval '1 hour' where id = chair;
  perform public.home_assembly_save(eva, chair, 6, true);
  if (select num_nulls(assembly_by, assembly_done, assembly_started_at) from public.home_items where id = chair) <> 3
    or public.home_layout(eva) -> 'assembly' ? chair::text
  then
    raise exception 'A finished piece has nothing left to do';
  end if;
  -- Saving other changes stops whoever is at a box.
  perform public.home_assembly_start(eva, other);
  perform public.home_commit(eva, gen_random_uuid(), 1, 0, '{}');
  if exists (select 1 from public.home_items where user_id = eva and assembly_started_at is not null) then
    raise exception 'A save must stop the assembly';
  end if;
end
$$;

-- The browser reads its own boxes and writes none.
set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-4000-8000-000000008402';
do $$
begin
  if (select count(*) from public.home_items where assembly_by = 'player') <> 1 then
    raise exception 'A player reads their own boxes only';
  end if;
  begin
    update public.home_items set assembly_by = null, assembly_done = null;
    raise exception 'not refused';
  exception when insufficient_privilege then
    null;
  end;
end
$$;

rollback;

\echo 'Furniture assembly verification passed.'

-- ---------------------------------------------------------------------------
-- TASK-086: the terrace
-- ---------------------------------------------------------------------------

\echo 'Verifying the terrace...'

begin;

insert into auth.users (id, email, email_confirmed_at) values
  ('00000000-0000-4000-8000-000000008601', 'task086-1@example.test', now());
insert into public.profiles (id, display_name) values
  ('00000000-0000-4000-8000-000000008601', 'Terraza 1');

do $$
declare
  eva constant uuid := '00000000-0000-4000-8000-000000008601';
  result jsonb;
  place record;
begin
  -- A new flat leaves the door to the terrace free.
  if exists (
    select 1 from public.home_items i
     where i.user_id = eva and i.x between 0 and 3 and i.z between 9 and 12
  ) or (select i.z from public.home_items i where i.user_id = eva and i.sku = 'wardrobe') <> 21 then
    raise exception 'The furniture of a new flat must leave the door to the terrace free';
  end if;
  if has_function_privilege('authenticated', 'public.furnish_home(uuid)', 'EXECUTE') then
    raise exception 'furnish_home must stay closed to the browser';
  end if;

  result := public.home_commit(eva, gen_random_uuid(), 0, 3995,
    '{"buys": [{"sku": "plant", "at": {"x": -8, "z": 2, "rotation": 0}}]}');
  if not result -> 'items' @> '[{"sku": "plant", "at": {"x": -8, "z": 2, "rotation": 0}}]' then
    raise exception 'A plant must stand on the terrace: %', result;
  end if;

  -- Over the street, in the wall, and at both sides of the terrace.
  for place in select * from (values (-9, 10), (-1, 10), (-5, 1), (-5, 24), (40, 10)) as p (x, z) loop
    begin
      perform public.home_commit(eva, gen_random_uuid(), 1, 3995, jsonb_build_object('buys',
        jsonb_build_array(jsonb_build_object('sku', 'plant', 'at',
          jsonb_build_object('x', place.x, 'z', place.z, 'rotation', 0)))));
      raise exception 'not refused';
    exception when check_violation then
      null;
    end;
  end loop;
end
$$;

rollback;

\echo 'Terrace verification passed.'

-- ---------------------------------------------------------------------------
-- TASK-087: the kitchen
-- ---------------------------------------------------------------------------

\echo 'Verifying the kitchen...'

do $$
declare
  name text;
begin
  foreach name in array array[
    'public.recipes', 'public.player_clocks', 'public.home_cook_orders', 'public.home_cooking',
    'public.home_dishes', 'public.home_servings', 'public.home_plates'
  ] loop
    if not (select relrowsecurity from pg_class where oid = name::regclass)
      or has_table_privilege('authenticated', name, 'SELECT, INSERT, UPDATE, DELETE')
      or has_table_privilege('anon', name, 'SELECT, INSERT, UPDATE, DELETE')
    then
      raise exception '% must be closed to the browser', name;
    end if;
  end loop;
  foreach name in array array[
    'public.online_tick(uuid, boolean)',
    'public.home_kitchen(uuid)',
    'public.home_cook_start(uuid, uuid, text, integer, bigint)',
    'public.home_cook_resume(uuid)',
    'public.home_cook_save(uuid, integer, boolean)',
    'public.home_cook_discard(uuid)',
    'public.home_dish_store(uuid, uuid)',
    'public.home_dish_discard(uuid, uuid)',
    'public.home_dish_serve(uuid, uuid)',
    'public.home_plate_leave(uuid, uuid, real, real)',
    'public.home_plate_wash(uuid, uuid)',
    'public.consume_order(uuid, text, uuid)'
  ] loop
    if has_function_privilege('anon', name, 'EXECUTE')
      or has_function_privilege('authenticated', name, 'EXECUTE')
      or not has_function_privilege('service_role', name, 'EXECUTE')
    then
      raise exception 'Only the room may call %', name;
    end if;
    if not (select p.prosecdef and p.proconfig @> array['search_path=""']
              from pg_proc p where p.oid = name::regprocedure)
    then
      raise exception '% needs a fixed search_path', name;
    end if;
  end loop;
  if has_function_privilege('authenticated', 'public.online_ms(uuid)', 'EXECUTE')
    or has_function_privilege('authenticated', 'public.lock_kitchen(uuid)', 'EXECUTE')
  then
    raise exception 'The helpers of the kitchen are of nobody';
  end if;
end
$$;

begin;

insert into auth.users (id, email, email_confirmed_at) values
  ('00000000-0000-4000-8000-000000008701', 'task087-1@example.test', now()),
  ('00000000-0000-4000-8000-000000008702', 'task087-2@example.test', now());
insert into public.profiles (id, display_name) values
  ('00000000-0000-4000-8000-000000008701', 'Cocina 1'),
  ('00000000-0000-4000-8000-000000008702', 'Cocina 2');

-- What a call raises, or 'nothing'.
create function pg_temp.error_of(p_call text)
returns text
language plpgsql
as $$
begin
  execute p_call;
  return 'nothing';
exception when raise_exception then
  return sqlerrm;
end;
$$;

-- Paying, and the time of the work. now() stands still in a transaction: the tests move the clocks back.
do $$
declare
  ana constant uuid := '00000000-0000-4000-8000-000000008701';
  eva constant uuid := '00000000-0000-4000-8000-000000008702';
  key constant uuid := gen_random_uuid();
  result jsonb;
  call text;
  expected text;
begin
  update public.wallets set coins = 1500 where user_id = ana;
  for call, expected in select * from (values
    ('''caviar'', 2, 100', 'unknown_recipe'),
    ('''roast-chicken'', 3, 840', 'invalid_servings'),
    ('''roast-chicken'', null, 840', 'invalid_servings'),
    ('''roast-chicken'', 4, 1119', 'price_changed'),
    ('''roast-chicken'', 4, null', 'price_changed'),
    ('''roast-chicken'', 6, 1680', 'insufficient_funds')
  ) as c (args, code) loop
    if pg_temp.error_of(format('select public.home_cook_start(%L, gen_random_uuid(), %s)', ana, call))
      <> expected
    then
      raise exception 'home_cook_start(%) must raise %', call, expected;
    end if;
  end loop;
  if (select coins from public.wallets where user_id = ana) <> 1500
    or public.home_kitchen(ana) -> 'cooking' <> 'null'::jsonb
  then
    raise exception 'A refused recipe must charge and leave nothing';
  end if;

  result := public.home_cook_start(ana, key, 'roast-chicken', 4, 1120);
  if (result ->> 'coinsAfter')::bigint <> 380
    or result -> 'cooking' <> '{"recipeId": "roast-chicken", "servings": 4, "doneMs": 0, "playerId": null}'
  then
    raise exception 'home_cook_start must charge for the servings: %', result;
  end if;
  -- The same request again, and another one meanwhile.
  if (public.home_cook_start(ana, key, 'roast-chicken', 4, 1120) ->> 'coinsAfter')::bigint <> 380
    or pg_temp.error_of(format('select public.home_cook_start(%L, %L, ''roast-chicken'', 2, 560)', ana, key))
      <> 'idempotency_key_reused'
    or pg_temp.error_of(format('select public.home_cook_start(%L, gen_random_uuid(), ''garden-salad'', 1, 190)', ana))
      <> 'busy'
  then
    raise exception 'A recipe is charged once, and there is one at a time';
  end if;

  if pg_temp.error_of(format('select public.home_cook_save(%L, 8000, true)', ana)) <> 'not_cooking'
    or pg_temp.error_of(format('select public.home_cook_resume(%L)', eva)) <> 'gone'
  then
    raise exception 'Nobody has begun';
  end if;
  perform public.home_cook_resume(ana);
  if pg_temp.error_of(format('select public.home_cook_save(%L, 8000, true)', ana)) <> 'too_fast'
    or pg_temp.error_of(format('select public.home_cook_save(%L, 53000, false)', ana)) <> 'too_fast'
    or pg_temp.error_of(format('select public.home_cook_save(%L, null, false)', ana)) <> 'too_fast'
  then
    raise exception 'There has been no time for that';
  end if;
  update public.home_cooking set started_at = now() - interval '9 seconds' where user_id = ana;
  perform public.home_cook_save(ana, 8000, true);
  if (select now() - started_at from public.home_cooking where user_id = ana) <> interval '1 second' then
    raise exception 'The second after the step must not be lost';
  end if;
  if pg_temp.error_of(format('select public.home_cook_save(%L, 7000, true)', ana)) <> 'too_fast' then
    raise exception 'The work that is done stays done';
  end if;
  -- Stopping keeps it, and the time away counts for nothing.
  perform public.home_cook_save(ana, 8000, false);
  if (select started_at from public.home_cooking where user_id = ana) is not null then
    raise exception 'Nobody is at it after stopping';
  end if;
  perform public.home_cook_resume(ana);
  update public.home_cooking set started_at = now() - interval '44 seconds' where user_id = ana;
  if pg_temp.error_of(format('select public.home_cook_save(%L, 53000, false)', ana)) <> 'too_fast' then
    raise exception 'The whole recipe takes 53 seconds';
  end if;
  update public.home_cooking set started_at = now() - interval '45 seconds' where user_id = ana;
  result := public.home_cook_save(ana, 53000, false);
  if result -> 'cooking' <> 'null'::jsonb
    or result #> '{dishes,0,servings}' <> '4' or result #>> '{dishes,0,place}' <> 'worktop'
    or result #> '{dishes,0,keepsMs}' <> '1800000'
  then
    raise exception 'The dish must be on the worktop: %', result;
  end if;
  if pg_temp.error_of(format('select public.home_cook_start(%L, gen_random_uuid(), ''garden-salad'', 1, 190)', ana))
    <> 'busy'
  then
    raise exception 'The worktop is taken';
  end if;
  -- What is half done can be thrown away, and is not paid back.
  update public.wallets set coins = 1000 where user_id = eva;
  perform public.home_cook_start(eva, gen_random_uuid(), 'garden-salad', 1, 190);
  perform public.home_cook_discard(eva);
  if (select coins from public.wallets where user_id = eva) <> 810
    or pg_temp.error_of(format('select public.home_cook_discard(%L)', eva)) <> 'gone'
  then
    raise exception 'Ingredients are not paid back';
  end if;
end
$$;

-- Servings, the fridge, going off, and the plates.
do $$
declare
  ana constant uuid := '00000000-0000-4000-8000-000000008701';
  eva constant uuid := '00000000-0000-4000-8000-000000008702';
  dish uuid;
  serving uuid;
  result jsonb;
  dish_call text;
begin
  select id into dish from public.home_dishes where user_id = ana;
  foreach dish_call in array array['home_dish_store', 'home_dish_discard', 'home_dish_serve'] loop
    if pg_temp.error_of(format('select public.%I(%L, %L)', dish_call, eva, dish)) <> 'gone' then
      raise exception '%: a dish is of its own home', dish_call;
    end if;
  end loop;

  result := public.home_dish_serve(ana, dish);
  serving := (result ->> 'orderId')::uuid;
  if result #> '{dishes,0,servings}' <> '3' or result #> '{dishes,0,cookedServings}' <> '4'
    or result ->> 'recipeId' <> 'roast-chicken' then
    raise exception 'A serving must be taken from the dish: %', result;
  end if;
  -- It is eaten once, by who took it, and only then leaves a plate.
  if jsonb_array_length(public.home_plate_leave(ana, serving, 1.5, -0.5) -> 'plates') <> 0
    or pg_temp.error_of(format('select public.consume_order(%L, ''food'', %L)', eva, serving)) <> 'order_not_found'
    or public.consume_order(ana, 'food', serving) ->> 'item_id' <> 'roast-chicken'
    or pg_temp.error_of(format('select public.consume_order(%L, ''food'', %L)', ana, serving)) <> 'already_consumed'
  then
    raise exception 'A serving is eaten once by its owner';
  end if;
  perform public.home_plate_leave(eva, serving, 1, 1);
  perform public.home_plate_leave(ana, serving, 1.5, -0.5);
  result := public.home_plate_leave(ana, serving, 2, 2);
  if result -> 'plates' <> jsonb_build_array(jsonb_build_object(
    'id', serving, 'recipeId', 'roast-chicken', 'x', 1.5, 'z', -0.5))
  then
    raise exception 'One plate for each serving, where it was eaten: %', result;
  end if;
  if pg_temp.error_of(format('select public.home_plate_wash(%L, %L)', eva, serving)) <> 'gone' then
    raise exception 'A plate is of its own home';
  end if;

  -- With every plate dirty there is nothing to serve on, except what needs none.
  insert into public.home_plates (id, user_id, recipe_id, x, z)
  select gen_random_uuid(), ana, 'garden-salad', 0, 0 from generate_series(1, 7);
  if pg_temp.error_of(format('select public.home_dish_serve(%L, %L)', ana, dish)) <> 'no_plates' then
    raise exception 'There are eight plates';
  end if;
  perform public.home_plate_wash(ana, serving);
  perform public.home_dish_serve(ana, dish);

  -- The clock: only the time connected.
  if public.online_ms(ana) <> 0 then raise exception 'Nobody has been connected yet'; end if;
  perform public.online_tick(ana, false);
  update public.player_clocks set seen_at = now() - interval '1 minute' where user_id = ana;
  if public.online_ms(ana) <> 60000 then raise exception 'The time since the last sign counts'; end if;
  perform public.online_tick(ana, true);
  if (select (online_ms, seen_at) from public.player_clocks where user_id = ana) is distinct from (60000::bigint, null::timestamptz)
    or public.online_ms(ana) <> 60000
  then
    raise exception 'Away, the clock stands still';
  end if;
  perform public.online_tick(ana, false);
  update public.player_clocks set seen_at = now() - interval '9 hours' where user_id = ana;
  if public.online_ms(ana) <> 60000 + 180000 then
    raise exception 'A room that ended without a word counts for three minutes at most';
  end if;
  perform public.online_tick('00000000-0000-4000-8000-000000008799', false);

  -- In the fridge it keeps for the hours of its recipe, from now.
  result := public.home_dish_store(ana, dish);
  if result #>> '{dishes,0,place}' <> 'fridge' or result #> '{dishes,0,keepsMs}' <> to_jsonb(14400000) then
    raise exception 'The fridge keeps the chicken for four hours: %', result;
  end if;
  update public.player_clocks set online_ms = online_ms + 14400000 where user_id = ana;
  if public.home_kitchen(ana) #> '{dishes,0,keepsMs}' <> '0'
    or pg_temp.error_of(format('select public.home_dish_serve(%L, %L)', ana, dish)) <> 'gone_off'
  then
    raise exception 'What has gone off is not served';
  end if;
  insert into public.home_dishes
    (user_id, recipe_id, servings, cooked_servings, place, goes_off_at_ms)
  select ana, 'garden-salad', 1, 4, 'fridge', 99999999999 from generate_series(1, 7);
  insert into public.home_dishes
    (id, user_id, recipe_id, servings, cooked_servings, place, goes_off_at_ms)
  values (serving, ana, 'ham-baguette', 1, 1, 'worktop', 0);
  if pg_temp.error_of(format('select public.home_dish_store(%L, %L)', ana, serving)) <> 'gone_off' then
    raise exception 'Nothing is stored once it has gone off';
  end if;
  update public.home_dishes set goes_off_at_ms = 99999999999 where id = serving;
  if pg_temp.error_of(format('select public.home_dish_store(%L, %L)', ana, serving)) <> 'fridge_full' then
    raise exception 'The fridge holds eight dishes';
  end if;
  perform public.home_dish_discard(ana, dish);
  -- The last serving takes the dish with it. A baguette needs no plate.
  insert into public.home_plates (id, user_id, recipe_id, x, z)
  values (gen_random_uuid(), ana, 'garden-salad', 0, 0);
  result := public.home_dish_serve(ana, serving);
  if exists (select 1 from public.home_dishes where id = serving) then
    raise exception 'An empty dish must go';
  end if;
  perform public.consume_order(ana, 'food', (result ->> 'orderId')::uuid);
  delete from public.home_plates where user_id = ana;
  if jsonb_array_length(public.home_plate_leave(ana, (result ->> 'orderId')::uuid, 0, 0) -> 'plates') <> 0 then
    raise exception 'A baguette leaves no plate';
  end if;
  -- An old receipt is worth nothing.
  insert into public.home_servings (id, user_id, recipe_id, created_at)
  values (dish, ana, 'garden-salad', now() - interval '11 minutes');
  if pg_temp.error_of(format('select public.consume_order(%L, ''food'', %L)', ana, dish)) <> 'order_expired' then
    raise exception 'A serving lasts ten minutes in the hands';
  end if;
end
$$;

rollback;

\echo 'Kitchen verification passed.'
