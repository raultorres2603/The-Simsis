# TASK-086 — Terraces that can be walked on and furnished

## Status

in-review

## Scope

The rule that the owner asked for in the generation of homes: a terrace or balcony is playable, is reached from the living room or the
main bedroom, and takes furniture when it is big enough. Applied to the only flat model there is, as specified in
[TASK-086](../specs/TASK-086-playable-terraces.md).

## What changed

- **Added:** a terrace of 5.5 × 1.75 m in every flat, with a glazed door in the bedroom; furniture on it, with every tool of the
  editor, the workers and the assembly; its name on the plan; the rule in `AGENTS.md`; protocol 14.
- **Changed:** balconies are deeper on the façades, with clay floors, and the one of the third floor is like the others; the bed, the nightstand and the
  wardrobe of a new flat make way for the door; the window of the bedroom is narrower; the wall over the terrace goes away while the terrace is used;
  the number of each building is beside its door, and the gate to the plaza stands 80 cm further out, so that the balconies hide neither.
- **Fixed in review:** a home from before with two walls in front of the new door could not be saved, and the migration moved the
  bedroom furniture of homes with changed walls.
- **Removed:** the picture on the bedroom wall, where the door is now.

## Evidence

See [the evidence file](../reviews/TASK-086/evidence.md).

## Review and limitations

Self-reviewed by the author against the diff, so not independent. Limits are in the evidence.

## Documentation impact

Required: yes. Updated the pages listed in section 14 of the spec.
