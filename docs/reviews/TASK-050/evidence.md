# TASK-050 evidence — half-resolution ambient occlusion

Self-review, not independent: the initiative allows only two agents, so no fresh-context reviewer
ran. Raw JSON in [`json/`](json/), screenshots in [`screenshots/`](screenshots/).

## Setup

- **Baseline:** `feature/task-049-plaza-stalls-mall-geometry` at `43f1e51` (TASK-050 is stacked on
  TASK-049 because both edit `GraphicsConfig.ts`), built in a temporary worktree, preview on port 4181.
- **After:** branch `feature/task-050-cheaper-ssao` working tree, preview on port 4182.
- **Machine:** Intel Raptor Lake-S UHD iGPU (`integrated`, ANGLE OpenGL ES 3.2), Chrome headless
  with hardware GL, 1440 × 900 CSS at DPR 2. The discrete GPU was not measured.
- **Driver:** `scripts/benchmark-fps.mjs`, production preview, `?adaptive=0` (fixed tier),
  `--no-blur`, 20 s sample after the script's warm-up. Baseline and after interleaved per tier and
  map, the first phase alternating per round.
- **Matrix:** plaza and mall × Medium, High, Ultra × 3 repeats × 2 phases = 36 runs, 36 files.
  Low has no post-processing and is unaffected. Ultra keeps full-resolution SSAO, so it is the
  unchanged control.
- **Limits per tier:** FPS no more than 5% below baseline; p95 no more than 10% above baseline;
  every repeat checked.
- **Quiet machine:** the other agent's browser run finished before the first run and it was asked
  not to start GPU work until the end.

## Results

Medians, FPS / p50 ms / p95 ms / max ms:

| Map   | Tier   | Baseline                   | After                      | FPS change | Verdict           |
| ----- | ------ | -------------------------- | -------------------------- | ---------- | ----------------- |
| plaza | Medium | 28.1 / 35.2 / 41.9 / 53.6  | 37.0 / 27.3 / 31.7 / 41.6  | +31.7%     | pass              |
| plaza | High   | 18.5 / 52.4 / 59.5 / 544.5 | 22.7 / 42.6 / 49.8 / 469.9 | +22.7%     | pass              |
| plaza | Ultra  | 14.6 / 67.4 / 73.8 / 555.0 | 14.6 / 67.2 / 80.9 / 598.2 | 0.0%       | control, see note |
| mall  | Medium | 32.6 / 30.5 / 35.7 / 41.7  | 41.2 / 24.2 / 28.4 / 33.6  | +26.4%     | pass              |
| mall  | High   | 19.4 / 51.4 / 57.0 / 63.1  | 24.8 / 39.8 / 46.0 / 51.9  | +27.8%     | pass              |
| mall  | Ultra  | 15.8 / 63.3 / 74.8 / 86.8  | 15.7 / 63.6 / 71.4 / 93.4  | −0.6%      | control, see note |

Raw per repeat, FPS / p50 / p95 / max:

| Map / tier   | Phase    | r1                         | r2                         | r3                         |
| ------------ | -------- | -------------------------- | -------------------------- | -------------------------- |
| plaza Medium | baseline | 26.0 / 38.3 / 47.2 / 53.6  | 29.0 / 34.0 / 41.9 / 66.5  | 28.1 / 35.2 / 41.8 / 48.6  |
| plaza Medium | after    | 35.4 / 27.7 / 35.4 / 41.6  | 40.0 / 24.2 / 31.7 / 47.9  | 37.0 / 27.3 / 29.8 / 37.8  |
| plaza High   | baseline | 18.5 / 52.4 / 59.5 / 544.5 | 15.5 / 62.9 / 75.5 / 540.5 | 18.7 / 52.4 / 57.8 / 551.9 |
| plaza High   | after    | 23.6 / 41.6 / 46.1 / 469.9 | 20.4 / 47.6 / 58.6 / 579.0 | 22.7 / 42.6 / 49.8 / 446.8 |
| plaza Ultra  | baseline | 15.0 / 63.9 / 71.9 / 693.5 | 14.1 / 69.0 / 81.1 / 551.0 | 14.6 / 67.4 / 73.8 / 555.0 |
| plaza Ultra  | after    | 14.7 / 64.4 / 80.9 / 665.1 | 13.8 / 69.0 / 91.8 / 598.2 | 14.6 / 67.2 / 74.6 / 543.3 |
| mall Medium  | baseline | 34.7 / 28.7 / 32.1 / 38.0  | 32.1 / 30.9 / 37.7 / 51.8  | 32.6 / 30.5 / 35.7 / 41.7  |
| mall Medium  | after    | 43.3 / 23.0 / 26.3 / 32.4  | 41.1 / 24.2 / 29.0 / 40.4  | 41.2 / 24.2 / 28.4 / 33.6  |
| mall High    | baseline | 20.7 / 48.0 / 53.4 / 59.1  | 18.1 / 54.2 / 65.6 / 102.2 | 19.4 / 51.4 / 57.0 / 63.1  |
| mall High    | after    | 26.3 / 37.8 / 42.5 / 45.2  | 24.8 / 40.1 / 46.0 / 51.9  | 24.8 / 39.8 / 46.3 / 54.9  |
| mall Ultra   | baseline | 16.1 / 60.7 / 74.8 / 86.8  | 14.7 / 67.0 / 80.3 / 98.3  | 15.8 / 63.3 / 70.5 / 78.4  |
| mall Ultra   | after    | 16.2 / 60.2 / 69.9 / 93.4  | 13.4 / 74.5 / 82.9 / 94.6  | 15.7 / 63.6 / 71.4 / 80.3  |

**Ultra note.** Ultra runs the same code path in both builds (`ssaoResolutionScale: 1` passes no
`resolutionScale` to the composer, exactly as before). Its r2 after runs (13.8 and 13.4 FPS) miss the
5% limit against the baseline median, but the r2 baseline runs dropped in the same round (14.1 and
14.7 FPS), and r1 and r3 match within 2%. This is round-to-round drift, not a regression.

**Max frame.** The plaza max frame of about 0.5 s on High and Ultra is the first-seconds program
stall tracked in [TASK-052](../../tasks/TASK-052.md); it is present in both builds.

## Visual check

Centre crops at High, baseline left, after right, 1440 × 900 at DPR 1:

- [`screenshots/ssao-plaza-high-base-vs-after.webp`](screenshots/ssao-plaza-high-base-vs-after.webp)
- [`screenshots/ssao-mall-high-base-vs-after.webp`](screenshots/ssao-mall-high-base-vs-after.webp)

Contact shadows under benches, planters and the fountain rim stay; no halo or blocky edge is visible
at the isometric zoom. Whole-frame RMSE between baseline and after is 2.5–3.1% on every map and tier,
which includes animated water, characters and chat bubbles.

## Verdict

Pass on Medium and High for both maps; Ultra unchanged. Low not affected (no post-processing). The
discrete GPU was not measured.
