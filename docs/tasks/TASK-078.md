# TASK-078 — What is around the flat, and no ceilings

## Status

in-review

## Scope

The flat shows its real place around it, dark and out of focus, and can no longer decorate ceilings, as specified in
[TASK-078](../specs/TASK-078-flat-surroundings.md).

## What changed

- **Added:** the street, the storey and the courtyard around the flat, by building, floor and door; the balcony and awning of the
  player outside the window; `building` and `unit` in the visual probe.
- **Changed:** the windows of the flat are open holes; `HomeStructure` has five layers (protocol 11); the façade, the balcony and
  the list of residents are shared by the street and the flat.
- **Removed:** the ceilings of TASK-077: tab, eight finishes, view from below, prices and database layer.

## Evidence

See [the evidence file](../reviews/TASK-078/evidence.md).

## Review and limitations

Self-reviewed by the author against the diff. No independent review.

- No flat faces only the courtyard: the façades have the five balconies on the street.
- The surroundings do not move, and look the same at any hour.
- The WebGPU trial could not be seen: its device is lost on the machine used.

## Documentation impact

Required: yes. Updated the pages listed in section 14 of the spec.
