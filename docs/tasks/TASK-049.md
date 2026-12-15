# TASK-049 — Plaza Frame Stalls and Mall Geometry Budget

## Status

Implemented on branch `feature/task-049-plaza-stalls-mall-geometry`. Not merged, not deployed. Spec:
[`docs/specs/TASK-049-plaza-stalls-and-geometry-budget.md`](../specs/TASK-049-plaza-stalls-and-geometry-budget.md).
Evidence: [`docs/reviews/TASK-049/evidence.md`](../reviews/TASK-049/evidence.md).

## Goal

- Find and remove the 0.8–1.6 s plaza stalls.
- Bring mall Ultra down from about 7.2 M triangles without changing how the mall looks.
- Reduce plaza draw calls (about 2,200 at Medium to Ultra).

## Scope delivered

- Root cause: shader programs compiled at boot for the canvas, while Medium and above draw into the
  composer's buffer, so they relinked on the first visible frame. `compileForPipeline()` compiles
  for the target that draws.
- `useWarmCompile()` links late-loading characters and instanced trees off the main thread before
  their first draw.
- Mall tessellation by on-screen size on High and Ultra: Ultra 7.40 M → 3.01 M triangles, High
  4.05 M → 2.53 M, mall Ultra +16–19% FPS.
- `<StaticMerge>` bakes the hand-built plaza props per material, shadow flags and 20 m ground cell
  on Medium and above: plaza High 2,270 → 1,076 draw calls.
- Dev-only `geometryBreakdown()` diagnostic.

## Decisions

- Static merge is off on Low: measured about 5% slower there when GPU-bound.
- Texture pre-upload was tried twice and reverted; it moved or multiplied the hitch.
- Ground cells keep frustum and shadow-cascade culling for baked props.

## Not verified here

- A remaining 0.5–0.7 s first-seconds stall on High and Ultra (shadow-pass depth programs of skinned
  characters and first map uploads), tracked in [TASK-052](TASK-052.md).
- Low with the final build when GPU-bound (the final run hit the vsync cap).
- Other GPUs, 120 Hz displays, sessions with many remote players. No independent review.

## Documentation impact

- Required: yes
- Docs updated/verified: this record, the spec, `docs/reviews/TASK-049/evidence.md`,
  `docs/technical/rendering-performance.md`, `docs/tasks/TASK-052.md`.
- Reviewer result: self-review, not independent; checks listed in the evidence file.
