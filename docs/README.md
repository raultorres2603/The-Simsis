# The Simsis — Documentation Portal

> **Status:** living
> **Owner:** docs
> **Last reviewed:** 2026-12-13
> **Source of truth:** `docs/README.md`, `docs/technical/documentation.md`
> **Related spec:** `docs/specs/TASK-004-documentation-system.md`
> **Related code:** `scripts/check-docs.mjs`

## Start here

The Simsis is a browser-based, isometric social life-simulator prototype: a procedural plaza, a
local avatar, account-only Supabase sessions and WebSocket rooms, chat, and a Spanish-first HUD.
This portal routes you to the right document and states which source wins when two documents
disagree.

New to the project? Read the [Game Codex](game/README.md) for what the neighborhood is and what is
in the current build, then the [Engineering Manual](technical/README.md) for how it works and how to
verify it. If you are changing the system, read [Documentation governance](technical/documentation.md)
before you write the spec.

## Two tracks

The Game Codex is the player-facing design and content explanation: it tells you what the
neighborhood is, who lives there, what you can do in the current build, and what is only a
prototype or a future plan. The Engineering Manual is the current technical and operational
reference: it explains how the system works, how to develop and verify it, and which limits and
failure modes apply. The two tracks share the same sources but never override them.

| Track                                     | Audience                      | What it answers                                                                                                     | Authority                                                                                           |
| ----------------------------------------- | ----------------------------- | ------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------- |
| [Game Codex](game/README.md)              | Players, game design, product | What the neighborhood is, who lives here, what you can do today, what is only a fixture, and what is planned.       | Non-runtime explanation. It defers to code/config for exact values and to approved specs for scope. |
| [Engineering Manual](technical/README.md) | Engineers, agents, reviewers  | How the system works, how to develop and verify it, which limits and failure modes apply, and how to deploy safely. | Current technical reference. It defers to code, config, CI, and the canonical handbook.             |

The Game Codex uses build labels such as `IN THIS BUILD`, `PROTOTYPE ONLY`, `NEXT SEASON`, and
`FUTURE SEASON`; its [cover](game/README.md) defines them. The Engineering Manual uses the statuses
defined below. The [ADR index](adr/README.md) records durable decisions separately from both tracks.

## Source of truth precedence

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

## Documentation map

### Game Codex

| Chapter | Document                                   |
| ------- | ------------------------------------------ |
| Cover   | [Neighborhood Codex](game/README.md)       |
| 01      | [Vision and Pillars](game/vision.md)       |
| 02      | [World and Neighborhood](game/world.md)    |
| 03      | [Characters](game/characters.md)           |
| 04      | [Systems](game/systems.md)                 |
| 05      | [Controls](game/controls.md)               |
| 06      | [HUD](game/hud.md)                         |
| 07      | [Art Bible](game/art-bible.md)             |
| 08      | [Content and Voice](game/content-voice.md) |
| 09      | [Roadmap](game/roadmap.md)                 |

### Engineering Manual

| Area                      | Document                                                        |
| ------------------------- | --------------------------------------------------------------- |
| Index                     | [Engineering Manual](technical/README.md)                       |
| Architecture              | [Architecture](technical/architecture.md)                       |
| Development               | [Development](technical/development.md)                         |
| Networking                | [Networking](technical/networking.md)                           |
| Persistence               | [Persistence](technical/persistence.md)                         |
| Rendering and performance | [Rendering and performance](technical/rendering-performance.md) |
| Assets and licensing      | [Assets and licensing](technical/assets-licensing.md)           |
| Testing                   | [Testing](technical/testing.md)                                 |
| Deployment                | [Deployment](technical/deployment.md)                           |
| Agent workflow            | [Agent workflow](technical/agents-workflow.md)                  |
| Documentation governance  | [Documentation governance](technical/documentation.md)          |

### Decisions, templates, and records

| Area                   | Entry point                                                       |
| ---------------------- | ----------------------------------------------------------------- |
| Decisions              | [ADR index](adr/README.md)                                        |
| Spec template          | [Spec template](templates/spec.md)                                |
| Task template          | [Task template](templates/task.md)                                |
| Game design template   | [Game design template](templates/game-design-doc.md)              |
| Technical doc template | [Technical doc template](templates/technical-doc.md)              |
| ADR template           | [ADR template](templates/adr.md)                                  |
| Task records           | [Task records](tasks/)                                            |
| Specifications         | [Specifications](specs/)                                          |
| Review evidence        | [Review evidence](reviews/)                                       |
| Canonical handbook     | [Architecture handbook](LIFE_SIMULATOR_AI_ARCHITECTURE.md)        |
| Visual direction       | [Art direction](art-direction.md)                                 |
| Art reference image    | [Plaza style reference](reference/plaza-style.webp)               |
| Project README         | [Repository README](../README.md)                                 |
| Repository rules       | [AGENTS.md](../AGENTS.md)                                         |
| Claude Code entry      | [CLAUDE.md](../CLAUDE.md)                                         |
| Agent roles            | [Agents workflow](technical/agents-workflow.md#instruction-files) |

## How to contribute

1. Choose the track: Game Codex, Engineering Manual, ADR, template, or historical record.
2. For behavior or scope work, write or approve a spec with `## 14. Documentation impact` first. The
   [spec template](templates/spec.md) contains the exact fields.
3. Copy the matching template from [`docs/templates/`](templates/), fill the metadata with a real
   owner, date, source-of-truth paths, related spec, and related code.
4. Link to the source of truth instead of copying it. If code wins, say so and link the file.
5. Add the document to its track index or the [ADR index](adr/README.md), and to this portal if it is
   a new entry point.
6. Run `npx pnpm docs:check` and `npx pnpm format:check`.
7. Include the docs change in the same change as the code or behavior change, then let the Reviewer
   verify accuracy.

The full ownership table, change-impact matrix, lifecycle, review cadence, and ADR rules live in
[Documentation governance](technical/documentation.md). This portal does not duplicate them.

## Validation

One command validates the documentation system:

```sh
npx pnpm docs:check
```

It checks required files, portal and index coverage, metadata, internal links and heading fragments,
template sections, section 14 on future specs, and forbidden secret patterns. It never uses the
network and never writes files. `npx pnpm check` includes the docs check after `format:check` and
before lint, typecheck, tests, and build.

## Ownership and review

Every maintained document names an owner in its metadata. The `docs` owner maintains this portal,
templates, indexes, and governance; `game-design`, `product`, `art`, `engineering`, `agent-workflow`,
and `qa` own their respective documents. A document's owner is accountable for accuracy and for its
review cadence; the Reviewer stays independent.

`living` documents are reviewed at least every 90 days and before a roadmap phase gate. `draft`
documents must be resolved within 14 days. ADRs are reviewed when the decision is revisited or
superseded. The docs owner runs a quarterly audit for stale warnings, external links, deprecated
pages, orphaned pages, ADR supersession, and ownership changes. The full cadence and change-impact
matrix are in [Documentation governance](technical/documentation.md).

## Status legend

| Status       | Meaning                                                               |
| ------------ | --------------------------------------------------------------------- |
| `draft`      | Incomplete or unapproved. Not authoritative.                          |
| `living`     | Maintained, reviewed, and current.                                    |
| `frozen`     | Historical snapshot. No content updates except corrections and links. |
| `deprecated` | Superseded. Keep the file and link to the replacement.                |

ADR statuses are `proposed`, `accepted`, `rejected`, `superseded`, and `deprecated`; see the
[ADR index](adr/README.md).

## Historical records

Task records, specifications, and review evidence are historical evidence, not current truth. They
are preserved in place and are not deleted, renamed, reordered, or rewritten. They may still contain
older paths, old statuses, or decisions that have since been superseded; follow the precedence table
above when they disagree with current code or docs. Formatting-only normalization is allowed only
when an approved spec explicitly authorizes it.
