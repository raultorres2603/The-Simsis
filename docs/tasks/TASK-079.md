# TASK-079 — Code that is easy to maintain

## Status

in-review

## Scope

Cleanup of the code that changes most, deletion of what nothing uses, and rules that keep it that way, as specified in
[TASK-079](../specs/TASK-079-maintainability.md).

## What changed

- **Added:** the `maintainable-code` skill; ESLint limits of complexity, length and nesting; tests of the room messages that had none
  and of the burst limit; `.dockerignore`.
- **Changed:** one function for each room message, in the browser and in the server; the home a room simulates and the burst limits
  have files of their own; the home editor is split into small parts; the timing tests of
  the paths no longer fail when the machine pauses.
- **Removed:** `GLTFModel.tsx`, 37 functions, constants and types that nothing used, and the `export` of what only its own file uses.

## Evidence

See [the evidence file](../reviews/TASK-079/evidence.md).

## Review and limitations

Self-reviewed by the author against the diff. No independent review.

- 46 files still have functions over the limits, counted in `eslint-suppressions.json`. Most draw characters and scenery.
- Unused exports are not checked by CI.

## Documentation impact

Required: yes. Updated the pages listed in section 14 of the spec.
