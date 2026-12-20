# TASK-065 — Single-agent workflow

## Scope

Update project instructions, relevant skills and current documentation so the executing agent can
plan, implement and verify work without named specialists or mandatory handoffs. Optional authorized
delegation and honest review-independence reporting remain available. The agent proceeds autonomously
and asks the user only for essential decisions or required authorization.

## Specification

[`TASK-065-single-agent-workflow.md`](../specs/TASK-065-single-agent-workflow.md), including section 14.

## Documentation impact

Required: yes. See spec section 14 for exact paths. Historical records and the architecture handbook
are unchanged; the approved operational exception is recorded in the current workflow documentation.

## Verification and review

- `simsis_check` with `docs`: passed (221 documents, 1,238 internal links, 0 warnings).
- `simsis_check` with `full`: passed format, docs, lint, typecheck, tests and build; Turbo reused
  cached results for typecheck, tests and build. The web test output reported 834 tests passed.
- The first docs check failed on a missing Game Codex field; the spec was corrected and the check
  passed. The first full check failed on formatting; the document was formatted and the check passed.
- Review: self-review, not independent. No application behavior was changed.
