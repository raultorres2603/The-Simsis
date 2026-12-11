# AGENTS.md

The primary instruction file for agents and developers working on The Simsis. Read it before
editing. The documentation portal is [`docs/README.md`](docs/README.md). The canonical technical
context is [`docs/LIFE_SIMULATOR_AI_ARCHITECTURE.md`](docs/LIFE_SIMULATOR_AI_ARCHITECTURE.md); do
not rewrite that handbook.

## Project purpose and non-negotiables

The Simsis is a browser-based, isometric social life-simulator prototype: a procedural plaza, a
local avatar, guest WebSocket rooms, chat, and a Spanish-first HUD shell. It is a development
foundation, not a production game.

- **Stack is fixed:** React, TypeScript, Vite, Three.js, React Three Fiber, Cloudflare Workers,
  Durable Objects, and Supabase. Do not add Redis, Colyseus, Oracle Cloud, a Node game server, or a
  paid service without explicit user approval.
- **Zero cost, no card.** Do not add a paid service, paid runner, paid dependency, or card-required
  trial. Free tiers are quotas, not guarantees.
- **Server authority.** Never trust positions, currency, inventory, ownership, rewards, or user IDs
  supplied by the browser. The Durable Object validates movement, admission, chat rate limits, and
  wire size; the database enforces ownership with RLS.
- **No secrets.** Never commit `.env`, `.dev.vars`, JWTs, passwords, service-role keys, or provider
  credentials. The browser may receive only `VITE_*` values and the publishable/anon Supabase key.
  `SUPABASE_SERVICE_ROLE_KEY` is server-side only.
- **No per-frame React world state.** Keep high-frequency positions in refs, mutable runtime maps, or
  `useFrame`. React state is for UI events and throttled samples.
- **i18n is mandatory for user-facing copy.** Use `useTranslation()` and keys from
  `@the-simsis/game-config`. Spanish is the default; English must stay complete. Proper nouns, emoji,
  numeric values, locale codes, and café signage are the only copy exceptions.
- **English artifacts.** Code identifiers, comments, tests, docs, reports, commit messages, and
  agent-to-agent messages are English. In-game copy is localized through the shared dictionary.
- **No architecture changes.** If a task needs a stack, cost, security, or visual-direction change,
  stop and escalate to the Orchestrator/user.

## Four-role workflow

The project uses a controlled pipeline:

1. **Orchestrator** — coordinates work, maintains task records, assigns scopes, and owns the user
   relationship. [`opencode/agents/orchestrator.md`](.opencode/agents/orchestrator.md)
2. **Specifier** — turns a task into a testable specification under `docs/specs/`. Does not write
   production code. [`opencode/agents/specifier.md`](.opencode/agents/specifier.md)
3. **Implementer** — implements one approved specification, adds tests, and returns evidence.
   [`opencode/agents/implementer.md`](.opencode/agents/implementer.md)
4. **Reviewer** — independently reviews the actual diff against the spec. Does not fix code.
   [`opencode/agents/reviewer.md`](.opencode/agents/reviewer.md)

Each role pins a model and default reasoning effort in its frontmatter `model` variant:

| Role         | Model (OpenCode Go) | Default effort      |
| ------------ | ------------------- | ------------------- |
| Orchestrator | `qwen3.8-flash`     | `xhigh` (no `high`) |
| Specifier    | `minimax-m4`        | `high`              |
| Implementer  | `minimax-m4`        | `high`              |
| Reviewer     | `qwen3.8-flash`     | `xhigh` (no `high`) |

The Orchestrator may override the model and effort for a specific subagent run by passing
`model: "provider/model-id#variant"` to the `subagent` tool — `low` for mechanical fully specified
work, `high` as the Specifier and Implementer default, and `max`/`xhigh` for ambiguous,
architectural, security-sensitive, or complex debugging work. Named fallbacks include
`kimi-k3.1-pro#high` for ambiguous or knowledge-heavy specifications and for security/server-authority
reviews, and `deepseek-v4.1-flash#low` for mechanical, fully specified implementation batches. See
the model effort policy in
[`opencode/agents/orchestrator.md`](.opencode/agents/orchestrator.md).

Handoff sequence: Orchestrator → Specifier → Orchestrator → Implementer → Orchestrator → Reviewer.
`CHANGES_REQUESTED` findings return to the Implementer through the Orchestrator; work is complete only
after review approval, passing checks, and updated documentation.

## Branch and pull-request policy

Each feature or bug-fix batch gets its own branch cut from `main` — never develop on `main`, never mix
unrelated work into a feature branch. Use `feature/<slug>`, `fix/<slug>`, or `docs/<slug>`, one branch
and one pull request per TASK (or one tightly-coupled TASK group).

When the final review returns **APPROVED**, the Orchestrator pushes the branch and opens a pull
request against `main` with the GitHub MCP `create_pull_request` tool, following
`.github/PULL_REQUEST_TEMPLATE.md`. The title is specific enough to identify the feature alone; the
description summarizes **Added / Changed / Removed**, the verification actually run with results, the
documentation updated, known limitations, and the review outcome. The user performs the final review
and merge; agents do not merge. Pushing to `main`, deploying, and anything cost-bearing still require
explicit user approval.

**All CI checks on the pull request must pass before it is reported as ready.** After opening or
pushing, monitor the checks; when one fails, reproduce it against the same workflow steps, fix the
code, tests or docs, commit and push, and re-check. Never silence, skip or delete a check to get a
green result — and never declare a PR done with a failing check.

## Documentation

- `docs/README.md` is the documentation portal and the canonical source-of-truth precedence table.
- `docs/game/**` is the Game Codex: player-facing design and content explanation.
- `docs/technical/**` is the Engineering Manual: current technical and operational reference.
- `docs/adr/**` records durable decisions; `docs/templates/**` holds the document templates.
- `docs/LIFE_SIMULATOR_AI_ARCHITECTURE.md` remains canonical: link to it, never rewrite it.
- `docs/art-direction.md` remains canonical visual direction; the game art bible applies it.
- Every spec includes `## 14. Documentation impact`. Update the listed docs in the same change and
  run `npx pnpm docs:check`.
- Do not duplicate the handbook, API/type definitions, or the i18n dictionary. Link instead.
- Full detail: [`docs/technical/documentation.md`](docs/technical/documentation.md).

## Commands

Host path (optional, requires Node 24+ and pnpm 12):

```sh
npx pnpm install
npx pnpm dev
npx pnpm format
npx pnpm format:check
npx pnpm docs:check
npx pnpm lint
npx pnpm typecheck
npx pnpm test
npx pnpm build
npx pnpm check
npx pnpm --filter @the-simsis/game-config exec vitest run src/world.test.ts
```

Container path (canonical from a clean checkout; Podman plus a Compose provider):

```sh
podman compose up --build -d
podman compose ps
podman compose logs -f
podman compose --profile test run --rm check
podman compose --profile test run --rm smoke
podman compose down
podman compose down -v
```

One local start path for accounts (Supabase CLI stack plus Compose app stack):

```sh
npx pnpm local:up
npx pnpm local:down
```

`down` keeps the named database volume; `down -v` removes it and forces a clean bootstrap. Source is
baked into the images, so host edits require `podman compose up --build -d`.

## Ports and environment boundaries

| Service     | Host URL / port                                                  | Notes                               |
| ----------- | ---------------------------------------------------------------- | ----------------------------------- |
| Web         | `http://localhost:5173/`                                         | Vite dev server in the container    |
| API         | `http://localhost:8787/health`                                   | Cloudflare Worker via Wrangler      |
| Game server | `http://localhost:8788/health`                                   | Worker + `PlazaRoom` Durable Object |
| Room        | `ws://localhost:8788/rooms/plaza:001`                            | Guest WebSocket path                |
| Database    | `postgresql://simsis:simsis_local_dev@localhost:5432/the_simsis` | Local-only, bound to `127.0.0.1`    |

Inside Compose, use `http://api:8787`, `http://game-server:8788`,
`ws://game-server:8788/rooms/plaza:001`, and `postgresql://simsis:simsis_local_dev@db:5432/the_simsis`.

The browser must use `http://localhost:5173` or `http://127.0.0.1:5173`; both are in the local Worker
origin allowlist. The authoritative `ALLOWED_ORIGINS` values live in each `wrangler.jsonc`.

## Module ownership map

| Path                  | Responsibility                                                              |
| --------------------- | --------------------------------------------------------------------------- |
| `apps/web/src/game`   | 3D scene, procedural world, camera, input, avatar rendering, textures       |
| `apps/web/src/ui`     | HUD shell, panels, illustrations, presentation only                         |
| `apps/web/src/state`  | Zustand game/room stores; preserve the existing store contract              |
| `apps/web/src/net`    | Room client, runtime connection, reconnection, protocol handling            |
| `apps/web/src/styles` | HUD tokens, layout, panel styling, responsive and reduced-motion rules      |
| `apps/api`            | Worker HTTP API: health, instances, prototype matchmaking, CORS             |
| `apps/game-server`    | Worker + Durable Object room: validation, movement, chat, presence          |
| `packages/*`          | Shared contracts, validation schemas, gameplay constants, palettes, i18n    |
| `supabase/migrations` | Production Supabase-native schema and RLS; never references the local shim  |
| `supabase/local`      | LOCAL-ONLY plain-Postgres auth shim and bootstrap scripts; never deploy     |
| `scripts`             | Container-network smoke and local automation                                |
| `docs`                | Portal, Game Codex, Engineering Manual, ADRs, templates, historical records |

Do not edit `docs/LIFE_SIMULATOR_AI_ARCHITECTURE.md`, `docs/art-direction.md`, `docs/reference/**`, or
the reference image without explicit approval. Do not create deployment workflows or provider
configuration without approval.

## Coding rules

- Strict TypeScript. No `any` unless unavoidable and justified. No unused code.
- Keep network contracts in `@the-simsis/game-types` and schemas in `@the-simsis/validation`. Do not
  duplicate message shapes or validation logic.
- Validate all untrusted input at the boundary (HTTP, WebSocket, database row ownership) with the
  shared validation package or equivalent server-side checks.
- Do not let browser-only imports leak into Workers; keep shared packages platform-neutral.
- Use the existing store contract: `useGameStore` for UI/preferences and `useRoomStore` for room
  status/roster. Do not add a second UI store or new socket message types for UI-only state.
- Do not add dependencies without approval. Prefer existing packages and built-in APIs.
- Keep changes inside the approved file scope. Do not refactor unrelated files or weaken lint/test
  rules to make a gate pass.

## Performance, accessibility, and i18n

- Maintain the isometric scene at a readable 60 fps target on a mid-range integrated GPU. DPR is
  capped at 1.75; no post-processing or environment maps are added for TASK-001.
- No React state writes inside `useFrame` except the existing throttled minimap sample.
- Movement snapshots stay at the existing 10 Hz cadence; chat only on submit; the server keeps its
  8 KiB (UTF-8 bytes) message cap, 750 ms chat cooldown, and movement clamp.
- HUD targets WCAG 2.2 AA: native modal dialogs, visible focus, 44 px touch targets, textual
  status, live regions, contrast, and reduced-motion support.
- No hardcoded user-facing prose. Use `MessageKey`-checked i18n keys. Keep both `es` and `en`
  complete, and synchronize `document.lang` and the document title with the active locale.

## Security and migrations

- The production migration is Supabase-native: it uses the real `auth.users` and `auth.uid()`.
- `supabase/local/**` is a local-only shim. It is not Supabase Auth, does not issue JWTs, must never
  be deployed, and must never be copied into `supabase/migrations/`.
- Both user-owned tables (`profiles`, `characters`) enable RLS, revoke `anon`, grant only
  `authenticated`, and derive ownership from `auth.uid()`. Do not add public read policies or a
  `profiles` delete policy.
- Local database credentials (`simsis` / `simsis_local_dev` / `the_simsis`) are local-only and must
  never be reused for a hosted database.
- Version every schema change. Do not edit a migration that has already been applied locally; reset
  the volume or add a new migration.

## Container rules

- **One local start path.** `pnpm local:up` starts the Supabase CLI stack, regenerates the
  gitignored env files, and starts Compose with the publishable values; `pnpm local:down` stops both.
  A new local-only service must be added to the main `compose.yaml` entry point (or to the wrapper
  when it is a CLI/host process) and to the development Local services table, so it cannot become an
  undocumented second start path.
- Pinned public base images only: `node:24.23.0-bookworm-slim` and
  `postgres:17.6-alpine`. Debian slim is required because Cloudflare's `workerd`
  binary is glibc-only; do not switch the app base back to Alpine without a
  supported musl `workerd`.
- Application and migration images run as non-root users (`node`, `postgres`).
- No secrets, `.env`, `.dev.vars`, or production credentials in image layers.
- Source and dependencies are baked in; runtime services have no bind mounts, no host toolchain, and
  no anonymous `node_modules` volumes. The test-only `check` service is the narrow exception: it
  read-only mounts documentation and repository metadata solely so `pnpm check`/`docs:check` can
  validate files intentionally excluded from the runtime image. This is not a runtime or hot-reload
  mechanism and does not apply to `web`, `api`, `game-server`, `db`, or `migrate`.
- Health checks and dependency ordering: `db` healthy → `migrate` exits 0 → web/API/game-server
  healthy → smoke. `migrate` is one-shot with `restart: "no"`.
- No Docker/Podman socket mount, privileged containers, host networking, `deploy:` sections, or paid
  registry. Local ports bind to `127.0.0.1`.

## Definition of done and evidence

A task is done only when:

- The approved scope is implemented and unrelated files are untouched.
- Required tests pass, and the full quality gate was actually run (or the precise blocker is
  reported).
- Container changes were verified with a real Podman cold start: `podman compose ps`, health
  endpoints, web root, room join, migration/RLS logs, and teardown.
- Manual UI checks (desktop and mobile viewports) are recorded where relevant.
- The spec's Documentation impact is satisfied, the listed docs are updated in the same change, and
  `npx pnpm docs:check` passed.
- Documentation and task records are updated in English.
- The feature branch is pushed and a pull request against `main` is open for the user's final review,
  with a descriptive title and an Added / Changed / Removed summary backed by the evidence.
- The implementation report lists commands actually run, exact results, known limitations, and any
  deviations.

Never claim a command, test, build, deployment, or review passed without reading its result.

## Tool assets

`.agents/skills/**` contains third-party skill assets. It is not application code and is excluded
from ESLint and Prettier. `.opencode/agents/**` contains the project's role definitions. Do not edit
tool assets to make a quality gate pass; fix the application code or the ignore configuration
instead.
