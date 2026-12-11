# TASK-027: real local Supabase stack

> **Status:** complete, with one grant-precision deviation noted below
> **Branch:** `chore/local-supabase-stack` from `main` at `71a2f62`
> **Date:** 2026-12-10
> **Scope:** local development only. No hosted project, no cost, no push, no merge.

## Result

The repository now has a working real local Supabase stack on rootless Podman: GoTrue auth,
PostgreSQL, PostgREST, Studio, and the Mailpit mail catcher. The production migration
`20261204000100_initial_profiles_and_characters.sql` ran against the real `auth` schema. Sign-up,
email confirmation, password sign-in, own-row profile/character writes and reads, cross-user RLS
denial, and persistence across a stop/start were proven through real HTTP calls.

## Environment

| Item           | Value                                      |
| -------------- | ------------------------------------------ |
| Supabase CLI   | `3.6.0` (Homebrew `supabase/tap/supabase`) |
| Runtime        | Podman `6.2.1`, rootless, x86_64           |
| Compose/binary | not used; the CLI talks to Podman directly |
| SELinux        | Enforcing (Fedora)                         |
| Branch base    | `main` at `71a2f62`                        |

## Configuration

`supabase/config.jsonc` is the CLI 3.6.0 config format (JSONC, not TOML). It is committed because it
contains no secrets.

- `project_id`: `the-simsis`
- `experimental.stack.enabled`: `true` (the faster parallel local stack)
- Enabled capabilities: `auth`, `rest`, `database`, `studio`, `mail`
- Disabled: `realtime`, `storage`, `edge_runtime`, `analytics`, `pooler`, seeding
- Email confirmations: on, `site_url` `http://localhost:5173`, email rate limit 30/hour for tests
- `auth.site_url` and `additional_redirect_urls` point at the local web origin

The stack uses dynamic host ports per stack. Current endpoints from `supabase status`:

| Service           | URL                                                         |
| ----------------- | ----------------------------------------------------------- |
| API / REST / Auth | `http://127.0.0.1:23314`                                    |
| REST              | `http://127.0.0.1:23314/rest/v1`                            |
| Auth              | `http://127.0.0.1:23314/auth/v1`                            |
| Studio            | `http://127.0.0.1:23962`                                    |
| Mailpit           | `http://127.0.0.1:28110` (SMTP `28180`, POP3 `20662`)       |
| Postgres          | `postgresql://postgres:<redacted>@127.0.0.1:32569/postgres` |

Do not hardcode these in application code. Read them from `supabase status --output-format json`;
the stack keeps them stable for its lifetime but a recreated stack can allocate new ones.

The local publishable/anon keys are safe development values but are redacted from the public
evidence; read them from `supabase status`. The JWT secret, the secret key, and the service-role key
are not committed. The JWT secret for local work lives only in the gitignored `.env.local` at the
repository root and in the CLI's private state directory under `~/.supabase/stacks/<id>/state.json`.

## Rootless Podman and SELinux

The first start failed with:

```text
failed: chown: /var/lib/postgresql/data: Permission denied
```

Cause: the CLI's bind-mounted data directory under `~/.supabase/stacks` carried the `user_home_t`
SELinux label, so the container could not write it. The one-time host fix was:

```sh
chcon -R -t container_file_t /home/raultorraco/.supabase/stacks
```

The failed stack was destroyed, then `supabase start --runtime podman` succeeded. This is a host
label change, not a repository change. A fresh Fedora host needs the same step before its first
start.

## Migration and schema

`supabase start` applied `20261204000100_initial_profiles_and_characters.sql` automatically. The
ledger `supabase_migrations.schema_migrations` records version `20261204000100` with name
`initial_profiles_and_characters`.

The verification assertions in `supabase/local/verify.sql` were reused against the real stack with
only the local-ledger check replaced by the Supabase ledger check. See
`evidence/verify-supabase-stack.sql`.

Verified:

- `public.profiles` and `public.characters` exist.
- Row-level security is enabled on both tables.
- Exactly seven own-row policies: three on `profiles`, four on `characters`.
- `profiles_set_updated_at` and `characters_set_updated_at` exist and call `public.set_updated_at()`.
- `auth.uid()` exists and returns `uuid`.
- `anon` has no table privileges on either table.
- `authenticated` has the grants the migration names.

### Grant-precision deviation

`information_schema.role_table_grants` shows that `authenticated` also retains Supabase's default
`DELETE`, `TRUNCATE`, `REFERENCES`, and `TRIGGER` privileges on both tables. The migration grants
select/insert/update (plus delete on `characters`) but does not revoke the defaults that Supabase
creates for new tables.

Security effect is bounded: `profiles` has no DELETE policy, so an authenticated DELETE returns zero
rows, and all cross-user reads and updates were denied in the HTTP tests. It is still a deviation
from the privilege list in `docs/technical/persistence.md`, which reads as an exact grant set.
Recommend a follow-up migration that revokes the extra privileges from `authenticated` if strict
least privilege is required, or a documentation change that says Supabase defaults also apply.

This deviation is recorded rather than worked around: the task required the existing production
migration to be proven, not changed.

## Real auth and RLS proof

`scripts/verify-local-supabase.sh` drives the public HTTP APIs with the publishable key only. It
never uses the service-role key.

| Step                                          | HTTP result | Rows                 |
| --------------------------------------------- | ----------- | -------------------- |
| Sign up Alice                                 | `200`       | confirmation pending |
| Confirm Alice from Mailpit link               | `303`       | email confirmed      |
| Sign up Bob                                   | `200`       | confirmation pending |
| Confirm Bob from Mailpit link                 | `303`       | email confirmed      |
| Sign in Alice and Bob (`grant_type=password`) | `200`       | access token issued  |
| Insert Alice profile                          | `201`       | 1                    |
| Insert Alice character                        | `201`       | 1                    |
| Insert Bob profile                            | `201`       | 1                    |
| Insert Bob character                          | `201`       | 1                    |
| Alice reads own profile and character         | `200`       | 1 + 1                |
| Bob reads Alice profile                       | `200`       | 0                    |
| Bob reads Alice character                     | `200`       | 0                    |
| Bob updates Alice profile                     | `200`       | 0                    |
| Anonymous reads profiles                      | `401`       | permission denied    |

The full output is `evidence/05-auth-e2e.txt`. Password sign-in after a stack stop/start returned
`200` and the stored profile, so data survives the lifecycle. See `evidence/07-lifecycle.txt`.

## Lifecycle

```sh
supabase start --eager --runtime podman   # start and activate all services
supabase status --output-format json      # runtime, endpoints, keys, health
supabase stop                             # stop and remove project containers
supabase start --eager                    # resume; data persists
supabase db reset                         # re-apply migrations; wipes local data
supabase stack destroy --yes              # remove the stack and its local data
```

`supabase stop` left no Supabase containers (`podman ps -a` was empty) and `supabase start` restored
the data. The database port is `32569` for this stack; read it from `supabase status` rather than
assuming it.

## Footprint

| Item                                                                 | Size         |
| -------------------------------------------------------------------- | ------------ |
| Supabase images (auth, mailpit, pgmeta, postgres, postgrest, studio) | about 1.3 GB |
| Stack data directory                                                 | 66 MB        |
| Total incremental disk for this stack                                | about 1.4 GB |

The image set covers only the enabled services. Enabling storage, realtime, functions, or analytics
would add images and memory. The stack is stopped after verification; the images and data remain for
the next `supabase start`.

## Application wiring notes

- Browser: `VITE_SUPABASE_URL=http://127.0.0.1:23314` and
  `VITE_SUPABASE_PUBLISHABLE_KEY=<redacted>` (current values in `.env.local`, read fresh from
  `supabase status`).
- Server-side code can verify access tokens with the project JWKS URL
  `http://127.0.0.1:23314/auth/v1/.well-known/jwks.json` or the local JWT secret. Never ship the
  secret or the service-role key to the browser.
- Email confirmations are enabled locally. Sign-up sends a real message to Mailpit at
  `http://127.0.0.1:28110`; tests can read and follow the confirmation link. Production would use a
  real SMTP provider and a hosted site URL.
- The migrations and RLS are the same files a hosted Supabase project would receive. The local
  plain-Postgres shim in `supabase/local/**` remains the Compose/CI path and is unchanged.

## Deviations from the brief

1. **Config file format:** CLI 3.6.0 writes `supabase/config.jsonc`, not `config.toml`. It is the
   current format and is committed instead.
2. **Runtime selection:** Podman succeeded after the SELinux relabel; `--runtime native` was not
   needed.
3. **Grants:** Supabase default privileges leave extra `authenticated` privileges on both tables, as
   described above. No functional RLS failure was observed.
4. **Seed:** seeding is disabled because the repository has no `supabase/seed.sql`; the migration is
   the only schema input.

Local demo auth keys and the database password are redacted in the evidence on purpose because
the repository is public; endpoints and ports are kept as observed.

## Evidence index

| File                                 | Contents                                                               |
| ------------------------------------ | ---------------------------------------------------------------------- |
| `evidence/01-versions.txt`           | CLI, Podman, Homebrew, architecture, SELinux                           |
| `evidence/02-status.json`            | Redacted `supabase status` (runtime, health, endpoints, keys redacted) |
| `evidence/04-schema.txt`             | Schema verification, ledger, RLS, policies, triggers, grants           |
| `evidence/05-auth-e2e.txt`           | Real sign-up/confirm/sign-in/write/read/RLS output                     |
| `evidence/06-footprint.txt`          | Images and data disk usage                                             |
| `evidence/07-lifecycle.txt`          | Stop/start, persistence, no leftover containers                        |
| `evidence/verify-supabase-stack.sql` | Read-only schema assertion SQL used against the real stack             |

## Reproduce

```sh
brew install supabase/tap/supabase
chcon -R -t container_file_t "$HOME/.supabase/stacks"   # Fedora/SELinux only, once
supabase start --runtime podman --eager
supabase status --output-format json
./scripts/verify-local-supabase.sh
supabase stop
```
