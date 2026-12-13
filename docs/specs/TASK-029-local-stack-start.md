# TASK-029 — One Local Start Path (Local Stack Parity)

## 1. Title and task ID

- **Title:** TASK-029 — One Local Start Path (Local Stack Parity)
- **Task ID:** TASK-029
- **Spec path:** `docs/specs/TASK-029-local-stack-start.md`
- **Status:** IMPLEMENTED — verification window complete; review pending
- **Inspected state:** 2026-12-11, `main` at `c127f61` after TASK-028 Slices A, B, C1, and D merged
- **Dependencies:** TASK-027 real local Supabase stack, TASK-028 auth work
- **Readiness:** none blocking; Planner approved option B+ on 2026-12-11

## 2. Context

`podman compose up` starts the plain-Postgres shim, but it has no Supabase Auth and the web
container never receives the generated Supabase URL or publishable key. After TASK-028, the account
panel therefore shows the localized "account service unavailable" state and players stay guests.
The real Supabase CLI stack has accounts, but it is a second, separately remembered start path.

The machine constraint from 2026-12-11 makes this worse: at most one Supabase stack may run at a
time, so a wrapper must reuse a running stack instead of starting a second one.

## 3. Goal

Provide one command, `pnpm local:up`, that starts the whole local stack: the Supabase CLI stack when
it is not already running, regenerated gitignored env files, and the Compose app stack with the
generated publishable values passed to the web app and the game server. `pnpm local:down` stops both.
Plain `podman compose up` stays valid and honest as the guest/shim path.

This is not a production deployment change, not a move of Supabase Auth into Compose, and not
character persistence (Slice C2).

## 4. Functional requirements

### 4.1 Verifier endpoint override

- The game server accepts an optional `SUPABASE_JWKS_URL` Worker var that overrides only the JWKS
  fetch URL. Token issuer validation keeps using `SUPABASE_URL`.
- Without the override, the verifier derives the JWKS URL from `SUPABASE_URL` exactly as before.
- The override is optional in every deployment; a missing value changes no behavior.

### 4.2 Compose auth passthrough

- The `web` service receives `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` through
  `${VAR:-}` interpolation. Empty values keep the unavailable/guest state.
- The `game-server` service receives `SUPABASE_URL` and `SUPABASE_JWKS_URL` and conditionally adds
  them as `wrangler dev --var` overrides only when non-empty.
- Compose never receives or passes a JWT secret, secret key, or service-role key.

### 4.3 Wrapper

- `pnpm local:up` reuses a running Supabase stack, otherwise runs
  `supabase start --runtime podman --eager`.
- It runs `pnpm supabase:env` after the stack is up, then runs `podman compose build` and
  `podman compose up -d`, both with the four generated values exported for interpolation. The build
  step means `up` never reuses a stale image (`VITE_SUPABASE_*` are build-time values).
- It prints the web URL and the available Mailpit, API, and Studio URLs.
- `pnpm local:down` runs `podman compose down` and `supabase stop`, without `-v`.
- The CLI keys a stack by directory and git branch. After the current stack is up, `local:up` stops
  (does not destroy) other running stacks of the same directory, and `local:down` does the same, so one
  checkout keeps one stack after a branch switch. Other worktrees' stacks are not touched.
- Failures name the fix: missing CLI, SELinux label, stack down, Compose failure.

### 4.4 Documentation and guard

- `docs/technical/development.md` has one Local services table covering every compose service and
  every documented CLI-stack service, with owner and absent behavior.
- `AGENTS.md` states the one start path rule.
- `scripts/check-docs.mjs` fails when a compose service is missing from that table, when a row names
  neither a compose service nor a documented CLI-stack starter, or when a `VITE_*` variable used by
  `apps/web/src` is neither passed by the compose `web` service nor explicitly allowlisted.

## 5. Non-functional requirements

- **Zero cost and no new dependencies.** Node built-ins, the existing Supabase CLI, Podman, and the
  installed Compose provider only.
- **No network in tests.** Offline scripts never start a stack or container.
- **Reliability.** The wrapper is idempotent and never starts a second Supabase stack.
- **Data safety.** Never delete the `the-simsis-db-data` volume; never run `podman compose down -v`.
- **Secrets.** Only the publishable/anon values reach the browser or compose literals. The wrapper
  prints URLs, never keys.
- **Cross-platform.** Paths use `node:path`; shell interpolation stays in compose.
- **Accuracy.** Docs distinguish the Compose shim from the Supabase CLI stack and never claim that
  Compose alone provides accounts.
- **Security.** The game server still fails closed on a claimed but invalid token, and a missing
  configuration keeps the honest guest path.
- **Reviewability.** Every claim has a command or a logged check in
  `docs/reviews/TASK-029/evidence.md`.

## 6. Out of scope

- Moving Supabase Auth, REST, or the CLI services into Compose.
- Character persistence (TASK-028 Slice C2).
- Hosted Supabase, deployment, or production env changes.
- New client features, new socket message types, or a second auth store.
- Deleting or resetting the existing database volume.

## 7. Affected modules and files

### New files

| Path                                       | Purpose                                                  |
| ------------------------------------------ | -------------------------------------------------------- |
| `scripts/local-stack.mjs`                  | `local:up` / `local:down` wrapper (Node built-ins only). |
| `scripts/test-local-stack.mjs`             | Offline unit tests for the wrapper helpers.              |
| `docs/specs/TASK-029-local-stack-start.md` | This specification.                                      |
| `docs/tasks/TASK-029.md`                   | Task record.                                             |
| `docs/reviews/TASK-029/evidence.md`        | Verification window evidence and known limitations.      |

### Modified files

| Path                                               | Change                                                               |
| -------------------------------------------------- | -------------------------------------------------------------------- |
| `apps/game-server/src/env.ts`                      | `SUPABASE_JWKS_URL` Worker var.                                      |
| `apps/game-server/src/auth/verifySupabaseToken.ts` | Optional `VerifyOptions.jwksUrl`.                                    |
| `apps/game-server/src/auth/socketAuth.ts`          | Pass the JWKS override through admission.                            |
| `apps/game-server/src/index.ts`                    | Read `SUPABASE_JWKS_URL` from the Worker env.                        |
| `apps/game-server/src/auth/*.test.ts`              | Override coverage.                                                   |
| `compose.yaml`                                     | Web/game-server auth passthrough and conditional `--var`.            |
| `package.json`                                     | `local:up`, `local:down` scripts.                                    |
| `.env.example`                                     | Current Supabase values and `SUPABASE_JWKS_URL`; stale note removed. |
| `AGENTS.md`                                        | One start path rule and commands.                                    |
| `docs/technical/development.md`                    | Local services table, start paths, env table, troubleshooting.       |
| `docs/technical/persistence.md`                    | Wrapper and container JWKS reachability.                             |
| `docs/technical/documentation.md`                  | Change-impact row for local service topology.                        |
| `scripts/check-docs.mjs`                           | Service-table and VITE passthrough guards.                           |

### Explicitly untouched

| Path / area                              | Reason                                   |
| ---------------------------------------- | ---------------------------------------- |
| `supabase/migrations/**`                 | No schema change.                        |
| `apps/web/src/auth/**`                   | TASK-028 owns the auth client and panel. |
| `apps/game-server/src/rooms/**`          | TASK-028 Slice D owns room identity.     |
| `pnpm-lock.yaml`                         | No dependency change.                    |
| `docs/LIFE_SIMULATOR_AI_ARCHITECTURE.md` | Canonical handbook; link only.           |

## 8. Data and API contracts

- Worker vars: `SUPABASE_URL` remains the public issuer base; optional `SUPABASE_JWKS_URL` is the
  full JWKS endpoint. No request, response, socket-message, or database shape changes.
- Compose interpolation variables: `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`,
  `SUPABASE_URL`, `SUPABASE_JWKS_URL`. All are non-secret except the publishable key, which is
  browser-safe.
- Generated files stay gitignored: `.env.local` and `apps/game-server/.dev.vars`.
- `host.containers.internal` is the Podman host gateway; it is not guaranteed on every provider and
  is recorded as a known limitation.

## 9. Security considerations

- The only credential crossing into the browser is the publishable key. `SUPABASE_JWKS_URL` is a
  public endpoint, not a secret.
- The game server keeps fail-closed admission: a claimed token with a malformed, expired, or
  wrong-signature value is rejected, never downgraded. A missing `SUPABASE_URL` keeps the documented
  guest degradation.
- The wrapper never reads or prints the JWT secret or service-role key; `supabase-env.mjs` still
  selects only the API URL and publishable key.
- No secrets in compose literals, images, docs, tests, or evidence.
- The database volume is preserved; `local:down` never passes `-v`.

## 10. Free-tier and deployment impact

| Area              | Task use              | Free-tier / deployment impact | Guardrail                          |
| ----------------- | --------------------- | ----------------------------- | ---------------------------------- |
| Supabase CLI      | Local containers only | none (free local stack)       | One stack at a time, stopped after |
| Compose/Podman    | Local app stack       | none                          | No new registry or paid image      |
| Hosted deployment | No change             | none                          | `SUPABASE_JWKS_URL` optional       |

## 11. Acceptance criteria (testable)

- [x] **AC-01 — Optional override.** A verifier test proves `jwksUrl` changes the fetch URL while a
      token signed for the public issuer still passes.
- [x] **AC-02 — Default unchanged.** Without `jwksUrl`, the derived JWKS URL and all existing tests
      stay unchanged.
- [x] **AC-03 — Compose web values.** `compose.yaml` passes both browser publishable values to the
      `web` service through `${VAR:-}`; no secret variable appears for `web`.
- [x] **AC-04 — Compose game-server values.** `game-server` receives `SUPABASE_URL` and
      `SUPABASE_JWKS_URL`, and `--var` flags appear only when the values are non-empty.
- [x] **AC-05 — Wrapper contract.** `pnpm local:up` reuses a running stack, regenerates the two
      gitignored env files, exports the four values to `podman compose up -d`, and prints the URLs;
      `pnpm local:down` stops Compose and Supabase without removing the volume.
- [x] **AC-06 — Wrapper tests.** Offline `node --test scripts/test-local-stack.mjs` passes and needs
      no CLI, container, or network.
- [x] **AC-07 — Docs completeness.** The development Local services table covers every compose
      service and every documented CLI-stack service with started-by and absent behavior.
- [x] **AC-08 — Guard negative proof.** Removing one service row and one VITE passthrough makes
      `pnpm docs:check` fail; restoring both returns it to green.
- [x] **AC-09 — Compose-only guest.** With `.env.local` and `.dev.vars` absent, a fresh
      `podman compose up --build -d` shows the localized unavailable account state, guest join works,
      and the check and smoke profiles pass.
- [x] **AC-10 — Local start with accounts.** From that same state, `pnpm local:up` produces healthy
      containers and regenerated env files; the web app completes sign-up, Mailpit confirmation,
      sign-in, and keeps the session after reload.
- [x] **AC-11 — Container JWKS reachability.** From inside `game-server`,
      `wget "$SUPABASE_JWKS_URL"` returns the JWKS document on the single existing stack window.
- [x] **AC-12 — Admission matrix.** Raw-client guest and valid-token joins answer `101`; the valid
      token logs the verified uid; a malformed token answers `401` on the current API port.
- [x] **AC-13 — Guest fallback.** After `supabase stop`, reload shows the unavailable state, guest
      join still works, and `pnpm local:up` starts again idempotently with regenerated values.
- [x] **AC-14 — Offline gate.** `pnpm check` and `pnpm docs:check` exit 0 with the stack stopped.
- [x] **AC-15 — Teardown.** After `pnpm local:down`, `podman ps` is empty, `supabase status` reports
      stopped, no Wrangler/workerd/Vite/Playwright processes remain, and host ports are free.

## 12. Test scenarios

### TS-01 — Override unit matrix

1. Sign an RS256 and an ES256 token for the public issuer.
2. Verify with a different `jwksUrl`.
3. Expected: `ok: true`; the mocked fetch was called with the override, and a wrong issuer still
   fails with `issuer`.

### TS-02 — Offline wrapper tests

1. Run `node --test scripts/test-local-stack.mjs`.
2. Expected: all cases pass with no Supabase or Podman invocation.

### TS-03 — Compose-only guest window

1. Move `.env.local` and `apps/game-server/.dev.vars` aside.
2. Run `podman compose up --build -d`, then check and smoke profiles.
3. Expected: services healthy, account panel unavailable, guest join works, profiles exit 0.

### TS-04 — Local start with accounts

1. From TS-03's moved-aside state run `pnpm local:up`.
2. Expected: env files regenerated, containers recreated, sign-up confirmed in Mailpit, sign-in
   succeeds, reload keeps the session, account panel shows the identity.

### TS-05 — Container and admission proof

1. `podman compose exec game-server wget -qO- "$SUPABASE_JWKS_URL"`.
2. Raw WebSocket: no token, valid token, malformed token.
3. Expected: `101`, `101` plus a verified-uid log line, `401`.

### TS-06 — Fallback and restart

1. `supabase stop`; reload the page.
2. Expected: unavailable state, guest join still works; `pnpm local:up` recovers with fresh values.

### TS-07 — Guard negative proof

1. Remove one service row and one VITE line, run `pnpm docs:check`.
2. Expected: two errors; restore and get green.

### TS-08 — Offline gate and teardown

1. `pnpm local:down`; run `pnpm check`, `pnpm docs:check`; inspect processes and ports.
2. Expected: exit 0 and zero leftovers.

## 13. Open questions and assumptions

### Open questions

None blocking; Planner approved option B+.

### Assumptions

- `host.containers.internal` resolves from inside the Podman Compose network; if it does not, the
  container JWKS probe is recorded as a failed limitation and plain `podman compose up` stays guest.
- The installed Compose provider supports `${VAR:-}` interpolation; `env_file` is not required.
- The Supabase CLI reuses the same project and data volume across `stop`/`start`.

### Risks and mitigations

| Risk                                         | Mitigation                                                  |
| -------------------------------------------- | ----------------------------------------------------------- |
| Second Supabase stack starts accidentally    | Wrapper checks `supabase status` first.                     |
| `--var` value containing `:` is misparsed    | Live valid-token `101` proves both vars reached the Worker. |
| Compose interpolates an empty `SUPABASE_URL` | `--var` flags are conditional; guest path stays honest.     |
| Guard becomes brittle                        | Narrow parsers and an offline negative proof in evidence.   |

## 14. Documentation impact

- **Documentation required:** yes
- **Reason:** a new one-command start path changes the documented local workflow and the Compose
  auth boundary.
- **Game Codex:** `none — no player-facing feature or copy change`
- **Engineering Manual:** `docs/technical/development.md` (start paths, Local services table, env
  table, troubleshooting); `docs/technical/persistence.md` (wrapper, container JWKS reachability);
  `docs/technical/documentation.md` (change-impact row)
- **ADRs:** `none — local tooling only; no durable architecture decision`
- **Templates/governance:** `AGENTS.md` (one start path rule and commands); `scripts/check-docs.mjs`
  (service-table and VITE passthrough guard)
- **Root/project docs:** `README.md` — `none — it links Development and does not name start
commands`; `.env.example` — update
- **Historical records:** `docs/tasks/TASK-029.md`, `docs/specs/TASK-029-local-stack-start.md`,
  `docs/reviews/TASK-029/evidence.md` — create
- **Validation:** `npx pnpm docs:check`; manual negative proof in TS-07
