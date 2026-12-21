---
name: feature-plan
description: Plan non-trivial coding work or a design spike. Use alongside safe-code-change when planning is needed; routine tasks get a short plan, complex tasks a written spec. Project rules may require a spec for additional behavior changes.
---

# Feature plan

## Outcome
A short, concrete plan grounded in the repo's own documentation, good enough to implement and check without guessing. Routine clear tasks need only the short internal version. Complex tasks need a written spec first (see "Complex tasks: spec first").

## Workflow
1. Read the repo areas named by the task. Confirm existing patterns, data shapes, and test/run commands.
2. Docs check: inventory project docs and agent instructions (`README*`, `AGENTS.md`/`CLAUDE.md`, `docs/`, CI/build/package scripts). Note what is accurate, missing, stale, or contradictory, and whether documented run/test/verify/deploy commands exist. Use the project-docs-bootstrap skill. When docs and code disagree, trust code/tests and flag the conflict.
3. Name the data shape and the smallest change that meets the goal.
4. Produce a plan with:
   - Goal (1 line)
   - Steps (ordered, small)
   - Files to touch, including documentation files to update in the same change
   - Any missing project instruction or tool (script, runbook section, `AGENTS.md`) to create, and who should create it
   - Risks/edge cases
   - Acceptance checks: deterministic checks that run the changed behavior and assert its observable outcome (exact commands, same verdict on rerun), including a check that updated docs and documented commands are accurate
5. If blocked by missing repo/context or a decision only the user can make, report Status blocked and the exact missing input instead of guessing.

## Complex tasks: spec first
A task is complex if any of these is true: it touches 3 or more modules or layers; it changes the data model, a public API, auth, or a migration; it adds a dependency; it needs more than about 5 steps; acceptance is unclear; or the user calls it complex.

For a complex task:
1. Write the spec to the repo's docs location (follow the repo's convention; otherwise `docs/specs/<feature>.md`). Docs only, no feature code. Write it in English.
2. Sections: problem and goal; non-goals; behavior as acceptance scenarios (given/when/then); design (modules, data shapes, API changes); compatibility and migration (use regression-guard); test plan with exact commands; rollout and rollback; open questions.
3. Do not wait for user approval of the spec; write it, then implement. A decision only the user can make goes in open questions and is reported as blocked with the exact question.
4. Implement from the spec plus the original goal, not from a summary. If reality forces a change, update the spec in the same change and mention it in the report.
5. A complex change triggers the review-checklist; independent review is useful when available and authorized, otherwise label self-review as not independent.

## Constraints
- The plan is a thinking step before editing, not a separate deliverable unless the task is complex or the user asks for one.
- No scope creep. Prefer existing patterns over new abstractions.
- Keep it concrete; avoid vague "investigate more" unless required.
- A docs update caused by the planned change is part of the plan, not an optional extra.

## Verification
The plan or spec is good when you can act on it and a reviewer can check it without extra assumptions, including the documentation it leaves behind.
