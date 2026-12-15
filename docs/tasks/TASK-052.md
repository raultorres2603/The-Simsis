# TASK-052 — First-Draw Shadow Program Stall

## Status

Planned. Follow-up from [TASK-049](TASK-049.md).

## Goal

Remove the remaining 0.5 s (High) to 0.7 s (Ultra) stall in the first seconds of the plaza on the
Intel iGPU and the RTX 5070.

## Known facts

- A production stall profile after TASK-049 shows synchronous links of programs without a material
  name, with the defines `USE_SHADOWMAP` and `SHADOWMAP_TYPE_PCF`, and of one program with no
  defines, plus the first `texImage2D` uploads of the character maps.
- These are most likely the shadow-pass depth materials of the skinned characters, which three.js
  creates inside `WebGLShadowMap` on the first shadow render. `WebGLRenderer.compile` and
  `compileAsync` do not create them.
- Evidence: [`docs/reviews/TASK-049/evidence.md`](../reviews/TASK-049/evidence.md), section 5.

## Plan

1. Confirm the program names with the stall profiler (hook `linkProgram`, record the
   material type and `SKINNING` define).
2. Warm the depth variants before the first draw: render the late subtree once into a 1 × 1 shadow
   target while it is hidden from the main view, or give skinned meshes an explicit
   `customDepthMaterial` built and compiled with `compileAsync`.
3. Treat map uploads separately and change them only where a profile shows a gain: TASK-049
   measured that pre-uploading with `initTexture` (all at once or one per frame) made it worse.
4. Matched benchmark, plaza High and Ultra, max frame time below 150 ms as the target.

## Documentation impact

- Required: yes
- Docs updated/verified: `docs/technical/rendering-performance.md` when done.
- Reviewer result: pending.
