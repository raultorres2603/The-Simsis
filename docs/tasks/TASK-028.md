# TASK-028 — Supabase Auth and Character Persistence (Local-First, Production-Switchable)

## Status

specified — awaiting user decision on OQ-1 (`@supabase/supabase-js` dependency) for Slices
C1/C2; Slices A, B, D are ready now.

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
- No new dependencies except OQ-1 (`@supabase/supabase-js`, free, MIT) — user approval required
  by AGENTS.md.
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
- Docs updated/verified: persistence.md, development.md, deployment.md, networking.md,
  game/roadmap.md, README.md, this record, `docs/reviews/TASK-028/`
- Evidence: `npx pnpm docs:check` result (pending implementation)
- Reviewer result: pending

## Implementation

Pending. Slice order: A (revoke migration + verify-script extension) → B (`pnpm supabase:env`)
→ C1 (auth UI/session/guest migration, gated on OQ-1) → C2 (character save/restore) → D
(game-server verification + client token send). Each slice updates its own docs and stays
green on `pnpm check`.

## Review

Pending. Reviewer focus per spec §13: the WebCrypto verifier matrix (TS-01), the fail-closed
behavior matrix, the revoke grant assertions, and the restart-stability loop (TS-04).

## Verification

Pending implementation. Commands defined by the spec: `pnpm check` (offline),
`supabase start --runtime podman --eager && ./scripts/verify-local-supabase.sh` (extended),
`pnpm supabase:env` (stack up and down variants), `podman compose --profile test run --rm
smoke`, `npx pnpm docs:check`, plus the AC-23 browser runbook recorded as evidence.

## Open questions / blockers

- OQ-1 (user): approve `@supabase/supabase-js` in `apps/web`. Blocks Slices C1/C2 only.
- OQ-2 (user, non-blocking, future deploy phase): hosted email confirmation needs a real SMTP
  provider decision; assumed confirmations stay on.
- Assumptions to pin during implementation: local token `iss`/`aud` derivation (TS-03 decodes
  one real token first) and workerd's `Sec-WebSocket-Protocol` echo (query-param fallback
  pre-authorized with a recorded trade-off).
