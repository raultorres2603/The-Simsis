# TASK-049 — Plaza Frame Stalls and Mall Geometry Budget

## Status

Planned. Root cause not yet known.

## Goal

- Find and remove the periodic 0.8–1.6 s stalls in the plaza. They appear on main and on this branch,
  on the Intel iGPU and on the RTX 5070, and never in the mall, so they are not fill-rate bound.
- Bring mall Ultra down from 7.16 M triangles (1.8 × High) with instancing, merged static geometry and
  distance LOD, without changing how the mall looks at the default camera.
- Reduce plaza draw calls (about 2,200 at Medium to Ultra, twice the mall).

## Scope

Chrome performance trace of a plaza stall, then a single root-cause fix with a regression benchmark
(max frame time under 100 ms on the Intel iGPU at Low).

## Documentation impact

- Required: yes
- Docs updated/verified: `docs/technical/rendering-performance.md`.
- Reviewer result: pending.
