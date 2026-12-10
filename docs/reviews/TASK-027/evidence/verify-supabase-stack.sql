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
  if not exists (
    select 1 from supabase_migrations.schema_migrations
    where version = '20261204000100'
  ) then
    raise exception 'Migration 20261204000100 is not recorded in supabase_migrations.schema_migrations';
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

  raise notice 'Supabase stack schema verification passed.';
end
$$;
