## 1. Title and task ID

- **Title:** TASK-004 — Documentation system
- **Task ID:** TASK-004
- **Spec path:** `docs/specs/TASK-004-documentation-system.md`
- **Status:** READY for implementation
- **Inspected state:** working tree on 2026-12-05. Dependencies are installed; the current
  `format:check` result and the documentation tree were inspected directly.
- **Dependencies:** TASK-001 is approved. TASK-003 is in progress; Phase 3.1 is implemented and
  awaiting review, while Phases 3.2–3.5 are not implemented. The codex must reflect that state.
- **Resolved task decision:** TASK-004 asked whether the “game lookalike” means a hosted HTML docs
  site. It does not. This task uses plain Markdown rendered by GitHub, with no docs framework, site
  generator, custom CSS, search service, or paid tooling. That is the zero-cost option and the only
  option that does not create a second application.
- **Readiness:** No product, architecture, cost, security, or process decision remains open. The
  decisions made to avoid blocking are recorded in section 13.

This specification is implementation-ready. The Implementer must not rewrite
`docs/LIFE_SIMULATOR_AI_ARCHITECTURE.md`, `docs/art-direction.md`, or `docs/reference/**`, and must
not change application behavior.

## 2. Context

### 2.1 Current documentation state

The repository currently has:

- `docs/LIFE_SIMULATOR_AI_ARCHITECTURE.md` — 1,361-line canonical technical and agent handbook.
  It is deliberately excluded from Prettier.
- `docs/art-direction.md` — 50-line canonical visual direction. It links to
  `docs/reference/plaza-style.webp`.
- `docs/reference/plaza-style.webp` — the art-direction reference image.
- `docs/tasks/TASK-001.md`, `docs/tasks/TASK-003.md`, `docs/tasks/TASK-004.md` — task records.
- `docs/specs/TASK-001-completion.md`, `docs/specs/TASK-003-visual-upgrade.md` — approved/in-flight
  specifications.
- `docs/reviews/TASK-001/**`, `docs/reviews/TASK-003/**` — review reports, screenshots, and evidence.
- `scripts/container-smoke.mjs` and `scripts/verify-assets.mjs` — existing zero-dependency Node
  automation.
- No documentation portal, no game-facing track, no engineering manual, no ADR directory, no
  templates directory, and no documentation validator.

The current documentation links are in good shape: a scan of the 12 existing Markdown files found no
broken relative links. That is the baseline the new validator must preserve.

### 2.2 Current process gaps

- No specification is required to state its documentation impact.
- `AGENTS.md` says documentation must be updated, but the four agent prompts do not define how a
  documentation impact is specified, carried, implemented, or reviewed.
- `docs/tasks/TASK-004.md` has no documentation-impact field; `docs/templates` does not exist.
- There is no single portal that explains the difference between canonical sources, explanatory
  docs, task evidence, and player-facing design intent.
- There is no game-manual/codex voice, so game-facing design knowledge is scattered across specs,
  task records, and code.
- There is no engineering manual that gives an Implementer or Reviewer a current map of the system
  without reading the full handbook.
- There are no ADRs, even though several durable decisions (zero-cost stack, Durable Objects over
  Colyseus, the local Postgres shim, and Debian slim for `workerd`) are repeatedly restated in
  specs and task records.
- `pnpm check` does not run any documentation validation, and CI has no documentation step.
- `format:check` currently fails on three files:
  `docs/specs/TASK-003-visual-upgrade.md`, `docs/tasks/TASK-003.md`, and `README.md`. A clean
  `npx pnpm check` is impossible until those formatting issues are normalized.

### 2.3 Preservation constraints

- `docs/LIFE_SIMULATOR_AI_ARCHITECTURE.md` is the canonical handbook. It must not be rewritten or
  reformatted.
- `docs/art-direction.md` and `docs/reference/**` are the canonical visual source and its reference.
  They must not be edited.
- `docs/specs/**`, `docs/tasks/**`, `docs/reviews/**` are historical evidence. They must not be
  rewritten, reordered, renamed, or deleted. Formatting-only normalization is allowed for the
  TASK-003 files listed above because they currently fail the repository formatter; preserve their
  current content, including in-progress TASK-003 edits in the working tree.
- Existing links from historical documents to `docs/art-direction.md`, the handbook, task records,
  and review evidence must keep working.

### 2.4 Art-direction decision

`docs/art-direction.md` **remains where it is**. It is not moved to `docs/game/art-bible.md` and no
redirect file is created. Reasons:

1. Existing specifications and task records already link to the current path, and the Specifier
   prompt names the art direction as required reading.
2. A redirect file would be a second source of truth for a canonical document.
3. The game codex art-bible chapter is an applied, player-facing explanation. It links to
   `docs/art-direction.md` for exact visual tokens and never replaces it.

### 2.5 TASK-003 status boundary

TASK-003 Phase 3.1 added a CC0 asset pipeline, loaders, an asset manifest, a dev-only probe, and
attribution. The normal plaza still uses the procedural scene. PBR scene replacement, the rigged
character system, post-processing, graphics settings, and LOD work are later phases.

The codex and engineering manual must state this precisely: “asset pipeline in place; visual upgrade
in progress.” They must not claim that the full stylized-realism target, post-processing, or
graphics settings are already shipped.

## 3. Goal

Establish a maintained, two-track documentation system that makes documentation a first-class part
of the engineering workflow:

- a **Game Codex** under `docs/game/**` that explains the neighborhood, its characters, systems,
  controls, HUD, art, voice, and roadmap in a consistent game-manual voice;
- an **Engineering Manual** under `docs/technical/**` that gives current, executable references to
  architecture, development, networking, persistence, rendering, assets, testing, deployment, agent
  workflow, and documentation governance;
- an **ADR record** under `docs/adr/**` for durable decisions, with an index, a canonical template,
  and four initial accepted records;
- a **templates and governance layer** that defines metadata, ownership, change impact, review
  cadence, ADR lifecycle, and a mandatory `Documentation impact` section in every future feature
  spec;
- a **zero-dependency validator** (`scripts/check-docs.mjs`) and CI/quality-gate integration that
  checks required files, indexes, metadata, internal links, templates, spec section 14, and
  forbidden secret patterns without network access;
- a **migration** that preserves the canonical handbook, art direction, task/spec/review history,
  and reference image while making the repository’s documentation navigable from one portal.

The result must be genuinely useful. A reader must be able to answer “what is this game?”, “what is
in this build?”, “where is the code?”, “what must I update when I change this area?”, and “which
source wins when two documents disagree?” without reading the entire handbook.

## 4. Functional requirements

### 4.1 Required repository layout

Create the following structure. Existing files under `docs/specs`, `docs/tasks`, `docs/reviews`, and
`docs/reference` stay where they are. `docs/LIFE_SIMULATOR_AI_ARCHITECTURE.md`,
`docs/art-direction.md`, and `docs/reference/plaza-style.webp` stay at their current paths.

```text
docs/
  README.md                         # documentation portal
  game/                             # Game Codex
    README.md                       # cover, chapter list, status labels, glossary
    vision.md
    world.md
    characters.md
    systems.md
    controls.md
    hud.md
    art-bible.md
    content-voice.md
    roadmap.md
  technical/                        # Engineering Manual
    README.md                       # manual index
    architecture.md
    development.md
    networking.md
    persistence.md
    rendering-performance.md
    assets-licensing.md
    testing.md
    deployment.md
    agents-workflow.md
    documentation.md                # detailed documentation governance
  adr/
    README.md                       # ADR index and lifecycle
    template.md                     # pointer to the canonical template
    ADR-0001-zero-cost-stack.md
    ADR-0002-durable-objects-over-colyseus.md
    ADR-0003-local-postgres-auth-shim.md
    ADR-0004-debian-slim-workerd.md
  templates/
    spec.md                         # includes section 14 Documentation impact
    task.md                         # includes Documentation impact
    game-design-doc.md
    technical-doc.md
    adr.md                          # canonical ADR template
  specs/                            # preserved history
  tasks/                            # preserved history
  reviews/                          # preserved evidence
  reference/                        # preserved reference image
  LIFE_SIMULATOR_AI_ARCHITECTURE.md # preserved canonical handbook
  art-direction.md                  # preserved canonical art direction
```

`docs/adr/template.md` is a short pointer to `docs/templates/adr.md`; it must not duplicate the full
template. The validator must accept this pointer.

### 4.2 Documentation portal and source-of-truth precedence

#### 4.2.1 `docs/README.md`

Create the portal with an H1 and the standard metadata block (section 4.7.1). It must contain these
exact H2 headings:

- `## Start here`
- `## Two tracks`
- `## Source of truth precedence`
- `## Documentation map`
- `## How to contribute`
- `## Validation`
- `## Ownership and review`
- `## Status legend`
- `## Historical records`

Content requirements:

- A one-paragraph explanation that the Game Codex is player-facing design/content explanation and
  the Engineering Manual is current technical/operational reference.
- A track table with columns: Track, Audience, What it answers, Authority.
- The source-of-truth precedence table in 4.2.2. This is the canonical copy; the governance doc
  links to it rather than repeating it.
- Links to `docs/game/README.md`, `docs/technical/README.md`, `docs/adr/README.md`,
  `docs/templates/`, `docs/tasks/`, `docs/specs/`, and `docs/reviews/`.
- Links to `docs/LIFE_SIMULATOR_AI_ARCHITECTURE.md`, `docs/art-direction.md`, and
  `docs/reference/plaza-style.webp`.
- Links to root `README.md` and `AGENTS.md`.
- A one-command validation section: `npx pnpm docs:check`.
- A short ownership/review summary that links to `docs/technical/documentation.md` for the full
  ownership table, change-impact matrix, and cadence.
- A status legend for `draft`, `living`, `frozen`, and `deprecated`.
- A note that historical task/spec/review files are evidence, not current truth, and are not
  deleted or rewritten.

The portal must not duplicate the full handbook, the full engineering manual, or the full governance
tables. It routes readers and states the rules.

#### 4.2.2 Source-of-truth precedence

Use this table (or an equivalent table with the same rows and meanings):

| Question                                 | Authoritative source                                      | Rule                                                                                                           |
| ---------------------------------------- | --------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| What the code actually does              | `apps/**`, `packages/**`, `supabase/migrations/**`, tests | Executable sources win. If a doc disagrees, the doc is wrong and must be fixed.                                |
| Approved architecture, stack, and policy | `docs/LIFE_SIMULATOR_AI_ARCHITECTURE.md`                  | Canonical. Link to it; never rewrite or duplicate it.                                                          |
| Current task scope and acceptance        | Approved spec and `docs/tasks/TASK-<id>.md`               | Authoritative while the task is in flight; after completion, code and current docs.                            |
| Agent and developer operating rules      | `AGENTS.md`                                               | Canonical for repository behavior; detailed docs process links to governance.                                  |
| Visual direction                         | `docs/art-direction.md`                                   | Canonical for look, palette, type, and interface direction. The game art bible applies it.                     |
| Asset licenses and attribution           | `THIRD_PARTY_NOTICES.md` and `assetManifest.ts`           | Canonical. Every shipped asset must be traceable.                                                              |
| Durable decisions                        | Accepted ADRs under `docs/adr/**`                         | An accepted ADR records the decision and its consequences; it does not override the handbook without approval. |
| Player narrative and design intent       | `docs/game/**`                                            | Non-runtime explanation. It defers to code/config for exact values and specs for scope.                        |
| Engineering operations                   | `docs/technical/**`                                       | Current reference. It defers to code, config, and CI for exact behavior.                                       |
| Historical evidence                      | `docs/tasks/**`, `docs/specs/**`, `docs/reviews/**`       | Evidence of what was decided or verified at a point in time. Not current truth.                                |

If two current documents conflict and neither is code, use the higher row. If the conflict is
between the handbook and an accepted ADR, stop and escalate: changing the handbook requires explicit
user approval.

#### 4.2.3 Root `README.md`

Update the root `README.md` with:

- the existing project name and a grammatical one-sentence description of the prototype;
- a `## Documentation` section linking `docs/README.md`, `docs/game/README.md`, and
  `docs/technical/README.md`;
- a link to the canonical handbook.

Do not use this task to replace the fuller README required by TASK-001. Keep the existing content
and add only the documentation entry points and minimal corrections.

### 4.3 Game Codex requirements

The Game Codex is player-facing explanation, not a runtime contract. It uses a consistent
game-manual voice and explicit current/future status. Each chapter must answer the player question
in its table row and link to the code/spec sources that make that answer true.

#### 4.3.1 Voice and presentation conventions

- **Voice:** second person for player experience, present tense for the current build, future tense
  for future seasons. Friendly, concrete, and concise. No marketing superlatives, no invented lore,
  no fake dates, no fake features, and no promises beyond the approved roadmap.
- **Chapter numbering:** game chapter H1s use the exact form `# 01 — Vision and Pillars`,
  `# 02 — World and Neighborhood`, and so on through `# 09 — Roadmap`. The cover is not a numbered
  chapter.
- **Metadata ribbon:** every game chapter and the cover has the standard metadata block from
  4.7.1 immediately after the H1.
- **Player question:** every chapter begins its body with `> **Player question:** ...` and answers
  it in the chapter. The question must be the concrete question from the table in 4.3.2.
- **Player promise:** the cover and `vision.md` contain `> **Player promise:** ...`. It describes the
  experience the prototype is trying to deliver, not a contractual guarantee.
- **Status callouts:** every chapter contains at least one of:
  - `> **In this build:** ...` — observable in the current prototype.
  - `> **Prototype note:** ...` — a UI or data fixture, not a real backend/economic system.
  - `> **Next season:** ...` — the next planned phase.
  - `> **Future season:** ...` — later or unscheduled work.
- **Tables:** use tables for controls, panels, characters, limits, chapters, and status labels. Keep
  cells short. Put exact source links below the table rather than reproducing long type definitions.
- **Callouts:** use blockquotes with a bold label. Do not use raw HTML, colored badges, or remote
  images.
- **Related sources:** every chapter ends with `## Related sources` containing at least one
  repository-relative Markdown link to the code/config/spec that supports the chapter.
- **Glossary:** the cover contains `## Glossary` with the terms in 4.3.5.
- **No duplication:** exact numeric contracts (bounds, limits, message shapes, palette values) live
  in code/config. The codex may show a compact table with a “code wins” note and a link.
- **No second i18n dictionary:** player-facing copy is canonical in
  `packages/game-config/src/i18n.ts`. The codex may quote a label to explain it, but it must not
  become a translation source.

#### 4.3.2 Required chapters

| File                         | Chapter | H1 title                          | Owner       | Player question it must answer                                      | Required content and sources                                                                                                                                                                                           |
| ---------------------------- | ------- | --------------------------------- | ----------- | ------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `docs/game/README.md`        | Cover   | `The Simsis — Neighborhood Codex` | game-design | What is this codex, and how do I read it?                           | Build ribbon, player promise, how to read, chapter table, status labels, glossary, in-this-build and future summaries, related sources. Link every chapter.                                                            |
| `docs/game/vision.md`        | 01      | `01 — Vision and Pillars`         | product     | Why does this neighborhood exist, and what will it never become?    | Vision, four pillars, audience, anti-pillars, current prototype boundary, long-term goals with no dates. Sources: handbook §1, TASK-001 spec, TASK-003 spec.                                                           |
| `docs/game/world.md`         | 02      | `02 — World and Neighborhood`     | game-design | Where can I go, what is around me, and what is walkable?            | Plaza layout, bounds, fountain, café, residence, house, playground, vegetation, distant neighborhood, room/instance model, landmark table, “code wins” link to `world.ts` and scene files.                             |
| `docs/game/characters.md`    | 03      | `03 — Characters`                 | game-design | Who lives here, what can I customize, and what do the neighbors do? | Avatar fields and option counts, current customization limits, NPC cast (Laura, Carlos, Marta, Sofía, Diego), locations, appearance/name tags, current behaviors, future character work.                               |
| `docs/game/systems.md`       | 04      | `04 — Systems`                    | game-design | What can I actually do today, and what is only a mock?              | Movement/camera/chat/presence/connection, room capacity, chat limits, guest mode, local/demo mode, server authority, missions/shop/home/map fixtures, economy status.                                                  |
| `docs/game/controls.md`      | 05      | `05 — Controls`                   | game-design | How do I move, zoom, chat, and close panels?                        | Keyboard/mouse controls, panel-open input gating, native dialog close/focus, mobile limitations, touch-target rules, i18n key references, accessibility behavior.                                                      |
| `docs/game/hud.md`           | 06      | `06 — HUD`                        | game-design | What does every screen element mean, and when is it live?           | Top bar, left nav, chat dock, bottom dock, zoom, toast, panel host, eight panels, status mapping, responsive behavior, accessibility, fixture-vs-live labels.                                                          |
| `docs/game/art-bible.md`     | 07      | `07 — Art Bible`                  | art         | What does the game look and feel like, and what must not be copied? | Visual pillars, palette summary, typography, lighting, materials, character readability, HUD tone, avoid list, reference policy, current TASK-003 asset status. Links to `docs/art-direction.md` for canonical values. |
| `docs/game/content-voice.md` | 08      | `08 — Content and Voice`          | game-design | How do we write player-facing copy in Spanish and English?          | Spanish-first/English-complete policy, i18n key ownership, tone, capitalization, punctuation, emoji policy, naming, sample lines, do/don’t table, parity review. Links to `i18n.ts`.                                   |
| `docs/game/roadmap.md`       | 09      | `09 — Roadmap`                    | product     | What is shipped, what is next, and what is not promised?            | Season/phase map, current build, next season, future seasons, not-promised notes, links to handbook §9, task records, and specs. No invented dates or commitments.                                                     |

#### 4.3.3 Cover content

`docs/game/README.md` must contain:

- H1 `The Simsis — Neighborhood Codex`;
- a build ribbon such as `> **THE SIMSIS · NEIGHBORHOOD CODEX · BUILD 0.1 · PROTOTYPE**`;
- the standard metadata block;
- `> **Player promise:** ...`;
- `## How to read this codex`;
- `## Chapters` with a table linking every chapter and stating its player question;
- `## Status labels` with this table:

| Label            | Meaning                                                                 |
| ---------------- | ----------------------------------------------------------------------- |
| `IN THIS BUILD`  | Implemented and observable in the current local prototype.              |
| `PROTOTYPE ONLY` | A UI or data fixture; not a real backend, economy, or persistence path. |
| `NEXT SEASON`    | The next planned phase. Not implemented yet.                            |
| `FUTURE SEASON`  | Later or unscheduled work. No date promise.                             |
| `DECISION`       | An approved constraint or decision. Link to the ADR or handbook.        |

- `## In this build` summary;
- `## Future season` summary;
- `## Glossary` with: avatar, codex, fixture, HUD, instance/room, local/demo mode, neighborhood,
  panel, plaza, prototype, season, server authority;
- `## Related sources`.

#### 4.3.4 Accuracy requirements

The game docs must match the current code and approved specs. At minimum:

- World: `WORLD_BOUNDS`, `FOUNTAIN`, `COLLIDERS`, `PLAYER_RADIUS`, and walkable behavior from
  `packages/game-config/src/world.ts`; the scene composition in
  `apps/web/src/game/scene/PlazaScene.tsx`.
- Characters: six appearance fields and 36 total selectable options (the sum of the six option
  counts) from `packages/game-config/src/palette.ts`; the five NPCs and their locations from
  `apps/web/src/game/scene/Characters.tsx`; the friend fixtures from `apps/web/src/ui/data.ts`.
- Systems: movement at 10 Hz snapshots, 10 players per room, 8 KiB UTF-8 message cap, 750 ms chat
  cooldown, 200-character chat limit, 25 move messages/s, 0.5 s movement budget, and server authority
  from `packages/game-config/src/gameplay.ts`, `apps/game-server/src/rooms/PlazaRoom.ts`, and
  `apps/web/src/net/roomClient.ts`.
- Controls: WASD/arrows, wheel zoom, Enter to send chat, Escape/close/backdrop for panels, and
  movement-disabled-while-panel-open behavior from `useKeyboard.ts`, `CameraRig.tsx`, and the HUD.
- HUD: the eight panels (missions, friends, shop, map, home, avatar, settings, notifications), the
  connection-status mapping, fixture-only status for missions/shop/home/map, friends as a
  live-plus-demo merge, and the current absence of TASK-003 graphics settings in the HUD, while the
  TASK-003 spec plans them for Phase 3.4.
- Roadmap: TASK-003 Phase 3.1 is in place; Phases 3.2–3.5 and later roadmap phases are not.

Where a doc summarizes a value, it must include a “source of truth” link and state that code wins.
Do not present fixture values as live economy data.

#### 4.3.5 Required distinction between current, prototype, and future

- Missions, shop purchases, home decoration, map travel, and economy values are **prototype
  fixtures**. They must be marked `PROTOTYPE ONLY` and explained as non-mutating.
- Guest WebSocket movement and chat are **in this build**.
- Accounts, Supabase Auth, persistence of positions/characters, home instances, furniture, real
  economy, missions with rewards, and deployment are **future**.
- TASK-003 visual work must be split correctly: asset pipeline/probe is in this build; the full
  scene/character/post-processing/graphics-settings upgrade is next/future.
- Any statement that a feature is “live” must be supported by a code/spec link.

#### 4.3.6 Example game chapter

The following shape is required; content is illustrative:

```markdown
> **Status:** living
> **Owner:** game-design
> **Last reviewed:** 2026-12-05
> **Source of truth:** `packages/game-config/src/world.ts`
> **Related spec:** `docs/specs/TASK-001-completion.md`
> **Related code:** `apps/web/src/game/scene/`

# 02 — World and Neighborhood

> **Player question:** Where can I go, and what is walkable?

> **In this build:** The plaza is a bounded outdoor instance with a fountain, café, residence,
> house, playground, and a decorative distant neighborhood.

> **Future season:** Café, park, and home instances are not playable destinations yet.

## The plaza at a glance

| Landmark | What it is for      | Current state |
| -------- | ------------------- | ------------- |
| Fountain | Center of the plaza | In this build |
| Café     | Social landmark     | Visual only   |

The exact bounds and blockers live in [`world.ts`](../../packages/game-config/src/world.ts); the
code is authoritative if this table and the code disagree.

## Related sources

- [`world.ts`](../../packages/game-config/src/world.ts)
- [`PlazaScene.tsx`](../../apps/web/src/game/scene/PlazaScene.tsx)
```

### 4.4 Engineering Manual requirements

The Engineering Manual is a current technical reference. It must be precise, link to executable
sources, and avoid duplicating the canonical handbook or shared type definitions.

#### 4.4.1 Voice and structure

- Direct, professional, present tense for current behavior.
- Every document has the metadata block from 4.7.1 immediately after the H1.
- Every document contains `## Purpose` and `## Related sources`.
- Use tables for endpoints, messages, limits, commands, and trade-offs.
- State current limitations and failure modes. Do not describe future behavior as current.
- Link to exact files, exported functions, message types, schema objects, and commands.
- Do not copy full TypeScript interfaces, migration SQL, or handbook sections. Summarize and link.
- Do not state volatile free-tier quotas as facts. Link to provider documentation and say “verify
  before deployment.”
- Do not include secrets, tokens, production URLs, or machine-specific paths.

#### 4.4.2 Required documents

| File                                      | Purpose                                   | Required content and sources                                                                                                                                                                                                                                                                                                                |
| ----------------------------------------- | ----------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `docs/technical/README.md`                | Manual index and reading paths.           | `## Purpose`, audience/reading-path table, `## Document map` linking every technical doc, `## Validation`, `## Related sources`.                                                                                                                                                                                                            |
| `docs/technical/architecture.md`          | System context and module map.            | Monorepo map, browser/API/game-server/DB trust boundaries, data flow, shared-package rules, current prototype boundaries, links to the handbook and code. No full handbook copy.                                                                                                                                                            |
| `docs/technical/development.md`           | Host and container development.           | Prerequisites, host and Podman commands, ports, environment variables, source-baked container tradeoff, asset probe, docs commands, troubleshooting, verification. Sources: `package.json`, `compose.yaml`, `Containerfile`, `.env.example`, `README.md`.                                                                                   |
| `docs/technical/networking.md`            | HTTP API and WebSocket protocol.          | Endpoints, room ID grammar, origin allowlist, protocol v1, client/server message tables, validation schemas, admission/limits, rate limiting, movement authority, chat, reconnection/heartbeat, close/error codes, current client room (`plaza:001`). Sources: `game-types`, `validation`, `apps/api`, `apps/game-server`, `roomClient.ts`. |
| `docs/technical/persistence.md`           | Supabase schema, RLS, and local shim.     | `profiles`/`characters` schema, RLS policies, grants, ownership rules, migration policy, local-only shim boundary, idempotent apply/verify, reset procedure, current runtime gap (schema exists; app does not yet use it). Sources: migration, `supabase/local/**`, handbook.                                                               |
| `docs/technical/rendering-performance.md` | R3F scene, assets, and performance.       | Orthographic camera, DPR 1.75, fog/shadows, procedural scene, TASK-003 Phase 3.1 loaders/probe, no post-processing/HDRI in the normal scene yet, no per-frame React world state, movement/chat cadence, performance budgets, profiling guidance. Sources: `GameCanvas`, scene, loaders, asset manifest.                                     |
| `docs/technical/assets-licensing.md`      | Asset intake, licenses, and attribution.  | Asset policy, current six CC0 assets (4.53 MiB), manifest, `THIRD_PARTY_NOTICES.md`, `scripts/verify-assets.mjs`, no Mixamo files, allowed sources, forbidden sources, Git size guardrail, intake checklist.                                                                                                                                |
| `docs/technical/testing.md`               | Test strategy and evidence.               | Test layers, current suites/files, commands, shared-package tests, web data/loader tests, container smoke, manual visual/a11y checks, what to add for UI/networking/DB/rendering changes, docs check, what is not automated.                                                                                                                |
| `docs/technical/deployment.md`            | Zero-cost deployment path and guardrails. | Current “not deployed” status, future Cloudflare Pages/Workers/Durable Objects/Supabase path, required configuration, origin allowlists, migrations, secret boundaries, free-tier caution, pre-deploy checklist, rollback. No invented quotas or live claims.                                                                               |
| `docs/technical/agents-workflow.md`       | Four-role agent workflow and handoffs.    | Roles, handoff sequence, artifacts, evidence rules, escalation, language policy, documentation impact, task/spec/review locations. Links to `AGENTS.md`, `.opencode/agents/**`, handbook §7.                                                                                                                                                |
| `docs/technical/documentation.md`         | Detailed documentation governance.        | Two-track model, link to portal precedence, metadata schema, ownership table, change-impact matrix, lifecycle/status, creation/update/review/retire workflows, stale cadence, ADR process, validator/CI, external links, what not to document, historical preservation.                                                                     |

#### 4.4.3 Verification of technical accuracy

Each technical document must include a `## Verification` or equivalent section listing the exact
commands or inspection steps that prove the document’s claims. Examples:

- Networking: run the protocol tests and inspect `packages/game-types/src/index.ts` and
  `apps/game-server/src/rooms/PlazaRoom.ts`.
- Persistence: run the local migration/verify path and inspect the migration.
- Rendering: run the web typecheck/build and the asset verification script.
- Assets: run `node scripts/verify-assets.mjs`.
- Testing: run the test commands it documents.
- Documentation: run `npx pnpm docs:check`.

Do not include a test count as a permanent contract. If a count is useful, date-stamp it and state
that the command is the source of truth.

#### 4.4.4 Example technical document

```markdown
> **Status:** living
> **Owner:** engineering
> **Last reviewed:** 2026-12-05
> **Source of truth:** `apps/game-server/src/rooms/PlazaRoom.ts`
> **Related spec:** `docs/specs/TASK-001-completion.md`
> **Related code:** `packages/game-types/src/index.ts`, `packages/validation/src/index.ts`

# Networking

## Purpose

Describe the HTTP and WebSocket boundary used by the browser and Workers.

## Current behavior

| Endpoint  | Method | Purpose  |
| --------- | ------ | -------- |
| `/health` | GET    | Liveness |

The authoritative message shapes live in `packages/game-types/src/index.ts`; the authoritative
validation lives in `packages/validation/src/index.ts`.

## Verification

Run `npx pnpm --filter @the-simsis/game-server typecheck` and inspect the protocol tests.

## Related sources

- [`PlazaRoom.ts`](../../apps/game-server/src/rooms/PlazaRoom.ts)
```

### 4.5 ADR requirements

#### 4.5.1 Index and template

- `docs/adr/README.md` contains the metadata block, `## Purpose`, `## Status legend`,
  `## Decision records`, `## Creating an ADR`, `## Superseding an ADR`, and `## Related sources`.
- `docs/adr/README.md` links every `ADR-*.md` file.
- `docs/templates/adr.md` is the canonical ADR template.
- `docs/adr/template.md` is a short pointer to `../templates/adr.md`; it must not duplicate the full
  template.
- The canonical ADR template contains `## Context`, `## Decision`, `## Consequences`,
  `## Alternatives considered`, and `## Links`.

#### 4.5.2 Initial decisions

Create these four ADRs. Their status is `accepted`; the decision date is the record date, not a new
approval. They record decisions already established by the handbook and repository.

| ADR                                         | Decision record                                                                  | Owner       |
| ------------------------------------------- | -------------------------------------------------------------------------------- | ----------- |
| `ADR-0001-zero-cost-stack.md`               | Zero-cost, no-card stack and provider boundary.                                  | product     |
| `ADR-0002-durable-objects-over-colyseus.md` | Durable Objects for rooms instead of Colyseus/Oracle.                            | engineering |
| `ADR-0003-local-postgres-auth-shim.md`      | Supabase-native production migration plus a local-only plain-Postgres auth shim. | engineering |
| `ADR-0004-debian-slim-workerd.md`           | Debian slim app image because Cloudflare `workerd` is glibc-only.                | engineering |

Each ADR must include:

- metadata with `Status`, `Date`, `Owner`, `Last reviewed`, `Source of truth`, `Related spec`,
  `Related code`, `Deciders`, `Supersedes`, and `Superseded by`;
- context and the constraints that forced the decision;
- the decision and what it explicitly rules out;
- positive and negative consequences;
- alternatives considered and why they were rejected;
- links to the handbook, task/spec, code, and any related ADR.

ADR-0001 must link the zero-cost requirement and reject paid services/card-required trials. ADR-0002
must link the Durable Object room implementation and the handbook multiplayer decision. ADR-0003
must state that `supabase/local/**` is never deployable and never copied into
`supabase/migrations/`. ADR-0004 must state that the app image stays `node:24.23.0-bookworm-slim`
and does not switch back to Alpine without a supported `workerd`.

#### 4.5.3 ADR triggers and lifecycle

Write an ADR when a change affects:

- the approved stack or a provider;
- cost, payment-card, or free-tier assumptions;
- server authority, authentication, authorization, or RLS ownership;
- persistence, data ownership, or migration strategy;
- deployment topology or runtime platform;
- the multiplayer/room model;
- the documentation system itself when it changes tooling or source-of-truth rules;
- any durable decision a future agent could otherwise reverse.

Do not write an ADR for routine bug fixes, copy tweaks, local refactors, or reversible implementation
details.

Statuses:

- `proposed` — drafted, not binding; still under review.
- `accepted` — binding; indexed and linked from relevant docs.
- `rejected` — considered and declined; keep the reasoning.
- `superseded` — replaced by a newer ADR; keep the record and link both directions.
- `deprecated` — no longer relevant; keep the record and explain why.

Accepted ADRs are immutable except for status, typo fixes, and cross-links. A new decision gets a
new ADR and supersedes the old one. The index and affected docs must be updated in the same change.

### 4.6 Templates

#### 4.6.1 Required templates

| File                                | Required content                                                                                                                                    |
| ----------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| `docs/templates/spec.md`            | The 14 standard specification sections, including `## 14. Documentation impact` with exact fields.                                                  |
| `docs/templates/task.md`            | Status, goal, scope/out of scope, constraints, dependencies, spec, `## Documentation impact`, implementation, review, verification, open questions. |
| `docs/templates/game-design-doc.md` | Metadata block, H1, player question, player promise, in-this-build/next/future callouts, body, related sources.                                     |
| `docs/templates/technical-doc.md`   | Metadata block, H1, purpose, source of truth, current behavior, operational rules, failure modes, verification, related sources.                    |
| `docs/templates/adr.md`             | Metadata block, H1, context, decision, consequences, alternatives considered, links.                                                                |

Templates contain placeholders, not real decisions or secrets. The validator checks their required
headings but does not require their placeholder metadata to resolve.

#### 4.6.2 Specification template section 14

`docs/templates/spec.md` must end with:

```markdown
## 14. Documentation impact

- **Documentation required:** yes | no
- **Reason:** <if no, explain; if yes, summarize>
- **Game Codex:** `docs/game/<file>.md` — create/update/remove, or `none — <reason>`
- **Engineering Manual:** `docs/technical/<file>.md` — create/update/remove, or `none — <reason>`
- **ADRs:** `docs/adr/<file>.md` — new/update/supersede, or `none — <reason>`
- **Templates/governance:** `docs/templates/<file>.md`, `AGENTS.md`, `.opencode/agents/<file>.md` — create/update, or `none — <reason>`
- **Root/project docs:** `README.md`, `THIRD_PARTY_NOTICES.md` — create/update, or `none — <reason>`
- **Historical records:** `docs/tasks/<id>.md`, `docs/specs/<file>.md`, `docs/reviews/<file>.md` — create/update, or `none — <reason>`
- **Validation:** `npx pnpm docs:check`; manual checks: <list or none>
```

Every future feature spec must fill this section with exact repository paths. “Update docs as
needed,” “TBD,” or a missing section is not acceptable. If no documentation is required, the spec
must give a concrete reason and the validation evidence.

#### 4.6.3 Task template section

`docs/templates/task.md` must include:

```markdown
## Documentation impact

- Required: yes | no
- Spec section: `docs/specs/<file>.md` §14
- Docs updated/verified: <exact paths or none — reason>
- Evidence: `npx pnpm docs:check` result
- Reviewer result: <pending | approved | changes requested>
```

The Orchestrator copies this into each task record. The Implementer supplies the docs evidence; the
Orchestrator records status; the Reviewer verifies.

### 4.7 Documentation metadata and ownership

#### 4.7.1 Required metadata block

Every portal, track index, game chapter, technical document, and ADR starts with an H1 followed
immediately by one contiguous blockquote block. Each field is one line. Use exactly these labels:

```markdown
> **Status:** living
> **Owner:** docs
> **Last reviewed:** 2026-12-05
> **Source of truth:** `docs/technical/documentation.md`
> **Related spec:** `docs/specs/TASK-004-documentation-system.md`
> **Related code:** `scripts/check-docs.mjs`
```

Rules:

- Values are not empty.
- `Source of truth`, `Related spec`, and `Related code` contain one or more repository-relative
  paths in backticks, separated by commas. No absolute paths, globs, URLs, or placeholders.
- Every listed path must exist. Directories are allowed. `Related spec` paths must be Markdown files
  under `docs/specs/`.
- Do not use a YAML front matter parser; this is a visible, line-oriented Markdown block.
- Templates, the `docs/adr/template.md` pointer, and historical `docs/tasks`, `docs/specs`, and
  `docs/reviews` files are exempt from metadata retrofits.
- ADR files add the ADR fields in 4.7.2.

#### 4.7.2 Status and owner vocabulary

Standard statuses:

| Status       | Meaning                                                               |
| ------------ | --------------------------------------------------------------------- |
| `draft`      | Incomplete or unapproved. Not authoritative.                          |
| `living`     | Maintained, reviewed, and current.                                    |
| `frozen`     | Historical snapshot. No content updates except corrections and links. |
| `deprecated` | Superseded. Keep the file and link to the replacement.                |

ADR statuses: `proposed`, `accepted`, `rejected`, `superseded`, `deprecated`.

Owner slugs:

| Owner            | Accountability                                                        |
| ---------------- | --------------------------------------------------------------------- |
| `product`        | Product scope, vision, roadmap, and zero-cost product decisions.      |
| `game-design`    | Game content, systems explanation, HUD/controls, and copy intent.     |
| `engineering`    | Architecture, networking, persistence, rendering, assets, deployment. |
| `art`            | Art direction, visual quality, and asset look.                        |
| `docs`           | Portal, templates, governance, indexes, and documentation tooling.    |
| `agent-workflow` | Agent prompts, handoffs, and workflow rules.                          |
| `qa`             | Test strategy, verification evidence, and accessibility checks.       |

ADR metadata adds:

```markdown
> **Date:** 2026-12-05
> **Deciders:** Product owner, Engineering owner
> **Supersedes:** none
> **Superseded by:** none
```

`Supersedes` and `Superseded by` are either `none` or an ADR file/ID. If an ADR is superseded, both
records and the index must be updated.

#### 4.7.3 Ownership table

`docs/technical/documentation.md` must contain this ownership table (or an equivalent table with the
same areas and owners). The `Owner` metadata field must match this table.

| Area                                                                                                                                                      | Owner                                       | Required reviewer                            |
| --------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------- | -------------------------------------------- |
| `docs/README.md`, `docs/technical/README.md`, `docs/technical/documentation.md`, `docs/templates/**`, `docs/adr/README.md`, `docs/adr/template.md`        | `docs`                                      | Engineering or product, plus Reviewer        |
| `docs/game/README.md`                                                                                                                                     | `game-design`                               | Product or docs, plus Reviewer               |
| `docs/game/vision.md`, `docs/game/roadmap.md`                                                                                                             | `product`                                   | Game design, plus Reviewer                   |
| `docs/game/world.md`, `characters.md`, `systems.md`, `controls.md`, `hud.md`, `content-voice.md`                                                          | `game-design`                               | Engineering where code-facing, plus Reviewer |
| `docs/game/art-bible.md`                                                                                                                                  | `art`                                       | Game design, plus Reviewer                   |
| `docs/technical/architecture.md`, `development.md`, `networking.md`, `persistence.md`, `rendering-performance.md`, `assets-licensing.md`, `deployment.md` | `engineering`                               | Docs or QA, plus Reviewer                    |
| `docs/technical/testing.md`                                                                                                                               | `qa`                                        | Engineering, plus Reviewer                   |
| `docs/technical/agents-workflow.md`                                                                                                                       | `agent-workflow`                            | Docs, plus Reviewer                          |
| `docs/adr/ADR-*.md`                                                                                                                                       | Decision owner (`product` or `engineering`) | Docs, plus Reviewer                          |
| `AGENTS.md`                                                                                                                                               | `agent-workflow`                            | Docs and Orchestrator                        |
| `.opencode/agents/{orchestrator,specifier,implementer,reviewer}.md`                                                                                       | `agent-workflow`                            | Orchestrator                                 |
| `README.md`                                                                                                                                               | `product`                                   | Docs, plus Reviewer                          |
| `THIRD_PARTY_NOTICES.md`                                                                                                                                  | `art`/`engineering`                         | Reviewer                                     |
| `docs/specs/**`, `docs/tasks/**`, `docs/reviews/**`                                                                                                       | Orchestrator                                | Reviewer                                     |
| `docs/LIFE_SIMULATOR_AI_ARCHITECTURE.md`                                                                                                                  | Product/engineering                         | Explicit user approval required              |
| `docs/art-direction.md`, `docs/reference/**`                                                                                                              | `art`                                       | Explicit user approval required              |
| `scripts/check-docs.mjs`, `package.json` docs scripts, CI docs step                                                                                       | `engineering`/`docs`                        | Reviewer                                     |

An owner is accountable for accuracy and for the review cadence. The Reviewer remains independent
from implementation; for a small docs-only change the same agent may not both implement and approve.

#### 4.7.4 Change-impact matrix

`docs/technical/documentation.md` must contain this matrix. The portal summarizes and links to it;
do not duplicate the full matrix in multiple places.

| Change type                                       | Always update/check                                                                                                                                  | Conditional updates                                                                                                     |
| ------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| UI, HUD, panels, or copy                          | `docs/game/hud.md`; `docs/game/content-voice.md` when copy/naming changes; `docs/game/systems.md` when behavior changes; `docs/technical/testing.md` | `docs/game/controls.md` for input/focus changes; `docs/technical/architecture.md` for boundaries; `README.md` for setup |
| Networking, protocol, or rooms                    | `docs/technical/networking.md`; `docs/technical/architecture.md`; `docs/game/systems.md`                                                             | `docs/game/world.md` for room/instance behavior; `docs/game/roadmap.md` for scope; an ADR for architecture              |
| Database, RLS, or migrations                      | `docs/technical/persistence.md`; `docs/technical/deployment.md` migration runbook; `docs/technical/testing.md`                                       | `docs/technical/architecture.md` for trust boundaries; an ADR for a durable decision                                    |
| Rendering or performance                          | `docs/technical/rendering-performance.md`; `docs/technical/testing.md` performance checks                                                            | `docs/game/art-bible.md` for visual target; `docs/technical/assets-licensing.md` for assets; an ADR                     |
| Assets or licensing                               | `docs/technical/assets-licensing.md`; `THIRD_PARTY_NOTICES.md`; `docs/game/art-bible.md`                                                             | `docs/technical/rendering-performance.md` for budget; an ADR for a provider/license change                              |
| Agents or workflow                                | `docs/technical/agents-workflow.md`; `AGENTS.md`; affected `.opencode/agents/*.md`; `docs/templates/*` for artifact shape                            | `docs/technical/documentation.md` for docs process; task record                                                         |
| Deployment or infrastructure                      | `docs/technical/deployment.md`; `docs/technical/development.md`; `README.md`                                                                         | `docs/technical/networking.md` for origins; `docs/technical/persistence.md` for DB; an ADR                              |
| Game content (world, characters, missions, voice) | Relevant `docs/game/*`; `docs/game/content-voice.md` for copy; `docs/technical/testing.md` for tests                                                 | `docs/technical/architecture.md` for contracts; an ADR for a new system                                                 |
| Documentation system                              | `docs/README.md`; `docs/technical/documentation.md`; `docs/templates/*`; `scripts/check-docs.mjs`; `AGENTS.md`; affected agent prompts               | `package.json` and CI when the gate changes                                                                             |
| Dependency or provider                            | `docs/technical/architecture.md`; `docs/technical/deployment.md`; `THIRD_PARTY_NOTICES.md`; an ADR                                                   | `docs/technical/assets-licensing.md` for assets; `docs/game/roadmap.md` for product                                     |

The spec’s section 14 must use this matrix to name exact paths. The Reviewer checks that the listed
docs were updated or that the “none” justification is correct.

#### 4.7.5 Stale-document review cadence

- `living` docs are reviewed by their owner at least every 90 days and before each roadmap phase
  gate or release.
- `draft` docs must become `living`, `frozen`, or `deprecated` within 14 days of creation.
- `frozen` and `deprecated` docs have no periodic content review; `docs:check` still validates their
  links.
- ADRs are reviewed when the decision is revisited or superseded, not on a calendar.
- The docs owner runs a quarterly audit (first working week of January, April, July, October) for:
  `docs:check` warnings, stale `Last reviewed` dates, external links, deprecated docs, orphaned
  pages, ADR supersession, and ownership changes.
- Updating `Last reviewed` is allowed only after the content is actually verified. Do not bump the
  date mechanically.
- The validator prints a non-blocking warning for `living` docs older than 90 days. Warnings must be
  triaged in the quarterly audit; they do not fail CI.
- Historical `docs/tasks`, `docs/specs`, and `docs/reviews` files are frozen evidence; they are not
  retrofitted with metadata or section 14.

### 4.8 Documentation workflow

#### 4.8.1 Creating a document

1. Choose the track: Game Codex, Engineering Manual, ADR, template, or historical record.
2. For behavior/scope work, write or approve the spec first.
3. Copy the matching template from `docs/templates/`.
4. Fill the metadata block with a real owner, date, source-of-truth paths, related spec, and related
   code.
5. Write the content; link to the source of truth instead of copying it.
6. Add the new document to its track index or ADR index, and to the portal if it is a new entry
   point.
7. Run `npx pnpm docs:check` and `npx pnpm format`.
8. Include the doc in the same change as the code/behavior change.

#### 4.8.2 Specifier requirements

- Every specification contains `## 14. Documentation impact` using the template in 4.6.2.
- Section 14 names exact repository paths and actions. It may not say “update docs as needed.”
- If no documentation change is required, section 14 gives the reason and the evidence (for example,
  an internal refactor with no contract, behavior, UI, security, cost, or player-facing change).
- The Specifier reads `docs/README.md` and `docs/technical/documentation.md` before deciding impact.
- A specification without a complete section 14 is not `READY`; it is `BLOCKED` until the docs
  impact is resolved.
- The Specifier does not write the docs themselves; it specifies what must be written.

#### 4.8.3 Orchestrator requirements

- Copy the spec’s documentation impact into `docs/tasks/TASK-<id>.md` under
  `## Documentation impact`.
- Include the exact docs paths and `npx pnpm docs:check` in the Implementer brief.
- Do not send a spec to the Implementer if section 14 is missing or vague.
- Do not mark a task complete until the listed docs are updated/verified in the same change and the
  Reviewer confirms accuracy.
- The final summary states what documentation changed and what validation ran.

#### 4.8.4 Implementer requirements

- Read section 14 before editing.
- Update every listed document in the same change. Do not defer docs to a follow-up task.
- If the required docs conflict with the code, spec, or security rules, stop and return `BLOCKED`
  with the decision needed.
- Run `npx pnpm docs:check` and report the exact result.
- Do not rewrite `docs/LIFE_SIMULATOR_AI_ARCHITECTURE.md`, `docs/art-direction.md`, or
  `docs/reference/**`.
- Do not rewrite historical task/spec/review content. Formatting-only changes are allowed only for
  the TASK-003 files named in 4.11.
- Report docs changed, docs not required (with reason), and any known docs limitation.

#### 4.8.5 Reviewer requirements

- Check that section 14 exists and is complete.
- Check that every listed doc was changed, or that the “none” justification is correct.
- Check metadata, ownership, source-of-truth paths, indexes, and internal links.
- Check that game docs distinguish current/prototype/future and that technical docs match the code,
  contracts, and security rules.
- Check that no canonical handbook, type definition, API contract, or i18n dictionary was duplicated
  as a second source of truth.
- Check that historical records were preserved and that any formatting-only change is genuinely
  content-preserving.
- Check the `npx pnpm docs:check` result and run it independently where possible.
- Do not edit the docs to fix them; report findings to the Orchestrator.

Documentation findings use the existing severity levels:

- **High:** required doc missing, section 14 missing, docs contradict code/security, or docs check
  failing.
- **Medium:** inaccurate non-critical detail, stale metadata, missing index entry, or orphaned doc.
- **Low:** wording, link text, or minor formatting.

#### 4.8.6 Editorial-only changes

Typo fixes, broken-link repairs, formatting, and other meaning-preserving editorial changes may skip
the Specifier. They still require:

- a task record or an entry in the relevant task record;
- `npx pnpm docs:check` and `npx pnpm format:check`;
- Reviewer verification;
- no change to documented behavior, ownership, security, cost, or player-facing content.

Any change that alters documented behavior, contracts, security, cost, ownership, or game content
requires a spec with section 14.

#### 4.8.7 What not to document

Do not put the following in the repository docs:

- Secrets, tokens, passwords, private keys, JWTs, service-role keys, production database URLs, or
  real environment values. Local-only development credentials may be named as local-only, but never
  as reusable production values.
- Volatile free-tier quotas, prices, or capacity as permanent facts. Link to the provider’s current
  documentation and say “verify before deployment.”
- Duplicate API/type definitions. Link to `packages/game-types`, `packages/validation`, and the
  OpenAPI/Worker code.
- A second copy of the canonical handbook, art direction, or i18n dictionary.
- Unapproved architecture decisions presented as settled. Use an ADR/proposal.
- User data, personal information, browser profiles, machine-specific absolute paths, or test
  credentials.
- Unlicensed assets, copied game content, or links to asset rips.
- Generated build output, `dist`, `node_modules`, or screenshots as documentation pages. Evidence
  belongs in `docs/reviews`.
- Rewritten historical specs/tasks/reviews. Mark a doc deprecated and link the replacement.

### 4.9 Validation and CI

#### 4.9.1 `scripts/check-docs.mjs`

Create a zero-dependency Node script. It must:

- run with Node 24+ and the repository’s existing toolchain;
- use only Node built-ins (`node:fs`, `node:path`, `node:url`, `node:process`);
- never use the network, fetch, HTTP clients, package installs, or shell commands;
- read the repository relative to the script location, not the current working directory;
- handle paths with spaces and both LF/CRLF input;
- make no writes to the repository;
- be deterministic: sorted file order and stable messages;
- exit `0` when there are no errors, `1` when there are errors, and print a concise summary.

#### 4.9.2 Required checks

The validator must check:

1. **Required files exist.** The portal, both track indexes, every required game/technical/ADR file,
   all five templates, the canonical handbook, the art direction, the reference image, and the
   preserved TASK-001/TASK-003/TASK-004 records/reviews referenced by the portal.
2. **Portal links resolve.** The portal contains links to both track indexes, the canonical handbook,
   the art direction, the ADR index, the templates directory, and the task/spec/review directories.
3. **Track indexes cover every doc.** Every `.md` under `docs/game` except `README.md` is linked from
   `docs/game/README.md`; every `.md` under `docs/technical` except `README.md` is linked from
   `docs/technical/README.md`; every `docs/adr/ADR-*.md` is linked from `docs/adr/README.md`.
4. **Metadata exists and is valid.** Every portal/index/game/technical/ADR doc except the
   `docs/adr/template.md` pointer has the required metadata fields in the document body, not only
   inside a fenced example; status and owner values are in the controlled vocabularies;
   `Last reviewed` is a valid date; source-of-truth/related-spec/related-code paths exist;
   `Related spec` points to a Markdown file under `docs/specs/`.
5. **Game docs are useful and indexed.** Every game chapter (excluding the cover) has a numbered
   H1, a `Player question`, at least one current/prototype/next/future callout, and a
   `## Related sources` section with at least one internal link. The cover has a `Player promise`,
   `## Chapters`, `## Status labels`, `## In this build`, `## Future season`, and `## Glossary`;
   `vision.md` also has a `Player promise`.
6. **Technical docs are structured.** Every technical doc has `## Purpose` and `## Related sources`
   with at least one internal link. The architecture doc links the canonical handbook.
7. **Templates exist and contain the required sections.** `spec.md` contains
   `## 14. Documentation impact` and the `Documentation required` field; `task.md` contains
   `## Documentation impact`; the game/technical/ADR templates contain their required markers; the
   `docs/adr/template.md` pointer links the canonical template.
8. **Future specs include section 14.** Every `docs/specs/TASK-<id>-*.md` with a numeric id of 004
   or greater contains `## 14. Documentation impact` and a `Documentation required` field in the
   document body, not only inside a fenced example. TASK-001 and TASK-003 are legacy and exempt.
   The spec template is always checked. Structural checks ignore fenced code blocks so an example
   cannot satisfy a requirement.
9. **Internal Markdown links resolve.** Resolve inline Markdown links and images in all scanned
   Markdown. Skip external schemes (`http:`, `https:`, `mailto:`, `tel:`, `data:`). Check relative
   files and directories. Check same-file and cross-file heading fragments with a documented
   GitHub-style slug approximation. Ignore links inside fenced code blocks (including fences longer
   than three backticks) and inline code.
10. **No forbidden secret patterns.** Scan the documentation Markdown for private-key PEM blocks,
    three-segment JWT-like strings, non-placeholder `SUPABASE_SERVICE_ROLE_KEY` or
    `CLOUDFLARE_API_TOKEN` assignments, and long bearer tokens. Allow documented local-only
    credentials and placeholder markers such as `<...>`, `${...}`, `your-...`, `example`, and
    `changeme`.
11. **Warn, do not fail, for staleness.** Print a warning for `living` docs with `Last reviewed`
    older than 90 days and `draft` docs older than 14 days. Warnings are triaged in the quarterly
    audit; draft warnings must be resolved or the doc status changed within 14 days.
12. **No network.** The script must not follow external links. Print the number of external links
    skipped so a human knows a manual audit is required.

Scan scope:

- all `.md` under `docs/**`, including game, technical, ADR, templates, specs, tasks, reviews, and
  the portal;
- root `README.md`, `AGENTS.md`, and `THIRD_PARTY_NOTICES.md` for internal links and secrets;
- exclude `node_modules`, `dist`, `coverage`, `.turbo`, `.wrangler`, `.agents`, and
  `docs/reference/**` from content scanning;
- skip metadata/link-heavy validation for `docs/templates/**` (their placeholders are intentional),
  but check their required sections and existence;
- check historical docs for links and secret patterns, but do not require metadata or section 14
  retrofits.

#### 4.9.3 Output contract

Expected output format:

```text
docs:check: 2 error(s), 1 warning(s)
docs/game/world.md:12: broken link "../missing.md"
docs/technical/networking.md:8: missing metadata field "Owner"
```

On success:

```text
docs:check: OK (<n> docs, <n> internal links, <n> external links skipped, 0 warnings)
```

Errors must include the file path and line number where possible. Do not print a stack trace for
expected validation failures. Use `process.exitCode = 1` and a final summary.

#### 4.9.4 Package and CI integration

- Add to root `package.json`:
  - `"docs:check": "node scripts/check-docs.mjs"`
  - include `pnpm docs:check` in the existing `check` script, after `format:check` and before
    `lint`/`typecheck`/`test`/`build`.
- Add a `Check documentation` step to the existing `quality` job in
  `.github/workflows/ci.yml` after `Check formatting`. Do not add `continue-on-error`, do not remove
  or weaken existing steps, and keep `permissions: contents: read`.
- The Compose `check` service already runs `pnpm check`; it must therefore run the docs check without
  a new service or dependency.
- Do not create a deployment workflow.

#### 4.9.5 Prettier coverage and ignore policy

- All new docs are formatted with the repository Prettier configuration.
- Do not add `docs/game`, `docs/technical`, `docs/adr`, or `docs/templates` to `.prettierignore`.
- Keep the existing ignores: `.agents`, `docs/reference`, and
  `docs/LIFE_SIMULATOR_AI_ARCHITECTURE.md`.
- Run `npx pnpm format` and `npx pnpm format:check`. The three current failures named in 2.2 must be
  fixed. Formatting-only changes to `docs/tasks/TASK-003.md` and
  `docs/specs/TASK-003-visual-upgrade.md` must not change wording or meaning.
- Do not add a Markdown linter dependency. `docs:check` covers structure and links; Prettier covers
  style.

#### 4.9.6 External links

- CI never checks external links; no network dependency is allowed.
- New docs use `https` for external sources where available; local examples may use
  `http://localhost`.
- External links are manually audited during the quarterly docs review or when the document is
  updated. Record the date and result in the review/task notes.
- Replace dead external links with the current official URL or remove them. Do not add a
  link-checking dependency or a scheduled workflow for this task.
- Do not include external images, badges, or fonts that require network access for the docs to be
  readable.

### 4.10 Agent and AGENTS.md changes

The Implementer must update the four role prompts and `AGENTS.md` in the same change as the docs
system. The exact required content follows; formatting may follow the existing prompt style.

#### 4.10.1 `.opencode/agents/specifier.md`

- Extend the deliverable section list from 13 to 14 sections:
  `14. Documentation impact`.
- Add after the section list:

  > Every specification must include section 14. Section 14 states whether documentation is
  > required, names exact repository paths for the Game Codex, Engineering Manual, ADRs,
  > templates/governance, root/project docs, and historical records, and lists validation. If no
  > documentation change is required, give the reason and evidence. A spec without a complete
  > section 14 is `BLOCKED`, not `READY`.

- Add to the rules:
  - Read `docs/README.md` and `docs/technical/documentation.md` before deciding documentation
    impact.
  - Use `docs/templates/spec.md`.
  - Specify exact paths, never “update docs as needed.”
  - Do not write documentation outside `docs/specs/**`; specify what must be written.
- Add the docs-impact summary to the return-to-Orchestrator report.

#### 4.10.2 `.opencode/agents/orchestrator.md`

- In the operating loop:
  - after creating/updating the task record, copy the spec’s `Documentation impact` into
    `docs/tasks/TASK-<id>.md`;
  - include the exact docs paths and `npx pnpm docs:check` in the Implementer brief;
  - do not send a spec to the Implementer if section 14 is missing or vague;
  - do not mark the task complete until the listed docs are updated/verified and the Reviewer
    confirms docs accuracy.
- Add `## Documentation impact` to the task-record template with the fields in 4.6.3.
- Add to the constraints:

  > Documentation impact is part of the definition of done. A task with a missing section 14 or
  > unupdated listed docs is not complete.

- In the final summary, state what documentation changed and what docs validation ran.

#### 4.10.3 `.opencode/agents/implementer.md`

- Add to the implementation rules:
  - Read section 14 and update every listed doc in the same change; do not defer docs to a follow-up
    task.
  - Run `npx pnpm docs:check` and report the exact result.
  - Do not rewrite the canonical handbook, art direction, or historical records; formatting-only
    changes are allowed only when the spec requires them.
  - If required docs conflict with code, spec, or security rules, stop and return `BLOCKED`.
- Add `npx pnpm docs:check` and `npx pnpm check` to the verification commands.
- Add to the return report: documentation paths changed, docs not required (with reason), and the
  docs:check result.

#### 4.10.4 `.opencode/agents/reviewer.md`

- Add to the review checklist:
  - section 14 is present and complete;
  - every listed doc is updated in the same change or the “none” justification is correct;
  - metadata, owners, source-of-truth paths, indexes, and internal links are accurate;
  - game docs distinguish current/prototype/future; technical docs match code/contracts;
  - no canonical handbook, API/type, or i18n source was duplicated;
  - historical records are preserved;
  - `npx pnpm docs:check` passes and the evidence is present.
- Add a “Documentation impact assessment” to the required report.
- Use the severity mapping in 4.8.5.
- Do not edit docs to fix findings.

#### 4.10.5 `AGENTS.md`

Keep `AGENTS.md` compact. Add or change:

- The top pointer to `docs/README.md` as the documentation portal.
- A `## Documentation` section with:
  - `docs/game/**` = Game Codex; `docs/technical/**` = Engineering Manual; `docs/adr/**` =
    decisions; `docs/templates/**` = templates.
  - `docs/LIFE_SIMULATOR_AI_ARCHITECTURE.md` remains canonical; link, never rewrite.
  - `docs/art-direction.md` remains canonical; the art bible applies it.
  - Every spec includes `## 14. Documentation impact`; update the listed docs in the same change;
    run `npx pnpm docs:check`.
  - No duplicate handbook, API/type, or i18n source. Link instead.
  - Full detail: `docs/technical/documentation.md`.
- Commands:
  - `npx pnpm docs:check`
  - `npx pnpm check`
- Module map: update the `docs` row to name the portal, Game Codex, Engineering Manual, ADRs,
  templates, and historical records.
- Definition of done: add “the spec’s Documentation impact is satisfied, the listed docs are updated
  in the same change, and `npx pnpm docs:check` passed.”
- The “do not edit” line: add `docs/art-direction.md` alongside the handbook and reference image.
- Do not paste the full ownership table or change-impact matrix into `AGENTS.md`; link to governance.

### 4.11 Migration plan

The migration must preserve history and land as one coherent documentation change. Do not push or
merge a phase that leaves the quality gate red.

#### Phase 1 — Structure, portal, templates, governance, validator, CI

- Create the directory structure in 4.1.
- Write `docs/README.md`, both track indexes, `docs/technical/documentation.md`, the five templates,
  the ADR index/pointer, and the four ADRs.
- Write `scripts/check-docs.mjs` with the checks in 4.9.
- Add `docs:check` to `package.json` and the `check` script; add the CI step.
- Do not delete, move, or rename any existing doc.

#### Phase 2 — Game Codex content

- Write all ten game files from the approved Product state, TASK-001, TASK-003 Phase 3.1 evidence,
  and the current code.
- Mark TASK-003 3.2–3.5 and later roadmap work as next/future, not shipped.
- Use the metadata, chapter numbering, player questions, callouts, tables, glossary, and related
  sources defined in 4.3.
- Add every chapter to the cover/index.

#### Phase 3 — Engineering Manual content

- Write all eleven technical files from the actual code, config, migrations, scripts, CI, and specs.
- Link the canonical handbook instead of copying it.
- Include current limitations, verification commands, and free-tier cautions.
- Add every document to the technical index.
- Run `node scripts/verify-assets.mjs` before writing the asset doc, and use its output.

#### Phase 4 — Process integration, formatting, and full gate

- Update `AGENTS.md` and `.opencode/agents/{specifier,orchestrator,implementer,reviewer}.md`.
- Update root `README.md` with the documentation entry points.
- Run `npx pnpm format` to normalize the three existing format failures and format all new docs.
- Run `npx pnpm docs:check`, then `npx pnpm check`.
- Have the Orchestrator update `docs/tasks/TASK-004.md` with the spec path, status, documentation
  impact, and evidence.
- Send the result to the Reviewer. The Reviewer verifies docs accuracy, link/metadata checks,
  historical preservation, and process consistency.

Preservation rules:

- `docs/LIFE_SIMULATOR_AI_ARCHITECTURE.md`: byte-identical. Verify with `git diff --exit-code` if
  Git is available, otherwise record the SHA-256 before and after.
- `docs/art-direction.md` and `docs/reference/**`: unchanged.
- `docs/specs/TASK-001-completion.md`, `docs/tasks/TASK-001.md`, `docs/reviews/**`: unchanged.
- `docs/tasks/TASK-003.md` and `docs/specs/TASK-003-visual-upgrade.md`: formatting-only changes to
  satisfy Prettier; preserve current content, including in-progress TASK-003 edits, and make no
  wording, status, or technical changes.
- `docs/specs`, `docs/tasks`, `docs/reviews` keep their existing files and paths.

## 5. Non-functional requirements

- **Zero cost and no new dependencies.** No runtime dependency, dev dependency, paid tool, docs
  framework, site generator, search service, or hosted docs service. `pnpm-lock.yaml` must not
  change. `scripts/check-docs.mjs` uses Node built-ins only.
- **No network.** The validator and CI docs step must not fetch external links or call provider
  APIs. CI must be deterministic without network beyond dependency installation.
- **Performance.** `npx pnpm docs:check` must complete in under 5 seconds on the current repository
  on a normal development machine. Avoid repeated full-file reads and pathological regexes.
- **Reliability.** The validator fails closed on missing required files, metadata, links, templates,
  or spec section 14. Expected errors are reported with file/line; unexpected errors do not silently
  pass.
- **Determinism.** Sorted output and stable messages; no timestamps in the success output.
- **Cross-platform.** Use `node:path`/`node:url`; no shell-specific commands; handle spaces; work
  from any current directory.
- **Accuracy.** Game and technical docs match the code/spec state at the implementation date. Do not
  present fixtures, future phases, or hypotheses as shipped behavior.
- **Accessibility.** Docs use hierarchical headings, descriptive link text, table header rows, code
  fence language tags, and alt text for internal images. No color-only status. Raw HTML is avoided.
- **i18n.** Internal docs are English. Player-facing copy remains in
  `packages/game-config/src/i18n.ts`; Spanish is the default locale and English stays complete. The
  codex may quote player copy but is not a translation source.
- **Security.** No secrets, tokens, production URLs, personal data, or privileged keys in docs. The
  validator scans for high-signal patterns; the Reviewer checks the rest.
- **Maintainability.** Every doc has an owner and source of truth. Prefer links over duplication.
  New docs must be indexed; dead docs are deprecated, not silently deleted.
- **Reviewability.** Docs changes are reviewed like code. A reviewer can verify the claims from the
  linked files and commands.

## 6. Out of scope

Required exclusions:

- Any change to application code, runtime behavior, stack, architecture, security model, economy,
  networking, database schema, migrations, containers, or deployment.
- Rewriting `docs/LIFE_SIMULATOR_AI_ARCHITECTURE.md`, `docs/art-direction.md`, or
  `docs/reference/**`.
- Moving existing task/spec/review/reference files or changing their meaning.
- A hosted documentation site, static site generator, docs framework, custom theme, search,
  analytics, comments, or deployment pipeline for docs.
- Adding a Markdown linter, link-checking dependency, external link checker, or scheduled docs
  workflow.
- A complete game design bible beyond the approved scope; the codex documents the approved current
  and planned state, not new product decisions.
- New ADRs beyond the four initial decisions, unless the Implementer needs one to record a decision
  made during this task. Additional ADRs are optional and must not block acceptance.
- Translating internal project docs. In-game copy remains localized through the existing i18n
  dictionary.
- Expanding the root `README.md` into a full TASK-001-style setup guide. The portal and Engineering
  Manual carry the detailed entry points.

Optional improvements explicitly not required for acceptance:

- A future hosted docs site or search index.
- Automated external-link checking or a scheduled audit workflow.
- Per-document word counts, coverage metrics, or generated API references.
- Named individual maintainers instead of role-based owners.
- Additional ADRs for later decisions.
- Screenshot galleries for the codex.

Do not implement an optional improvement unless the user approves it separately.

## 7. Affected modules and files

### New files

| Count | Path                                                                                                                                                                                                                           | Purpose                                              |
| ----- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------- |
| 1     | `docs/README.md`                                                                                                                                                                                                               | Documentation portal and source-of-truth precedence. |
| 10    | `docs/game/README.md`, `vision.md`, `world.md`, `characters.md`, `systems.md`, `controls.md`, `hud.md`, `art-bible.md`, `content-voice.md`, `roadmap.md`                                                                       | Game Codex.                                          |
| 11    | `docs/technical/README.md`, `architecture.md`, `development.md`, `networking.md`, `persistence.md`, `rendering-performance.md`, `assets-licensing.md`, `testing.md`, `deployment.md`, `agents-workflow.md`, `documentation.md` | Engineering Manual.                                  |
| 6     | `docs/adr/README.md`, `template.md`, `ADR-0001-zero-cost-stack.md`, `ADR-0002-durable-objects-over-colyseus.md`, `ADR-0003-local-postgres-auth-shim.md`, `ADR-0004-debian-slim-workerd.md`                                     | ADR index, pointer, and four initial records.        |
| 5     | `docs/templates/spec.md`, `task.md`, `game-design-doc.md`, `technical-doc.md`, `adr.md`                                                                                                                                        | Documentation templates.                             |
| 1     | `scripts/check-docs.mjs`                                                                                                                                                                                                       | Zero-dependency documentation validator.             |
| 1     | `docs/specs/TASK-004-documentation-system.md`                                                                                                                                                                                  | This specification.                                  |

**New documentation files:** 33 (1 portal + 10 game + 11 technical + 6 ADR + 5 templates).
**New tooling/spec files:** 2 (`scripts/check-docs.mjs`, this spec).

### Modified files

| Path                                    | Change                                                                                                            |
| --------------------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| `README.md`                             | Add the documentation entry points and minimal grammatical correction.                                            |
| `AGENTS.md`                             | Add the docs map, commands, docs-impact rule, and definition-of-done bullet; keep compact and link to governance. |
| `.opencode/agents/specifier.md`         | Add mandatory section 14 and the docs-impact instructions.                                                        |
| `.opencode/agents/orchestrator.md`      | Add task-record docs impact and completion gating.                                                                |
| `.opencode/agents/implementer.md`       | Add same-change docs updates and docs-check evidence.                                                             |
| `.opencode/agents/reviewer.md`          | Add documentation verification and reporting.                                                                     |
| `package.json`                          | Add `docs:check`; include it in `check`.                                                                          |
| `.github/workflows/ci.yml`              | Add the documentation check step.                                                                                 |
| `compose.yaml`                          | Authorized exception: add read-only metadata/docs mounts to the test-only `check` service (no runtime service).   |
| `docs/tasks/TASK-004.md`                | Orchestrator updates status, spec path, documentation impact, evidence, and review.                               |
| `docs/tasks/TASK-003.md`                | Formatting-only normalization; preserve existing TASK-003 content.                                                |
| `docs/specs/TASK-003-visual-upgrade.md` | Formatting-only normalization; preserve existing TASK-003 content.                                                |

### Explicitly untouched

| Path / area                                                               | Reason                                                    |
| ------------------------------------------------------------------------- | --------------------------------------------------------- |
| `apps/**`                                                                 | No application behavior or runtime changes.               |
| `packages/**`                                                             | No shared contract, validation, palette, or i18n changes. |
| `supabase/**`                                                             | No schema, migration, shim, or RLS changes.               |
| `Containerfile`, `supabase/Containerfile`, `turbo.json`, `pnpm-lock.yaml` | No container, build, or dependency changes.               |
| `docs/LIFE_SIMULATOR_AI_ARCHITECTURE.md`                                  | Canonical handbook; do not rewrite.                       |
| `docs/art-direction.md`                                                   | Canonical visual direction; do not edit.                  |
| `docs/reference/**`                                                       | Reference image; do not edit.                             |
| `docs/specs/TASK-001-completion.md`                                       | Historical evidence; do not edit.                         |
| `docs/tasks/TASK-001.md`                                                  | Historical evidence; do not edit.                         |
| `docs/reviews/**`                                                         | Historical evidence; do not edit.                         |
| `THIRD_PARTY_NOTICES.md`                                                  | No asset changes; the asset doc links to it.              |

## 8. Data and API contracts

This task does not change any runtime API, WebSocket protocol, database schema, or application
contract. The contracts below are documentation-system contracts.

### 8.1 Document metadata

```text
status:        draft | living | frozen | deprecated
owner:         product | game-design | engineering | art | docs | agent-workflow | qa
last_reviewed: YYYY-MM-DD
source_of_truth: one or more repository-relative paths
related_spec:  one or more docs/specs/*.md paths
related_code:  one or more repository-relative paths
```

The visible Markdown field labels are exactly `Status`, `Owner`, `Last reviewed`, `Source of truth`,
`Related spec`, and `Related code`.

ADR metadata adds:

```text
date:          YYYY-MM-DD
deciders:      free text naming the accountable roles
supersedes:    none | ADR file/ID
superseded_by: none | ADR file/ID
```

### 8.2 Documentation impact contract

Every future spec’s section 14 uses these fields:

```text
Documentation required: yes | no
Reason:                 why documentation is or is not required
Game Codex:             exact paths and actions, or none with a reason
Engineering Manual:     exact paths and actions, or none with a reason
ADRs:                   exact paths and actions, or none with a reason
Templates/governance:   exact paths and actions, or none with a reason
Root/project docs:      exact paths and actions, or none with a reason
Historical records:     exact paths and actions, or none with a reason
Validation:             commands and manual checks
```

`yes` requires at least one exact path in each applicable track or a justified `none`. `no` requires
a concrete reason and the docs-check evidence.

### 8.3 Task-record contract

The Orchestrator task record contains:

```text
## Documentation impact
- Required: yes | no
- Spec section: docs/specs/<file>.md §14
- Docs updated/verified: exact paths or none with a reason
- Evidence: npx pnpm docs:check result
- Reviewer result: pending | approved | changes requested
```

### 8.4 Validator CLI

```text
node scripts/check-docs.mjs
```

- No arguments are required.
- Optional `--help` may be supported but is not required.
- Exit `0`: no errors. Exit `1`: validation errors.
- Output includes error/warning counts, file:line references where possible, and a final summary.
- It must not read from the network or write files.
- It must not depend on the current working directory.

### 8.5 Index and portal contract

- `docs/README.md` is the only documentation portal.
- `docs/game/README.md` is the only Game Codex cover/index.
- `docs/technical/README.md` is the only Engineering Manual index.
- `docs/adr/README.md` is the only ADR index.
- Every non-index document is linked from exactly one track index (or the ADR index).
- The portal links both track indexes and the historical directories.
- The source-of-truth precedence table lives only in the portal; governance links to it.

### 8.6 Runtime contracts unchanged

- `PROTOCOL_VERSION` remains `1`.
- `ClientMessage`/`ServerMessage` shapes in `packages/game-types/src/index.ts` are unchanged.
- Validation schemas in `packages/validation/src/index.ts` are unchanged.
- HTTP endpoints, room ID grammar, RLS policies, migration version, ports, and environment variables
  are unchanged.
- The docs describe these contracts; they do not modify them.

## 9. Security considerations

- Documentation is public repository content. It must not contain secrets, credentials, tokens,
  private keys, JWTs, service-role keys, production database URLs, or personal data.
- Local-only development credentials may be documented only with an explicit local-only warning.
  They must never be presented as reusable hosted credentials.
- The validator must scan for high-signal secret patterns and fail with file/line references.
  Placeholder markers are allowed; real-looking values are not.
- The validator must not fetch external links. This avoids SSRF, network flakiness, and a CI
  dependency on third-party availability. External links are reviewed manually.
- Do not link to unlicensed assets, asset rips, leaked content, or copied game material. The asset
  doc must point to `THIRD_PARTY_NOTICES.md` and the CC0/CC-BY policy.
- ADRs may describe security boundaries but must not reveal credentials or operational secrets.
- The local Postgres shim must remain clearly labeled local-only in the persistence doc and ADR-0003.
  The docs must not imply that it provides Supabase Auth, JWT validation, or production security.
- The docs must not instruct readers to disable RLS, expose the service-role key to the browser, or
  trust client-supplied positions/economy/ownership.
- CI permissions remain `contents: read`; the docs check needs no secrets and no write permission.
- Markdown is rendered by GitHub. Do not add raw HTML, scripts, iframes, or external images that
  could introduce a content-injection or tracking surface.

## 10. Free-tier and deployment impact

| Area                     | TASK-004 use                                   | Free-tier / deployment impact                    | Guardrail                                                               |
| ------------------------ | ---------------------------------------------- | ------------------------------------------------ | ----------------------------------------------------------------------- |
| Runtime services         | None                                           | None                                             | No app code or deployment change.                                       |
| Cloudflare Workers/DO    | None                                           | None                                             | No wrangler/deployment changes.                                         |
| Supabase                 | None                                           | None                                             | No schema or Auth change.                                               |
| GitHub repository        | Adds Markdown docs and one small Node script   | Small repo-size increase; no binary assets added | Do not add screenshots or generated output outside `docs/reviews`.      |
| GitHub Actions           | Adds one docs step to the existing quality job | A few seconds per run; no new job or paid runner | No `continue-on-error`; no deployment workflow.                         |
| Dependencies             | None                                           | `pnpm-lock.yaml` unchanged                       | Node built-ins only.                                                    |
| Docs hosting / framework | None                                           | GitHub Markdown rendering only                   | No VitePress, Docusaurus, MkDocs, mdBook, search, or paid docs service. |
| Payment card             | None                                           | No paid service or trial                         | Zero-cost rule remains.                                                 |

The docs system must not introduce a hidden billing path. The validator runs locally and in existing
CI. Free-tier quotas remain quotas, not guarantees; the deployment doc must say so and link to
current provider documentation rather than hardcoding limits.

## 11. Acceptance criteria (testable)

### A. Structure and preservation

- [ ] **AC-01 — Portal exists.** `docs/README.md` exists, has valid metadata, and links
      `docs/game/README.md` and `docs/technical/README.md`.
- [ ] **AC-02 — Game track complete.** All ten required files under `docs/game/` exist and are
      linked from `docs/game/README.md`.
- [ ] **AC-03 — Technical track complete.** All eleven required files under `docs/technical/` exist
      and are linked from `docs/technical/README.md`.
- [ ] **AC-04 — ADR track complete.** `docs/adr/README.md`, `docs/adr/template.md`, and the four
      `ADR-*.md` files exist; the index links all four and the template pointer.
- [ ] **AC-05 — Templates complete.** The five files in `docs/templates/` exist and contain their
      required sections.
- [ ] **AC-06 — Canonical sources preserved.** `docs/LIFE_SIMULATOR_AI_ARCHITECTURE.md` is
      byte-identical, and `docs/art-direction.md` plus `docs/reference/**` are unchanged.
- [ ] **AC-07 — Art direction stays put.** `docs/art-direction.md` remains at its current path, and
      the portal, art bible, and historical links resolve to it. No redirect file replaces it.
- [ ] **AC-08 — History preserved.** TASK-001 task/spec/review files are unchanged. TASK-004’s
      changes to the TASK-003 task and spec are formatting-only, and pre-existing TASK-003 content
      is preserved. No historical file is deleted, renamed, or semantically edited.
- [ ] **AC-09 — No docs framework.** No static site generator, docs framework, custom theme, search
      service, hosted docs deployment, or new dependency is added.
- [ ] **AC-10 — Root README.** `README.md` links `docs/README.md`, `docs/game/README.md`,
      `docs/technical/README.md`, and the canonical handbook, and passes Prettier.

### B. Portal and source precedence

- [ ] **AC-11 — Two tracks separated.** The portal clearly explains the Game Codex versus the
      Engineering Manual, their audiences, and their authority.
- [ ] **AC-12 — Source precedence.** The portal contains the source-of-truth precedence table from
      4.2.2 with code, handbook, specs/tasks, AGENTS, art direction, licenses, ADRs, game docs,
      technical docs, and historical evidence represented.
- [ ] **AC-13 — Track indexes complete.** Every non-index game/technical document is linked from its
      track index, and every ADR is linked from the ADR index.
- [ ] **AC-14 — Portal links resolve.** The portal links both tracks, the ADR index, the templates
      directory, the task/spec/review directories, the handbook, the art direction, and the reference
      image.
- [ ] **AC-15 — Status legend.** The portal defines `draft`, `living`, `frozen`, and `deprecated`,
      and the game cover defines `IN THIS BUILD`, `PROTOTYPE ONLY`, `NEXT SEASON`, `FUTURE SEASON`, and
      `DECISION`.

### C. Game Codex

- [ ] **AC-16 — Cover.** `docs/game/README.md` has the build ribbon, player promise, how-to-read
      section, chapter table, status labels, in-this-build/future summaries, glossary, and related
      sources.
- [ ] **AC-17 — Chapter numbering.** Game chapter H1s use `# 01 — ...` through `# 09 — ...` exactly,
      with no duplicates.
- [ ] **AC-18 — Chapter metadata.** Every game chapter has valid `Status`, `Owner`, `Last reviewed`,
      `Source of truth`, `Related spec`, and `Related code` fields.
- [ ] **AC-19 — Player questions.** Every game chapter contains a `> **Player question:**` line that
      matches its required question in 4.3.2 and is answered in the body.
- [ ] **AC-20 — Status callouts.** Every game chapter contains at least one
      `In this build`, `Prototype note`, `Next season`, or `Future season` callout.
- [ ] **AC-21 — Related sources.** Every game chapter has `## Related sources` with at least one
      repository-relative link to its code/config/spec.
- [ ] **AC-22 — Current/prototype/future accuracy.** World bounds/colliders, avatar options, NPC
      cast, movement/chat limits, guest mode, HUD fixtures, and TASK-003 Phase 3.1 vs 3.2–3.5 are stated
      accurately.
- [ ] **AC-23 — Codex usefulness.** Each chapter answers its player question with concrete facts,
      at least one table or list, and a source link; no chapter is a stub or decorative filler.
- [ ] **AC-24 — Game voice.** The codex follows the voice/presentation rules in 4.3.1 and does not
      invent lore, dates, features, or a second i18n dictionary.

### D. Engineering Manual

- [ ] **AC-25 — Technical structure.** Every technical document has valid metadata, `## Purpose`,
      and `## Related sources` with at least one internal link.
- [ ] **AC-26 — Architecture links the handbook.** `docs/technical/architecture.md` links the
      canonical handbook and does not copy its full content.
- [ ] **AC-27 — Networking accuracy.** `docs/technical/networking.md` matches protocol v1, the
      message types, validation, room grammar, limits, close/error codes, and the current
      `plaza:001` client behavior.
- [ ] **AC-28 — Persistence accuracy.** `docs/technical/persistence.md` matches the migration, RLS
      policies/grants, local-only shim boundary, reset/idempotency behavior, and the current runtime gap.
- [ ] **AC-29 — Rendering/assets accuracy.** The rendering and asset docs match the current scene,
      TASK-003 Phase 3.1 loaders/probe, six CC0 assets, `THIRD_PARTY_NOTICES.md`, and
      `scripts/verify-assets.mjs`; they do not claim post-processing, full PBR, or graphics settings are
      shipped.
- [ ] **AC-30 — Development/testing/deployment accuracy.** The docs include the actual host and
      Podman commands, ports, env boundaries, test suites, docs commands, deployment status, and
      free-tier caution. Quotas are not stated as permanent facts.
- [ ] **AC-31 — No duplicated contracts.** Technical docs summarize and link; they do not paste full
      type definitions, migration SQL, or the canonical handbook.

### E. ADRs, templates, metadata, ownership

- [ ] **AC-32 — ADR index.** `docs/adr/README.md` has the required headings, status legend, index
      table, creation/supersession instructions, and links all four ADRs.
- [ ] **AC-33 — ADR content.** Each ADR has status/date/owner/deciders/supersession metadata, context,
      decision, consequences, alternatives, and links to sources.
- [ ] **AC-34 — ADR lifecycle.** The governance doc defines ADR triggers, statuses, immutability, and
      supersession.
- [ ] **AC-35 — Spec template.** `docs/templates/spec.md` contains all 14 sections and the exact
      Documentation impact fields.
- [ ] **AC-36 — Task template.** `docs/templates/task.md` contains `## Documentation impact` and the
      evidence fields.
- [ ] **AC-37 — Game/technical/ADR templates.** The game, technical, and ADR templates contain their
      required metadata and section markers.
- [ ] **AC-38 — Metadata validity.** Every portal/index/game/technical/ADR doc has valid metadata;
      every source/spec/code path resolves.
- [ ] **AC-39 — Ownership.** The governance doc contains the ownership table and every doc’s `Owner`
      matches its area.
- [ ] **AC-40 — Change-impact matrix.** The governance doc covers UI, networking, DB/RLS, rendering,
      assets, agents, deployment, game content, docs system, and dependency/provider changes with exact
      paths.
- [ ] **AC-41 — Review cadence.** The governance doc defines 90-day living reviews, 14-day draft
      resolution, ADR review on supersession, quarterly audits, and the validator’s stale warning.

### F. Workflow and agents

- [ ] **AC-42 — Specifier prompt.** `.opencode/agents/specifier.md` requires item 14, the exact
      14-section format, exact docs paths, and BLOCKED status when section 14 is missing.
- [ ] **AC-43 — Orchestrator prompt.** `.opencode/agents/orchestrator.md` carries docs impact into the
      task record, briefs the Implementer with docs paths and `docs:check`, and gates completion on docs.
- [ ] **AC-44 — Implementer prompt.** `.opencode/agents/implementer.md` requires same-change docs
      updates, `npx pnpm docs:check`, and docs evidence.
- [ ] **AC-45 — Reviewer prompt.** `.opencode/agents/reviewer.md` verifies section 14, docs accuracy,
      metadata/links, historical preservation, and the docs-check result.
- [ ] **AC-46 — AGENTS.md.** `AGENTS.md` has the compact docs map, `docs:check`/`check` commands, the
      docs-impact rule, the art-direction do-not-edit rule, and the definition-of-done bullet.
- [ ] **AC-47 — Governance link.** AGENTS and the portal link `docs/technical/documentation.md`; the
      detailed tables live there, not in AGENTS.

### G. Validator and CI

- [ ] **AC-48 — Validator exists.** `scripts/check-docs.mjs` exists, uses only Node built-ins, makes
      no network calls, and writes no files.
- [ ] **AC-49 — Validator coverage.** It checks required files, portal/index links, metadata,
      internal links/anchors, game/technical indexing, templates, new-spec section 14, and forbidden
      secret patterns.
- [ ] **AC-50 — Broken-link detection.** A temporary broken internal link causes
      `npx pnpm docs:check` to exit 1 with a file/line error; removing it returns exit 0.
- [ ] **AC-51 — Missing section 14 detection.** A temporary `docs/specs/TASK-999-*.md` without
      section 14 causes `npx pnpm docs:check` to fail; removing it returns exit 0. Legacy TASK-001/003
      remain exempt.
- [ ] **AC-52 — Package scripts.** `package.json` exposes `docs:check` and includes it in `check`
      without removing or weakening format/lint/typecheck/test/build.
- [ ] **AC-53 — CI integration.** `.github/workflows/ci.yml` runs `pnpm docs:check` in the existing
      quality job with no `continue-on-error`, no new permissions, and no deployment workflow.
- [ ] **AC-54 — Clean docs check.** `npx pnpm docs:check` exits 0 on the final tree and prints a
      deterministic summary.
- [ ] **AC-55 — Clean full gate.** `npx pnpm check` exits 0, including `format:check`, `docs:check`,
      lint, typecheck, tests, and build.
- [ ] **AC-56 — Formatting and ignores.** All docs are Prettier-formatted; `.prettierignore` still
      excludes `.agents`, `docs/reference`, and the canonical handbook, and does not exclude the new
      tracks/templates.
- [ ] **AC-57 — No dependency changes.** `pnpm-lock.yaml` is unchanged and no new package is added.
- [ ] **AC-58 — Container gate.** Where the Compose stack is available,
      `podman compose --profile test run --rm check` runs the docs check through `pnpm check` and exits
      0; if the stack is unavailable, the exact blocker is recorded.

### H. Migration and final review

- [ ] **AC-59 — Migration phases.** All four phases in 4.11 are completed, with the preservation rules
      verified and the final tree green.
- [ ] **AC-60 — Task record.** The Orchestrator updates `docs/tasks/TASK-004.md` with the spec path,
      status, documentation impact, evidence, and review outcome.
- [ ] **AC-61 — This spec’s section 14.** Section 14 below is complete and passes the validator’s
      new-spec check.
- [ ] **AC-62 — Reviewer approval.** The independent Reviewer confirms docs accuracy, link/metadata
      validity, historical preservation, and process consistency, and returns `APPROVED`.

## 12. Test scenarios

### TS-01 — Clean documentation check

1. Run `npx pnpm docs:check`.
2. Expected: exit 0; required files, indexes, metadata, links, templates, and spec section 14 pass;
   a deterministic summary is printed.

### TS-02 — Broken internal link is caught

1. Create a temporary game doc (for example `docs/game/_fixture-broken-link.md`) with valid metadata,
   a numbered H1, a player question, an in-this-build callout, and a relative link to a missing page.
2. Add it to `docs/game/README.md` temporarily so it is indexed.
3. Run `npx pnpm docs:check`.
4. Expected: exit 1; the error names the fixture file and the broken target.
5. Remove the fixture and its index link; rerun and expect exit 0.

### TS-03 — Missing metadata is caught

1. Create a temporary game doc without the metadata block and index it.
2. Run `npx pnpm docs:check`.
3. Expected: exit 1 with a missing-field error naming the file.
4. Remove the fixture; rerun and expect exit 0.

### TS-04 — Unindexed game/technical doc is caught

1. Create a temporary valid `.md` under `docs/game` or `docs/technical` without adding it to the
   track index.
2. Run `npx pnpm docs:check`.
3. Expected: exit 1 with an “unindexed document” error.
4. Remove the fixture; rerun and expect exit 0.

### TS-05 — Future spec without Documentation impact is rejected

1. Create `docs/specs/TASK-999-fixture.md` with a title and the standard section headings through 13,
   but no section 14.
2. Run `npx pnpm docs:check`.
3. Expected: exit 1 with a “missing section 14” error.
4. Add a complete section 14 and rerun; expect exit 0.
5. Remove the fixture.

### TS-06 — Legacy specs remain exempt

1. Run `npx pnpm docs:check`.
2. Expected: no error for `docs/specs/TASK-001-completion.md` or
   `docs/specs/TASK-003-visual-upgrade.md` lacking section 14.

### TS-07 — Missing template section is caught

1. Temporarily remove `## Documentation impact` from `docs/templates/spec.md`.
2. Run `npx pnpm docs:check`.
3. Expected: exit 1 naming the template and missing section.
4. Restore the section; rerun and expect exit 0.

### TS-08 — Forbidden secret pattern is caught

1. Add a temporary documentation line containing a private-key PEM header, a JWT-shaped three-segment
   token, or a non-placeholder service-role assignment.
2. Run `npx pnpm docs:check`.
3. Expected: exit 1 with a file/line secret error.
4. Remove the line; rerun and expect exit 0. Do not commit the fixture.

### TS-09 — External links do not require network

1. Disable network access or run in an offline shell.
2. Run `npx pnpm docs:check`.
3. Expected: exit 0 with the external-link count reported as skipped; no fetch attempt and no
   external-link failure.

### TS-10 — Clean full gate

1. Run `npx pnpm format`.
2. Run `npx pnpm check`.
3. Expected: exit 0; `format:check`, `docs:check`, lint, typecheck, tests, and build all pass.
4. Record the exact command and output.

### TS-11 — CI and container integration

1. Inspect `.github/workflows/ci.yml` and confirm the `Check documentation` step is in the `quality`
   job and has no `continue-on-error`.
2. If the Compose stack is available, run
   `podman compose --profile test run --rm check` and confirm the output includes the docs check and
   exits 0.
3. If the stack is unavailable, record the exact blocker and rely on the host gate.

### TS-12 — Historical preservation and formatting-only diff

1. Compare `docs/LIFE_SIMULATOR_AI_ARCHITECTURE.md`, `docs/art-direction.md`, and
   `docs/reference/plaza-style.webp` before and after; confirm byte-identical or no diff.
2. Compare TASK-001 task/spec/review files; confirm no changes.
3. Compare TASK-003 task/spec; confirm formatting-only changes and no wording/status/technical
   differences.
4. Expected: the Reviewer can approve the preservation claim.

### TS-13 — Documentation-impact workflow is enforced

1. Create a temporary spec `docs/specs/TASK-998-fixture.md` with section 14 but
   `Documentation required: no` and a reason.
2. Run `npx pnpm docs:check`; expect exit 0.
3. Remove section 14; run again; expect exit 1.
4. Confirm the Specifier prompt marks a missing section as `BLOCKED`, the Orchestrator prompt blocks
   handoff, the Implementer prompt requires same-change docs, and the Reviewer prompt requires
   verification.

### TS-14 — Reviewer accuracy check

1. Ask a Reviewer to independently compare `docs/technical/networking.md`,
   `docs/technical/persistence.md`, `docs/technical/rendering-performance.md`, and
   `docs/game/world.md` against the linked code/specs.
2. Expected: no High/Medium findings; any docs contradiction is fixed before approval.
3. Confirm the Reviewer did not edit docs.

## 13. Open questions and assumptions

### Open questions

None blocking. The decisions needed to make the spec implementation-ready are recorded below.

### Decisions made

1. **Markdown/GitHub only.** No docs framework, static site generator, custom theme, search, or
   hosted docs site. This resolves the TASK-004 open question.
2. **Art direction stays.** `docs/art-direction.md` remains canonical at its current path; the game
   art bible applies it and links to it. No redirect file.
3. **Historical formatting is allowed.** `docs/tasks/TASK-003.md` and
   `docs/specs/TASK-003-visual-upgrade.md` receive formatting-only normalization because they
   currently fail Prettier. No semantic changes.
4. **Role-based ownership.** Owners are project roles, not individual names. This is durable for an
   agent-driven repository.
5. **Legacy spec exemption.** TASK-001 and TASK-003 specs are exempt from section 14; TASK-004 and
   later specs are enforced by `docs:check`.
6. **External links are manual.** CI never checks external links. A quarterly audit records results.
7. **Root README stays lean.** Add documentation entry points and a grammar fix; do not replace the
   full TASK-001 setup guide. The portal and Engineering Manual carry the detail.
8. **TASK-003 boundary.** Phase 3.1 is in this build; Phases 3.2–3.5 and later roadmap work are
   next/future.

### Assumptions

- Node 24+ and pnpm 12 are available, matching the repository engines and CI.
- GitHub renders the Markdown relative links and tables used by the portal and tracks.
- GitHub Actions remains within its existing free usage; no new paid runner, service, or card is
  required.
- The Orchestrator owns `docs/tasks/TASK-004.md` and will update it with the spec, docs impact, and
  evidence after implementation.
- The user accepts these process changes as the intended outcome of TASK-004; no additional product
  or architecture decision is required.
- The implementation date may differ from 2026-12-05; `Last reviewed` uses the actual review date,
  not a fabricated one.

If an assumption proves false during implementation, stop and return the decision to the
Orchestrator rather than inventing a workaround.

### Risks and mitigations

| Risk                                                       | Mitigation                                                                                                     |
| ---------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| Reformatting TASK-003 produces a noisy diff.               | Formatting-only, no semantic edits; Reviewer checks wording/status.                                            |
| The validator is too strict and blocks legitimate docs.    | Keep checks structural and high-signal; warnings for staleness; templates exempt from placeholder path checks. |
| The validator misses a broken reference-style link.        | New docs use inline Markdown links; the Reviewer checks reference-style links manually.                        |
| Game docs duplicate code values and drift.                 | Require source links and “code wins” notes; update docs in the same change.                                    |
| Technical docs drift from code.                            | Link exact files/functions; `docs:check` validates paths; Reviewer compares claims to code.                    |
| Agent prompts drift from the process.                      | Update all four prompts and AGENTS in the same change; Reviewer checks consistency.                            |
| External links rot.                                        | Manual quarterly audit; no network dependency in CI.                                                           |
| The docs system adds process overhead.                     | Editorial-only path for typos/links; templates and validator automate structure.                               |
| TASK-003 status is misrepresented while it is in progress. | Explicit Phase 3.1 vs 3.2–3.5 boundary; Reviewer checks.                                                       |

### Post-approval implementation amendment (2026-12-05)

This amendment records authorized changes discovered during the TASK-004 review. It does not rewrite
the approved scope or the decision list above.

- **Authorized TASK-003 semantic edits.** The user explicitly authorized the semantic TASK-003
  task/spec/Mixamo-review updates present in user-authored commits `62a3a86` and `626df0c`. Those
  changes are outside TASK-004's formatting-only normalization claim and are not attributable to
  TASK-004. TASK-004 did not alter TASK-001 history, the canonical handbook, art direction, or
  reference image.
- **Test-only `compose.yaml` mounts.** The read-only mounts on the `check` service (documentation and
  repository metadata for `pnpm check`/`docs:check`) are an authorized deviation from the original
  "`compose.yaml` untouched" row in section 7. They add no runtime service, secret, write access, or
  paid resource; runtime services remain source-baked.
- **Raw `assets-src/**`.** Raw `assets-src/**` is local source material and must be excluded from Git
  and the container build context; optimized GLBs only are shipped. This is TASK-003 work, and the
  `.gitignore`/`.containerignore` correction is applied alongside this fix.

## 14. Documentation impact

- **Documentation required:** yes.
- **Reason:** TASK-004 creates the documentation system itself, so it necessarily creates the portal,
  both tracks, ADRs, templates, governance, validator, CI integration, and process updates.
- **Specification:** `docs/specs/TASK-004-documentation-system.md` — this spec; created and approved
  for implementation.
- **Game Codex:** create `docs/game/README.md`, `docs/game/vision.md`, `docs/game/world.md`,
  `docs/game/characters.md`, `docs/game/systems.md`, `docs/game/controls.md`, `docs/game/hud.md`,
  `docs/game/art-bible.md`, `docs/game/content-voice.md`, and `docs/game/roadmap.md`.
- **Engineering Manual:** create `docs/technical/README.md`,
  `docs/technical/architecture.md`, `docs/technical/development.md`,
  `docs/technical/networking.md`, `docs/technical/persistence.md`,
  `docs/technical/rendering-performance.md`, `docs/technical/assets-licensing.md`,
  `docs/technical/testing.md`, `docs/technical/deployment.md`,
  `docs/technical/agents-workflow.md`, and `docs/technical/documentation.md`.
- **ADRs:** create `docs/adr/README.md`, `docs/adr/template.md`,
  `docs/adr/ADR-0001-zero-cost-stack.md`,
  `docs/adr/ADR-0002-durable-objects-over-colyseus.md`,
  `docs/adr/ADR-0003-local-postgres-auth-shim.md`, and
  `docs/adr/ADR-0004-debian-slim-workerd.md`.
- **Templates/governance:** create `docs/templates/spec.md`, `docs/templates/task.md`,
  `docs/templates/game-design-doc.md`, `docs/templates/technical-doc.md`, and
  `docs/templates/adr.md`; update `AGENTS.md` and
  `.opencode/agents/{orchestrator,specifier,implementer,reviewer}.md`.
- **Root/project docs:** create `docs/README.md`; update `README.md` with the documentation entry
  points. Do not change `THIRD_PARTY_NOTICES.md`; the asset docs link to it.
- **Tooling/CI:** create `scripts/check-docs.mjs`; update `package.json` with `docs:check` and the
  `check` integration; update `.github/workflows/ci.yml` with the documentation step.
- **Historical records:** the Orchestrator updates `docs/tasks/TASK-004.md` with the spec path,
  status, documentation impact, evidence, and review outcome. TASK-004's own edits to
  `docs/tasks/TASK-003.md` and `docs/specs/TASK-003-visual-upgrade.md` are formatting-only
  normalization. The semantic TASK-003 task/spec/Mixamo-review updates in user-authored commits
  `62a3a86` and `626df0c` are an authorized exception outside TASK-004's claim and are not
  attributable to TASK-004 (see the section 13 amendment).
  `docs/LIFE_SIMULATOR_AI_ARCHITECTURE.md`, `docs/art-direction.md`, `docs/reference/**`,
  `docs/specs/TASK-001-completion.md`, and `docs/tasks/TASK-001.md` are unchanged by TASK-004.
- **Validation:** run `npx pnpm docs:check`, `npx pnpm format:check`, and `npx pnpm check`. Where the
  Compose stack is available, run `podman compose --profile test run --rm check` against the
  authorized test-only `check` mounts recorded in the section 13 amendment. Manually verify the
  canonical handbook/reference files are unchanged and that TASK-004's historical edits are
  formatting-only; the authorized semantic TASK-003 exception is recorded in the section 13
  amendment.
