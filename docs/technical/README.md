# Engineering Manual

> **Status:** living
> **Owner:** docs
> **Last reviewed:** 2026-12-13
> **Source of truth:** `docs/LIFE_SIMULATOR_AI_ARCHITECTURE.md`, `package.json`
> **Related spec:** `docs/specs/TASK-004-documentation-system.md`
> **Related code:** `package.json`, `compose.yaml`

## Purpose

This manual is the current technical reference for The Simsis. It explains how the monorepo is
organized, how to run and test it, what the Workers and Durable Object enforce, how the database and
local shim fit together, what the renderer does today, how assets are licensed, and what deployment
would require. It is written for developers, reviewers, and agents who need to answer a concrete
question without reading the full architecture handbook.

The handbook remains canonical for architecture, stack, and policy. This manual links to it instead of
copying it. If a document here disagrees with executable code or the handbook, treat the discrepancy
as a defect: fix the manual, or escalate if the handbook itself would need to change.

## Reading paths

| If you are…                    | Start with                                            | Then read                                                                                   |
| ------------------------------ | ----------------------------------------------------- | ------------------------------------------------------------------------------------------- |
| New to the repository          | This index, then [Development](development.md)        | [Architecture](architecture.md), [Testing](testing.md)                                      |
| Working on the browser client  | [Rendering and performance](rendering-performance.md) | [Networking](networking.md), [Testing](testing.md)                                          |
| Working on rooms or the API    | [Networking](networking.md)                           | [Architecture](architecture.md), [Persistence](persistence.md)                              |
| Working on the database or RLS | [Persistence](persistence.md)                         | [Deployment](deployment.md), [Testing](testing.md)                                          |
| Working on assets or visuals   | [Assets and licensing](assets-licensing.md)           | [Rendering and performance](rendering-performance.md), [Art direction](../art-direction.md) |
| Preparing a release            | [Deployment](deployment.md)                           | [Testing](testing.md), [Development](development.md)                                        |
| Acting as an agent in the repo | [Agents workflow](agents-workflow.md)                 | The task spec, `AGENTS.md`, and the task record                                             |

## Document map

| Document                                              | What it answers                                                                           |
| ----------------------------------------------------- | ----------------------------------------------------------------------------------------- |
| [Architecture](architecture.md)                       | What are the modules, trust boundaries, and shared-package rules?                         |
| [Development](development.md)                         | How do I set up, run, and troubleshoot the host or container stack?                       |
| [Networking](networking.md)                           | What are the HTTP/WebSocket endpoints, protocol messages, limits, and close codes?        |
| [Persistence](persistence.md)                         | What is the Supabase schema, RLS policy, local stack/shim, and current runtime gap?       |
| [Rendering and performance](rendering-performance.md) | What does the R3F scene render, how is high-frequency state handled, and what is planned? |
| [Assets and licensing](assets-licensing.md)           | Which assets exist, how are they licensed, and how does asset intake work?                |
| [Navigation](navigation.md)                           | How does click-to-move plan routes around furniture and recover when blocked?             |
| [Character animation](character-animation.md)         | How do variants, posture offsets, and locomotion work?                                    |
| [Mesh2Motion workflow](mesh2motion-workflow.md)       | How are Mesh2Motion clips exported, converted, validated, and shipped?                    |
| [Testing](testing.md)                                 | Which test layers and commands exist, and what is not automated?                          |
| [Deployment](deployment.md)                           | Is the project deployed, and what would a zero-cost deployment require?                   |
| [Agents workflow](agents-workflow.md)                 | How do the four roles, handoffs, evidence, and documentation impact work?                 |
| [Documentation governance](documentation.md)          | What are the metadata, ownership, lifecycle, and documentation rules?                     |

## Quick commands

These are the commands a contributor uses most often. Exact prerequisites and container trade-offs
are in [Development](development.md).

| Command                                        | Purpose                                        |
| ---------------------------------------------- | ---------------------------------------------- |
| `npx pnpm install`                             | Install workspace dependencies on the host.    |
| `npx pnpm dev`                                 | Start web, API, and game-server dev processes. |
| `npx pnpm format` / `npx pnpm format:check`    | Write or check Prettier formatting.            |
| `npx pnpm lint`                                | Run ESLint across the repository.              |
| `npx pnpm typecheck`                           | Type-check every workspace package.            |
| `npx pnpm test`                                | Run the Vitest suites.                         |
| `npx pnpm build`                               | Build the web bundle and dry-run both Workers. |
| `npx pnpm check`                               | Run the full quality gate in order.            |
| `npx pnpm docs:check`                          | Run the documentation validator (TASK-004).    |
| `podman compose up --build -d`                 | Start the full local stack.                    |
| `podman compose --profile test run --rm check` | Run the quality gate in the container.         |
| `podman compose --profile test run --rm smoke` | Probe web, API, game-server, and room join.    |

A single test can be run with:

```sh
npx pnpm --filter <package-name> exec vitest run path/to/file.test.ts
```

## Validation

The technical documents are checked by the documentation system:

- `npx pnpm docs:check` validates required files, indexes, metadata, internal links, templates, spec
  documentation impact, and forbidden secret patterns. It does not use the network.
- `npx pnpm format:check` catches Markdown formatting drift.
- `npx pnpm check` runs the full gate, including the docs check.

Each document also has a `## Verification` section with the narrow commands that support its claims.
A test count is evidence from a dated run, not a permanent contract.

## Related sources

- [Architecture handbook](../LIFE_SIMULATOR_AI_ARCHITECTURE.md) — canonical technical context and policy.
- [Documentation portal](../README.md) — source-of-truth precedence and track routing.
- [Game Codex](../game/README.md) — player-facing companion.
- [TASK-004 spec](../specs/TASK-004-documentation-system.md) — documentation-system contract.
- [Root package manifest](../../package.json) — scripts and workspace tooling.
- [Compose file](../../compose.yaml) — local service topology.
