# TASK-053 — Sun, Sky Light and Shadow Cascade Tuning

## Status

Planned. Follow-up split out of [TASK-050](TASK-050.md), which shipped only the cheaper ambient
occlusion.

## Goal

Tune the lighting for the fixed isometric camera without lowering the visual ambition:

- Sun direction, intensity and colour against the sky light, per map (plaza, mall).
- Shadow camera frustum and map size per tier so texel density follows the isometric view instead
  of a fixed box.
- PBR roughness and metalness ranges reviewed against `docs/art-direction.md`.

## Why it is separate

Lighting is a visual-identity change. `docs/art-direction.md` is read-only without approval, so the
target look needs a side-by-side screenshot set approved by the project owner before any value
changes. TASK-050 is a pure cost change and must not move the look.

## Plan

1. Capture plaza and mall screenshots on every tier at fixed times of day (baseline set).
2. Propose value changes with before/after screenshots; get approval.
3. Fit the directional shadow frustum to the visible ground area of the isometric camera; measure
   shadow-map texel density and the shadow pass cost with the stall profiler and matched benchmarks.
4. Matched interleaved benchmark (Medium, High, Ultra on the integrated GPU), no tier slower than 5 %.

## Documentation impact

- Required: yes
- Docs updated/verified: `docs/technical/rendering-performance.md` when done.
- Reviewer result: pending.
