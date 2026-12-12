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
  ) <> '2000' then
    raise exception 'public.wallets.coins default must be 2000';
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

  if wallet_count <> 1 or wallet_coins <> 2000 or wallet_gems <> 0 then
    raise exception 'Profile insert must create exactly one 2000/0 wallet, got count=% coins=% gems=%',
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

  if wallet_count <> 1 or wallet_coins <> 2000 or wallet_gems <> 0 then
    raise exception 'Backfill must create exactly one 2000/0 wallet, got count=% coins=% gems=%',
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
