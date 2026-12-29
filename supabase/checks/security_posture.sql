-- Read-only rules that every table and function must follow, in CI and after each deployment.
-- The answer is 'ok' or what breaks them; never a row of a player. The rules are those of AGENTS.md (Security and migrations).
with
browser_roles (role_name) as (values ('anon'), ('authenticated')),
tables as (
  select c.oid, c.relname, c.relrowsecurity
  from pg_class c
  where c.relnamespace = 'public'::regnamespace and c.relkind in ('r', 'p')
),
functions as (
  select p.oid, p.oid::regprocedure::text as signature, p.prosecdef, p.proconfig
  from pg_proc p
  where p.pronamespace = 'public'::regnamespace
    -- What an extension installs is not ours.
    and not exists (select 1 from pg_depend d where d.objid = p.oid and d.deptype = 'e')
),
found (problem) as (
  select 'no row level security: ' || relname from tables where not relrowsecurity
  union all
  select 'anon has ' || privilege || ' on ' || relname
  from tables, unnest(array['select', 'insert', 'update', 'delete', 'truncate']) as privilege
  where has_table_privilege('anon', oid, privilege)
  union all
  -- The player writes only these two tables; the rest changes inside reviewed functions.
  select 'authenticated has ' || privilege || ' on ' || relname
  from tables, unnest(array['insert', 'update', 'delete', 'truncate']) as privilege
  where has_table_privilege('authenticated', oid, privilege)
    and relname not in ('profiles', 'characters')
  union all
  select 'authenticated has ' || privilege || ' on ' || relname
  from tables, unnest(array['truncate', 'references', 'trigger']) as privilege
  where has_table_privilege('authenticated', oid, privilege)
    and relname in ('profiles', 'characters')
  union all
  select 'authenticated can delete profiles'
  where has_table_privilege('authenticated', 'public.profiles', 'delete')
  union all
  select 'policy for everybody: ' || tablename || '.' || policyname
  from pg_policies
  where schemaname = 'public' and roles && array['anon', 'public']::name[]
  union all
  select 'security definer without a fixed search_path: ' || signature
  from functions
  where prosecdef and coalesce(array_to_string(proconfig, ','), '') not like '%search_path=%'
  union all
  select 'anon can run ' || signature from functions
  where prosecdef and has_function_privilege('anon', oid, 'execute')
  union all
  select role_name || ' can run ' || signature
  from functions, browser_roles
  where split_part(replace(signature, 'public.', ''), '(', 1) in (
      'work_settle', 'home_commit', 'needs_load', 'needs_save', 'consume_order', 'assign_home',
      'home_delivery_start', 'home_assembly_start', 'home_assembly_save', 'home_assembly_call'
    )
    and has_function_privilege(role_name, oid, 'execute')
)
select coalesce(string_agg(problem, E'\n' order by problem), 'ok') as posture from found;
