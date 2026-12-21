# TASK-068 — Skill routing and workflow alignment

## 1. Title and task ID

- **Title:** Skill routing and workflow alignment
- **Task ID:** TASK-068
- **Status:** READY for implementation
- **Dependencies:** TASK-065 and TASK-067

## 2. Context

Several portable skills overlap in UI design and implementation workflow. The website-oriented skill
conflicts with the repository's Playwright MCP requirement, the animation skill references absent
skills, and the rendering guide targets an older Three.js revision. `AGENTS.md` is authoritative.

## 3. Goal

Make skill selection and project precedence explicit without losing existing skill entry points or
moving shared assets out of the checkout.

## 4. Functional requirements

- Route website, interface design, UX reference, animation and interaction polish by task; exclude
  the game HUD and scene from website-specific rules.
- Require Playwright MCP for project browser automation even when the website skill is used.
- Replace unavailable animation skill referrals with an available review route.
- Make workflow skill triggers and regression checks proportionate without relaxing the required
  final quality gate or asserting an unauthorized independent review.
- Identify the Three.js reference revision and require version-specific verification.
- Document which existing generic skills remain shared in the repository and where new skills belong.

## 5. Non-functional requirements

No new dependencies, services, costs, visual changes, or runtime contract changes. Preserve skill
names, paths, linked assets, upstream attribution and installed package settings.

## 6. Out of scope

Removing or renaming skills, wholesale vendor updates, changing product code, and asserting full
compatibility of all Three.js guide examples with a different revision.

## 7. Affected modules and files

- `.agents/skills/` skill entry points for the relevant routes and workflow guidance.
- `AGENTS.md`, `docs/technical/agents-workflow.md`, `docs/tasks/TASK-068.md` and this spec.
- `scripts/skill-routing.test.mjs` and `.github/workflows/ci.yml` for repository-only checks.

## 8. Data and API contracts

The 25 existing skill names and locations remain callable. No game, database or network contract changes.

## 9. Security considerations

Repository instructions remain authoritative; no new permissions, credentials, or external services.

## 10. Free-tier and deployment impact

None. No deployment or paid operation is required.

## 11. Acceptance criteria

- [ ] UI routing distinguishes the five design tasks and excludes game HUD/scenes from website rules.
- [ ] The website skill defers to the project's Playwright MCP and visual inspection requirements.
- [ ] Animation does not refer users to unavailable skills.
- [ ] Regression guidance has a proportional baseline, retains the final full gate, and requires
      authorization before delegation.
- [ ] Three.js guidance notes the revision mismatch without claiming unverified compatibility.
- [ ] Shared generic and project-specific skills have an explicit distribution policy; existing names remain.
- [ ] Deterministic host-side checks protect these routing and compatibility requirements.

## 12. Test scenarios

Run `node --test scripts/skill-routing.test.mjs`, `npx pnpm docs:check` and `npx pnpm check`.
Inspect the diff and report exact blockers. Verify the host-only check runs in the quality CI job.
Visual inspection is not applicable.

## 13. Open questions and assumptions

No blocking questions. Existing generic assets are intentionally retained in the checkout for shared
availability; future generic additions belong in global configuration unless explicitly approved.
Context7 served current Three.js documentation rather than version-indexed 0.187.0 documentation, so
no complete guide compatibility is asserted.

## 14. Documentation impact

- **Documentation required:** yes — skill selection and shared distribution change.
- **Game Codex:** none — no player-facing change.
- **Engineering Manual:** update `docs/technical/agents-workflow.md`.
- **ADRs:** none — no durable architecture or provider change.
- **Templates/governance:** update `AGENTS.md`; no template shape change.
- **Root/project docs:** none — no setup or player feature change.
- **Historical records:** create `docs/tasks/TASK-068.md` and this spec.
- **Validation:** `npx pnpm docs:check` and manual review of the affected guidance.
