# Development

> **Status:** living
> **Owner:** engineering
> **Last reviewed:** 2026-12-31
> **Source of truth:** `package.json`, `compose.yaml`, `Containerfile`, `.env.example`
> **Related spec:** `docs/specs/TASK-001-completion.md`, `docs/specs/TASK-004-documentation-system.md`, `docs/specs/TASK-014-render-stability.md`, `docs/specs/TASK-055-needs-system.md`
> **Related code:** `package.json`, `compose.yaml`, `Containerfile`, `scripts/render-stability-check.mjs`

## Purpose

Give a contributor two working paths — host tooling and the containerized stack — with the exact
commands, ports, environment boundaries, and known limitations. The container path is the canonical
clean-checkout path; the host path is optional and requires Node 24+ and pnpm 12.

## Prerequisites

| Path      | Required                                                                                                                   |
| --------- | -------------------------------------------------------------------------------------------------------------------------- |
| Host      | Node 24+ and pnpm 12 (the repository pins `pnpm@12.26.0`).                                                                 |
| Container | Podman with a Compose provider. Docker Desktop, host Node, host pnpm, host PostgreSQL, and host Wrangler are not required. |

The container images are pinned:

- Application image: `node:24.23.0-bookworm-slim`.
- Migration/database image: `postgres:17.6-alpine`.

Debian slim is required because Cloudflare `workerd` is glibc-only; do not switch the app image to
Alpine without a supported musl `workerd`. Both application and migration images run as non-root
users.

## One local start path

`pnpm local:up` owns the whole local stack. It reuses a running Supabase CLI stack (or starts one),
applies any pending migrations with `supabase migration up` (`supabase start` leaves a kept database
on its old schema; existing data stays),
regenerates `.env.local` and `apps/game-server/.dev.vars` through `pnpm supabase:env`, then starts
`podman compose build` and then `podman compose up -d`, both with the generated publishable values
exported for Compose interpolation (they are build-time values, and the build step means a stale
image is never reused). It prints the web URL plus the available Mailpit, API, and Studio URLs. `pnpm local:down` stops the
Compose app stack, then the Supabase stack, and keeps the named database volume.

```sh
npx pnpm local:up
npx pnpm local:down
```

A plain `podman compose up --build -d` stays valid: it runs the plain Postgres shim with no
accounts, so the login gate reports unavailable and gameplay stays closed. Do not run a second
Supabase stack while one is running; the wrapper checks `supabase status` first for that reason.

The Supabase CLI keys a stack by checkout directory **and git branch**, so switching branches in one
checkout makes the next start open a second stack while the first keeps running (two sets of
`supabase-*` containers). `pnpm local:up` and `pnpm local:down` therefore stop, never destroy, any
other running stack of the same checkout directory (data is kept). Stacks of other worktrees are left
alone; stop one by hand with `supabase stop --stack <id>` (ids: `supabase stack list`).

A stopped stack keeps its database on disk after its branch is gone. At the end of a task, before switching branch, destroy the
stack that the task created, never the one of `main`:
[teardown steps](../../.agents/skills/local-supabase-dev-stack/SKILL.md#teardown-at-the-end-of-a-task).

## Host path

```sh
npx pnpm install
npx pnpm dev
```

Open `http://localhost:5173/`. The API and game-server start through Turborepo as well. The host
path has no database or auth; use the one local start path for accounts. If you point it at a Supabase
stack kept from an earlier run, apply new migrations first with `supabase migration up`.

| Service     | Host URL / port                                                  | Notes                                                                                  |
| ----------- | ---------------------------------------------------------------- | -------------------------------------------------------------------------------------- |
| Web         | `http://localhost:5173/`                                         | Vite dev server.                                                                       |
| API         | `http://localhost:8787/health`                                   | Wrangler local runtime.                                                                |
| Game server | `http://localhost:8788/health`                                   | Wrangler local runtime with the `PlazaRoom` Durable Object.                            |
| Room        | `ws://localhost:8788/rooms/plaza:001`                            | Authenticated WebSocket path.                                                          |
| Database    | `postgresql://simsis:simsis_local_dev@localhost:5432/the_simsis` | Local-only; the host path does not start it. Use the container stack for the database. |

The browser must use `http://localhost:5173` or `http://127.0.0.1:5173`; both are in the Worker origin
allowlists.

### Environment variables

`.env.example` documents the variable names and safe placeholders. Compose supplies local defaults,
so a clean checkout does not need an `.env` file.

| Variable                        | Visibility  | Purpose                                                                                                                                               |
| ------------------------------- | ----------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| `VITE_GAME_SERVER_URL`          | Browser     | WebSocket base URL. Host dev falls back to `ws://localhost:8788`; production has no fallback.                                                         |
| `VITE_MULTIPLAYER`              | Browser     | `off` disables the room client and leaves the local/demo HUD.                                                                                         |
| `ALLOWED_ORIGINS`               | Worker      | Comma-separated browser origins. Authoritative local values live in each `wrangler.jsonc`.                                                            |
| `POSTGRES_USER`                 | Local only  | Local database user.                                                                                                                                  |
| `POSTGRES_PASSWORD`             | Local only  | Local database password. Never reuse for a hosted database.                                                                                           |
| `POSTGRES_DB`                   | Local only  | Local database name.                                                                                                                                  |
| `POSTGRES_PORT`                 | Local only  | Host port for the database, default `5432`.                                                                                                           |
| `VITE_SUPABASE_URL`             | Browser     | Generated by `pnpm supabase:env`; empty keeps the unavailable account state.                                                                          |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | Browser     | Generated publishable/anon key; the only auth credential allowed in the browser.                                                                      |
| `SUPABASE_URL`                  | Worker      | Public Supabase API base URL in `.dev.vars` or Compose interpolation; also the token issuer.                                                          |
| `SUPABASE_JWKS_URL`             | Worker      | Optional full JWKS endpoint override for containers; issuer still comes from `SUPABASE_URL`.                                                          |
| `ALLOW_GUESTS`                  | Local only  | `1` in the containers, so the smoke job can join without an account. `ALLOW_GUESTS=0 pnpm local:up` behaves as a deployed server. Never set it there. |
| `SUPABASE_REST_URL`             | Worker      | Optional needs RPC base when `SUPABASE_URL` is unreachable; `pnpm local:up` sets it (TASK-055).                                                       |
| `SUPABASE_SERVICE_ROLE_KEY`     | Server only | Needs persistence (TASK-055). Never prefix with `VITE_`, commit a value, or pass it to the web image.                                                 |

The local database credentials (`simsis` / `simsis_local_dev` / `the_simsis`) are development-only
values. They are not production credentials.

Needs (TASK-055) need `SUPABASE_SERVICE_ROLE_KEY` on the game server; without it the game runs and
the HUD shows "Las necesidades no están disponibles ahora mismo". `pnpm local:up` (container path)
reads the local stack's secret key from `supabase status` and passes it to the game-server
container only, never printing or writing it; a key exported in your shell wins, and `local:up`
prints whether needs are enabled. For the host path (`pnpm dev`), put the local secret key in the
gitignored `apps/game-server/.dev.vars`; `pnpm supabase:env` never writes it.

The same message appears when the database is missing the needs migration. The game-server log then
shows `[needs] needs_load failed (HTTP 404)`.

### MCP servers (Claude Code)

Claude Code keeps project-shared MCP servers in `.mcp.json` and personal servers in `~/.claude.json`;
add one with `claude mcp add <name> -- <command>`. Keep machine-specific interpreter paths, tokens,
and local adapter URLs out of committed config — the Mixamo MCP path used by OpenCode is
machine-specific and must not be committed.

## Container path

From a clean checkout:

```sh
podman compose up --build -d
podman compose ps
```

Open `http://localhost:5173/`, then check:

```sh
curl http://localhost:8787/health
curl http://localhost:8788/health
podman compose logs -f
```

Lifecycle and verification:

```sh
podman compose down          # stop, keep the named database volume
podman compose down -v       # stop and remove the database volume
podman compose --profile test run --rm check
podman compose --profile test run --rm smoke
```

`down` keeps the named `the-simsis-db-data` volume; `down -v` removes it and forces a clean bootstrap
on the next start. The `migrate` service is one-shot with `restart: "no"`. The stack waits for
`db` to be healthy, then `migrate` to exit 0, then starts web/API/game-server.

Plain Compose is the shim path: there is no Supabase Auth there, and an empty `VITE_SUPABASE_URL`
makes the login gate show the localized unavailable state, so no one enters the plaza. For accounts, run
`pnpm local:up`; it exports the generated publishable values while leaving the Compose services and
ports unchanged. Compose never receives a JWT secret, secret key, or service-role key.

### Real local Supabase stack (auth)

The preferred start path is the wrapper above. It runs the Supabase CLI stack on Podman, then
regenerates the env files:

```sh
pnpm local:up
```

The manual equivalent, when you need the steps one at a time:

```sh
supabase start --runtime podman --eager
pnpm supabase:env                      # write .env.local and apps/game-server/.dev.vars
./scripts/verify-local-supabase.sh     # two-user auth, RLS, and grant proof
supabase stop
```

Prerequisites are Homebrew `supabase/tap/supabase` (verified with `3.6.0`) and Podman. The stack
uses dynamic ports; read the API, Studio, Mailpit, and database URLs from `supabase status` rather
than assuming defaults. `pnpm supabase:env` (`scripts/supabase-env.mjs`, Node built-ins only)
derives the values the app consumes from the live stack, so a restart never needs a hand-edited
port; with the stack down it exits non-zero and names the start command. `supabase db reset`
re-applies the migrations and wipes local data.

The web app reads those values through Vite's `envDir`, which points at the repository root. The
login gate is the only entry: sign up and confirm the email in Mailpit to get a session. With the
stack down the gate shows the localized "service unavailable" state and gameplay stays closed; there
is no guest entry. A signed-in account saves display name, locale, and appearance to `profiles` and
`characters`; the first sign-in adopts the current local values, and later changes save after a 1.5 s
debounce or immediately before a user-initiated sign-out. The local key stays untouched for that
first adoption.

The game server reads `SUPABASE_URL` from its generated `.dev.vars` and verifies each offered room
token against the stack's JWKS, so it must be restarted after `pnpm supabase:env` changes that value.
Inside Compose the public issuer stays the host URL, while `pnpm local:up` also exports
`SUPABASE_JWKS_URL` at `host.containers.internal` so the container can fetch the keys.
Add `AUTH_DEBUG=1` to the same file for one local log line per verified join; it never prints the
token and is off by default.

On Fedora/SELinux, label the CLI data directory once before the first start:

```sh
chcon -R -t container_file_t "$HOME/.supabase/stacks"
```

The full runbook, key boundaries, footprint, and current example ports are in
[Persistence](persistence.md#real-local-supabase-stack-auth-work). The Compose shim remains the
canonical CI/container path and still has no auth of its own.

## Local services

Every local service has one documented owner. `pnpm local:up` starts the Supabase CLI services,
regenerates the gitignored env files, rebuilds the Compose images, and starts the Compose app stack. Plain `podman compose up`
starts only the Compose shim; without the auth stack the login gate cannot authenticate. A new
local-only service must be added to the main
`compose.yaml` entry point, or to the wrapper when it is a CLI/host process, and to this table.

| Service                | Started by                                                                 | Absent behavior                                                          |
| ---------------------- | -------------------------------------------------------------------------- | ------------------------------------------------------------------------ |
| `db`                   | `podman compose up` (`db`)                                                 | No Compose database; web/API/game-server wait on `migrate`.              |
| `migrate`              | `podman compose up` (`migrate`, one-shot)                                  | Compose startup fails; the logs name the SQL error.                      |
| `web`                  | `podman compose up` (`web`) or `pnpm local:up`                             | No web UI at `http://localhost:5173/`.                                   |
| `api`                  | `podman compose up` (`api`)                                                | No health endpoint at `http://localhost:8787/health`.                    |
| `game-server`          | `podman compose up` (`game-server`) or `pnpm local:up`                     | The web app falls back to the local demo; no room join.                  |
| `check`                | `podman compose --profile test run --rm check` (`check`)                   | No container gate run; host `pnpm check` still works.                    |
| `smoke`                | `podman compose --profile test run --rm smoke` (`smoke`)                   | No container smoke run.                                                  |
| `Auth`                 | `supabase start --runtime podman --eager`, normally inside `pnpm local:up` | Login gate shows the localized unavailable state; gameplay stays closed. |
| `REST`                 | `supabase start --runtime podman --eager`, normally inside `pnpm local:up` | No REST API; auth and RLS checks cannot run.                             |
| `Studio`               | `supabase start --runtime podman --eager`, normally inside `pnpm local:up` | No local database UI; SQL through `psql` still works.                    |
| `Mailpit`              | `supabase start --runtime podman --eager`, normally inside `pnpm local:up` | No local email UI; sign-up confirmation cannot be completed.             |
| `Postgres (CLI stack)` | `supabase start --runtime podman --eager`, normally inside `pnpm local:up` | No real `auth.users`; the Compose shim database is a separate service.   |

The guard in `scripts/check-docs.mjs` fails when a compose service is missing from this table, when a
row names neither a compose service nor a documented CLI-stack starter, or when a `VITE_*` variable
used in `apps/web/src` is neither passed by the compose `web` service nor explicitly allowlisted as
host-only.

### Email templates

The confirmation and password-recovery mails are repository files:
`supabase/templates/confirmation.html` and `supabase/templates/recovery.html`. The Supabase CLI
config (`supabase/config.jsonc`, `auth.email.template.<type>.content_path`) points at them, so a
clean checkout gets the branded Spanish mail with no dashboard step. The templates are table-based
with inline CSS, no external fonts or images, a 600px card that shrinks to phone width, and the GoTrue
variables left intact. Both links use `{{ .ConfirmationURL }}`: GoTrue renders the recovery link
through that variable too, while `{{ .RecoveryURL }}` comes out empty.

A template or `config.jsonc` edit is applied by restarting the CLI stack (`supabase stop` then
`supabase start --runtime podman --eager`); a running Auth container keeps the old HTML. Local mail
still goes to Mailpit, and `local_smtp.sender_name` sets the friendly sender name without touching
the sender address. Hosted Supabase does not read this repository: when production email is
configured, paste the same HTML into the Auth email templates in the Supabase dashboard and set the
same subjects there. `docs:check` fails when a `content_path` in `supabase/config.jsonc` points at a
missing file.

### Source-baked trade-off

The application image copies the source and installed dependencies. Runtime services have no bind
mounts and no host toolchain is mounted into the stack. The test-only `check` service is the narrow
exception: it read-only mounts documentation and repository metadata solely so `pnpm check` and
`docs:check` can validate files intentionally excluded from the runtime image. That is not a
runtime or hot-reload mechanism and does not apply to `web`, `api`, `game-server`, `db`, or
`migrate`. A host edit is not visible to a running runtime container until you rebuild:

```sh
podman compose up --build -d
```

This keeps the container path reproducible and avoids host/container dependency drift, at the cost of
a rebuild for every source change.

### Container quality and smoke jobs

- `check` runs `pnpm check` inside the application image: formatting, lint, typecheck, tests, build,
  and the documentation check. It read-only mounts `docs`, `AGENTS.md`, `.agents`, `.github`, `.claude`,
  `supabase`, and the container/config files so the gate validates the checkout. `.containerignore`
  keeps `docs`, `.claude`, and most repository metadata out of the runtime image, but `AGENTS.md`,
  `CLAUDE.md`, and `README.md` are baked in by `COPY . .`; this is a test-profile exception, not a
  runtime bind mount. `.dockerignore` is a link to it: the Docker Compose provider reads only that name, and without it sends the
  whole checkout, caches included, for each build.
- `smoke` runs `scripts/container-smoke.mjs` against the Compose network: web root, API health,
  game-server health, and a room join. It exits non-zero on failure.

## Dev-only overlays

The TASK-003 Phase 3.1 asset probe is development-only and is not part of the normal plaza:

```text
http://localhost:5173/?assetProbe=1
```

It renders the CC0 humanoid in Idle and Walk, the bench, the 1K grass PBR set, and the 1K HDRI. Only
the probe component and the dev FPS module are excluded from the production bundle. Asset manifest
paths remain because the live scene loads the characters, bench, grass, and HDRI; the probe itself is
not rendered in production. It is a pipeline check, not a statement that the plaza is fully
asset-based.

A second development-only flag shows a frame-rate and draw-call overlay:

```text
http://localhost:5173/?debugFps=1
```

The overlay is behind `import.meta.env.DEV` and is compiled out of production. TASK-003 Phases
3.2–3.5 and the character extension are implemented and approved by independent review (2026-12-05).
TASK-005 performance optimization is implemented and adds a benchmark harness. Neither dev flag is
part of the production experience.

### Render-stability probe and check (TASK-014)

A render-stability probe is available only in development with both the DEV build and the query
flag:

```text
http://localhost:5173/?renderStability=1
http://localhost:5173/?debugFps=1&renderStability=1
```

It exposes `window.__simsisRenderStability` with `loseContext()`, `restoreContext()`,
`cyclePostProcessing()`, `resuspendAssets()`, `resetMetrics()`, and `getSnapshot()`. It creates no
visible UI and no user-facing copy. The probe and the query activation are compiled out of
production; a production build must not contain `__simsisRenderStability`, `renderStability`, or
`RenderStabilityProbe`. Without the flag, the global is absent.

The zero-dependency harness drives the same contract and the standard `WEBGL_lose_context`
extension through Chromium/CDP:

```sh
# Development build, online room
node scripts/render-stability-check.mjs \
  --url http://localhost:5173/ \
  --out docs/reviews/TASK-014/render-dev-after.json

# Production build served by vite preview (offline; scene/render results only)
PATH="$HOME/.local/share/pnpm/bin:$PATH" pnpm --filter @the-simsis/web build
PATH="$HOME/.local/share/pnpm/bin:$PATH" pnpm --filter @the-simsis/web exec \
  vite preview --host 127.0.0.1 --port 4173
node scripts/render-stability-check.mjs \
  --url http://127.0.0.1:4173/ \
  --out docs/reviews/TASK-014/render-production-after.json

# Short iteration without the ten-minute soak
node scripts/render-stability-check.mjs --url http://localhost:5173/ --soak-minutes 0
```

The harness adds `?renderStability=1&debugFps=1` to a detected Vite development URL, waits for the
app, and records lifecycle events, canvas identity, cold-start frames, forced loss/restoration on
all four tiers, composer cycles, local asset re-suspension, projection/minimap counters, and the
corrected draw-call overlay. It writes JSON plus timestamped screenshots beside `--out`, and exits
non-zero on an uncaught browser exception, a lost canvas identity, a failed restoration, a confirmed
black interval, or a creation error. Production runs use the direct-canvas extension and assert that
the app debug global is absent.

`--adapter-cycle` is opt-in and additionally selects each adapter preference, forcing the deliberate
Canvas remount. That path reproduces a pre-existing React 19/R3F `removeChild` console exception in
this Chromium; the adapter checks themselves pass (new canvas, visible, non-black, HUD/room intact),
and the harness exits non-zero because the exception is real. Do not include `--adapter-cycle` in the
standard evidence command.

`npx pnpm` may fail or hang on some hosts; the repository was verified with the pinned direct pnpm
12.26.0 binary (`PATH="$HOME/.local/share/pnpm/bin:$PATH" pnpm ...`).

### Benchmark harness (TASK-005)

`scripts/benchmark-fps.mjs` is a zero-dependency Node 24+ script that launches a local Chromium/Chrome
through the DevTools Protocol and records FPS, frame-time percentiles, the actual renderer, and the
canvas backing for a given tier/adapter/DPR combination. It connects to the page target with Node's
built-in `WebSocket` (the DOM `addEventListener` API, no `ws` package).

```sh
# Build and serve the production app (required; the dev server is not a measurement)
npx pnpm --filter @the-simsis/web build
npx pnpm --filter @the-simsis/web exec vite preview --host 127.0.0.1 --port 4173

# Run the benchmark
npx pnpm bench:fps --url http://127.0.0.1:4173/ --tier medium --dpr 2 --adapter integrated \
  --require-hardware --out docs/reviews/TASK-005/bench-intel.json
```

The benchmark needs the production build on `http://127.0.0.1:4173/`. The Worker origin allowlist is
only `http://localhost:5173` and `http://127.0.0.1:5173`, so on port 4173 the app runs **offline**: the
Durable Object room is not reachable and the chat step exercises the local demo path. That is fine for
fill-rate, scene, effect, and camera measurements, but a benchmark run cannot assert server traffic.

Chromium discovery order: `CHROMIUM_BIN` environment variable, then `chromium`, `chromium-browser`,
`google-chrome`, `google-chrome-stable` on PATH, then the Playwright cache
(`~/.cache/ms-playwright/chromium-*/chrome-linux64/chrome`). On this host the discovered binary is
`/home/raultorraco/.cache/ms-playwright/chromium-1255/chrome-linux64/chrome`; set
`CHROMIUM_BIN=/path/to/chrome` to pin a different build. The script exits with a clear message if no
browser is found.

`--require-hardware` makes the run fail unless `WEBGL_debug_renderer_info` reports a real GPU; a
SwiftShader/llvmpipe renderer is rejected instead of being recorded as a pass. Every result includes
the actual renderer and vendor string, so label a run by what it reports, not by the adapter request.

For the discrete GPU on Linux with PRIME offload:

```sh
__NV_PRIME_RENDER_OFFLOAD=1 __GLX_VENDOR_LIBRARY_NAME=nvidia \
  npx pnpm bench:fps --url http://127.0.0.1:4173/ --tier high --dpr 2 --adapter discrete \
  --require-hardware --out docs/reviews/TASK-005/bench-nvidia.json
```

For the integrated GPU, unset those variables and force the iGPU with `DRI_PRIME=0`:

```sh
env -u __NV_PRIME_RENDER_OFFLOAD -u __GLX_VENDOR_LIBRARY_NAME DRI_PRIME=0 \
  npx pnpm bench:fps --url http://127.0.0.1:4173/ --tier high --dpr 2 --adapter integrated \
  --require-hardware --out docs/reviews/TASK-005/bench-intel.json
```

`--adapter` only maps to the WebGL `powerPreference` hint (`integrated` → `low-power`, `auto`/`discrete`
→ `high-performance`); the PRIME environment variables are what actually select the physical GPU in
this headless setup. The benchmark is local evidence, not a CI gate. It requires a browser binary and
GPU access that the container image does not provide. Extra Chrome flags can be passed through
`CHROME_FLAGS` or `--chrome-arg=`. The script inherits `process.env` so PRIME offload variables work.

The game draws with WebGPU when the device can, and with WebGL 2 otherwise or when the player chooses it in Settings. `?renderer=webgl` and `?renderer=webgpu` force an engine for tests and support, and the canvas says
in `data-renderer` which one is drawing: `webgpu`, `webgl` or `webgl-fallback`. The scripts under `scripts/` ask for WebGL unless their URL
says otherwise (`scripts/lib/rendererUrl.mjs`), because headless Chromium has no WebGPU adapter. To measure WebGPU use a real browser
window; on Linux, Chrome also needs `--enable-unsafe-webgpu --enable-features=Vulkan`.

## Documentation commands

```sh
npx pnpm docs:check       # zero-dependency link/metadata validator (TASK-004)
npx pnpm format            # write formatting
npx pnpm format:check      # verify formatting
npx pnpm check             # full gate
```

Do not run repo-wide `format` on a branch where another contributor owns unrelated in-progress files;
format only the files you changed.

## Troubleshooting

| Symptom                                        | Likely cause and action                                                                                            |
| ---------------------------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| Browser shows “Local demo” or reconnecting     | The game-server is not running or the WebSocket URL is wrong. Start the game-server; check `VITE_GAME_SERVER_URL`. |
| Account panel says the service is unavailable  | No Supabase values reached the web container. Run `pnpm local:up` (not plain `podman compose up`), then reload.    |
| WebSocket returns 403                          | The browser origin is not in `ALLOWED_ORIGINS`. Use `http://localhost:5173` or `http://127.0.0.1:5173`.            |
| “Plaza llena” / close code 4004                | The room already has 10 joined players. Close a tab or wait for a slot.                                            |
| WebSocket returns 426                          | The path is a room path but the request is not a WebSocket upgrade. Use `ws://`, not a normal fetch.               |
| WebSocket returns 404                          | The room ID does not match the grammar. Use `plaza:NNN`, `cafe:NNN`, `park:NNN`, or `house:<uuid>`.                |
| Port 5173, 8787, 8788, or 5432 already in use  | Stop the conflicting process or remap the host port. The container ports bind to `127.0.0.1`.                      |
| Container source looks stale                   | The source is baked into the image. Rebuild with `podman compose up --build -d`.                                   |
| Needs or account data unavailable after a pull | The kept local database predates new migrations. Run `pnpm local:up` again; it applies them and keeps your data.   |
| Database schema looks wrong after an edit      | Do not edit an applied migration. Reset with `podman compose down -v`, then `podman compose up --build -d`.        |
| `workerd` fails on Alpine                      | Use the pinned Debian slim app image. `workerd` is glibc-only.                                                     |
| Host install fails                             | Confirm Node 24+ and pnpm 12; the workspace requires both. Do not delete `pnpm-lock.yaml`.                         |

## Verification

A healthy host checkout should pass:

```sh
npx pnpm format:check
npx pnpm lint
npx pnpm typecheck
npx pnpm test
npx pnpm build
```

The render-stability check is a separate local browser probe, not part of the host gate; run it with
a dev server or a production preview as shown under “Dev-only overlays”.

A healthy container checkout should pass:

```sh
podman compose up --build -d
podman compose --profile test run --rm check
podman compose --profile test run --rm smoke
```

The exact current gate output belongs in the task record or review evidence, not in this document.

## Related sources

- [`package.json`](../../package.json) — scripts and engines.
- [`scripts/render-stability-check.mjs`](../../scripts/render-stability-check.mjs) — forced
  render-stability and screenshot harness (`check:render`).
- [`scripts/benchmark-fps.mjs`](../../scripts/benchmark-fps.mjs) — FPS/frame-time harness.
- [`compose.yaml`](../../compose.yaml) — services, ports, health checks, and readiness order.
- [`Containerfile`](../../Containerfile) and [`supabase/Containerfile`](../../supabase/Containerfile) —
  pinned images, non-root users, and build steps.
- [`.env.example`](../../.env.example) — variable names and safe placeholders.
- [`README.md`](../../README.md) — top-level project entry points.
- [`apps/web/vite.config.ts`](../../apps/web/vite.config.ts) and the Worker `wrangler.jsonc` files —
  dev server ports and origin variables.
- [Testing](testing.md), [Deployment](deployment.md), and [Persistence](persistence.md) — next steps.
