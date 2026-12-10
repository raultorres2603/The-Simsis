# TASK-021 — Realistic ground and road modules (visual realism, phase 2 of 3)

## Status

amended — implementation-ready. Spec approved by the Orchestrator 2026-12-09:
`docs/specs/TASK-021-ground-modules.md` (READY, 28 acceptance criteria, §14 complete), then
**§15 Amendment 1** (Orchestrator, 2026-12-10) refreshed the baseline after TASK-023/024 merged
(PR #11, `e6c3285`): 76 files / 16,750,970 B tree, three-pass frozen counters, recomputed AC-17/AC-18
caps, the 195,734,228 B enforced texture ceiling with 13,981,012 B headroom, the TASK-023 §4.9
hand-off (`east-2` fig clearance `0.266`), the `FOLIAGE_GROUND_SINK` rule, and the TASK-026
per-swap-churn exclusion. Implementation follows §15 as an overlay.
Branch: `feature/glb-ground-modules` (cut fresh from `main` @ `e6c3285`; the earlier PR #11 use of
that name was merged and its remote branch deleted).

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
- Spec section: `docs/specs/TASK-021-ground-modules.md` §14
- Docs to update (from §14): `docs/technical/assets-licensing.md` (inventory + TASK-021 intake
  record), `docs/technical/rendering-performance.md` (additive composition, caps, benchmarks),
  `docs/technical/testing.md` (intake/visual-fit/benchmark commands), `docs/game/world.md`,
  `docs/game/art-bible.md`, `docs/game/roadmap.md`, `THIRD_PARTY_NOTICES.md`,
  `docs/tasks/TASK-021.md`, new `docs/reviews/TASK-021/**` evidence.
- Explicitly untouched: `docs/art-direction.md`, handbook, `docs/reference/**`, ADRs, templates,
  portal/README, TASK-016/017/018/019 records.
- Docs updated/verified: pending implementation
- Evidence: `npx pnpm docs:check` pending (spec file itself: OK — 110 docs, 0 warnings)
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
