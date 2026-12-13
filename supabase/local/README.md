# LOCAL-ONLY database shim

**This directory is not production code. It is not Supabase Auth. Never deploy
it, and never copy any file from this directory into `supabase/migrations/`.**

**For real sign-up, sign-in, JWT sessions, and email confirmation, use the
Supabase CLI stack documented in
[`docs/technical/persistence.md`](../../docs/technical/persistence.md#real-local-supabase-stack-auth-work),
not this shim.** The shim is the Compose/CI path only.

The production schema lives in `supabase/migrations/` and is written against
Supabase's real `auth.users` table and `auth.uid()` function. The Compose stack
uses a pinned plain PostgreSQL container, which does not have Supabase Auth.
This directory provides only the minimum local prerequisites needed to execute
the unmodified production migration and verify its RLS policies.

## Contents

- `00_auth_shim.sql` — creates the local `auth` schema, a minimal `auth.users`
  table, the `anon`/`authenticated`/`service_role` roles, `auth.uid()` reading
  `request.jwt.claim.sub`, and the local `public.local_schema_migrations`
  marker table.
- `apply.sh` — waits for PostgreSQL, applies the shim, applies unapplied
  migrations from `supabase/migrations/` in lexical order (each migration and
  its version marker in one transaction), then runs `verify.sql`. It exits
  non-zero on any failure and skips already-applied versions.
- `verify.sql` — asserts the tables, RLS, expected own-row policies, updated-at
  triggers, grants, and `auth.uid()` exist, then runs the wallet and shop behavior checks
  (purchase, replay, refusals, equipment, cascades) inside transactions it rolls back. It leaves no
  user data behind.

## How it runs

The Compose `migrate` service builds `supabase/Containerfile` (pinned
`postgres:17.6-alpine`), runs as the non-root `postgres` user, and executes:

```sh
/bin/sh /app/local/apply.sh
```

Database credentials arrive at runtime from Compose. None are baked into the
image. Re-run the bootstrap with:

```sh
podman compose run --rm migrate
```

Applied migrations are recorded in `public.local_schema_migrations` and skipped
on later runs.

## Reset

`podman compose down -v` destroys the local database volume. The next
`podman compose up --build -d` starts with a clean database and re-applies the
shim, migration, and verification.

If a migration file is edited after it has been applied, reset the volume. Do
not mutate the marker table by hand.

## Boundary

- The shim never runs against Supabase production.
- The shim does not issue or validate JWTs and does not implement sign-up,
  login, email confirmation, sessions, or account recovery.
- `supabase/migrations/` must remain deployable to a real Supabase project
  without this directory.
