# TASK-070 — Realistic eating and drinking

## Status

in-review

## Scope

Bites and sips per café item, believable carrying, and eating at café tables with a plate and cutlery, as
specified in [TASK-070](../specs/TASK-070-realistic-eating.md).

## What changed

- **Added:** `meals.ts` (portions and timing), `armRig.ts` and `mealLayer.ts` (arm poses), `mealMeshes.ts` (food
  that shrinks, plate, cutlery), the `dine` action, `motion=eat` and `motion=dine` in the character probe.
- **Changed:** protocol 6 with `player-action.itemId`; the finished toast appears after the last bite; Wave is
  blocked while eating; the café table's own cup stands to one side.
- **Removed:** the one-gesture eat and drink overlays, the composed seated eating clip and the hand-to-mouth
  fallback. Their three GLB files stay in the repository but are not loaded.

## Evidence

See [the evidence file](../reviews/TASK-070/evidence.md).

## Review and limitations

Two independent fresh-context reviewers (Pi `reviewer`, same model as the author) read the change at `cc021f6`:
no blocking finding, verdict "OK with notes". What they found and what was done is in the evidence file.

- Other players see an empty plate until the diner starts to eat, because the room learns the item from the
  consumed receipt. Someone who joins mid-meal sees the diner without a dish.
- Mouths do not open: the characters have no jaw bone.
- Shirts can show small gaps at the neck when a seated character leans over the table.

## Documentation impact

Required: yes. Updated the pages listed in section 14 of the spec.
