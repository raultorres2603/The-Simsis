# TASK-049 evidence — plaza stalls and geometry budget

Self-review, not independent: the initiative allows only two agents, so no fresh-context reviewer
ran. Raw JSON in [`json/`](json/), screenshots in [`screenshots/`](screenshots/).

## Setup

- **Baseline:** `main` at `ca4ff79` (TASK-045/046 merged), built in a temporary worktree, preview on
  port 4181.
- **After:** branch `feature/task-049-plaza-stalls-mall-geometry`, preview on port 4182. Run 1 used
  commit `41ced32` (tessellation, static merge, pipeline compile). Runs 2 to 5 used the final working
  tree (adds ground cells, warm compile for late content and the Low opt-out where noted).
- **Machine:** Intel Raptor Lake-S UHD iGPU (`integrated`) and NVIDIA RTX 5070 Laptop (`discrete`),
  Chrome 159 headless with hardware GL, 1440 × 900 CSS at DPR 2.
- **Driver:** `scripts/benchmark-fps.mjs`, production preview, `?adaptive=0` (fixed tier),
  `--no-blur`, 20 s sample after the script's warm-up. Baseline and after interleaved per tier and
  round, alternating which goes first.
- **Limits per tier:** FPS no more than 5% below baseline; p95 no more than 10% above baseline;
  every repeat checked, not only the median.
- **Caveat:** the screen was locked and other desktop apps were open, so absolute FPS moves between
  runs (Low on the iGPU went from 45 FPS to the 60 FPS vsync cap within one hour). Only same-run,
  interleaved pairs are compared.

## 1. Mall (run 1, 3 repeats, `json/mall/`)

The mall change is the tessellation by on-screen size (spec 4.3); later commits did not touch the
mall. Medians, FPS / p50 ms / p95 ms / max ms:

| GPU        | Tier   | Baseline                   | After                     | Verdict                                |
| ---------- | ------ | -------------------------- | ------------------------- | -------------------------------------- |
| integrated | Low    | 60.0 / 16.7 / 18.3 / 23.5  | 60.0 / 16.7 / 18.4 / 20.9 | pass (vsync cap)                       |
| integrated | Medium | 32.9 / 30.3 / 34.9 / 43.3  | 33.1 / 30.1 / 34.4 / 40.9 | pass                                   |
| integrated | High   | 17.9 / 55.2 / 63.0 / 68.4  | 19.6 / 50.6 / 56.5 / 65.9 | pass, +9.5% FPS                        |
| integrated | Ultra  | 13.4 / 74.4 / 86.3 / 100.6 | 16.0 / 62.4 / 68.8 / 72.1 | pass, +19.4% FPS                       |
| discrete   | High   | 18.1 / 55.1 / 61.0 / 67.1  | 19.7 / 50.2 / 56.1 / 61.1 | pass; r3 p95 67.2 against r3 base 68.8 |
| discrete   | Ultra  | 13.6 / 71.6 / 85.5 / 90.1  | 15.8 / 63.1 / 69.9 / 74.4 | pass, +16.2% FPS                       |

Frame triangles (dev build, debug hook, 8 s after load):

| Tier  | Baseline | After  | Change |
| ----- | -------- | ------ | ------ |
| High  | 4.05 M   | 2.53 M | −38%   |
| Ultra | 7.40 M   | 3.01 M | −59%   |

Mall draw calls are unchanged (1,382 High, 1,384 Ultra).

## 2. Plaza, all tiers (run 2, 3 repeats, `json/plaza-all-tiers/`)

Final code except that the static merge still ran on Low. Medians:

| GPU        | Tier   | Baseline FPS | After FPS | p95 ms (base → after) | Max frame ms (base → after) | Verdict                            |
| ---------- | ------ | ------------ | --------- | --------------------- | --------------------------- | ---------------------------------- |
| integrated | Low    | 44.7         | 42.2      | 25.6 → 26.0           | 31.4 → 29.7                 | **fail**, −5.6%, all repeats lower |
| integrated | Medium | 28.1         | 29.1      | 37.9 → 41.1           | 321 → 58                    | check: r3 p95 43.8                 |
| integrated | High   | 16.5         | 17.9      | 60.3 → 80.0           | 1,048 → 602                 | check: r2 p95 83.6, r3 80.0        |
| integrated | Ultra  | 13.9         | 14.9      | 71.3 → 72.4           | 1,216 → 719                 | pass                               |
| discrete   | High   | 16.6         | 18.8      | 94.8 → 57.5           | 872 → 548                   | pass                               |
| discrete   | Ultra  | 13.8         | 14.9      | 74.2 → 74.9           | 892 → 669                   | pass                               |

The Low failure led to the Low A/B below. The Medium and High p95 rises come from single repeats
and were re-run in section 4.

## 3. Low: bake on or off (run 3, 4 repeats, `json/low-merge-ab/`)

Phases interleaved per round: baseline, after (bake on), `nomerge` (bake off). FPS / p50 ms:

| Repeat | Baseline    | Bake on     | Bake off    |
| ------ | ----------- | ----------- | ----------- |
| r1     | 44.3 / 23.3 | 41.4 / 24.8 | 46.4 / 22.0 |
| r2     | 52.8 / 17.4 | 60.0 / 16.7 | 60.0 / 16.7 |
| r3     | 60.0 / 16.6 | 60.0 / 16.7 | 60.0 / 16.7 |
| r4     | 60.0 / 16.6 | 60.0 / 16.7 | 60.0 / 16.7 |

From r2 the iGPU reached the vsync cap, so only r1 (GPU-bound, like run 2) separates the phases: the
bake costs Low about 5%. The bake check itself was measured separately at 0.3 ms median, 0.6 ms
worst every 0.5 s, with no re-bake churn (93 batches on Low, 85 on High, unchanged over 15 s), so
the cost is in drawing, not in the check. Decision: `staticMerge` is off on Low.

## 4. Final build, Low, Medium, High (runs 4 and 5, 4 repeats)

Low (`json/low-final/`), bake off: FPS / p50 / p95 / max medians

| Phase    | FPS  | p50 ms | p95 ms | Max ms | Verdict          |
| -------- | ---- | ------ | ------ | ------ | ---------------- |
| Baseline | 60.0 | 16.6   | 18.9   | 25.1   |                  |
| After    | 60.0 | 16.6   | 18.4   | 24.8   | pass (vsync cap) |

Medium and High on the iGPU (`json/medium-high-final/`):

| Tier   | Baseline FPS | After FPS | p50 ms      | p95 ms      | Max ms       | Verdict                     |
| ------ | ------------ | --------- | ----------- | ----------- | ------------ | --------------------------- |
| Medium | 27.4         | 28.8      | 35.1 → 34.8 | 40.7 → 39.7 | 394.5 → 45.4 | pass                        |
| High   | 17.5         | 18.8      | 54.1 → 52.5 | 58.7 → 57.5 | 846 → 502    | pass on median; r1 p95 81.4 |

Per repeat, High after: r1 18.1 / 52.6 / 81.4 / 619.9, r2 19.1 / 51.6 / 57.2 / 493.7,
r3 18.9 / 52.4 / 57.7 / 506.9, r4 18.7 / 52.6 / 57.3 / 498.2. The r1 p95 is one repeat out of
four; the baseline r1 in the same round had a 63.1 ms p95. It is listed, not waved away.

Plaza draw calls (dev build, final code): Medium 1,072, High 1,076, Ultra 1,065, against 2,270 at
High on `main` (−53%). Plaza High triangles are unchanged (1.59 M).

## 5. Stall profile (plaza High, production build, 45 s with walking)

- `main`: first-seconds stalls of 0.8–1.6 s, made of synchronous `linkProgram` and
  `getProgramParameter` calls for the Ch21 body and hair and the tree bark programs.
- After the pipeline compile (4.2) and the warm compile (4.2a): those links are gone. One stall of
  about 0.5 s (High) to 0.7 s (Ultra) remains, made of links for unnamed
  `USE_SHADOWMAP`/`SHADOWMAP_TYPE_PCF` programs (shadow-pass depth materials of the skinned
  characters, not covered by `WebGLRenderer.compile`) and the first map uploads. Follow-up:
  [TASK-052](../../tasks/TASK-052.md).
- Uploading maps ahead of the first draw was tried twice and reverted: all at once gave a new 617 ms
  stall on High; one per frame gave a 134 ms `texSubImage2D` and more stalls.

## 6. Screenshots

Plaza High on the iGPU, baseline and after (run 1). The baked plaza looks the same apart from the moving
traffic:

- [`base-integrated-plaza-high-r1.webp`](screenshots/base-integrated-plaza-high-r1.webp)
- [`after-integrated-plaza-high-r1.webp`](screenshots/after-integrated-plaza-high-r1.webp)
- [`base-integrated-mall-ultra-r1.webp`](screenshots/base-integrated-mall-ultra-r1.webp)
- [`after-integrated-mall-ultra-r1.webp`](screenshots/after-integrated-mall-ultra-r1.webp)

## Verdict

- Mall: pass on every tier and both GPUs; Ultra triangles −59%.
- Plaza Low: the first version failed (−5.6%); fixed by turning the bake off on Low; final run passes
  at the vsync cap. Not measured GPU-bound with the final build.
- Plaza Medium and High: pass on medians, FPS +5% and +8%, worst frame −88% and −41%. One High repeat
  exceeds the p95 limit.
- Plaza Ultra and RTX: measured in run 2 only (before the Low opt-out, which does not change them).
- Not measured: other GPUs, 120 Hz displays, signed-in sessions with more remote players.
