# TASK-077 — Home editor: walls, paint, floors and ceilings

## Status

in-review

## Scope

Second of four deliveries of the interior editor: every account has its own inner walls, doors and finishes, and pays for the
changes with the ticket of the editor, as specified in [TASK-077](../specs/TASK-077-walls-and-finishes.md).

## What changed

- **Added:** `homes.structure`, `home_works`, `home_works_cost`; `structure` in `home-save` and `home-saved` (protocol 10); the works
  mode of the editor with partitions, doors, 82 finishes and a view from below; three CC0 materials.
- **Changed:** the room and the browser walk by the walls of each home; the map of the flat shows them; the editor offers new
  furniture a place that shuts nothing in.
- **Removed:** the fixed walls and floors of the flat.

## Evidence

See [the evidence file](../reviews/TASK-077/evidence.md).

## Review and limitations

Self-reviewed by the author against the diff. No independent review.

- The camera never turns: the finish of the walls that face away from it is paid with its room and not seen.
- Windows and the front door cannot be moved.
- With the WebGPU trial the cards show a colour instead of a picture.

## Documentation impact

Required: yes. Updated the pages listed in section 14 of the spec.
