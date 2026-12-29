# AGENTS.md

The primary instruction file for agents and developers working on The Simsis. Read it before
editing. The documentation portal is [`docs/README.md`](docs/README.md). The canonical technical
context is [`docs/LIFE_SIMULATOR_AI_ARCHITECTURE.md`](docs/LIFE_SIMULATOR_AI_ARCHITECTURE.md); do
not rewrite that handbook.

## Project purpose and non-negotiables

The Simsis is a browser-based, isometric **real-life simulator** prototype: a procedural plaza and
two-floor shopping centre, a local avatar, account-only Supabase sessions and WebSocket rooms, chat,
and a Spanish-first HUD shell. Scenarios, items and graphics aim to look **photorealistic** as far as
the player's hardware allows (project owner direction, TASK-043): environments, props and clothes
target photographic materials, lighting and reflections, and fidelity is tier based. Texture size
follows the quality preset (Low 512, Medium 1K, High and Ultra 2K; see `docs/art-direction.md`), so
every new scene or item must degrade cleanly down to Low. Characters stay stylized rigged models.
There is no guest entry or anonymous play. It is a development foundation, not a production game.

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
- **Every terrace is playable.** A terrace or balcony of a home has a door to a living room or a bedroom of its starter layout, ground to
  walk on and, from 1.25 m deep, cells for furniture. No model has one that is only scenery (TASK-086, `homeTerrace.ts`).
- **Left walks, right acts.** In the scene the left click only moves the character; everything that can be used answers to the right click
  or a held finger (TASK-087, `sceneTarget.ts`). The wardrobe, the fridge, food and plates have a button in the HUD too.
- **English artifacts.** Code identifiers, comments, tests, docs, reports, commit messages, and
  agent-to-agent messages are English. In-game copy is localized through the shared dictionary.
- **No architecture changes.** If a task needs a stack, cost, security, or visual-direction change,
  stop and escalate to the user. The photoreal-by-tier direction is already approved
  (TASK-043); anything beyond it, such as photoreal characters, still needs the owner.

## Agent workflow

The current agent owns coordination, specification, implementation, verification, documentation, and
communication. These are responsibilities, not required named agents or mandatory handoffs. Use the
available skills and tools directly; an unavailable specialist is not a blocker. Delegate to a
subagent when useful and authorized by the user or applicable instructions, without assuming any
particular agent name exists. Work autonomously: inspect available context and make reasonable
implementation decisions without asking for routine clarification or approval. Ask the user only
when an essential decision cannot be inferred safely or explicit authorization is required by the
user or a security, cost, architecture, destructive-operation, or other approval boundary.

**Standing authorization for subagents.** The project owner authorizes delegation, without asking each time, in two cases:

- **Truly parallel work:** two or more bounded tasks that do not depend on each other and do not write the same files. Never run
  two writers in one worktree.
- **Independent review:** a fresh-context, read-only review of a risky or large diff.

Anything else needs a request from the user; complexity alone is not a reason. A subagent gets no permission that the current agent
lacks, and the current agent checks its result and stays responsible for it.

Write a testable specification under `docs/specs/` for behavior changes, with section 14 documenting
impact; carry it through implementation and verification. Review the actual diff and evidence. A
fresh-context reviewer may provide independent review when useful; never describe self-review as
independent or claim an unperformed review passed. Report unresolved findings and verification gaps.
Passing checks and updated documentation remain required.

## Branch and pull-request policy

Each feature or bug-fix batch gets its own branch cut from `main` — never develop on `main`, never mix
unrelated work into a feature branch. Use `feature/<slug>`, `fix/<slug>`, or `docs/<slug>`, one branch
and one pull request per TASK (or one tightly-coupled TASK group).

**The vulnerability scan is mandatory before every pull request:** `npx pnpm security:scan`, with everything committed. A finding is
fixed; a false positive gets a `nosemgrep` comment with its reason on the line above, never a wider exclusion. In Pi a hook runs it
and refuses to open the pull request without a clean result; with any other tool the agent runs it. CI repeats it.

After verification and review, the current agent pushes the branch and opens a pull
request against `main` with the GitHub MCP `create_pull_request` tool, following
`.github/PULL_REQUEST_TEMPLATE.md`. The title is specific enough to identify the feature alone; the
description summarizes **Added / Changed / Removed**, the verification actually run with results, the
documentation updated, known limitations, and the review outcome. The user performs the final review
and merge; agents do not merge. Pushing to `main`, publishing a release, and anything cost-bearing still require
explicit user approval.

**All CI checks on the pull request must pass before it is reported as ready.** After opening or
pushing, monitor the checks; when one fails, reproduce it against the same workflow steps, fix the
code, tests or docs, commit and push, and re-check. Never silence, skip or delete a check to get a
green result — and never declare a PR done with a failing check.

## Production and releases

- **Only a stable GitHub Release that the owner publishes deploys** ([Deployment](docs/technical/deployment.md), ADR-0009). No other trigger, no
  hosted environment besides production, no `wrangler deploy` or `supabase db push` by hand. An agent never publishes a release, runs the
  rollback or uses `release:bootstrap --apply` unless the user asks for it in that request.
- The secrets of production are only in the GitHub environment `production`, and only the last job of `release.yml` and `rollback.yml` uses it. The
  environment `backups` is for `daily-backup.yml` alone and never gets a key that deploys. A new
  secret or variable goes in `scripts/release/requirements.mjs`, the workflow and the table of the deployment page.
- Migrations add first and remove later: the version that is running must work with the new schema. A destructive one needs its reason in
  `supabase/destructive-migrations.json`. A new table or function must pass `supabase/checks/security_posture.sql`; a function that the browser may call goes in its list.
- A new `VITE_*` or Worker variable must reach `scripts/release/productionConfig.mjs`, or production will not have it.
- After a change of these parts run `pnpm test:release`.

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

Host (Node 24+ and pnpm 12). `check` is the full gate: format, docs, lint, types, tests and build.

```sh
npx pnpm install
npx pnpm dev
npx pnpm check
npx pnpm format
npx pnpm docs:check
npx pnpm security:scan
npx pnpm --filter @the-simsis/game-config exec vitest run src/world.test.ts
```

Local stack with accounts (Supabase CLI plus Compose), and containers alone (canonical from a clean checkout; Podman):

```sh
npx pnpm local:up
npx pnpm local:down
podman compose up --build -d
podman compose --profile test run --rm check
podman compose --profile test run --rm smoke
podman compose down
```

`down` keeps the database volume; `down -v` deletes it. Source is baked into the images: rebuild after an edit on the host.

## Ports and environment boundaries

- Web `http://localhost:5173/` (or `127.0.0.1:5173`: the only allowed origins, set in each `wrangler.jsonc`), API
  `http://localhost:8787/health`, game server `http://localhost:8788/health`, rooms `ws://localhost:8788/rooms/plaza:001`, and a
  local-only database on port 5432. Inside Compose the hosts are `api`, `game-server` and `db`.
- Services, variables and credentials: [development](docs/technical/development.md#host-path).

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
| `scripts/release`     | What a published release does in production, and its rehearsal              |
| `docs`                | Portal, Game Codex, Engineering Manual, ADRs, templates, historical records |

Do not edit `docs/LIFE_SIMULATOR_AI_ARCHITECTURE.md`, `docs/art-direction.md`, `docs/reference/**`, or
the reference image without explicit approval. Do not add deployment triggers, hosted environments or provider
configuration without approval.

## Coding rules

- Write maintainable code, as the skill `maintainable-code` says. The linter limits complexity, length and nesting; `eslint-suppressions.json` may only shrink.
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

- The 3D canvases are capped at 30 fps (TASK-075); hold that on a mid-range integrated GPU. DPR is
  capped at 1.75. Post-processing and environment maps follow the quality preset; Low has neither.
- No React state writes inside `useFrame` except the existing throttled minimap sample.
- Movement snapshots stay at the existing 10 Hz cadence; chat only on submit; the server keeps its
  8 KiB (UTF-8 bytes) message cap, 750 ms chat cooldown, and movement clamp.
- HUD targets WCAG 2.2 AA: native modal dialogs, visible focus, 44 px touch targets, textual
  status, live regions, contrast, and reduced-motion support.
- No hardcoded user-facing prose. Use `MessageKey`-checked i18n keys. Keep both `es` and `en`
  complete, and synchronize `document.lang` and the document title with the active locale.

## Security and migrations

- A room only lets in sockets with a verified token. `ALLOW_GUESTS` is for the local containers alone: never set it on a deployed
  server. What a browser may send or write has a limit of size and of pace; a new message or column needs its own.
- The production migration is Supabase-native: it uses the real `auth.users` and `auth.uid()`.
- `supabase/local/**` is a local-only shim. It is not Supabase Auth, does not issue JWTs, must never
  be deployed, and must never be copied into `supabase/migrations/`.
- Every user-owned table enables RLS, revokes `anon`, grants only `authenticated`, and derives ownership from `auth.uid()`. Do not
  add public read policies or a `profiles` delete policy. Only reference data (catalog, menus, salaries) has a policy that is not
  of ownership.
- Economy tables are read-only for the browser: `SELECT` at most, never an INSERT, UPDATE or DELETE grant or policy. Value moves
  only inside reviewed `SECURITY DEFINER` functions with a fixed `search_path`; those a browser may call require `auth.uid()`. Those that credit coins (`work_settle`,
  `home_commit`) are for `service_role` alone. Furniture sells for 95 % of the price paid, never more; there is no other sale and no
  trade between players. Nothing credits gems. One coin is one euro cent. A new table or function that moves value follows the same
  rule. Tables and functions: [who may move value](docs/technical/persistence.md#who-may-move-value).
- Local database credentials (`simsis` / `simsis_local_dev` / `the_simsis`) are local-only and must
  never be reused for a hosted database.
- Version every schema change. Do not edit a migration that has already been applied locally; reset
  the volume or add a new migration.

## Container rules

- **One local start path:** `pnpm local:up` and `pnpm local:down`. A new local-only service goes in the main `compose.yaml` (or in
  the wrapper when it is a CLI or host process) and in the Local services table of the development page.
- Pinned public base images only. The app image stays on Debian slim: Cloudflare's `workerd` needs glibc.
- Images run as non-root users and hold no secrets, `.env`, `.dev.vars` or production credentials.
- Source and dependencies are baked in: runtime services have no bind mounts, host toolchain or anonymous volumes. Only the test
  service `check` mounts documentation and metadata, read-only.
- Order: `db` healthy → `migrate` exits 0 → web/API/game-server healthy → smoke. `migrate` runs once.
- No Docker/Podman socket mount, privileged containers, host networking, `deploy:` sections, or paid
  registry. Local ports bind to `127.0.0.1`.
- Detail: [development](docs/technical/development.md#container-path).

## Definition of done and evidence

A task is done only when:

- The approved scope is implemented and unrelated files are untouched.
- Required tests pass, and the full quality gate was actually run (or the precise blocker is
  reported).
- Container changes were verified with a real Podman cold start: `podman compose ps`, health
  endpoints, web root, room join, migration/RLS logs, and teardown.
- For any visual or visually interactive change, inspect the actual rendered screen or scene at
  relevant desktop and mobile viewports and states. View the live result or captured screenshots;
  DOM assertions, screenshot capture alone, and build/test passes are not visual inspection. Check
  for visual defects and regressions, fix in-scope findings, and recheck. Record viewports, states,
  findings, and evidence. If inspection is blocked, report the exact blocker and unchecked scope;
  do not claim visual verification or readiness. Mark nonvisual changes as not applicable.
- The spec's Documentation impact is satisfied, the listed docs are updated in the same change, and
  `npx pnpm docs:check` passed.
- Documentation and task records are updated in English.
- `npx pnpm security:scan` passed on the committed branch.
- The feature branch is pushed and a pull request against `main` is open for the user's final review,
  with a descriptive title and an Added / Changed / Removed summary backed by the evidence.
- The implementation report lists commands actually run, exact results, known limitations, and any
  deviations.

Never claim a command, test, build, deployment, or review passed without reading its result.

## Browser automation

Use the installed Playwright MCP for agent-driven automated browser testing and inspection. Discover
its available tools in the current harness; navigate, inspect, interact and assert observable results,
then close the browser session started for the task. If the MCP is unavailable, report the blocker;
use an existing project test or an alternative only when appropriate, and identify the fallback. Do
not install dependencies or commit local MCP configuration. Existing project test suites, smoke
checks and the matched FPS benchmark remain required where applicable; the MCP does not replace them.
Respect sites' automation restrictions, including the ShareTextures manual-only policy.

## Tool assets

`.agents/skills/**` contains the skills: third-party assets and the four of this project. It is not application code and is
excluded from ESLint and Prettier. Do not edit tool assets to make a quality gate pass; fix the application
code or the ignore configuration instead.

## Skills

Skills do not load by themselves: read the ones of this list before you start, without waiting for the user to name them. A task
can match several lines. Questions and reports with no change need none.

- **Any change of code:** `safe-code-change` and `maintainable-code`.
- **A bug, a failing test or something unexpected:** `systematic-debugging`.
- **A large or unclear task:** `feature-plan`.
- **Shared code, public contracts, stored data or config:** `regression-guard`.
- **3D scenes, models, materials, lights:** `threejs-rendering` and `browser-fps-benchmarks`. Without the benchmark it is not done.
- **HUD, panels, styles:** `frontend-design`; `animate` for new motion, `emil-design-eng` to polish interactions.
- **SQL, migrations, RLS:** `supabase-postgres`; `local-supabase-dev-stack` to check them live.
- **Checking something in a browser:** `webapp-testing`.
- **A risky or large diff, or a review:** `review-checklist`; `security-best-practices` when the user asks for a security review.
- **Delegating to Pi subagents:** `pi-agent-profile-routing`.
- **Servers, watchers or browsers were started:** `no-orphan-processes`.
- **End of a task with a branch or a worktree:** `pr-branch-cleanup`, `worktree-cleanup`.

In Pi a hook compares the changed files with the skills read and names the missing ones before the end
([rules](.agents/pi/skillRouting.ts)). Change the list and the hook together.

Every skill lives in `.agents/skills/`. Those written for this project are
[`maintainable-code`](.agents/skills/maintainable-code/SKILL.md),
[`browser-fps-benchmarks`](.agents/skills/browser-fps-benchmarks/SKILL.md),
[`local-supabase-dev-stack`](.agents/skills/local-supabase-dev-stack/SKILL.md) and
[`pi-agent-profile-routing`](.agents/skills/pi-agent-profile-routing/SKILL.md). List a new one here in the same change.
The other, existing generic skills in `.agents/skills/` are shared, versioned assets: keep their names and
paths stable unless a migration is explicitly planned. New generic skills belong in the agent's global setup unless the user
approves sharing them in this repository. These instructions and the art direction override generic skills.

`design-taste-frontend` (standalone websites), `openai-docs` and `find-skills` are manual: Pi offers them only as `/skill:<name>`.

The [Pi workflow](docs/technical/agents-workflow.md#pi-development-entry-point) documents installation, hooks, tools and
independent review. Performance and memory probes live in `scripts/perf/` (see its README); they are not part of `pnpm check`.
