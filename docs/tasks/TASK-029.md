# TASK-029 — One Local Start Path (Local Stack Parity)

## Status

in progress — implementation and the single verification window are complete on
`feature/task-029-local-start`; reviewer result pending.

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

Run on 2026-12-11 in one window with Supabase CLI `3.6.0` and Podman:

| Check                                                       | Result                                                                   |
| ----------------------------------------------------------- | ------------------------------------------------------------------------ |
| `podman compose up --build -d` (env files moved aside)      | exit 0, services healthy, localized unavailable panel, guest 101         |
| Container `check` profile                                   | exit 0, docs 131, web 345, game-server 29, validation 21, game-config 81 |
| Container `smoke` profile                                   | exit 0, `Container smoke passed.`                                        |
| `pnpm local:up` (first)                                     | exit 0, migrations applied, env files written, containers recreated      |
| Web sign-up → Mailpit → confirm → sign-in → reload          | all PASS, session kept                                                   |
| `podman compose exec game-server wget "$SUPABASE_JWKS_URL"` | exit 0, JWKS through `host.containers.internal`                          |
| Raw matrix guest / valid / malformed                        | 101 / 101 with verified-uid log / 401                                    |
| `supabase stop` → reload → guest join                       | unavailable panel shown, guest 101                                       |
| `pnpm local:up` (second)                                    | exit 0, env regenerated, no secret-like output                           |
| Guard negative proof / restored                             | exit 1 with the two intended errors / exit 0                             |
| `pnpm check` and `pnpm docs:check` (stack stopped)          | exit 0                                                                   |
| `pnpm local:down`                                           | exit 0, zero containers, stack stopped, ports free                       |

Evidence and the exact output lines: [`docs/reviews/TASK-029/evidence.md`](../reviews/TASK-029/evidence.md).

## Open questions / blockers

- None blocking. `host.containers.internal` reachability is recorded from the actual window.
