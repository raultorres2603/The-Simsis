# TASK-021 — Realistic ground and road modules (visual realism, phase 2 of 3)

## Status

specified — Specifier dispatched 2026-12-09 (`minimax-m4#high`) for
`docs/specs/TASK-021-ground-modules.md`. Branch: `feature/glb-ground-modules` (cut from `main`
after the TASK-019 handoff).

Depends on TASK-019, **merged** as `6a1991e` (PR #9, CI green 2026-12-09). Baseline at cut: 75
files / 16,524,878 B; frozen counters Low 942 calls / 177,654 tris, Medium 1,513 / 1,020,307,
High 1,506 / 1,018,319, Ultra 1,503 / 1,019,235; Medium+ scene-attached texture estimate
178,957,012 B (`docs/reviews/TASK-019/`).

## Goal

Second phase of the user-approved 2026-12-09 visual-realism direction: replace flat plane-based
ground detailing (grass plane, plaza discs/rings, `PathSegment` strips, ±19.2 roads in
`DistantScene.tsx`) with realistic curated modules — kerbed road sections, sidewalks, paving
tiles with real curbs/level breaks — from the 3dassets.dev CC0 catalogue, keeping photographic
WebP tiling where planes stay.

## Scope

- Curated GLB ground/road/sidewalk modules (example candidates from discovery: Japanese Street
  Road Section 512 tris / 4×8 m, with-gully variant, park path/lawn tiles 72–180 tris) with the
  same intake pipeline established in TASK-019.
- Plaza apron, curb lines, sidewalk ring, and the two roads rebuilt from validated modules;
  UV/tiling and decal rules for seams; drainage/gully details where visible.
- Walkability unchanged: colliders and `isWalkable()` semantics must not change; visual level
  breaks are cosmetic unless the spec proves otherwise.

## Out of scope

- Building replacement and plaza re-layout (TASK-022). Terrain heightmap/displacement (none —
  the plaza stays flat). Characters, props, foliage (TASK-019).

## Constraints

- Zero cost; same intake/license/verifier rules as TASK-019 (`agent-api` class, per-asset CC0,
  published-only, quantization/webp extensions only, same-origin derivatives).
- Shipped-asset budget: shares the TASK-019 raised cap family — this task must record its own
  +4 MiB request or run inside TASK-019 leftover headroom; the spec decides with measurements.
- Ground is the largest on-screen surface: texture steady/transient caps re-derived; draw calls
  must not grow linearly with tile count (batching/merging required).
- All artifacts in English; no gameplay/protocol changes.

## Dependencies

- TASK-019 merged (`6a1991e`): agent-api intake pipeline (allowlisted downloader + structural
  validator), `StagedGLB`/`InstancedGLB` scene patterns, verifier support for quantized GLBs,
  benchmark methodology, and post-TASK-019 frozen counter baselines.

## Spec

- `docs/specs/TASK-021-ground-modules.md` — not yet written.

## Documentation impact

- Required: yes
- Spec section: `docs/specs/TASK-021-ground-modules.md` §14 (pending)
- Docs updated/verified: pending
- Evidence: pending
- Reviewer result: pending

## Implementation

Pending assignment.

## Review

Pending.

## Verification

Pending.

## Open questions / blockers

- Whether curb height breaks conflict with the existing pathfinding grid (±13.5 bounds, 54×54) —
  spec decision.
