# TASK-074 — Wall view and doors in the flat

## Status

in-review

## Scope

The player chooses how the inner walls of the flat are drawn, the doors are visible, full walls make way for the
character, and the account keeps the choice, as specified in [TASK-074](../specs/TASK-074-wall-view.md).

## What changed

- **Added:** `profiles.wall_view`; doors with frames and leaves that open; full inner walls that fade in front of the
  character; the picker of the Home panel and the button inside the flat.
- **Changed:** the cap of the half walls is white like the skirting and the frames, not dark wood, so the three are one
  line; the account save includes the wall view.
- **Removed:** nothing.

## Evidence

See [the evidence file](../reviews/TASK-074/evidence.md).

## Review and limitations

Self-reviewed by the author against the diff. No independent review.

- The view applies to the inner walls only; the outer ones keep their look.
- Doors are drawings: they do not block, lock or sound.
- Full walls keep their shadow while they are faded; on Low it shows as a grey patch on the floor.

## Documentation impact

Required: yes. Updated the pages listed in section 14 of the spec.
