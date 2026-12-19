---
description: Brief an independent review of a The Simsis change
---

Read AGENTS.md and the review-checklist skill. If the task requires independent review and
delegation is authorized, set `context: "fresh"` for the subagent and pass the goal, spec, exact diff
and evidence.
Do not pass the parent transcript or ask the reviewer to edit, push, merge, or deploy. If fresh
context is unavailable, state that the review is not independent. Return the verdict, findings
with file and line, checks actually run, and unchecked behavior.

Change to review: $@
