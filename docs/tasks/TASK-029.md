# TASK-029 — One Local Start Path (Local Stack Parity)

## Status

in progress — implementation on `feature/task-029-local-start`; verification window and reviewer
result pending.

## Goal

Make `pnpm local:up` the one command that starts the whole local stack (Supabase CLI + Compose) and
regenerates the publishable values the web app and game server need, so accounts work after the
TASK-028 auth work instead of always showing the localized unavailable state.

## Scope

- Optional `SUPABASE_JWKS_URL` verifier override for containers; issuer stays `SUPABASE_URL`.
- Compose `web` publishable passthrough and `game-server` conditional `--var` passthrough.
- `scripts/local-stack.mjs` plus `pnpm local:up` / `pnpm local:down`, with offline unit tests.
- Development docs Local services table, AGENTS.md one-start-path rule, persistence/documentation
  updates, `.env.example`, `docs:check` guard, spec and evidence.

## Out of scope

- Moving Supabase Auth into Compose.
- TASK-028 Slice C2 character persistence.
- Hosted deployment or any paid service.
- Deleting or resetting the named database volume.

## Constraints

- Zero cost, no payment card, no new dependency.
- One Supabase stack at a time; reuse it when it is already running.
- Only publishable values cross into the browser or compose literals; no JWT secret,
  service-role key, or secret key in code, tests, docs, or evidence.
- Preserve `.env.local` and the `the-simsis-db-data` volume; never run `podman compose down -v`.
- Guest play degrades honestly whenever auth is absent; never fake configuration.

## Dependencies

TASK-027 real local Supabase stack and TASK-028 auth work (Slices A, B, C1, D merged on `main`).

## Spec

- `docs/specs/TASK-029-local-stack-start.md` — READY, AC-01 through AC-15.

## Documentation impact

- Required: yes
- Spec section: `docs/specs/TASK-029-local-stack-start.md` §14
- Docs updated/verified: `docs/technical/development.md`, `docs/technical/persistence.md`,
  `docs/technical/documentation.md`, `AGENTS.md`, `.env.example`, this record,
  `docs/reviews/TASK-029/evidence.md`
- Evidence: `pnpm docs:check` exit 0 and negative guard proof recorded in the evidence file
- Reviewer result: pending

## Implementation

- **T1:** `apps/game-server/src/env.ts` adds `SUPABASE_JWKS_URL`;
  `verifySupabaseToken.ts` accepts `VerifyOptions.jwksUrl` while `iss` keeps `SUPABASE_URL`;
  `socketAuth.ts` and `index.ts` pass it through; verifier and admission tests cover the override.
- **T2:** `compose.yaml` passes `VITE_SUPABASE_URL` / `VITE_SUPABASE_PUBLISHABLE_KEY` to `web` and
  `SUPABASE_URL` / `SUPABASE_JWKS_URL` to `game-server`, adding `wrangler dev --var` flags only when
  the values are non-empty.
- **T3:** `scripts/local-stack.mjs` implements `up` (reuse or start the CLI stack, run
  `pnpm supabase:env`, export four values, `podman compose up -d`, print URLs) and `down` (Compose
  down, then `supabase stop`). `scripts/test-local-stack.mjs` covers the pure helpers offline.
- **T4:** development Local services table and troubleshooting row, persistence wrapper notes,
  documentation change-impact row, AGENTS.md rule, `.env.example`.
- **T5:** `scripts/check-docs.mjs` guards the services table and the web `VITE_*` passthrough.
- **T6:** one verification window, evidence in `docs/reviews/TASK-029/evidence.md`.

## Review

Pending.

## Verification

Filled by the TASK-029 verification window; see `docs/reviews/TASK-029/evidence.md` for commands,
exit codes, live lines, and limitations.

## Open questions / blockers

- None blocking. `host.containers.internal` reachability is recorded from the actual window.
