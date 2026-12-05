# ADR-0003 — Supabase-native migration plus a local-only Postgres auth shim

> **Status:** accepted
> **Date:** 2026-12-05
> **Owner:** engineering
> **Last reviewed:** 2026-12-05
> **Source of truth:** `supabase/migrations/20261204000100_initial_profiles_and_characters.sql`, `supabase/local/README.md`
> **Related spec:** `docs/specs/TASK-001-completion.md`
> **Related code:** `supabase/local/00_auth_shim.sql`, `supabase/local/apply.sh`, `supabase/local/verify.sql`
> **Deciders:** Product owner, Engineering owner
> **Supersedes:** none
> **Superseded by:** none

## Context

The production database is Supabase PostgreSQL with Supabase Auth. The local development stack uses a
pinned plain PostgreSQL container, which has no Supabase `auth` schema, no `auth.uid()` implementation,
and no JWT issuer. The production migration must remain deployable to Supabase without local-only
dependencies, while local development must still prove that the schema, grants, and RLS policies apply.

The migration references the real `auth.users` table and `auth.uid()` function. A local shim can
provide only the minimum prerequisites needed to execute that same migration and verify its policies.

## Decision

Keep `supabase/migrations/**` Supabase-native and deployable to a real Supabase project. Provide a
clearly labeled local-only shim under `supabase/local/**` that creates the minimal `auth` schema,
`auth.users` table, roles, `auth.uid()` function, and local migration marker used by the container
bootstrap.

The shim must never be deployed and must never be copied into `supabase/migrations/`. It does not
issue or validate JWTs and does not implement sign-up, login, email confirmation, sessions, account
recovery, or production security.

This decision explicitly rules out:

- Editing the production migration to depend on the local shim.
- Treating the shim as Supabase Auth or as a production identity provider.
- Applying the shim to a hosted Supabase database.
- Weakening RLS or ownership checks to make local tests pass.

## Consequences

### Positive

- The same production migration is exercised locally.
- RLS policies, grants, triggers, and `auth.uid()` ownership have a reproducible local check.
- The local container path remains usable without a Supabase account or hosted service.

### Negative

- The shim must track the narrow parts of the Supabase auth surface that the migration uses.
- The shim can drift from real Supabase Auth behavior; it is not a substitute for production tests.
- Local credentials and the shim boundary require explicit documentation.

### Neutral

- Migration changes remain versioned and are applied in lexical order with an idempotent marker.
- Resetting the local volume is the supported way to reapply a changed migration.

## Alternatives considered

| Alternative                                        | Why rejected                                                                                                                                  |
| -------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| Use the full Supabase local Auth stack             | Adds a heavier dependency and auth surface; the local container path was chosen to stay lean and reproducible with the pinned Postgres image. |
| Use a separate local schema without an `auth` shim | The production migration would diverge from the locally tested SQL, so the RLS and grants would not be verified.                              |
| Skip local database verification                   | Leaves RLS and migration correctness untested.                                                                                                |
| Put the shim in `supabase/migrations/`             | Would make the production migration path depend on local-only objects.                                                                        |

## Links

- [Canonical handbook](../LIFE_SIMULATOR_AI_ARCHITECTURE.md), sections 3.5 and 11.
- [TASK-001 completion specification](../specs/TASK-001-completion.md).
- [Production migration](../../supabase/migrations/20261204000100_initial_profiles_and_characters.sql).
- [Local shim boundary](../../supabase/local/README.md).
- [ADR-0004](ADR-0004-debian-slim-workerd.md) for the local container base image.
