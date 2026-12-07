# TASK-013: Move the plaza flower bed so every bench seat is usable

## Status

draft — queued (user decision 2026-12-07)

## Goal

TASK-011 made sit contact points physical: the avatar must reach a contact point within 0.35 units of
the seat before the sit clip starts. The north-east flower bed at `(4.8, 4.8)` now blocks every legal
contact for **bench-2 seat 2**, so that seat is marked unsittable. The user chose to **move the flower
bed** instead of accepting a 2-of-3 seat bench.

## Scope

- Relocate the flower bed that blocks bench-2 seat 2 (catalog `bench-2`, transform at `(-4.9, 6.5)`
  rotated `2.5`), or relocate the offending cluster, so a legal contact point exists for all three
  seats.
- Keep the plaza composition intact: no new prop, no new asset, no change to pathing corridors, and no
  overlap with bench-1, the café path, or the fountain ring.
- Update the derived collider in `packages/game-config/src/world.ts`, the bed position used by
  `apps/web/src/game/scene/StreetFurniture.tsx`, and any pathfinding/world test fixture whose expected
  path changes.
- Re-enable `bench-2` seat 2 (`sittable: true`) in `packages/game-config/src/interactables.ts` and
  prove the contact point resolves within the 0.35 bound.
- Record the before/after seat availability in `docs/reviews/TASK-013/evidence.md`, with a browser
  screenshot of all three seats occupied or seat-verified.

## Out of scope

- New furniture, new actions, new meshes or textures.
- Changing `MAX_SETTLE_DISTANCE`, the contact rule, or the collider model (TASK-011 owns those and the
  user approved the current values).

## Constraints

- Server authority and protocol unchanged; `PROTOCOL_VERSION` stays 1.
- No new dependencies, zero cost, no new assets (so the asset inventory stays 20 files / 11.57 MiB).
- Documentation impact must be recorded in spec §14; expected updates are `docs/game/world.md`,
  `docs/game/controls.md` (seat availability wording), and `docs/technical/rendering-performance.md`
  only if the collider set changes the nav grid statistics.

## Dependencies

- TASK-011 (approved 2026-12-07) — the contact rule that exposed the blockage.

## Spec

To be created by the Specifier at `docs/specs/TASK-013-flower-bed-placement.md`.

## Documentation impact

- Required: pending spec §14
- Docs updated/verified: pending
- Evidence: pending (`corepack pnpm docs:check`)
- Reviewer result: pending

## Implementation

Pending.

## Review

Pending.

## Verification

Pending. Must include a browser assertion that all three bench-2 seats accept a sit with travel ≤ 0.35.

## Open questions / blockers

- Preferred destination for the flower bed: mirrored inward (e.g. `(5.6, 5.6)`), swapped with the
  adjacent bush, or moved along the path edge. The Specifier should propose one with a geometry
  rationale; the user approves before implementation.
