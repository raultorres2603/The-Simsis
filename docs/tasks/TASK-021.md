<<<<<<< HEAD
# TASK-021 — Realistic ground and road modules (visual realism, phase 2 of 3)

## Status

draft — queued behind TASK-019 (spec not yet written).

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

- TASK-019 (intake utility, verifier support for quantized GLBs, LOD/benchmark methodology).

## Spec

- `docs/specs/TASK-021-ground-modules.md` — not yet written.
=======
# TASK-021 — GLB building replacement and plaza re-layout (visual realism, phase 3 of 3)

## Status

draft — queued behind TASK-019 and TASK-020 (spec not yet written).

## Goal

Third phase of the user-approved 2026-12-09 visual-realism direction. Per the user's explicit
decision, buildings are **fully replaced** with realistic CC0 GLB building kits (not a hybrid on
the current layout): the café, residence, house, and distant skyline become curated GLB
structures, and plaza placements, colliders, interactables, and paths are **re-authored to fit
them**.

## Scope

- Building kit selection (candidates found in discovery: modular shopfront bays — bookshop /
  laundrette / shutter bays, 2.2k–3.3k tris each; apartment/canal house fronts ~6.3k tris;
  Greek island cube houses ~4.5k tris; roof/wall/slab modules) via the TASK-019 intake pipeline.
- Re-layout of `packages/game-config/src/world.ts` (`COLLIDERS`, `BENCH_TRANSFORMS`, café tables,
  playground zone) and `interactables.ts` seat profiles to match the new footprints; pathfinding
  grid regeneration; minimap illustration update if the silhouette changes.
- Café identity preserved in-world (awning/signage/terrace) using new geometry plus existing
  i18n keys — no new user-facing copy without `@the-simsis/game-config`.
- Distant skyline rebuilt from cheap LOD shells; camera framing re-checked at ortho zoom 48.

## Out of scope

- Anything cost-bearing, new providers outside the registry, character changes, network protocol
  changes, server-side room logic (DO validation stays; admission unchanged).

## Constraints

- Zero cost; same intake/license/verifier rules as TASK-019 (per-asset CC0, published-only,
  quantization/webp only, same-origin, no runtime CDN calls).
- Biggest geometry jump of the three phases: its own explicit per-phase budget request (asset
  bytes, triangles, draw calls, texture memory) approved by the user before implementation —
  the TASK-019/020 +4 MiB raises do not automatically cover this task.
- Server authority unchanged: DO movement clamps/colliders must stay consistent with the new
  `world.ts`; client colliders remain derived from shared config, never browser-authored.
- i18n keys and HUD contracts unchanged; positions of interactive objects may move but their ids
  and network semantics must not break (no emote/save corruption from renamed ids — spec must
  prove id stability or version the change).
- All artifacts in English.

## Dependencies

- TASK-019 (intake pipeline) and TASK-020 (ground modules the buildings sit on).

## Spec

- `docs/specs/TASK-021-glb-buildings.md` — not yet written.
>>>>>>> 7b7096d3c8bb784a68aa1a3a74c569c447abbe24

## Documentation impact

- Required: yes
<<<<<<< HEAD
- Spec section: `docs/specs/TASK-021-ground-modules.md` §14 (pending)
- Docs updated/verified: pending
=======
- Spec section: `docs/specs/TASK-021-glb-buildings.md` §14 (pending)
- Docs updated/verified: pending (expected: `docs/game/world.md`, `docs/game/art-bible.md`,
  `docs/technical/assets-licensing.md`, `docs/technical/rendering-performance.md`, networking doc
  if collider sync notes change, `docs/game/roadmap.md`)
>>>>>>> 7b7096d3c8bb784a68aa1a3a74c569c447abbe24
- Evidence: pending
- Reviewer result: pending

## Implementation

Pending assignment.

## Review

<<<<<<< HEAD
Pending.

## Verification

Pending.

## Open questions / blockers

- Whether curb height breaks conflict with the existing pathfinding grid (±13.5 bounds, 54×54) —
  spec decision.
=======
Pending. Reviewer effort expected `#max` (layout/collision/security-adjacent).

## Verification

Pending. Required: full gate, container cold start + smoke, interaction walkthrough (sit, bench,
café table, menu board, playground zone), matched benchmark.

## Open questions / blockers

- Which building kit family best matches the Sims-like warm plaza after TASK-019/020 land.
- Whether DO-side collider data needs a version bump when the layout changes.
>>>>>>> 7b7096d3c8bb784a68aa1a3a74c569c447abbe24
