# TASK-004 — Documentation system

## Status

in-review

## Goal

Establish a maintained, two-track documentation system: a game-facing codex with a consistent
game-manual voice and an engineering manual with executable technical references. Make documentation
impact a mandatory part of every specification and ensure docs are created, updated, reviewed, and
validated alongside code.

## Scope

- Documentation architecture under `docs/`.
- Game documentation: vision, world, characters, systems, controls, HUD, art, content style, roadmap.
- Technical documentation: architecture, development, networking, persistence, rendering,
  assets, testing, deployment, agents, documentation governance.
- Documentation templates, indexes, ownership/status metadata, ADRs, and a link/metadata validator.
- Process updates to `AGENTS.md` and the OpenCode agent prompts.
- Migration/reorganization of existing docs without breaking links.
- CI/quality-gate integration for documentation checks.

## Out of scope

- Changing game code, architecture, stack, security model, or implementation behavior.
- Creating a separate hosted docs site or adding a docs framework/dependency.
- Rewriting the canonical handbook.
- Translating internal project docs; in-game copy remains localized separately.

## Constraints

- English artifacts; game docs use game-manual/codex language but stay precise.
- Zero cost, no new paid tooling or dependencies.
- No duplicate sources of truth; link to the canonical handbook where needed.
- Keep `docs/specs`, `docs/tasks`, and `docs/reviews` history intact.
- Every future spec must include a mandatory Documentation impact section.

## Dependencies

TASK-001 approved; TASK-003 paused after Phase 3.1 by user instruction. The docs system lands before
further feature phases so new work follows the new rules.

## Spec

- `docs/specs/TASK-004-documentation-system.md` — READY, 62 acceptance criteria (AC-01–AC-62).

## Documentation impact

- Required: yes
- Spec section: `docs/specs/TASK-004-documentation-system.md` §14
- Docs updated/verified: all Game Codex, Engineering Manual, ADR, template, governance, root, and
  tooling paths listed in spec §14, plus `docs/technical/documentation.md` and the test-only
  `compose.yaml` check mounts. Key entry points: `docs/README.md`, `docs/game/README.md`,
  `docs/technical/README.md`, `docs/adr/README.md`, `docs/templates/`, `AGENTS.md`,
  `.opencode/agents/`, `README.md`, `scripts/check-docs.mjs`, `package.json`, and
  `.github/workflows/ci.yml`.
- Evidence: `npx pnpm check` → exit 0 (all host gates passed); `npx pnpm docs:check` →
  `docs:check: OK (51 docs, 428 internal links, 7 external links skipped, 0 warnings)`;
  `podman compose build check` → exit 0; `podman compose --profile test run --rm check` → exit 0 with
  the same docs:check result.
- Reviewer result: pending

## Implementation

Delegated to two Implementers:

- Infrastructure: portal, templates, ADRs, `docs:check`, CI/package integration, `AGENTS.md`, four
  agent prompts, README migration, formatting normalization — `ses_dba393a5effeM0mS4u6cOjX2IJ`.
- Content: 10 Game Codex chapters and 10 Engineering Manual documents, with required metadata and
  accurate current-state/status boundaries — `ses_dba393a5cffe6ugWgzH5y5cakc`.

## Review

Pending. Independent review after both tracks and the docs validator are green.

## Verification

- Documentation link/metadata validator passes.
- Every required doc exists and is linked from the docs portal.
- Every spec template includes Documentation impact.
- CI/quality gate runs the docs check.
- AGENTS.md and agent prompts are consistent with the new process.

## Open questions / blockers

None blocking. Decision: “game lookalike” is implemented as a Markdown Game Codex/technical manual
with a game-manual voice, not a separate hosted docs site or docs framework. The test-only Compose
`check` service reads docs and repository metadata via read-only mounts; runtime services remain
source-baked with no bind mounts.
