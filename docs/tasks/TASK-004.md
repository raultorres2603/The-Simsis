# TASK-004 — Documentation system

## Status

approved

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

TASK-001 approved. TASK-003 was paused after Phase 3.1 when this task started; the user approved
resuming TASK-003 after TASK-004. The docs system lands before the remaining feature phases so new
work follows the new rules.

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
  `docs:check: OK (52 docs, 428 internal links, 7 external links skipped, 0 warnings)` after the
  review fixes (the 52nd document is the new TASK-003 character-selection spec, which is TASK-003
  work, not a TASK-004 deliverable); `npx pnpm format:check` → exit 0;
  `podman compose build check` → exit 0; `podman compose --profile test run --rm check` → exit 0 with
  the same docs:check result. Raw-source evidence after the review fix:
  `git ls-files assets-src` → empty, `git check-ignore -v assets-src/mixamo/character/Remy.fbx` →
  `.gitignore:8:assets-src/`. The 72 raw FBX files remain on disk; only the index and build context
  exclude them.
- Reviewer result: approved (2026-12-05)

## Implementation

Delegated to two Implementers:

- Infrastructure: portal, templates, ADRs, `docs:check`, CI/package integration, `AGENTS.md`, four
  agent prompts, README migration, formatting normalization — `ses_dba393a5effeM0mS4u6cOjX2IJ`.
- Content: 10 Game Codex chapters and 10 Engineering Manual documents, with required metadata and
  accurate current-state/status boundaries — `ses_dba393a5cffe6ugWgzH5y5cakc`.
- Review fixes: corrected the park/i18n/architecture/development/roadmap/vision drift; recorded the
  authorized TASK-003 exception and test-only Compose mounts in the spec; updated this task record
  and the raw-asset ignore rules. The 72 raw FBX files were removed from the Git index while kept
  on disk; `assets-src/` is now ignored by Git and `.containerignore`.

## Review

Independent review returned **changes requested**. Findings: the historical-preservation claim was
unverifiable because user-authored commits `62a3a86` and `626df0c` already contain semantic TASK-003
task/spec/Mixamo-review edits; `docs/game/README.md` claimed a park landmark that does not exist;
`docs/game/controls.md` quoted stale Spanish i18n; the test-only `compose.yaml` `check` mounts were
not authorized in the spec; low-severity architecture/development/roadmap/vision drift; and raw
`assets-src/` was tracked despite the documented exclusion policy.

Fixes applied: `docs/game/README.md`, `docs/game/controls.md`, `docs/game/vision.md`,
`docs/game/roadmap.md`, `docs/technical/architecture.md`, and `docs/technical/development.md` were
corrected; the TASK-004 spec's section 13 now records the authorized TASK-003 exception and the
read-only test-only `compose.yaml` mounts, and section 14 names the exception. `.gitignore` and
`.containerignore` now exclude `assets-src`; the 72 tracked FBX files were removed from the Git index
while kept on disk, so `git ls-files assets-src` is empty.

Authorized exceptions: the user authorized the semantic TASK-003 edits, which are not attributable
to TASK-004, and the read-only test-only `check` mounts, which add no runtime service, secret, write
access, or paid resource. Both are recorded in the spec's section 13 amendment.

Preservation evidence: `git log --oneline -- docs/tasks/TASK-003.md docs/specs/TASK-003-visual-upgrade.md docs/reviews/TASK-003/mixamo-assets-review.md`
shows the semantic changes arrived in user-authored commits `62a3a86` and `626df0c`; TASK-004's own
edits to those TASK-003 task/spec files are limited to formatting and are not the source of the
status/Mixamo content. `git diff 6dccba0 HEAD -- docs/LIFE_SIMULATOR_AI_ARCHITECTURE.md docs/art-direction.md docs/reference docs/tasks/TASK-001.md docs/specs/TASK-001-completion.md docs/reviews/TASK-001`
is empty, so the canonical handbook, art direction, reference image, and TASK-001 history remain
unchanged. Removing the raw Mixamo files from prior commit history would require a destructive
rewrite and is not authorized.

Reviewer result: **APPROVED** (2026-12-05, re-review). No Critical, High, or Medium findings
remain. Low follow-ups: cross-reference the TASK-003 exception in AC-08/§7 wording for clarity; keep
`docs/specs/TASK-003-character-selection.md` tracked before merge; record the 124 MB raw-FBX history
limitation; and keep this reviewer field current.

Fix evidence: `npx pnpm format` → exit 0; `npx pnpm docs:check` → `docs:check: OK (52 docs, 428
internal links, 7 external links skipped, 0 warnings)`; `npx pnpm format:check` → exit 0.

## Verification

- Documentation link/metadata validator passes (52 docs).
- Every required doc exists and is linked from the docs portal.
- Every spec template includes Documentation impact.
- CI/quality gate runs the docs check.
- AGENTS.md and agent prompts are consistent with the new process.
- Game Codex stale claims (park landmark, quoted i18n) were corrected.
- The test-only Compose `check` mounts and authorized TASK-003 history exception are recorded.
- Raw `assets-src/**` is ignored by Git and `.containerignore`, and no longer present in the Git
  index; the raw files remain available locally only.
- Re-review: `npx pnpm docs:check` → `docs:check: OK (52 docs, 428 internal links, 7 external links
skipped, 0 warnings)`; `npx pnpm format:check` → exit 0; `npx pnpm check` → exit 0;
  `podman compose build check` → exit 0; `podman compose --profile test run --rm check` → exit 0
  with the same docs result; image probe confirmed `assets-src ABSENT`, `AGENTS.md PRESENT`, and
  `docs ABSENT`; `git ls-files assets-src` → empty.

## Open questions / blockers

None blocking. Decision: “game lookalike” is implemented as a Markdown Game Codex/technical manual
with a game-manual voice, not a separate hosted docs site or docs framework. The test-only Compose
`check` service reads docs and repository metadata via read-only mounts; runtime services remain
source-baked with no bind mounts. The 124 MB of raw Mixamo FBX remains in prior branch history
because the user-authored commits already contain it; removing it from history would require a
destructive rewrite and is not authorized. Future commits exclude it, and the working tree keeps the
sources for asset preparation only.
