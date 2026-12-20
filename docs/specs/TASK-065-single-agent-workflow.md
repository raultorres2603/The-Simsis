# TASK-065 — Single-agent workflow

## Goal and scope

Let the current agent plan, specify, implement, verify and report work directly with the existing
skills. Named specialist agents and role handoffs are not prerequisites. Optional delegation remains
available when useful and authorized.

## Acceptance

- Project instructions, current workflow documentation and relevant skills do not require named
  specialist agents or mandatory handoffs.
- The agent proceeds autonomously, asking only when an essential decision cannot be inferred safely
  or explicit authorization is required.
- Specifications, documentation impact, verification, security boundaries and honest evidence
  reporting remain required. Self-review is never presented as independent review.
- Existing historical documents and the canonical architecture handbook are not rewritten. The
  owner's operational workflow exception is recorded in the current workflow documentation.
- No application behavior, dependencies, deployment, costs or credentials change.

## Verification

Inspect the changed instructions and skills together; run `npx pnpm docs:check` and the full quality
gate or report its exact blocker. Check the final diff and report whether review was independent.

## 14. Documentation impact

- Documentation required: yes.
- Root instructions: `AGENTS.md`, `CLAUDE.md`.
- Engineering Manual: `docs/technical/agents-workflow.md`, `docs/technical/documentation.md`.
- Skills and prompt: `.agents/skills/brainstorming/SKILL.md`,
  `.agents/skills/review-checklist/SKILL.md`,
  `.agents/repo-skills/browser-fps-benchmarks/SKILL.md`, `.pi/prompts/simsis-review.md`.
- Task record: `docs/tasks/TASK-065.md`.
- Game Codex: none; this is an operational workflow change only.
- ADRs and deployment: none; architecture and deployment do not change.
- Historical records and architecture handbook: do not modify.
- Validation: `npx pnpm docs:check` and applicable quality checks.
