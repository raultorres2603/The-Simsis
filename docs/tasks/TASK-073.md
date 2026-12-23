# TASK-073 — Starter flats, streets and rent

## Status

in-review

## Scope

Every account rents a 65 m² flat at a fixed address, on a street shared with its neighbours, and pays the rent from its
payslips, as specified in [TASK-073](../specs/TASK-073-starter-flats-and-rent.md). Phase 2 of the
[neighbourhoods and homes](../game/roadmap.md#neighbourhoods-and-homes) plan.

## What changed

- **Added:** `homes`, `assign_home`, `street_residents`; the `street` and `house` maps, with private home rooms; nine
  pieces of home furniture; a gate from the plaza.
- **Changed:** `work_settle` takes the rent; the Home panel shows the real home; the map draws the new places.
- **Removed:** the illustrated rooms of the old Home panel.

## Evidence

See [the evidence file](../reviews/TASK-073/evidence.md).

## Review and limitations

Self-reviewed by the author against the diff. No independent review.

- Kitchen and bathroom are furniture only, and everyone has the same flat until phase 3.
- A player without a job pays no rent.

## Documentation impact

Required: yes. Updated the pages listed in section 14 of the spec.
