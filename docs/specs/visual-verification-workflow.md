# Visual verification workflow

## Goal and scope

Require agents to inspect the actual rendered result of changes that affect visual appearance or
visual interaction, rather than treating DOM assertions or a successful build as visual proof.
This covers 2D UI, 3D scenes, assets, visual states and motion. It does not change the art
specification, the technology stack, or any production runtime behavior.

## Acceptance scenarios

- Given a visual change, the implementing agent opens the affected real screen or scene and
  visually inspects appropriate desktop and mobile views and relevant normal, interactive, loading,
  error or motion states. Capture and actually view screenshots or inspect the live rendering;
  collecting screenshots or asserting DOM properties alone is not visual inspection.
- Given a visual defect, the agent fixes it within scope and repeats the affected checks. Report
  what was inspected, viewport sizes, states, findings and any remaining issues.
- Given a blocked visual check, report the exact blocker and unchecked scope; do not claim visual
  verification or readiness. Automated checks remain required and do not replace visual inspection.
- For a nonvisual change, record that visual inspection was not applicable. Follow existing
  security, privacy, process cleanup and scene benchmark requirements.

## Implementation and verification

Update the shared implementation, review and browser-testing skills, the canonical agent rules and
the agent workflow documentation. Inspect the resulting diff and use the documentation and full
quality checks. A task involving visual changes must apply the new visual inspection gate itself.
Rollback by reverting the instruction and documentation changes.

## 14. Documentation impact

Update `AGENTS.md` and `docs/technical/agents-workflow.md`; this spec records acceptance. Record
this PR's fitting-room visual inspection in `docs/reviews/fitting-room-cart-persistence.md` with
screenshots under `docs/reviews/fitting-room-cart-persistence/`. The change also updates
`.agents/skills/safe-code-change/SKILL.md`,
`.agents/skills/review-checklist/SKILL.md`, and `.agents/skills/webapp-testing/SKILL.md` as
explicitly requested. Run `npx pnpm docs:check` and the full quality gate.
