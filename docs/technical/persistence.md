# Persistence

> **Status:** living
> **Owner:** engineering
> **Last reviewed:** 2026-12-05
> **Source of truth:** `supabase/migrations/20261204000100_initial_profiles_and_characters.sql`
> **Related spec:** `docs/specs/TASK-001-completion.md`, `docs/specs/TASK-004-documentation-system.md`
> **Related code:** `supabase/local/apply.sh`, `supabase/local/verify.sql`

## Purpose

Explain the production Supabase schema, its RLS and grants, the local-only Postgres shim that makes
the migration runnable without Supabase Auth, and the current runtime gap. This document does not
reproduce the migration SQL; the migration is the source of truth.

## Current runtime gap

The schema exists, but the application does not use it yet:

- No web, API, or game-server code imports a Supabase client.
- No account, login, session, profile row, or character row is created at runtime.
- The room's copy of positions, appearance, chat, and roster is transient. It is lost when the room
  empties or the client reloads.
- The browser separately persists locale, display name, and appearance in local storage as a
  convenience. That is not a database record and does not follow the user across devices.
- The HUD's level, XP, coins, gems, missions, shop, home, and notifications are fixtures, not
  database-backed data.

The migration is therefore infrastructure for a later accounts phase, not a live persistence path.

## Production schema

The initial migration is `20261204000100_initial_profiles_and_characters.sql`. It is written against
the real Supabase `auth` schema and must remain deployable there without the local shim.

### `public.profiles`

| Column         | Type          | Rules                                                              |
| -------------- | ------------- | ------------------------------------------------------------------ |
| `id`           | `uuid`        | Primary key; references `auth.users(id)` with `on delete cascade`. |
| `display_name` | `text`        | Not null; trimmed; 2–20 characters.                                |
| `locale`       | `text`        | Not null; default `'es'`; must be `es` or `en`.                    |
| `created_at`   | `timestamptz` | Not null; default `now()`.                                         |
| `updated_at`   | `timestamptz` | Not null; default `now()`; maintained by a trigger.                |

### `public.characters`

| Column       | Type          | Rules                                                                     |
| ------------ | ------------- | ------------------------------------------------------------------------- |
| `user_id`    | `uuid`        | Primary key; references `public.profiles(id)` with `on delete cascade`.   |
| `appearance` | `jsonb`       | Not null; default is the six-index default appearance; must be an object. |
| `created_at` | `timestamptz` | Not null; default `now()`.                                                |
| `updated_at` | `timestamptz` | Not null; default `now()`; maintained by a trigger.                       |

The default appearance mirrors the shared palette default. The schema checks that `appearance` is a
JSON object; it does not validate every index in the database. Server-side validation must do that
before a write.

### Triggers

`public.set_updated_at()` stamps `updated_at` on update. It uses a fixed empty `search_path` and no
dynamic SQL. Separate `before update` triggers on `profiles` and `characters` call it.

## RLS, grants, and ownership

Both user-owned tables enable row-level security. Anonymous clients have no table privileges. Only
`authenticated` receives grants, and every policy derives ownership from `auth.uid()`.

| Table        | Policy                  | Command | Rule                   |
| ------------ | ----------------------- | ------- | ---------------------- |
| `profiles`   | `profiles_select_own`   | SELECT  | `auth.uid() = id`      |
| `profiles`   | `profiles_insert_own`   | INSERT  | `auth.uid() = id`      |
| `profiles`   | `profiles_update_own`   | UPDATE  | `auth.uid() = id`      |
| `characters` | `characters_select_own` | SELECT  | `auth.uid() = user_id` |
| `characters` | `characters_insert_own` | INSERT  | `auth.uid() = user_id` |
| `characters` | `characters_update_own` | UPDATE  | `auth.uid() = user_id` |
| `characters` | `characters_delete_own` | DELETE  | `auth.uid() = user_id` |

The migration:

- revokes all privileges on both tables from `anon`;
- grants select/insert/update on `profiles` to `authenticated`;
- grants select/insert/update/delete on `characters` to `authenticated`;
- does not create a public read policy;
- does not create a `profiles` delete policy.

Do not add a public read policy, a `profiles` delete policy, or a browser service-role key to make a
prototype screen easier. Ownership must remain server-enforced.

## Migration policy

- Every schema change gets a new versioned migration under `supabase/migrations/`.
- Do not edit a migration that has already been applied locally; reset the local volume or add a
  newer migration.
- The production migration must not depend on `supabase/local/**`, the local roles, or the local
  migration ledger.
- Applying a migration to a hosted Supabase project is a future deployment action and requires
  explicit approval, a backup/recovery plan, and verification of RLS.

## The local-only shim

The local stack uses a pinned plain PostgreSQL container, which has no Supabase Auth. `supabase/local`
provides only the minimum prerequisites for the unmodified production migration:

| File               | Purpose                                                                                                                                                                        |
| ------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `00_auth_shim.sql` | Creates the local `auth` schema, a minimal `auth.users`, the anon/authenticated/service_role roles, `auth.uid()` from `request.jwt.claim.sub`, and the local migration ledger. |
| `apply.sh`         | Waits for Postgres, applies the shim, applies unapplied migrations in lexical order in one transaction each, then runs `verify.sql`.                                           |
| `verify.sql`       | Asserts tables, RLS, the seven own-row policies, triggers, grants, and `auth.uid()`. It seeds no user data.                                                                    |

### Boundary rules

- `supabase/local/**` is local-only. It is not Supabase Auth.
- It never issues or validates JWTs. It does not implement sign-up, login, email confirmation,
  sessions, or account recovery.
- Never deploy it, and never copy any file from it into `supabase/migrations/`.
- The migration in `supabase/migrations/` must remain Supabase-native.
- Local database credentials are development-only and must never be reused for a hosted database.

### Apply, verify, and reset

The Compose `migrate` service runs the bootstrap once:

```sh
podman compose run --rm migrate
```

Expected output includes the shim, the migration application (or an “already applied” skip), the
local schema/RLS verification, and “Local database bootstrap complete.” A non-zero exit fails the
stack startup.

Inspect the logs:

```sh
podman compose logs migrate
```

The local ledger is `public.local_schema_migrations`; an applied version is skipped on later runs.
The bootstrap is idempotent as long as the migration file is unchanged.

Reset the entire local database:

```sh
podman compose down -v
podman compose up --build -d
```

`down -v` removes the named database volume. Do not edit the ledger by hand.

## Verification

```sh
podman compose run --rm migrate
```

Then confirm the result in the local database through the Compose service:

```sh
podman compose exec db psql -U simsis -d the_simsis -c \
  "select relname, relrowsecurity from pg_class where relname in ('profiles','characters');"
```

The migration container already runs `verify.sql`, which checks the policies and grants. The
TASK-001 final verification recorded seven authenticated-only policies, RLS enabled on both tables,
the updated-at triggers, the migration marker, and the local `auth.uid()` function.

> **Security note:** Local credentials are published in `.env.example` and the Compose defaults only
> to make a clean checkout reproducible. They are not production secrets and must never be used for
> a hosted database.

## Related sources

- [Initial migration](../../supabase/migrations/20261204000100_initial_profiles_and_characters.sql) —
  canonical schema, grants, and policies.
- [`supabase/local/README.md`](../../supabase/local/README.md) — local shim boundary.
- [`apply.sh`](../../supabase/local/apply.sh) and [`verify.sql`](../../supabase/local/verify.sql) —
  bootstrap and assertions.
- [`compose.yaml`](../../compose.yaml) — database and one-shot migration services.
- [Architecture handbook](../LIFE_SIMULATOR_AI_ARCHITECTURE.md) — persistence, Auth, and RLS rules.
- [Architecture](architecture.md) and [Networking](networking.md) — current runtime boundaries.
- [TASK-001 final verification](../reviews/TASK-001/final-verification.md) — RLS and migration evidence.
