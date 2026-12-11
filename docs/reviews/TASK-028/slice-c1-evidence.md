# TASK-028 Slice C1 — account panel evidence

> **Status:** implemented (web auth UI; character persistence is Slice C2)
> **Branch:** `feature/task-028-auth-ui`, cut from `feature/task-028-grants-env` at `2c6f717`
> **Date:** 2026-12-11
> **Scope:** local Supabase stack only. No hosted project, deploy, push, merge, or cost.

## What was built

- `apps/web/src/auth/client.ts`: one lazy `createClient` using only `VITE_SUPABASE_URL` and
  `VITE_SUPABASE_PUBLISHABLE_KEY`, `persistSession: true`, `autoRefreshToken: true`,
  `detectSessionInUrl: false`, storage key `the-simsis-auth`. Offline checkouts without
  `.env.local` stay in guest mode instead of crashing.
- `apps/web/src/auth/useAuthStore.ts`: `guest | signed-out | pending | signed-in`, user id and
  email, localized `error`/`notice` keys. No appearance, name, or locale; no persistence.
- `apps/web/src/auth/authErrors.ts`: maps SDK codes (`invalid_credentials`,
  `email_not_confirmed`, `weak_password`, expired refresh) and fetch failures to localized keys.
- `apps/web/src/auth/authActions.ts`: password sign-in, sign-up with the check-email branch,
  local sign-out that clears state even when the stack is down.
- `apps/web/src/auth/authSession.ts`: `getSession` bootstrap plus `onAuthStateChange` handling
  (`INITIAL_SESSION`, `SIGNED_IN`, `TOKEN_REFRESHED`, `USER_UPDATED`, `SIGNED_OUT`); a
  post-session `SIGNED_OUT` becomes the session-expired notice.
- `apps/web/src/auth/AccountPanel.tsx` in the existing HUD panel host: tabs, email/password,
  show/hide, hint, pending state, identity line, sign-out. `role="alert"`/`status` feedback,
  labelled inputs, 44 px controls.
- `apps/web/vite.config.ts`: `envDir: '../..'` so the root `.env.local` written by
  `pnpm supabase:env` reaches Vite.
- 23 new `account.*` i18n keys in Spanish and English plus `top.account`; the `en` dictionary
  type-enforces completeness.

## Offline tests

`pnpm --filter @the-simsis/web test` exit 0, 339 tests in 31 files, including four new auth suites
(25 cases): error mapping, store transitions, actions with a mocked SDK, and
`onAuthStateChange` handling with a fake client. The suite asserts that sign-in and sign-out never
touch the `the-simsis-preferences` key.

## Live run

Environment: Supabase CLI `3.6.0`, Podman `6.2.1`, Chromium headless with SwiftShader, Vite dev
server, `pnpm supabase:env` applied. The driver logs and asserts every step.

| Step                                                               | Result |
| ------------------------------------------------------------------ | ------ |
| Guest loads with no `the-simsis-auth` session                      | PASS   |
| Account panel opens from the top bar                               | PASS   |
| Sign-up shows the Spanish check-email notice                       | PASS   |
| Mailpit received the confirmation email                            | PASS   |
| Unconfirmed sign-in shows the error and creates no session         | PASS   |
| Confirm via the email link, sign in succeeds                       | PASS   |
| Full reload keeps the session                                      | PASS   |
| Forced refresh via `/auth/v1/token` mints a new access token       | PASS   |
| Sign-out clears the session and leaves preferences byte-identical  | PASS   |
| Wrong password shows the localized error and creates no session    | PASS   |
| Stack stopped: page reloads, sign-in shows unreachable, no session | PASS   |
| No uncaught exceptions; only the two pre-existing React warnings   | PASS   |

Database check for the test account: `auth.users` 1, `public.profiles` 0,
`public.characters` 0, as expected for C1 (no C2 writes).

Screenshots and logs are in [`evidence/c1/`](evidence/c1/):

- `01-guest-panel.png`, `02-check-email.png`, `03-unconfirmed.png`,
  `04-signed-in.png`, `05-signed-out.png`, `06-stack-down-unreachable.png`
- `c1-ui-check.log`, `c1-ui-check-offline.log`, `db-row-counts.txt`

## Gates

| Command                                   | Exit | Result                                                              |
| ----------------------------------------- | ---- | ------------------------------------------------------------------- |
| `pnpm --filter @the-simsis/web typecheck` | 0    | strict TS clean                                                     |
| `pnpm --filter @the-simsis/web test`      | 0    | 339 tests, 31 files                                                 |
| live UI driver (online phase)             | 0    | 12 PASS lines, 0 uncaught exceptions, 2 pre-existing React warnings |
| live UI driver (stack stopped)            | 0    | unreachable state, no session, preferences identical                |
| `pnpm check`                              | 0    | prettier, docs:check, lint, typecheck, tests, build                 |

## Deviations and notes

1. **Forced refresh check** used the auth endpoint with the persisted refresh token, because the
   SDK client is intentionally not exposed on `window`. The endpoint call proves a new access token
   is minted against the local `jwt_expiry: 3600`.
2. **Vite `envDir`.** The root `.env.local` was not visible to Vite; `envDir: '../..'` points the
   web app at the file that `pnpm supabase:env` owns. No value is committed.
3. **Sign-out reconnects as guest.** Slice C1 adds no socket token (that is Slice D), so the room
   is already guest; sign-out clears the only auth artifact and verifies the room/HUD stay live.
4. **No persisted character yet.** `profiles` and `characters` remain untouched; guest migration
   and debounced saves are Slice C2.
