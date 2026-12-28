# TASK-088 — Kitchen: a crash with missing furniture, and the cleanup of TASK-087

## Status

in-review

## Scope

Fixes and cleanup after two reviews of TASK-087, chosen by the owner. Specified in [TASK-088](../specs/TASK-088-kitchen-cleanup.md).

## What changed

- **Added:** a check that the home has every piece the work goes through, with a notice that names what is missing; tests of it.
- **Changed:** the panel says when it knows nothing of the kitchen; its tab counts only what is in the fridge; "thrown away" waits for the
  room; the room takes only the servings on offer; false comments and pages corrected.
- **Removed:** unused parameters, a method and exports of the scene; repeated lists, helpers and measures; an assertion that checked nothing.

## Evidence

See [the evidence file](../reviews/TASK-088/evidence.md).

## Review and limitations

The findings come from two independent reviewers of TASK-087. This change itself is only reviewed by its author.

## Documentation impact

Required: yes. Updated the pages listed in section 14 of the spec.
