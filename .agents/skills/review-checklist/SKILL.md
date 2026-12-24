---
name: review-checklist
description: Use to verify a risky or large diff with real checks before accepting it. Delegate an independent review when useful and available; otherwise report that the review is not independent.
---

# Review checklist

## Outcome
Evidence-based review and QA test: bugs, risks, missing cases, confirmed checks, a documentation verdict, independence status, and a clear tested or not tested verdict per acceptance item.

## When this runs
Run this checklist on a trigger: risky area (auth, payments, security, data migration, public API break), large or hard-to-reverse diff, self-checks failed or uncertain, disputed docs/commands, user-requested QA, or a release gate. Routine small changes with passing deterministic checks skip it. Once triggered, run the full checklist below; do not rubber-stamp. An independent fresh-context review is useful when available, but no named agent or handoff is required.

## Workflow
1. Read the task goal, acceptance checks, and the diff/result. Identify the intended behavior.
2. Run relevant checks when possible; a verdict must come from a deterministic check that runs the changed behavior and asserts its observable outcome, same verdict on rerun. Build or lint alone cannot clear a feature.
3. QA test the real behavior: exercise the feature as a user would (run the app, flows, or scripts provided), reproduce bugs with exact steps, probe edge cases and error paths, and regression-check neighboring behavior. For visual or visually interactive changes, actually view the rendered screen or scene (live or captured screenshots) at relevant desktop and mobile sizes and affected states; inspect rendering, clipping, overlap, legibility, feedback, motion and visual regressions as relevant. Capture alone, DOM assertions and automated checks do not prove visual correctness. Record the viewports, states, findings and evidence; if blocked, report the exact blocker and unchecked scope and do not claim visual verification or readiness. Mark nonvisual changes not applicable.
4. Maintainability: check the diff against the repository's own skill for it when there is one (`.agents/repo-skills/maintainable-code` in The Simsis). Report duplicated rules, functions with several jobs, dead code, needless exports, and any new exception to the lint limits.
5. Docs QA: read the project docs/instructions (`README*`, `AGENTS.md`/`CLAUDE.md`, `docs/`, runbooks) touched or relied on by the change. Check them against the real code and behavior, run documented commands when safe (or a help/dry-run form), and flag stale, missing, or misleading documentation with file/line evidence. Use the project-docs-bootstrap skill. Report a separate docs verdict: accurate, stale, missing, or not checked.
6. Temporary reproduction scripts or tests inside the task's scope are allowed only to prove behavior. Never change product code to make a check pass.
7. Report findings with file/line, impact, and evidence. Separate confirmed issues from guesses. State what was tested, pass or fail, and what was not tested.
8. If clean, say what was checked and what was not checked.

## Constraints
- No product code edits unless explicitly asked. Documentation defects are reported back to the author for fixing; independence of the review comes first.
- When requesting independent review, use an authorized fresh-context mechanism available in the agent host; no specific agent name is required. Send only the goal, exact diff or result, evidence and this checklist. When reviewing your own work, explicitly mark the review as not independent.
- No rubber-stamp. No "looks good" without evidence.
- Stay within the task's scope.

## Verify
Each finding includes: where, why it breaks, evidence or reasoning label. Each acceptance item gets a tested pass/fail or not tested note, plus a docs verdict.
