-- Read-only rules that every table and function must follow, in CI and in each release after the migrations.
-- The answer is 'ok' or what breaks them; never a row of a player. The rules are those of AGENTS.md (Security and migrations).
with
tables as (
  select c.oid, c.relname, c.relkind, c.relrowsecurity
  from pg_class c
  where c.relnamespace = 'public'::regnamespace and c.relkind in ('r', 'p', 'v', 'm', 'f')
),
functions as (
  select p.oid, p.oid::regprocedure::text as signature, p.prosecdef, p.proconfig
  from pg_proc p
  where p.pronamespace = 'public'::regnamespace
    -- Nobody can call the function of a trigger.
    and p.prorettype <> 'trigger'::regtype
    -- What an extension installs is not ours.
    and not exists (select 1 from pg_depend d where d.objid = p.oid and d.deptype = 'e')
),
found (problem) as (
  select 'no row level security: ' || relname
  from tables where relkind in ('r', 'p') and not relrowsecurity
  union all
  -- A view reads with the rights of its owner, past the policies, unless it says otherwise.
  select 'a view or foreign table needs its own rule here: ' || relname
  from tables where relkind in ('v', 'm', 'f')
  union all
  select 'anon has ' || privilege || ' on ' || relname
  from tables, unnest(array['select', 'insert', 'update', 'delete', 'truncate']) as privilege
  where has_table_privilege('anon', oid, privilege)
  union all
  -- A permission on one column does not show as a permission on the table.
  select role_name || ' has ' || privilege || ' on a column of ' || relname
  from tables, unnest(array['select', 'insert', 'update']) as privilege,
    (values ('anon'), ('authenticated')) as roles (role_name)
  where has_any_column_privilege(role_name, oid, privilege)
    and (role_name = 'anon' or privilege <> 'select')
    and not has_table_privilege(role_name, oid, privilege)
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
  -- A closed list: a new function that the browser may call is added here on purpose.
  select 'authenticated can run ' || signature from functions
  where has_function_privilege('authenticated', oid, 'execute')
    and split_part(replace(signature, 'public.', ''), '(', 1) not in (
      'home_delivery', 'order_drink', 'order_food', 'promote_job', 'purchase_items',
      'set_equipment', 'street_residents', 'take_job'
    )
)
select coalesce(string_agg(problem, E'\n' order by problem), 'ok') as posture from found;
