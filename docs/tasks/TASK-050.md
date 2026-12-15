# TASK-050 — Cheaper Ambient Occlusion

## Status

Implemented on `feature/task-050-cheaper-ssao` (stacked on TASK-049). Lighting and PBR tuning moved
to [TASK-053](TASK-053.md).

## Goal

SSAO is the largest single cost on integrated GPUs (High mall 17.3 → 27.4 FPS without it). Make it
cheaper so fewer players lose it.

## Scope delivered

- `GraphicsConfig.ssaoResolutionScale`: Low 1 (no SSAO), Medium 0.5, High 0.5, Ultra 1.
- Below 1, `GraphicsEffects` passes the scale to `EffectComposer`, which adds a
  `DepthDownsamplingPass`; the `SSAO` effect inherits the scale and upsamples depth-aware (its
  default). The composer normal pass, a second full scene render, is resized to the same scale.
- Ultra keeps full-resolution SSAO, so the top tier does not lose quality.
- Sample counts are unchanged (Medium 8, High 16): the resolution cut alone met the goal and did not
  move the look.

## Decisions

- Half resolution instead of fewer samples: the cost of SSAO and the normal pass scales with pixels;
  fewer samples add visible noise at the isometric zoom.
- The adaptive ladder (TASK-046) keeps its `ssao-off` rung; with cheaper SSAO it fires less often.
- Lighting, shadow cascades and PBR ranges are a visual-identity change that needs approved
  screenshots against `docs/art-direction.md`, so they are TASK-053 and not part of this cost change.

## Results

Integrated GPU, matched interleaved benchmark, 3 repeats, medians
([evidence](../reviews/TASK-050/evidence.md)):

| Map   | Tier   | Baseline FPS | After FPS | Change |
| ----- | ------ | ------------ | --------- | ------ |
| plaza | Medium | 28.1         | 37.0      | +31.7% |
| plaza | High   | 18.5         | 22.7      | +22.7% |
| mall  | Medium | 32.6         | 41.2      | +26.4% |
| mall  | High   | 19.4         | 24.8      | +27.8% |

Ultra is unchanged (same code path); Low has no post-processing.

## Not verified

- Discrete GPU (RTX 5070) not measured.
- Visual check covers High centre crops of both maps; no player-facing review yet.

## Documentation impact

- Required: yes
- Docs updated/verified: `docs/technical/rendering-performance.md` (TASK-050 section),
  `docs/reviews/TASK-050/evidence.md`, this record, new `docs/tasks/TASK-053.md`.
- Reviewer result: self-review, not independent (two-agent initiative). Lint, typecheck, unit tests
  and `pnpm check` pass; benchmark pass on Medium and High.
