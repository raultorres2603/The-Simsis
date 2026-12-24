---
name: safe-code-change
description: "Use for a coding task taken end to end in a repo: plan, smallest change, self-test, docs, and verify before reporting done."
---

# Safe code change

## Outcome
The task is implemented end to end with the smallest verified change, and the project docs match what shipped. Deterministic checks gate routine work; independent fresh-context review is added only on risk or uncertainty.

## Workflow
1. Plan first for non-trivial work (feature-plan; short for clear tasks; a written spec for complex ones). Read the task, the relevant code, nearby tests and patterns, and the project docs (project-docs-bootstrap). Trust code and tests over docs and note conflicts. Read any existing plan or spec together with the original goal.
2. Stop and report instead of guessing when acceptance is ambiguous, an architecture or data-model decision is open, the faulty area is unknown, or scope must grow. Run a design spike (feature-plan) for design uncertainty. Never widen scope silently.
3. Make the smallest change that satisfies the task. No unrelated refactors. The code you leave must be maintainable: read the repository's own skill for it when there is one (`.agents/repo-skills/maintainable-code` in The Simsis); otherwise keep functions short with one job, reuse what exists, name things for what they are for, and delete what the change leaves unused. If the change touches existing behavior, APIs, stored data or config, use regression-guard.
4. If docs, agent instructions or a repeatable run, test or verify tool are missing or stale and the task needs them, make the smallest in-repo fix inside scope and report it. A large bootstrap is reported as a separate task.
5. Update docs in the same change when behavior, commands, config or env names change. Never document an unrun command (or label it unverified). No secrets in docs or scripts.
6. Self-check: the gate is a deterministic check that runs the changed behavior and asserts its observable outcome (a targeted test, or a script or QA run with exact asserted results), with the same verdict on rerun. Reading code never passes it. Build and lint prove no feature. Probe the edge and error paths named in the task, in proportion to risk. Record the command and outcome, what it proves and what was not tested. On risk or uncertainty, apply review-checklist; seek an independent fresh-context review only when available and authorized, otherwise label self-review as not independent.
7. For changes affecting appearance or visual interaction (including UI, scenes, assets, states and motion), inspect the actual rendered result at relevant desktop and mobile sizes and affected states. View the live result or screenshots; saving screenshots, DOM assertions, and automated tests alone are not visual inspection. Check for broken rendering, clipping, overlap, legibility, interaction feedback and regressions as relevant. Fix in-scope defects and repeat the inspection. If blocked, record the exact blocker and unchecked scope; do not claim visual verification or readiness. For nonvisual work, mark visual inspection not applicable. Follow project scene benchmarking, privacy and process-cleanup rules.
8. Report: Status; what changed (files, including docs); plan summary for non-trivial work; evidence (command and result); visual viewports, states, findings and evidence or blocker; risks and unchecked cases. If no doc update was needed: "docs checked, no update needed".

## Constraints
- No guessing; read code and docs. If tests are missing, add a minimal check or state the gap.
- Never say done without a deterministic check that ran the changed behavior. Never hide a failed or skipped check.

## Verify
Done means the behavior is implemented, a deterministic self-check that ran it passed (or the exact blocker is reported with evidence), and the docs match.
