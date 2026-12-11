# TASK-028 — Supabase Auth and Character Persistence (Local-First, Production-Switchable)

## 1. Title and task ID

- **Title:** TASK-028 — Supabase Auth and Character Persistence (Local-First, Production-Switchable)
- **Task ID:** TASK-028
- **Spec path:** `docs/specs/TASK-028-supabase-auth-persistence.md`
- **Status:** Implemented through Slice D. OQ-1 (`@supabase/supabase-js`) was approved by the user
  on 2026-12-11. Slices A/B are on `feature/task-028-grants-env`, C1 on `feature/task-028-auth-ui`,
  and D on `feature/task-028-server-auth`; C2 remains.
- **Inspected state:** 2026-12-10, branch `chore/local-supabase-stack` at `7c4df0e` (`main` at `71a2f62`). Inspected `AGENTS.md`, `README.md`, `docs/technical/persistence.md`, `docs/technical/development.md`, `docs/technical/deployment.md`, `docs/reviews/TASK-027/local-supabase-stack.md`, `supabase/config.jsonc`, `supabase/migrations/20261204000100_initial_profiles_and_characters.sql`, `scripts/verify-local-supabase.sh`, `apps/web/src/state/useGameStore.ts`, `apps/web/src/net/roomClient.ts`, `apps/game-server/src/index.ts`, `apps/game-server/src/rooms/PlazaRoom.ts`, `apps/game-server/wrangler.jsonc`, `scripts/container-smoke.mjs`, `.env.example`, `package.json`, and the documentation portal and templates.
- **Dependencies:** TASK-027 (real local Supabase stack, proven on this branch). Slices A and B have no other dependency; Slices C1/C2 are gated on OQ-1.
- **Readiness:** OQ-1 is resolved. Slices A, B, C1, and D are implemented and verified locally; C2
  (character persistence) remains.

## 2. Context

### 2.1 Current state and the problem

The game is guest-only. Verified facts from the inspected code:

- The web app has no Supabase client. `apps/web/src/state/useGameStore.ts` persists only
  `locale`, `playerName`, `appearance`, `graphics`, `graphicsAdapter`, and `controlMode` to
  `localStorage` key `the-simsis-preferences` (Zustand `persist`, version 1). Character state does
  not follow the user across devices or browsers.
- There is no typed-in guest id. `PlazaRoom.fetch` mints `playerId: crypto.randomUUID()` per
  socket (`apps/game-server/src/rooms/PlazaRoom.ts` line 70) and stores it in the hibernated
  socket attachment; the `join` message carries only `protocolVersion`, `name`, and `appearance`.
  Chat authorship uses the client-supplied display name plus this per-socket id. The brief's
  "typed-in guest id" premise is therefore corrected here: identity is already server-assigned;
  it is just anonymous and throwaway.
- The origin allowlist (`ALLOWED_ORIGINS`, default `http://localhost:5173`,
  `http://127.0.0.1:5173`) lives in `apps/game-server/src/index.ts` and `wrangler.jsonc`. It is
  connection admission, not authentication.
- TASK-027 proved a real local Supabase stack (CLI 3.6.0, Podman runtime): sign-up, Mailpit
  confirmation, password sign-in, own-row writes/reads, seven own-row RLS policies, cross-user
  denial, anon 401, and stop/start persistence. Migration `20261204000100` is applied through the
  Supabase ledger. Ports are dynamic per stack (current: API 23314, DB 32569, Studio 23962,
  Mailpit 28110) and client values live in the gitignored `.env.local`.
- Known deviation: Supabase default privileges leave `authenticated` with `DELETE`, `TRUNCATE`,
  `REFERENCES`, and `TRIGGER` on `public.profiles`, and `TRUNCATE`, `REFERENCES`, `TRIGGER` on
  `public.characters`, beyond the documented contract. RLS still bounds access (no
  `profiles` DELETE policy exists), but `docs/technical/persistence.md` reads as an exact grant
  set, so local and production must be brought in line with the documented contract.

### 2.2 Stack and policy constraints that shape this spec

- `AGENTS.md` fixes the stack (Supabase is already in it), mandates server authority, forbids
  secrets in the browser beyond the publishable key, forbids new dependencies without approval,
  and requires i18n for all user-facing copy (Spanish-first, complete English).
- `AGENTS.md` module rules: keep network contracts in `@the-simsis/game-types` and validation in
  `@the-simsis/validation`; no browser-only imports in Workers; use the existing store contract
  (`useGameStore` for UI/preferences, `useRoomStore` for room status); no second UI store and no
  new socket message types for UI-only state.
- `supabase/local/**` is the local-only plain-Postgres shim for the Compose/CI path and must stay
  exactly there. The production migration must stay Supabase-native.
- Zero cost, no card, no hosted project in this task. No deploy, no push, no merge.

## 3. Goal

Wire real email+password accounts into the web app against the already-proven local Supabase
stack, persist each signed-in user's character (display name, locale, appearance) to
`public.profiles` / `public.characters` under the existing RLS, let the game server bind a
verified Supabase identity to room sockets instead of trusting an anonymous per-socket id, and
make the local-to-production switch a pure environment change (URL + publishable key). Guest
mode remains the offline/no-account fallback, and a first sign-in migrates guest state into the
account non-destructively. This task is not a shop, currency, homes, social features, a hosted
Supabase project, a deployment, or a rewrite of the room protocol: no new socket message types
are added and the wire contract is unchanged.

## 4. Functional requirements

### 4.1 Slice A — grant-precision revoke migration

1. Add a new Supabase-native migration
   `supabase/migrations/20261210000100_revoke_authenticated_default_grants.sql` that revokes,
   idempotently (plain `REVOKE` statements; do not edit the applied
   `20261204000100` migration):
   - `DELETE`, `TRUNCATE`, `REFERENCES`, `TRIGGER` on `public.profiles` from `authenticated`;
   - `TRUNCATE`, `REFERENCES`, `TRIGGER` on `public.characters` from `authenticated`
     (`DELETE` on `characters` is a documented grant and stays).
2. Do not touch policies, triggers, or the local shim. The Compose shim path applies
   migrations in lexical order, so the same file runs there unchanged.
3. Extend `scripts/verify-local-supabase.sh` with SQL assertions (via the REST-exposed catalog
   is not possible; use `psql` through the stack's published DB port, or a dedicated
   assertion step that runs `supabase db execute`/`psql` against the status-provided DB URL)
   plus HTTP assertions:
   - grants matrix: `authenticated` holds exactly `SELECT, INSERT, UPDATE` on `profiles` and
     exactly `SELECT, INSERT, UPDATE, DELETE` on `characters`; `anon` holds none;
   - authenticated `DELETE` against `profiles` returns HTTP `403` (privilege denied), for own
     row and cross-user row alike;
   - cross-user `DELETE` against `characters` affects `0` rows (RLS, as before).

### 4.2 Slice B — environment generation (`pnpm supabase:env`)

1. The local stack uses dynamic ports per run, so committed or hand-edited `.env.local` values
   go stale after a restart. **Decision: generate, do not pin.** Rationale: pinning ports in
   `supabase/config.jsonc` accepts silent conflicts (the CLI exists to allocate free ports), and a
   stale pin fails confusingly; deriving from `supabase status` always matches reality and fails
   loudly when the stack is down.
2. Add `scripts/supabase-env.mjs` (Node 24 built-ins only, matching the repo's zero-dependency
   script style) and register `"supabase:env": "node scripts/supabase-env.mjs"` in the root
   `package.json`. The script:
   - runs `supabase status --output-format json`; if the stack is not running, exits non-zero
     with one clear line naming the fix (`supabase start --runtime podman --eager`);
   - writes the gitignored root `.env.local` with `VITE_SUPABASE_URL` (the API URL) and
     `VITE_SUPABASE_PUBLISHABLE_KEY` (publishable key only; never the anon-secret or
     service-role values that `status` also exposes);
   - writes the gitignored `apps/game-server/.dev.vars` with `SUPABASE_URL` (same API URL) so
     Wrangler dev picks it up automatically;
   - preserves unrelated existing keys in both files (read, update, rewrite);
   - prints a short before/after summary of the values it changed and exits `0` only when every
     required value was found.
3. Add a load-time guard in the web app (dev only is acceptable): if
   `VITE_SUPABASE_URL`/`VITE_SUPABASE_PUBLISHABLE_KEY` are set but unreachable, the account UI
   surfaces a localized "auth service unavailable" state instead of hanging (see 4.3).

### 4.3 Slice C1 — web sign-up / sign-in / sign-out

1. Add `@supabase/supabase-js` to `apps/web` (OQ-1; free, MIT; the stack is already fixed to
   Supabase by `AGENTS.md`). Justification: session persistence, refresh-token rotation, PKCE
   handling, and error mapping are security-sensitive and maintained by the SDK; hand-rolling
   them invites auth bugs. The server side does NOT need the SDK (4.5).
2. New module `apps/web/src/auth/`:
   - `client.ts`: one `createClient(VITE_SUPABASE_URL, VITE_SUPABASE_PUBLISHABLE_KEY)` with
     `auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false }`;
     localStorage-key namespaced `the-simsis-auth`.
   - `useAuthStore.ts`: a small session store (status: `guest | signed-out | pending |
signed-in`, user id/email, error string). This is session/account domain state, not
     UI/preferences state, so it does not violate the "no second UI store" rule; it holds no
     appearance/name/locale (those stay in `useGameStore`).
   - `AccountPanel.tsx` (HUD panel, native `<dialog>`/accessible form, 44 px targets): tabs for
     sign-in and sign-up (email + password, password field with show/hide), sign-out button, and
     the signed-in identity line. All copy through `useTranslation()` keys added to
     `@the-simsis/game-config` (`es` and `en` both complete): sign-up success/check-email,
     sign-in wrong-credentials, email-unconfirmed, network/auth-unreachable, weak password,
     session-expired, and signed-out notices.
3. Sign-up flow: email + password (`minimum_password_length` 6 locally, UI hints at 8+),
   confirmation email lands in Mailpit locally; the panel shows the localized "check your email"
   state; following the confirmation link redirects to the allowed `site_url`
   (`http://localhost:5173`, already configured).
4. Sign-in flow: password grant; visible localized error states for wrong credentials,
   unconfirmed email, and unreachable service; no session is created on failure.
5. Session persistence and refresh: reload keeps the session; the SDK's `onAuthStateChange`
   updates `useAuthStore`; token refresh works with the local `jwt_expiry: 3600`.
6. Sign-out: clears the Supabase session and `useAuthStore` returns to `signed-out`/guest
   behavior; the room client reconnects without a token (guest), and `localStorage` guest values
   remain intact (non-destructive).

### 4.4 Slices C1/C2 — guest migration and character persistence

1. **First sign-in migration (non-destructive, default-up):** when a session is established and
   the account has no `profiles` row, insert one from the current guest `localStorage` state
   (`playerName` → `display_name` via the existing trim/2–20 rules, `locale`, `appearance`
   → `characters.appearance` through `normalizeAppearance` and the schema's object check), and
   create the `characters` row in the same flow. The guest `localStorage` key
   `the-simsis-preferences` is never deleted by this task. If the account already has rows, the
   account wins: hydrate `useGameStore` from the database through the existing setters
   (`setPlayerName`, `setLocale`, `updateAppearance`), so character state is tied to the
   signed-in user, not the browser.
2. **Save path (signed-in only):** changes to `display_name`, `locale`, or `appearance` are
   saved with a 1.5 s debounce plus an immediate save on sign-out, via REST `PATCH` on
   `profiles` and `characters` (RLS-enforced own-row). Validation before write reuses the shared
   schemas/normalizers; the DB check (`appearance` is a JSON object) stays the last line.
3. **Guest mode unchanged:** with no session, no Supabase session is created, no rows are
   written, and today's behavior (guest id, localStorage preferences) is preserved exactly.
   Guests see the same plaza, chat, and panels.
4. **Restore across devices:** a second browser (or a cleared profile) that signs in sees the
   account's `display_name`, `locale`, and `appearance`, not that browser's guest values.
5. Failure behavior: if a save fails (stack stopped mid-session), show a localized toast and
   keep the guest/local value; do not throw away local state. If restore fails, fall back to the
   local guest values.

### 4.5 Slice D — game-server token verification

1. **Method: JWKS verification, not a shared secret.** Rationale: the JWT secret is a
   server-only secret that would have to be copied into the game-server's configuration to use
   HMAC; JWKS needs only the public URL, works identically local and hosted (TASK-027 proved
   `/auth/v1/.well-known/jwks.json` locally), and matches the asymmetric signing-key era the CLI
   already uses. No new server dependency: verify RS256 with the Workers/Vitest-shared WebCrypto
   API.
2. Transport: the browser cannot set headers on `WebSocket`. The client offers the access token
   as a WebSocket subprotocol: `new WebSocket(url, ['access-token', token])`; the server reads
   `Sec-WebSocket-Protocol`, splits the two entries, takes the second, and echoes
   `Sec-WebSocket-Protocol: access-token` on the `101` response
   (`new Response(null, { status: 101, webSocket: client, headers: { 'Sec-WebSocket-Protocol':
'access-token' } })`). Rationale: subprotocol keeps the short-lived token out of URLs, which
   are far more likely to be copied into logs. **Fallback (pre-authorized in this spec):** if
   local Wrangler/workerd rejects the echo header, implementer records a deviation note and
   switches to the query parameter `?token=`, keeping every other requirement unchanged; the
   decision and its trade-off (log exposure of a ≤1 h token) must be recorded in the task
   evidence.
3. Verification module `apps/game-server/src/auth/verifySupabaseToken.ts` (platform-neutral,
   WebCrypto only, unit-tested in `apps/game-server` vitest): parse the JWT; fetch and
   module-scope-cache the JWKS (re-fetch on unknown `kid`, cache with a TTL of the key set); the
   expected issuer and JWKS URL are both derived from the single `SUPABASE_URL` env var
   (`${SUPABASE_URL}/auth/v1` and `${SUPABASE_URL}/auth/v1/.well-known/jwks.json`); require
   `aud: "authenticated"`, unexpired `exp`, matching `iss`, and a valid RS256 signature against
   the JWKS. Unit tests generate a local RSA keypair with Node `crypto`, sign fixtures, and
   cover: valid token, expired, wrong issuer, wrong audience, bad signature, unknown kid,
   malformed JWT.
4. Behavior matrix in `apps/game-server/src/index.ts` (before handing the request to the
   Durable Object) and `PlazaRoom`:
   - No subprotocol token offered → exactly today's guest path: server-minted random UUID
     `playerId`. The server never downgrades silently.
   - Valid token → join proceeds; the socket attachment gains `authUid: <sub>` (verified account
     id). `playerId` remains the per-socket random UUID so the roster/runtime identity semantics
     are unchanged (two tabs of one account stay two players). The wire protocol is unchanged:
     no new message types, no new join fields. Chat authorship and rate limits behave exactly
     as today, now attributable to a verified `authUid` server-side (future per-account limits
     can key on it; out of scope here).
   - Token offered but invalid (any failure from the matrix above) → the upgrade is rejected
     with HTTP `401` before `acceptWebSocket`. The client maps this to the localized
     "session-expired" notice, attempts one silent session refresh, and reconnects; if still
     failing, it reconnects as a guest. The server-side rule is absolute: a claimed identity is
     never honored without verification.
5. The game-server reads `SUPABASE_URL` from Worker env: locally from `apps/game-server/.dev.vars`
   (written by `pnpm supabase:env`), hosted from Worker vars. If `SUPABASE_URL` is unset, the
   server logs once and treats every join as a guest (deploy-safe degradation, no crash).
   No service-role key, no JWT secret, and no DB access are added to the game-server: the room
   stays transient and Durable-Object-backed.
6. Origin allowlist: unchanged. Verification is orthogonal to `ALLOWED_ORIGINS`; a disallowed
   origin is still `403` regardless of token, and deployment.md's existing note ("the allowlist
   is not authentication") remains true and gains its converse: a token is not an origin pass.
7. `scripts/container-smoke.mjs` is untouched: its guest join (no token) must keep passing,
   proving guest mode survives the auth work. The Compose path keeps the plain-Postgres shim and
   gains no Supabase dependency; auth runs only on the host path with the CLI stack.

### 4.6 Slice B/D — local vs production switch

1. One switch: the deployed/local difference is env values only —
   `VITE_SUPABASE_URL` + `VITE_SUPABASE_PUBLISHABLE_KEY` (web) and `SUPABASE_URL`
   (game-server). No code path may branch on environment; no hardcoded `127.0.0.1` or port
   may appear in the new app code (the only local literals allowed are in the gitignored
   `.env.local`/`.dev.vars` and in docs as examples).
2. No secrets beyond the publishable key reach the repo or the browser: the service-role key is
   not used anywhere in this task (the web writes through RLS as `authenticated`; the
   game-server verifies tokens and never writes). `.env.example` gains only comment lines and
   placeholder names that already exist.
3. Production changes at deploy time (documented, not executed): hosted Supabase project URL and
   publishable key in the web env; `SUPABASE_URL` Worker var; the same migrations applied through
   the approved Supabase path per deployment.md's runbook. Container/Compose deploy path is
   unchanged by this task.

## 5. Non-functional requirements

- **Zero cost and no new dependencies.** One approved exception: `@supabase/supabase-js` in
  `apps/web` (OQ-1, approved by the user on 2026-12-11). Nothing else is added; the server verifier
  uses built-in WebCrypto.
- **No network in tests.** The offline gate (`pnpm check`) never talks to Supabase: the client is
  mocked in unit tests; token fixtures are locally generated; the stack-dependent proof stays in
  `scripts/verify-local-supabase.sh` and the manual runbook.
- **Performance.** No per-frame changes. Auth/session work is login/logout/panel-level. The
  JWKS fetch adds one cached HTTP call to the first authenticated room connect; module-scope
  caching keeps steady-state connects fetch-free. The 10 Hz movement and chat cadences are
  untouched.
- **Reliability.** Supabase absent → sign-in shows the localized unreachable state, saves no-op
  with a toast, guest play continues, room stays guest-mode. Auth provider down mid-session →
  the room keeps its verified `authUid` for that socket's life; new joins degrade per the
  behavior matrix. JWKS unreachable → authenticated joins fail closed (`401`), never open.
- **Determinism.** Migration ordering is lexical (`20261204000100` then `20261210000100`); the
  revoke statements are idempotent; first-sign-in migration runs once per account (guarded by
  "no existing profile row").
- **Cross-platform.** Path names with spaces (the repo lives in one) are quoted in all new
  scripts; `supabase-env.mjs` uses `node:child_process` without a shell string.
- **Accuracy.** persistence.md's grant table becomes exactly true (post-revoke), and its
  "Current runtime gap" section shrinks to what remains true (no API/DB-backed gameplay data
  beyond the character; fixtures stay fixtures). development.md documents `pnpm supabase:env`.
  deployment.md documents the env-only switch.
- **Accessibility.** The account panel follows the HUD rules: native modal semantics, visible
  focus, 44 px targets, textual status, live-region error announcements, contrast, and
  reduced-motion support; it is reachable from the existing HUD panel set.
- **i18n.** All new player-facing copy is `MessageKey`-checked dictionary entries; `es` default
  and complete `en`; no hardcoded prose. Code, tests, docs, and commit messages stay English.
- **Security.** Server authority preserved: the server still assigns `playerId` and validates
  every message; verified identity is granted only from a signature-checked token; no secret
  beyond the publishable key reaches the browser; the game-server gets no DB credential; RLS
  remains the only row-access mechanism; the revoke migration tightens privileges to the
  documented minimum.
- **Maintainability.** The verifier is one small module with exhaustive unit tests; the env
  script is built-ins-only Node; no store contract changes; sources of truth stay the migration
  (schema) and `AGENTS.md` (policy).
- **Reviewability.** Reviewer can re-run: `pnpm check` (offline), `pnpm supabase:env`,
  `supabase start` + extended `verify-local-supabase.sh` (grants + auth + RLS), the manual
  browser runbook (AC-23), and grep checks for secret/literal leaks (AC-19, AC-20).

## 6. Out of scope

- Shop, currency, homes, social features, friends, or any HUD fixture becoming database-backed.
- A hosted Supabase project, production credentials, deploy, push, merge, or provider signup.
- New socket message types, new join fields, or roster identity changes (per-socket `playerId`
  stays).
- Password reset/recovery email flows and account deletion (a `profiles` delete policy stays
  forbidden per AGENTS.md).
- OAuth providers, MFA, magic links, anonymous Supabase sign-ins (`enable_anonymous_sign_ins`
  stays `false`), realtime, storage, or edge functions.
- The Compose/CI shim gaining auth; it stays the schema/RLS path only.
- Per-account rate limits or bans in the room (the `authUid` plumbing makes them possible; a
  later task decides).

## 7. Affected modules and files

### New files

| Path                                                                         | Purpose                                                                   |
| ---------------------------------------------------------------------------- | ------------------------------------------------------------------------- |
| `supabase/migrations/20261210000100_revoke_authenticated_default_grants.sql` | Tighten `authenticated` grants to the documented contract                 |
| `scripts/supabase-env.mjs`                                                   | Generate `.env.local` and `.dev.vars` from `supabase status`; fail loudly |
| `apps/web/src/auth/client.ts`                                                | Single Supabase client, publishable key only                              |
| `apps/web/src/auth/useAuthStore.ts`                                          | Session status/user/error store (no appearance/name/locale)               |
| `apps/web/src/auth/AccountPanel.tsx`                                         | Sign-up / sign-in / sign-out HUD panel                                    |
| `apps/web/src/auth/migrateGuest.ts`                                          | First-sign-in guest→account upsert + account hydration                    |
| `apps/web/src/auth/characterSync.ts`                                         | Debounced own-row save/load for profile + character                       |
| `apps/game-server/src/auth/verifySupabaseToken.ts`                           | WebCrypto RS256 + JWKS verifier                                           |
| `apps/game-server/src/auth/verifySupabaseToken.test.ts`                      | Keypair-signed fixture tests for the full behavior matrix                 |
| `docs/tasks/TASK-028.md`                                                     | Task record                                                               |
| `docs/specs/TASK-028-supabase-auth-persistence.md`                           | This spec                                                                 |

### Modified files

| Path                                      | Change                                                                             |
| ----------------------------------------- | ---------------------------------------------------------------------------------- |
| `package.json`                            | `supabase:env` script                                                              |
| `apps/web/package.json`                   | `@supabase/supabase-js` dependency (OQ-1)                                          |
| `apps/web/src/net/roomClient.ts`          | Offer the token as subprotocol on connect; handle `401` → refresh → guest fallback |
| `apps/game-server/src/index.ts`           | Read/parse subprotocol, verify, pass result through, `401` on invalid              |
| `apps/game-server/src/rooms/PlazaRoom.ts` | Attachment `authUid`; no protocol or roster change                                 |
| `apps/game-server/src/env.ts`             | Optional `SUPABASE_URL`                                                            |
| `packages/game-config/src/i18n.ts`        | New account/auth message keys (es + en)                                            |
| `scripts/verify-local-supabase.sh`        | Grants-matrix, profiles-DELETE-403, cross-user-DELETE assertions                   |
| `.env.example`                            | Comment lines for `SUPABASE_URL` (Worker, local dev via `pnpm supabase:env`)       |
| `docs/technical/persistence.md`           | Grant matrix corrected (post-revoke), runtime-gap update, `supabase:env`           |
| `docs/technical/development.md`           | `pnpm supabase:env` in the real-stack section                                      |
| `docs/technical/deployment.md`            | Env-only production switch; JWKS/verification note                                 |
| `docs/README.md`                          | Status labels only if docs:check requires                                          |

### Explicitly untouched

| Path / area                                                       | Reason                                                        |
| ----------------------------------------------------------------- | ------------------------------------------------------------- |
| `supabase/config.jsonc`                                           | Dynamic ports are intentional; generation beats pinning (4.2) |
| `supabase/local/**`                                               | Shim stays Compose/CI-only                                    |
| `supabase/migrations/20261204000100_*`                            | Applied migration; new file instead                           |
| `packages/game-types`, `packages/validation`                      | No wire-protocol change                                       |
| `scripts/container-smoke.mjs`, `compose.yaml`                     | Guest smoke path must keep passing unchanged                  |
| `apps/api`                                                        | No auth role in this task                                     |
| HUD fixture data (level, XP, coins, missions, shop, home)         | Out of scope                                                  |
| `docs/LIFE_SIMULATOR_AI_ARCHITECTURE.md`, `docs/art-direction.md` | Canonical; link only                                          |

## 8. Data and API contracts

- **Wire protocol: unchanged.** No new `ClientMessage`/`ServerMessage` types, no new `join`
  fields; the token rides the WebSocket handshake, not the message stream. `PROTOCOL_VERSION`
  stays `1`.
- **Database: one new migration, no schema shape change.** `profiles(id, display_name, locale,
created_at, updated_at)` and `characters(user_id, appearance, created_at, updated_at)` keep
  their columns, triggers, and seven own-row policies. Post-revoke grants: `authenticated` holds
  exactly `SELECT, INSERT, UPDATE` on `profiles` and `SELECT, INSERT, UPDATE, DELETE` on
  `characters`; `anon` holds nothing.
- **Auth REST surface (consumed, not defined):** `/auth/v1/signup`, `/auth/v1/token`,
  `/auth/v1/.well-known/jwks.json`, confirmation redirect through the already-allowed
  `site_url`. The SDK owns token/refresh details.
- **REST data surface:** `POST/PATCH` on `rest/v1/profiles` and `rest/v1/characters` with the
  user's bearer token; reads scoped by RLS to own rows.
- **Env contract:** web `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`; game-server
  `SUPABASE_URL`. Issuer and JWKS are derived, not separately configured. `.dev.vars` and
  `.env.local` stay gitignored.
- **Socket attachment contract:** one new optional field `authUid: string | null` in
  `SocketAttachment`; absent/`null` means guest. Older hibernated attachments normalize to
  `null` (same defensive pattern as `lastEmoteAt`).

## 9. Security considerations

- Verified identity comes only from a signature-checked JWT (JWKS, RS256, `iss`/`aud`/`exp`
  enforced). The server rejects a bad claimed token with `401` and never downgrades it to
  guest silently; the client decides fallback.
- Server authority intact: `playerId` stays server-assigned; movement, chat, emote, and action
  validation untouched; name/appearance remain schema-validated client input (cosmetic), and
  appearance writes are additionally bounded by the DB object check and shared normalizers.
- Secrets: only the publishable key reaches the browser (Vite `VITE_*`). The JWT secret,
  service-role key, and DB credentials never enter app code, the game-server env, or the image
  layers. The game-server performs no privileged DB operation, so no server secret is needed.
- RLS is the only row-access path; the revoke migration removes the standing privilege gap so
  local and hosted match the documented least-privilege contract.
- Token transport: subprotocol keeps the ≤1 h access token out of URLs/logs; the approved
  fallback records its trade-off if used.
- Origin allowlist unchanged and still not authentication; token verification is orthogonal and
  fail-closed.
- No captcha, no password complexity beyond the provider defaults (locally
  `minimum_password_length: 6`; UI hints 8+); rate limits are the provider's local config.

## 10. Free-tier and deployment impact

| Area                 | Task use                   | Free-tier / deployment impact                                     | Guardrail                                      |
| -------------------- | -------------------------- | ----------------------------------------------------------------- | ---------------------------------------------- |
| Local Supabase stack | All auth/persistence proof | None (already proven, ~1.4 GB disk, stopped when idle)            | No paid service, no card                       |
| Hosted Supabase      | None in this task          | Future switch is env-only; free tier exists but quotas are quotas | No project created; deployment.md wording only |
| Cloudflare Workers   | Local Wrangler only        | No deploys; `SUPABASE_URL` is a plain var                         | No deploy workflow added                       |
| Email                | Mailpit locally            | Hosted confirmation needs a real SMTP decision (OQ-2, future)     | Documented, not decided here                   |
| CI                   | Unchanged quality gates    | `pnpm check` stays offline-green                                  | No new CI secrets                              |

## 11. Acceptance criteria (testable)

### Sign-up / sign-in / sign-out (Slice C1)

- [ ] **AC-01 — Sign-up.** With the stack running and `pnpm supabase:env` applied, sign-up
      through the HUD panel creates an `auth.users` row and a Mailpit message; the panel shows the
      localized check-email state. Check: manual runbook + `supabase status`/Studio row count.
- [ ] **AC-02 — Unconfirmed sign-in refused.** Signing in before confirming shows the localized
      unconfirmed-email error and no session (`useAuthStore.status` not `signed-in`). Check: manual
      runbook; unit test of the error mapping.
- [ ] **AC-03 — Sign-in and session persistence.** After confirming via the Mailpit link,
      sign-in succeeds; a full page reload keeps the session; a forced token refresh succeeds
      against `jwt_expiry: 3600`. Check: manual runbook (two reloads) + SDK `onAuthStateChange`
      unit test.
- [ ] **AC-04 — Visible error states.** Wrong password shows the localized wrong-credentials
      error; stopped stack shows the localized unreachable error; both leave no session. Check:
      manual runbook (stack down variant) + error-mapping unit tests.
- [ ] **AC-05 — Sign-out is non-destructive.** Sign-out clears the session, reconnects the room
      as guest, and leaves `localStorage` `the-simsis-preferences` byte-identical. Check: runbook +
      `localStorage` dump comparison.

### Guest migration and persistence (Slices C1/C2)

- [ ] **AC-06 — First sign-in migrates guest state.** A guest with customized name/appearance/
      locale signs in on a fresh account; `profiles` + `characters` rows appear with those values;
      the localStorage key is unchanged. Check: runbook + REST read-back of own rows.
- [ ] **AC-07 — Cross-device restore.** A second browser profile (different guest localStorage)
      signs into the same account and shows the account's name/appearance/locale, not the local
      guest values. Check: runbook (two profiles).
- [ ] **AC-08 — Debounced save round-trip.** While signed in, changing appearance/name/locale
      saves within 2 s; a re-sign-in reads back the saved values. Check: runbook + REST read-back;
      debounce unit test.
- [ ] **AC-09 — Guest mode unchanged.** Without sign-in there is no Supabase session, no DB
      write, and the pre-task behavior (guest id, localStorage) is identical. Check: runbook +
      `scripts/container-smoke.mjs` still green.

### Game-server verification (Slice D)

- [ ] **AC-10 — Verified join.** A signed-in client joins with the token subprotocol; the
      upgrade succeeds and the socket attachment records `authUid` equal to the token's `sub`.
      Guests join exactly as before. Check: vitest matrix + runbook with a debug log of the
      attachment (dev-only).
- [ ] **AC-11 — Expired token.** An expired token gets `401` on upgrade; the client shows the
      localized session-expired notice, attempts one refresh, and reconnects (as authenticated if
      refreshed, else as guest). Check: vitest fixture + client unit test.
- [ ] **AC-12 — Invalid tokens fail closed.** Wrong signature, wrong issuer, wrong audience,
      unknown `kid`, and malformed JWT each get `401`; none is honored, none silently downgrades
      server-side. Check: `verifySupabaseToken.test.ts` all-matrix green.
- [ ] **AC-13 — Origin allowlist unchanged.** A request from a non-allowed origin is still
      `403` with or without a valid token; localhost origins still pass as guests without a token.
      Check: manual curl upgrade attempts from a disallowed origin.
- [ ] **AC-14 — Smoke path untouched.** `podman compose --profile test run --rm smoke` passes
      with zero changes to `scripts/container-smoke.mjs`; the shim remains Compose/CI-only.
      Check: the command itself.

### Grants and migration (Slice A)

- [ ] **AC-15 — Exact grant matrix.** After `supabase start` (or `supabase db reset`) with both
      migrations, the extended `verify-local-supabase.sh` asserts `authenticated` holds exactly
      `SELECT, INSERT, UPDATE` on `profiles` and `SELECT, INSERT, UPDATE, DELETE` on `characters`;
      `anon` holds none; the seven policies, triggers, and RLS flags are unchanged. Check: extended
      script section PASSES.
- [ ] **AC-16 — Least-privilege denial.** Authenticated `DELETE` on `profiles` returns HTTP
      `403` (own and cross-user); cross-user `DELETE` on `characters` affects `0` rows; the original
      cross-user read/update denials still hold. Check: extended script PASSES.

### Configuration and switchability (Slice B)

- [ ] **AC-17 — Env generation.** `pnpm supabase:env` writes matching `.env.local` and
      `.dev.vars` from `supabase status`; with the stack stopped it exits non-zero with a clear
      fix-it message. Check: run both variants; inspect the two files.
- [ ] **AC-18 — Restart on new ports.** `supabase stop` then `supabase start` (new dynamic
      ports), then one documented command (`pnpm supabase:env`) and a page reload: the app still
      signs in and the room still authenticates. No hand-edited port anywhere. Check: runbook
      recording old and new ports from `supabase status`.
- [ ] **AC-19 — No secret leakage.** `git grep -nE "sb_secret_|service_role" -- apps packages
scripts supabase docs` (excluding `.env.example` comments and this spec) finds no value; the
      built web bundle contains only `VITE_`-derived values. Check: the grep + a bundle grep for
      `sb_publishable` presence and `sb_secret`/`service_role` absence.
- [ ] **AC-20 — No local literals in code.** `git grep -nE "127\.0\.0\.1:233|localhost:23314|
:32569" -- apps packages scripts` finds nothing (docs and gitignored env files excepted).
      Check: the grep.

### Tests and docs (all slices)

- [ ] **AC-21 — Offline gate.** `pnpm check` is green with the stack stopped: verifier matrix,
      store, migration-merge, debounce, and env-script unit tests all run without network. Check:
      the command.
- [ ] **AC-22 — Stack proof.** `supabase start --runtime podman --eager` then the extended
      `./scripts/verify-local-supabase.sh` prints every original PASS line plus the new
      grants/denial PASS lines. Check: the command output.
- [ ] **AC-23 — End-to-end browser run.** The runbook's scripted-or-manual pass records: sign-up
      → Mailpit confirm → sign-in → appearance change → second-browser restore → sign-out, with
      screenshots or a browser-check log under `docs/reviews/TASK-028/`. Check: evidence files.
- [ ] **AC-24 — Docs current and validated.** persistence.md's grant table matches the
      post-revoke reality, its runtime-gap section no longer claims "no web code imports a Supabase
      client", development.md documents `pnpm supabase:env`, deployment.md documents the env-only
      switch, and `npx pnpm docs:check` passes. Check: the command + review diff.

## 12. Test scenarios

### TS-01 — Offline verifier matrix (vitest)

1. Generate an RSA keypair; serve a synthetic JWKS from an in-memory fetch stub.
2. Sign tokens for: valid, expired, wrong `iss`, wrong `aud`, unknown `kid`, tampered payload,
   non-JWT garbage.
3. Expected: only the valid token verifies; each failure returns a distinct reason;
   the JWKS stub is fetched once and re-fetched only for the unknown `kid`.

### TS-02 — Guest migration merge (vitest)

1. Empty account + guest localStorage state → upsert payloads for `profiles`/`characters`.
2. Existing account rows → hydration applies DB values through `useGameStore` setters.
3. Expected: localStorage never written by the migration path; account values win on restore.

### TS-03 — Room auth integration (vitest + manual)

1. Unit: `Sec-WebSocket-Protocol` parsing (two-entry and absent forms), `401` responses for the
   full failure matrix, guest path untouched.
2. Manual: signed-in tab joins (debug attachment log shows `authUid`), second tab same account
   joins as a second player (distinct `playerId`), guest tab joins alongside both.

### TS-04 — Restart-stability loop (scripted manual)

1. `supabase stop`; record ports; `supabase start`; confirm ports changed; `pnpm supabase:env`;
   reload app; sign in; join room.
2. Expected: zero manual port edits; one loud failure if `supabase:env` is skipped with the stack
   down.

### TS-05 — Full-stack proof

1. `supabase start --runtime podman --eager && ./scripts/verify-local-supabase.sh`.
2. Expected: original TASK-027 PASS lines + new grants/DELETE-denial PASS lines, all green in
   one run.

## 13. Open questions and assumptions

### Open questions

- **OQ-1 (resolved 2026-12-11):** the user approved adding `@supabase/supabase-js` to `apps/web`
  (free, MIT, no card). `AGENTS.md` requires explicit approval for dependencies; the dependency is
  recorded here and installed only when Slice C1 starts.
- **OQ-2 (user, non-blocking, future):** when a hosted project is created later, keep email
  confirmations (requires choosing a real SMTP provider, a deployment-phase decision) or disable
  them on hosted. This task assumes confirmations stay on, as locally.

### Assumptions

- **Confirmed:** the local GoTrue access token's `iss` is `${SUPABASE_URL}/auth/v1` and `aud` is
  `authenticated`; the verifier derives both from `SUPABASE_URL` and the refusal matrix covers
  wrong issuer and audience.
- **Deviation (Slice D):** the local CLI 3.6.0 stack signs access tokens with **ES256** (EC P-256),
  not RS256. The verifier therefore accepts `ES256` and `RS256`, selecting the key type from the
  token header and matching it in the JWKS. The RS256 matrix remains covered by unit tests; the
  live round trip proves ES256. Supporting only RS256 would reject every real local token.
- **Confirmed:** `workerd` echoes `Sec-WebSocket-Protocol` on the `101`; the subprotocol transport
  shipped and the query-parameter fallback was not used.
- Signed-in users accept that account values override per-browser guest values on restore
  (4.4.1). Impact if false: a per-browser "keep local" prompt would be needed; flagged in the
  runbook so the user can veto after trying it.
- Two tabs of one account remain two room players (per-socket `playerId` kept). A later task can
  key presence on `authUid` if single-presence is wanted.

### Risks and mitigations

| Risk                                                       | Mitigation                                                                                                                                                                           |
| ---------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Hand-rolled JWKS/RS256 verification has a crypto flaw      | WebCrypto only (no hand math), exhaustive signed-fixture tests (TS-01), fail-closed `401`, reviewer focus on the verifier; `jose` remains a fallback requiring another approval      |
| Dynamic-port staleness breaks the dev loop after a restart | `pnpm supabase:env` regenerates and fails loudly; AC-18 proves the restart loop                                                                                                      |
| Supabase/auth outage degrades the game                     | Guest mode is the fallback everywhere; saves no-op with a toast; room joins fail closed per the behavior matrix; documented in persistence.md and development.md                     |
| Dependency approval blocks the auth UI (OQ-1)              | Slices A, B, D proceed independently; C is isolated behind a small `auth/` module                                                                                                    |
| First-sign-in migration double-writes on parallel tabs     | Guarded by own-row RLS and an upsert keyed on `id`/`user_id`; a second tab's insert into existing rows is rejected by RLS duplicate-key semantics; debounce keeps updates idempotent |
| Subprotocol echo unsupported in workerd                    | Pre-authorized query-param fallback with a recorded trade-off (4.5.2)                                                                                                                |

## 14. Documentation impact

- **Documentation required:** yes
- **Reason:** the runtime gap partially closes, the documented grant set becomes exactly true,
  a new dev command appears, and the deployment switch becomes env-only.
- **Game Codex:** `docs/game/roadmap.md` — accounts/persistence row status update, or `none` if
  the row already says "future" and stays accurate for gameplay-facing scope.
- **Engineering Manual:** `docs/technical/persistence.md` — grant matrix post-revoke, runtime-gap
  rewrite, `pnpm supabase:env`, first-sign-in migration rule; `docs/technical/development.md` —
  `pnpm supabase:env` command and restart loop; `docs/technical/deployment.md` — env-only
  production switch and JWKS note; `docs/technical/networking.md` — one sentence on the
  subprotocol token (no protocol change).
- **ADRs:** none — the stack decision (Supabase) predates this task; the JWKS-vs-shared-secret
  choice is recorded in this spec and persistence.md, not as a new ADR.
- **Templates/governance:** none — no workflow or template change.
- **Root/project docs:** `README.md` — one line in "Current prototype" that accounts and
  persisted characters exist locally (if and only if Slice C lands in the same change);
  `.env.example` comment lines for `SUPABASE_URL`.
- **Historical records:** `docs/tasks/TASK-028.md` (new task record), this spec, and
  `docs/reviews/TASK-028/` evidence. **Named gap:** TASK-027 has a review
  (`docs/reviews/TASK-027/local-supabase-stack.md`) but no `docs/tasks/TASK-027.md` record;
  this task's documentation slice should add that missing record (mechanical backfill, one
  page from the existing review) so the task index stays complete.
- **Validation:** `npx pnpm docs:check`; manual checks: the AC-23 runbook evidence.
