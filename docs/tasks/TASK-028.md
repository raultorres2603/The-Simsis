# TASK-028 — Supabase Auth and Character Persistence (Local-First, Production-Switchable)

## Status

in progress — Slices A (revoke migration), B (`pnpm supabase:env`), C1 (account panel, sessions,
sign-out), and D (server-side token verification) are implemented on their branches. OQ-1
(`@supabase/supabase-js`) was approved by the user on 2026-12-11 and the SDK is installed in
`apps/web`. Slice C2 (character persistence) is delivered separately under TASK-031.

## Goal

Wire real email+password accounts into the web app against the proven local Supabase stack,
persist each signed-in user's character (display name, locale, appearance) under the existing
RLS, bind a verified Supabase identity to room sockets (JWKS, no shared secret, no wire-protocol
change), keep guest mode as the fallback with a non-destructive first-sign-in migration, fix
the TASK-027 grant deviation with a revoke migration, and make local→production a pure env
switch (URL + publishable key, `SUPABASE_URL` Worker var).

## Scope

- Slice A: revoke migration `20261210000100` tightening `authenticated` grants to the documented
  contract; extended `verify-local-supabase.sh` assertions (grants matrix, profiles DELETE 403,
  cross-user DELETE 0 rows).
- Slice B: `pnpm supabase:env` (`scripts/supabase-env.mjs`) generating `.env.local` and
  `apps/game-server/.dev.vars` from `supabase status`; loud failure when the stack is down.
- Slice C1: `apps/web/src/auth/**` — Supabase client (publishable key only), sign-up/in/out panel
  (i18n es+en, accessible), session persistence/refresh, guest-state migration on first sign-in.
- Slice C2: character/profile save (1.5 s debounce) and restore tied to the signed-in user;
  account values win over per-browser guest values.
- Slice D: `apps/game-server` JWKS/RS256 verification (WebCrypto, no new dependency), token as
  WebSocket subprotocol, `authUid` on the socket attachment, `401` fail-closed, guest path and
  origin allowlist unchanged.
- Docs: persistence.md, development.md, deployment.md, networking.md, roadmap row, README line,
  evidence under `docs/reviews/TASK-028/`; backfill the missing
  `docs/tasks/TASK-027.md` record.

## Out of scope

Shop, currency, homes, social features; hosted Supabase project or any deploy/push/merge;
password reset flows; OAuth/MFA/magic links; new socket message types or join fields; per-socket
`playerId` changes; auth in the Compose/CI shim; per-account room limits.

## Constraints

- Zero cost, no card, no paid service; local stack only.
- No secrets beyond the publishable key in repo or browser; service-role key unused entirely;
  game-server gets no DB credential.
- Server authority: `playerId` stays server-assigned; verified identity only from a
  signature-checked token; invalid tokens fail closed, never silently downgraded.
- No new dependencies except OQ-1 (`@supabase/supabase-js`, free, MIT), approved by the user on
  2026-12-11 and installed only when Slice C1 starts.
- Offline `pnpm check` stays green; stack-dependent proof isolated in
  `verify-local-supabase.sh` and the manual runbook.
- Branch cut from `main` per repo policy when implementation starts (this spec was drafted on
  `chore/local-supabase-stack`, local-only, matching TASK-027).

## Dependencies

- TASK-027 real local Supabase stack (proven on `chore/local-supabase-stack` at `7c4df0e`).

## Spec

- `docs/specs/TASK-028-supabase-auth-persistence.md` — READY, 24 acceptance criteria (AC-01
  through AC-24), five slices A → B → C1 → C2 → D, smallest shippable first (A: revoke
  migration; B: env tooling).

## Documentation impact

- Required: yes
- Spec section: `docs/specs/TASK-028-supabase-auth-persistence.md` §14
- Docs updated for Slices A/B: `docs/technical/persistence.md` (post-revoke grant matrix, verifier
  assertions, `pnpm supabase:env`, key-file generation), `docs/technical/development.md`
  (`pnpm supabase:env` in the real-stack loop), `.env.example` (generated Supabase keys comment),
  this record, and `docs/reviews/TASK-028/slices-a-b-evidence.md`.
- Docs updated for Slice C1: `docs/technical/persistence.md` (runtime gap now says accounts exist
  but characters do not persist), `docs/technical/development.md` (account panel and Mailpit
  confirmation in the local stack), this record, and `docs/reviews/TASK-028/slice-c1-evidence.md`.
- Docs still pending for later slices: deployment.md and networking.md (Slice D), README and roadmap
  (after C2), `docs/tasks/TASK-027.md` backfill (documentation slice).
- Evidence: `pnpm check` exit 0 and 23 verifier PASS lines, both logged in the evidence file.
- Reviewer result: pending.

## Implementation

Slices A and B are implemented on `feature/task-028-grants-env` (commit history in the branch):

- Slice A: `supabase/migrations/20261210000100_revoke_authenticated_default_grants.sql` revokes
  `DELETE`, `TRUNCATE`, `REFERENCES`, `TRIGGER` on `public.profiles` and `TRUNCATE`, `REFERENCES`,
  `TRIGGER` on `public.characters` from `authenticated`, leaving the documented contract. Plain,
  idempotent `REVOKE`s; policies, triggers, RLS flags, and the applied `20261204000100` migration
  are untouched. `scripts/verify-local-supabase.sh` gained catalog assertions (grant matrix, RLS,
  seven policies, two triggers) and HTTP assertions (authenticated `DELETE` on profiles `403` own
  and cross-user, cross-user character `DELETE` 0 rows).
- Slice B: `scripts/supabase-env.mjs` (Node built-ins only) plus `pnpm supabase:env`. It reads
  `supabase status --output-format json`, writes only `VITE_SUPABASE_URL`,
  `VITE_SUPABASE_PUBLISHABLE_KEY` into `.env.local` and `SUPABASE_URL` into
  `apps/game-server/.dev.vars`, preserves unrelated lines, masks key-like values, and exits
  non-zero naming `supabase start --runtime podman --eager` when the stack is down. Offline unit
  tests: `scripts/test-supabase-env.mjs` (8 cases).

Slice C2 is delivered under TASK-031; `@supabase/supabase-js` is installed for Slice C1 below.

Slice C1 is implemented on `feature/task-028-auth-ui`:

- `apps/web/src/auth/` adds the lazy Supabase browser client (publishable values only, storage key
  `the-simsis-auth`), the `guest | signed-out | pending | signed-in` session store, localized error
  mapping, password sign-in / sign-up / local sign-out actions, and `onAuthStateChange` wiring with
  refresh handling.
- `AccountPanel` lives in the existing HUD panel host (top-bar account button): tabs, email and
  password with show/hide, 44 px controls, check-email and error states, identity line, sign-out.
- 25 `account.*` keys plus `top.account` were added to `packages/game-config/src/i18n.ts` in
  Spanish and English; the panel has no untranslated copy.
- `apps/web/vite.config.ts` sets `envDir: '../..'` so the root `.env.local` from
  `pnpm supabase:env` reaches Vite.
- `@supabase/supabase-js@^2.120.0` is the only new dependency (OQ-1). C2 writes are not implemented.

Slice D is implemented on `feature/task-028-server-auth`, cut from `feature/task-028-auth-ui` at
`d7c3c9e`:

- `apps/game-server/src/auth/verifySupabaseToken.ts` verifies JWTs with WebCrypto against the
  project JWKS (module-scope cache with TTL, one refetch on an unknown `kid`), enforcing signature,
  `iss`, `aud: authenticated`, `exp`, and a non-empty `sub`. It accepts `ES256` (the local CLI
  stack's actual signing algorithm) and `RS256`, selecting the key type from the header.
- `auth/socketAuth.ts` reads the optional `['access-token', <jwt>]` subprotocol, maps a missing
  token to the guest path, and returns a fail-closed rejection for a claimed but invalid token.
- `index.ts` rejects an invalid token with `401` before `acceptWebSocket`, strips any
  client-supplied identity header, and forwards the verified `sub` to the Durable Object as an
  internal header only. `PlazaRoom` records `authUid` in the socket attachment, echoes only the
  `access-token` marker on the `101`, and logs verified joins only when `AUTH_DEBUG=1`.
- `apps/web/src/net/roomClient.ts` offers the current access token as the subprotocol, retries once
  after a silent session refresh, falls back to guest with the localized session-expired notice,
  and reconnects on sign-in/sign-out. The guest path, wire protocol, `playerId`, and origin
  allowlist are unchanged.
- The server-side unit matrix lives in `apps/game-server/src/auth/*.test.ts` and
  `rooms/attachment.test.ts`; `apps/game-server` gains `vitest` as a dev dependency (already used
  repo-wide; no runtime dependency) and a `test` script.

## Review

Pending. Reviewer focus per spec §13: the WebCrypto verifier matrix (TS-01), the fail-closed
behavior matrix (including the ES256 deviation), the revoke grant assertions, and the
restart-stability loop (TS-04).

## Verification

Slices A and B, run on 2026-12-11 with Supabase CLI `3.6.0` and Podman `6.2.1`:

| Command                                             | Result                                                                           |
| --------------------------------------------------- | -------------------------------------------------------------------------------- |
| `supabase start --runtime podman --eager`           | exit 0, both migrations applied                                                  |
| `supabase db reset`                                 | exit 0, `20261204000100` then `20261210000100` applied                           |
| `./scripts/verify-local-supabase.sh`                | exit 0, 23 PASS lines (15 original + 8 new grants/denial lines)                  |
| `pnpm supabase:env` (stack up)                      | exit 0, `.env.local` and `.dev.vars` written                                     |
| `pnpm supabase:env` (stack stopped)                 | exit 1, `local Supabase stack is not running. Start it with: supabase start ...` |
| `pnpm supabase:env` (stale hand-edited file)        | exit 0, stale URL/key corrected, unrelated `VITE_GAME_SERVER_URL` kept           |
| `node --test scripts/test-supabase-env.mjs`         | exit 0, 8/8 tests pass                                                           |
| `pnpm check` (stack stopped)                        | exit 0, format, docs:check (127 docs), lint, typecheck, tests, build all green   |
| `git grep "sb_secret_\|service_role"` (AC-19)       | no secret values; hits are role names in existing shim/docs/specs                |
| `git grep "127.0.0.1:233\|localhost:23314\|:32569"` | no hits in `apps`, `packages`, or `scripts`                                      |

Evidence, logs, and the endpoint record are in
[`docs/reviews/TASK-028/slices-a-b-evidence.md`](../reviews/TASK-028/slices-a-b-evidence.md).
The stack was stopped afterwards (`supabase stop`, zero TASK-028 containers left).

Slice C1, run on 2026-12-11 with the same stack plus a headless Chromium driver:

| Command/check                                    | Result                                                      |
| ------------------------------------------------ | ----------------------------------------------------------- |
| `pnpm --filter @the-simsis/web typecheck`        | exit 0                                                      |
| `pnpm --filter @the-simsis/web test`             | exit 0, 339 tests in 31 files (25 new auth cases)           |
| live driver: guest → sign-up → Mailpit → confirm | PASS, auth.users row 1, no profile/character rows yet       |
| live driver: unconfirmed sign-in, wrong password | PASS, localized errors, no session                          |
| live driver: reload and forced token refresh     | PASS, session kept, new access token minted                 |
| live driver: sign-out                            | PASS, session cleared, guest preferences byte-identical     |
| live driver: stack stopped                       | PASS, localized unreachable state, no session               |
| `pnpm check` (stack stopped)                     | exit 0, prettier, docs:check, lint, typecheck, tests, build |

Evidence: [`docs/reviews/TASK-028/slice-c1-evidence.md`](../reviews/TASK-028/slice-c1-evidence.md)
and `docs/reviews/TASK-028/evidence/c1/` (six screenshots, driver logs, database row counts).

Slice D, run on 2026-12-11 with the real local stack and a browser session:

| Command/check                                     | Result                                                                      |
| ------------------------------------------------- | --------------------------------------------------------------------------- |
| `pnpm --filter @the-simsis/game-server test`      | exit 0, 27 tests in 4 files (verifier, admission, attachment, room headers) |
| `pnpm --filter @the-simsis/game-server typecheck` | exit 0                                                                      |
| `pnpm --filter @the-simsis/web test`              | exit 0, 345 tests in 32 files                                               |
| browser sign-in → room join                       | PASS, `[auth] authenticated join uid=<sub>` logged                          |
| second tab, same account                          | PASS, same `uid`, distinct `playerId`                                       |
| sign-out → room reconnect                         | PASS, guest join, no `authUid`, 101 with no auth log                        |
| curl matrix: guest / valid / malformed / bad sig  | 101 / 101 / 401 / 401                                                       |
| curl: marker without token                        | 401                                                                         |
| raw spoof: uid header, no token                   | 101 guest, no auth log, attacker uid absent                                 |
| curl: disallowed origin with valid token          | 403                                                                         |
| `pnpm check` (stack stopped)                      | exit 0                                                                      |

Evidence: [`docs/reviews/TASK-028/slice-d-evidence.md`](../reviews/TASK-028/slice-d-evidence.md)
and `docs/reviews/TASK-028/evidence/d/`.

## Open questions / blockers

- OQ-1 (user): approved on 2026-12-11. `@supabase/supabase-js` may be added to `apps/web` when
  Slice C1 starts; it is not installed by Slices A/B.
- OQ-2 (user, non-blocking, future deploy phase): hosted email confirmation needs a real SMTP
  provider decision; assumed confirmations stay on.
- Pinned during Slice D: the local token `iss` is `${SUPABASE_URL}/auth/v1` and `aud` is
  `authenticated`; the CLI 3.6.0 stack signs `ES256`, so the verifier supports ES256 and RS256;
  workerd echoes `Sec-WebSocket-Protocol` on the `101`, so the subprotocol transport shipped and
  the query-parameter fallback was not used.
