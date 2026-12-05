-- ============================================================================
-- LOCAL DEVELOPMENT ONLY. THIS IS NOT SUPABASE AUTH.
-- ============================================================================
-- This shim gives a pinned plain-Postgres container only the minimum objects
-- the production Supabase migration expects: the `auth` schema, a minimal
-- `auth.users` table, the `anon`/`authenticated`/`service_role` roles, and an
-- `auth.uid()` function that reads `request.jwt.claim.sub`.
--
-- It does not issue JWTs, validate tokens, send email, or implement any Auth
-- behavior. It must never be deployed and must never be copied into
-- `supabase/migrations/`. The production migration is Supabase-native.
-- ============================================================================

create schema if not exists auth;

create table if not exists auth.users (
  id uuid primary key,
  email text,
  email_confirmed_at timestamptz,
  created_at timestamptz not null default now()
);

do $$
begin
  if not exists (select 1 from pg_catalog.pg_roles where rolname = 'anon') then
    create role anon nologin noinherit;
  end if;
  if not exists (select 1 from pg_catalog.pg_roles where rolname = 'authenticated') then
    create role authenticated nologin noinherit;
  end if;
  if not exists (select 1 from pg_catalog.pg_roles where rolname = 'service_role') then
    create role service_role nologin noinherit;
  end if;
end
$$;

create or replace function auth.uid()
returns uuid
language sql
stable
set search_path = ''
as $$
  select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid;
$$;

comment on schema auth is 'LOCAL-ONLY development shim. Not Supabase Auth. Never deploy.';
comment on function auth.uid() is
  'LOCAL-ONLY stand-in for Supabase auth.uid(). Reads request.jwt.claim.sub.';

-- Policies call auth.uid() as the authenticated role, so that role needs to
-- resolve the function in Supabase and in this local shim.
grant usage on schema auth to anon, authenticated, service_role;
grant execute on function auth.uid() to anon, authenticated, service_role;

-- Local-only migration ledger used by supabase/local/apply.sh.
create table if not exists public.local_schema_migrations (
  version text primary key,
  applied_at timestamptz not null default now()
);

comment on table public.local_schema_migrations is
  'LOCAL-ONLY migration ledger. Not part of the production Supabase schema.';
