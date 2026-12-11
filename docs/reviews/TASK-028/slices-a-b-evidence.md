# TASK-028 Slices A and B — evidence

> **Status:** implemented (local stack proof complete; C1/C2/D not started)
> **Branch:** `feature/task-028-grants-env`, rebased onto `origin/main` at `7fca8a0` (PR #13 merged)
> **Date:** 2026-12-11
> **Scope:** local development only. No hosted project, no deploy, no push, no merge, no cost.

## Environment

| Item         | Value                                                     |
| ------------ | --------------------------------------------------------- |
| Supabase CLI | `3.6.0` (Homebrew `supabase/tap/supabase`)                |
| Runtime      | Podman `6.2.1`, rootless                                  |
| Node         | repo toolchain; `scripts/supabase-env.mjs` uses built-ins |
| Stack        | `supabase start --runtime podman --eager`                 |

## Slice A — grant-precision revoke migration

`supabase/migrations/20261210000100_revoke_authenticated_default_grants.sql`:

```sql
revoke delete, truncate, references, trigger on table public.profiles from authenticated;
revoke truncate, references, trigger on table public.characters from authenticated;
```

- Plain `REVOKE` statements: idempotent, no `DO` block, no schema shape change. Policies, both
  `updated_at` triggers, RLS flags, and the applied `20261204000100` migration are untouched.
- `supabase db reset` exit 0; it applied `20261204000100` then `20261210000100`.
- Idempotency checked by executing both `REVOKE` statements again through `supabase db query`
  (exit 0 each) and re-asserting the matrix: `profiles` DELETE still absent, `characters` DELETE
  still present.
- Before the migration the stack held the TASK-027 deviation (`authenticated` also had DELETE,
  TRUNCATE, REFERENCES, TRIGGER); after it, the catalog matrix is exact.

### Extended verifier

`scripts/verify-local-supabase.sh` prints 15 original PASS lines plus 8 new ones (23 total, exit
0). The new lines, verbatim:

```
PASS authenticated holds exactly select, insert, update on profiles
PASS authenticated holds exactly select, insert, update, delete on characters
PASS anon holds no table privileges on profiles or characters
PASS RLS enabled, seven own-row policies and two triggers unchanged
PASS authenticated own profile DELETE -> HTTP 403 (privilege denied)
PASS authenticated cross-user profile DELETE -> HTTP 403 (privilege denied)
PASS cross-user character DELETE -> HTTP 200, 0 rows (RLS)
PASS Alice character still present after blocked cross-user DELETE -> 1 row
```

Catalog assertions run read-only through `supabase db query` (the stack's own connection; no `psql`
client on the host) and compare `information_schema.role_table_grants` arrays, `pg_class`
`relrowsecurity`, `pg_policies` count, and `pg_trigger` count. HTTP assertions use only the
publishable key. Full log: [`evidence/verify-local-supabase.txt`](evidence/verify-local-supabase.txt).

## Slice B — `pnpm supabase:env`

`scripts/supabase-env.mjs` + `scripts/test-supabase-env.mjs` (8 offline cases) +
`package.json` script `supabase:env`.

- Reads `supabase status --output-format json`, selects only `API_URL` and `PUBLISHABLE_KEY`, and
  never reads or prints `SECRET_KEY` or `SERVICE_ROLE_KEY`.
- Writes the gitignored `.env.local` (`VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`) and
  `apps/game-server/.dev.vars` (`SUPABASE_URL`); unrelated keys and comments are preserved; key-like
  values are masked in the summary.
- Stack up: exit 0. Stack stopped: exit 1 with
  `supabase-env: local Supabase stack is not running. Start it with: supabase start --runtime podman --eager`.
- Stale file: a hand-edited `.env.local` with a wrong URL, a stale key, and an unrelated
  `VITE_GAME_SERVER_URL` was corrected in place; the unrelated key survived.

Logs: [`evidence/supabase-env-up.txt`](evidence/supabase-env-up.txt),
[`evidence/supabase-env-down.txt`](evidence/supabase-env-down.txt),
[`evidence/supabase-env-stale-file.txt`](evidence/supabase-env-stale-file.txt).

### Ports across a stack restart

`supabase stop` then `supabase stack destroy --yes` and a fresh start reallocated the database
port (`22112` → `24421`); the API port was reallocated to the same value (`26229`). Because a
restart can reuse a port, the stale-file proof above stands in for "port changed": it shows the
generator overwrites stale values instead of trusting them. Record:
[`evidence/stack-ports.txt`](evidence/stack-ports.txt).

## Gates

| Command                                     | Exit | Result                                                                    |
| ------------------------------------------- | ---- | ------------------------------------------------------------------------- |
| `supabase db reset`                         | 0    | both migrations applied                                                   |
| `./scripts/verify-local-supabase.sh`        | 0    | 23 PASS lines                                                             |
| `pnpm supabase:env` (stack up)              | 0    | both files written                                                        |
| `pnpm supabase:env` (stack stopped)         | 1    | loud one-line failure naming the start command                            |
| `node --test scripts/test-supabase-env.mjs` | 0    | 8/8                                                                       |
| `pnpm check` (stack stopped)                | 0    | format, docs:check (127 docs), lint, typecheck, tests, build              |
| AC-19 secret grep                           | –    | no `sb_secret_`/service-role values; hits are role names in shim and docs |
| AC-20 literal-port grep                     | –    | no hits in `apps`, `packages`, `scripts`                                  |

Stack left stopped: `supabase stop` exit 0, zero TASK-028 containers running.

All commands above were re-run after the branch was rebased onto `origin/main` at `7fca8a0`
(fresh `supabase db reset`, 23 PASS lines, env up/down, 8/8 unit tests, `pnpm check` exit 0).
The logs in `evidence/` are from that rebased run.

## Deviations and notes

1. **API port reuse.** A destroyed/recreated stack reallocated the same API port, so the literal
   "ports changed" check is replaced by the stale-file regeneration proof plus the changed DB port.
   No hand-edited port remains in any tracked file.
2. **AC-19 grep wording.** The spec's grep pattern matches role identifiers (`service_role`) that
   pre-date this task in `supabase/local/**`, specs, and docs. No secret value exists; the new script
   and files contain no key literal.
3. **TASK-027 task-record backfill** (spec §14, documentation slice) is not part of Slices A/B and
   stays for the docs slice.
4. `@supabase/supabase-js` is approved by the user (2026-12-11) but is not installed in this batch.
