# TASK-046 evidence — adaptive graphics quality

Same machine, browser, scenario and caveats as [TASK-045](../TASK-045/evidence.md): Intel RPL-S iGPU
unless marked RTX, 1440 × 900 CSS at DPR 2, production preview, `--no-blur`, 30 s scenario (45 s for
`adaptive2-*`). Raw JSON in [`json/`](json/), screenshots in [`screenshots/`](screenshots/).

## 1. Per-effect A/B at High (`?gfxOps=<op>`, one op at a time)

Avg FPS / p50 ms. Baseline is the fixed High row from TASK-045 (mall 17.3 / 57.7, plaza 15–17 / 55–63).

| Op           | Mall        | Plaza                                          |
| ------------ | ----------- | ---------------------------------------------- |
| ssao-off     | 27.4 / 36.3 | 19.9 / 46.4 (repeats 24.6 / 37.2, 23.1 / 39.6) |
| dpr-1        | 28.4 / 35.0 | 29.6 / 31.8                                    |
| post-off     | 25.3 / 39.0 | 23.5 / 41.3                                    |
| bloom-off    | 18.7 / 53.0 | 17.1 / 54.4                                    |
| shadow-half  | 17.9 / 55.5 | 17.2 / 54.6                                    |
| hdri-off     | 17.8 / 55.9 | 19.0 / 52.5                                    |
| vignette-off | 17.8 / 55.8 | 13.9 / 67.2 (repeats 16.6 / 54.5, 14.8 / 63.1) |

SSAO and canvas resolution are the two large costs. Turning the whole composer off (`post-off`) is
slower than turning only SSAO off, because the no-composer path renders the scene with MSAA at full
backing size. Bloom, shadow size, HDRI and vignette are each within run-to-run noise.

## 2. Ladder floor and the rejected `lod-near` rung

High preset, `?gfxLevel=N`, two runs each (`r3-*.json`):

| Map   | Level 5 (all five rungs) | Level 6 (+ `lod-near`) |
| ----- | ------------------------ | ---------------------- |
| Plaza | 36.8, 37.2 FPS           | 37.4, 36.8 FPS         |
| Mall  | 34.9, 35.4 FPS           | 35.0, 35.1 FPS         |

`lod-near` saved nothing measurable and turned nearby trees into low-detail impostors
([`plaza-high-level6-lod-near-rejected.webp`](screenshots/plaza-high-level6-lod-near-rejected.webp)
vs [`plaza-high-level5-floor.webp`](screenshots/plaza-high-level5-floor.webp)), so it was removed from
the ladder and kept as an A/B-only op.

## 3. Adaptive quality on (`?adaptive=1`)

Final ladder (5 rungs), `r4-*.json`, with the controller state read at the end of the run:

| Scene            | Fixed preset FPS | Adaptive avg FPS | p50 ms | p95 ms | Level at end |
| ---------------- | ---------------- | ---------------- | ------ | ------ | ------------ |
| Plaza Ultra      | 12.9–13.6        | 40.3             | 21.3   | 33.3   | 5 / 5        |
| Mall High        | 17.2–17.3        | 38.4             | 24.2   | 37.4   | 5 / 5        |
| Plaza Ultra, RTX | 54.4             | 54.1             | 16.7   | 20.0   | 0 / 5        |
| Mall Ultra, RTX  | 60.0             | 60.0             | 16.7   | 18.7   | 0 / 5        |

The averages include the 10–15 s the controller spends stepping down from level 0. On the RTX the
controller correctly never moved.

Earlier rounds with the six-rung prototype ladder (`adaptive-*.json` 30 s, `adaptive2-*.json` 45 s):

| Scene        | Round 1 FPS | Round 2 FPS / p50 ms | Round 2 level |
| ------------ | ----------- | -------------------- | ------------- |
| Plaza Medium | 30.0        | 33.6 / 28.1          | 0 / 5         |
| Plaza High   | 34.3        | 37.2 / 24.0          | 6 / 6         |
| Plaza Ultra  | 31.5        | 36.7 / 24.0          | 6 / 6         |
| Mall Medium  | 28.2        | 34.4 / 28.7          | 0 / 5         |
| Mall High    | 32.6        | 41.0 / 22.6          | 6 / 6         |
| Mall Ultra   | 25.4        | 32.3 / 28.7          | 6 / 6         |

Medium already meets its 30 FPS goal at level 0 on both maps, so it does not step down.

## 4. Visual cost

The deepest rung keeps the preset's textures, materials, HDRI, fog, foliage and characters. It loses
SSAO contact shading, bloom, half the shadow-map resolution and renders at DPR 1 (upscaled). See
[`plaza-ultra-adaptive-end.webp`](screenshots/plaza-ultra-adaptive-end.webp),
[`mall-high-adaptive-end.webp`](screenshots/mall-high-adaptive-end.webp) and the fixed-preset shots in
[TASK-045](../TASK-045/screenshots/).

## 5. Review

Self-review by the implementing agent, **not independent** (the initiative forbids extra agents).
Checked: runtime DPR changes resize the composer (the EffectComposer frame loop compares
`gl.getPixelRatio()`), toggling SSAO rebuilds the composer behind the existing ready gate, React state
changes only on a level change, `?gfxLevel`/`?gfxOps` disable the controller so probes are stable, the
debug global and the visibility listener are removed on unmount, Low never adapts.

## 6. Not measured

Long sessions (oscillation over minutes), real 120 Hz displays, other GPUs, and the time to recover
after a heavy scene ends.
