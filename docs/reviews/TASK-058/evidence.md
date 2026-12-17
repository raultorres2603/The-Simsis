# TASK-058 evidence — reflections, glass and water

Raw JSON in [`json/`](json/), screenshots in [`screenshots/`](screenshots/).

## Setup

- **Baseline:** `main` at `c917973`, built in a temporary worktree, production preview on port 4181.
- **After:** branch `feature/reflections-water-materials` working tree, production preview on port 4182.
- **Machine:** Intel Raptor Lake-S UHD integrated GPU (`integrated`, ANGLE OpenGL ES 3.2), headless
  Chromium 159 with hardware GL (`--require-hardware`), 1440 × 900 CSS at DPR 2. The discrete GPU
  was not measured.
- **Driver:** `scripts/benchmark-fps.mjs`, `?adaptive=0` (fixed tier), `--no-blur`, 20 s sample.
  Baseline and after interleaved per map and tier, 3 rounds.
- **Matrix:** plaza and mall × Low, Medium, High, Ultra × 3 repeats × 2 phases = 48 runs. Low and
  Medium have no planar pass and are controls. The upper mall floor (`mall1`) was captured for
  screenshots only (one 6 s run per tier and phase).
- **Limits per tier:** average FPS no more than 10 % below baseline, p95 frame time no more than 15 %
  above baseline (medians).

## Results

Medians, FPS / p50 ms / p95 ms / max ms:

| Map   | Tier   | Baseline                   | After                      | FPS change | p95 change | Verdict |
| ----- | ------ | -------------------------- | -------------------------- | ---------- | ---------- | ------- |
| plaza | Low    | 60.0 / 16.7 / 18.7 / 23.3  | 60.0 / 16.7 / 18.3 / 24.6  | 0.0 %      | −2.1 %     | pass    |
| plaza | Medium | 39.4 / 25.2 / 29.1 / 48.3  | 39.1 / 25.2 / 32.7 / 37.1  | −0.8 %     | +12.4 %    | pass    |
| plaza | High   | 26.9 / 36.2 / 40.1 / 517.5 | 25.2 / 38.2 / 42.9 / 495.3 | −6.3 %     | +7.0 %     | pass    |
| plaza | Ultra  | 16.2 / 58.1 / 67.9 / 674.1 | 15.8 / 62.1 / 69.1 / 557.4 | −2.5 %     | +1.8 %     | pass    |
| mall  | Low    | 60.0 / 16.7 / 17.9 / 21.1  | 60.0 / 16.7 / 17.8 / 21.4  | 0.0 %      | −0.6 %     | pass    |
| mall  | Medium | 43.5 / 23.0 / 25.2 / 31.2  | 43.5 / 23.0 / 25.4 / 32.3  | 0.0 %      | +0.8 %     | pass    |
| mall  | High   | 26.5 / 37.7 / 40.5 / 46.3  | 26.6 / 37.5 / 40.6 / 45.3  | +0.4 %     | +0.2 %     | pass    |
| mall  | Ultra  | 16.9 / 59.1 / 63.8 / 69.1  | 15.6 / 64.3 / 70.4 / 75.5  | −7.7 %     | +10.3 %    | pass    |

Raw per repeat, FPS / p50 / p95 / max:

| Map / tier   | Phase    | r1                         | r2                         | r3                         |
| ------------ | -------- | -------------------------- | -------------------------- | -------------------------- |
| plaza Low    | baseline | 60.0 / 16.7 / 18.7 / 23.2  | 60.0 / 16.7 / 18.8 / 26.9  | 60.0 / 16.7 / 18.2 / 23.3  |
| plaza Low    | after    | 60.0 / 16.7 / 18.3 / 24.6  | 60.0 / 16.7 / 18.9 / 24.7  | 60.0 / 16.7 / 18.3 / 23.0  |
| plaza Medium | baseline | 38.6 / 25.3 / 39.9 / 56.2  | 40.2 / 25.2 / 28.0 / 34.1  | 39.4 / 25.2 / 29.1 / 48.3  |
| plaza Medium | after    | 38.8 / 25.2 / 39.8 / 53.7  | 40.3 / 25.1 / 27.5 / 33.8  | 39.1 / 25.3 / 32.7 / 37.1  |
| plaza High   | baseline | 26.9 / 36.1 / 40.1 / 517.5 | 25.9 / 36.3 / 49.2 / 600.5 | 27.2 / 36.2 / 39.3 / 445.7 |
| plaza High   | after    | 25.2 / 38.5 / 46.1 / 495.3 | 25.1 / 38.2 / 42.9 / 546.9 | 25.9 / 38.0 / 41.5 / 471.9 |
| plaza Ultra  | baseline | 16.4 / 58.1 / 67.9 / 631.9 | 16.1 / 58.2 / 72.6 / 674.1 | 16.2 / 57.9 / 64.7 / 686.5 |
| plaza Ultra  | after    | 15.3 / 62.1 / 72.1 / 656.3 | 15.8 / 62.0 / 69.1 / 557.4 | 15.8 / 62.4 / 67.7 / 540.5 |
| mall Low     | baseline | 60.0 / 16.7 / 17.9 / 21.1  | 60.0 / 16.7 / 17.7 / 20.8  | 60.0 / 16.7 / 17.9 / 22.1  |
| mall Low     | after    | 60.0 / 16.7 / 17.7 / 21.4  | 60.0 / 16.7 / 17.9 / 22.2  | 60.0 / 16.6 / 17.8 / 21.1  |
| mall Medium  | baseline | 43.5 / 23.0 / 25.1 / 31.2  | 43.5 / 23.0 / 25.2 / 31.0  | 43.5 / 22.9 / 25.4 / 31.8  |
| mall Medium  | after    | 43.5 / 23.0 / 25.3 / 32.7  | 43.4 / 23.0 / 25.8 / 29.8  | 43.5 / 23.0 / 25.4 / 32.3  |
| mall High    | baseline | 26.5 / 37.7 / 40.5 / 47.2  | 26.5 / 37.7 / 41.1 / 45.0  | 26.6 / 37.7 / 39.9 / 46.3  |
| mall High    | after    | 26.7 / 37.5 / 40.6 / 46.0  | 26.6 / 37.5 / 40.1 / 44.6  | 26.6 / 37.5 / 40.6 / 45.3  |
| mall Ultra   | baseline | 16.9 / 59.1 / 64.7 / 69.8  | 16.9 / 59.1 / 63.1 / 69.1  | 16.9 / 58.9 / 63.8 / 67.9  |
| mall Ultra   | after    | 15.5 / 64.3 / 70.4 / 74.7  | 15.6 / 64.4 / 69.9 / 78.7  | 15.6 / 64.2 / 70.4 / 75.5  |

**Plaza Medium p95.** Medium has no planar pass and its glass and water changes are a few ALU ops.
The paired runs match (39.9 / 39.8, 28.0 / 27.5); only r3 differs (29.1 / 32.7), so the +12.4 %
median is round-to-round noise, still inside the bound.

**Mall Ultra** is the real cost of the floor reflector: every frame, the whole visible floor. It is
inside the bounds but has the least headroom; `reflection-off` is the second adaptive rung, so a
slow device drops it early.

**Max frame.** The plaza max frame of about 0.5 s on High and Ultra is the first-seconds program
stall tracked in TASK-052; it is present in both builds.

**Targets.** High and Ultra target 60 FPS; neither build reaches it on this GPU at DPR 2. Only the
side-by-side comparison is meaningful here.

## Render statistics

WebGL calls counted in the page (`json/render-stats.jsonl`), production builds, 10 s window after
20 s of warm-up:

| Map   | Tier  | Draw calls per frame, base → after | Framebuffer binds per frame | Programs linked |
| ----- | ----- | ---------------------------------- | --------------------------- | --------------- |
| plaza | High  | 1029 → 1103                        | 29 → 30                     | 82 → 88         |
| plaza | Ultra | 1026 → 1173                        | 29 → 31                     | 82 → 88         |
| mall  | High  | 1287 → 1287                        | 29 → 29                     | 46 → 47         |
| mall  | Ultra | 1288 → 1753                        | 29 → 31                     | 46 → 48         |

High renders the pool reflection every second frame, hence half the extra draws and passes of Ultra.
Mall High has no planar surface (floors are Ultra only; the mall water sits above the floor plane).
GPU memory per target: 256² half-float RGBA with mipmaps ≈ 0.7 MB; 512² ≈ 2.8 MB.

## Lifecycle checks

`json/lifecycle-{base,after}-{plaza,mall}.json`, dev builds with `?debugFps=1`, starting on Ultra
and switching at runtime Low → High → Medium → Ultra → Low → Ultra, then a forced WebGL context loss
and restore:

- **Switching:** the planar pass runs on Ultra (+2 framebuffer binds per frame), on plaza High (+1
  on average) and stops on Low and Medium, every time, without a reload. The `uPrActive` field in
  these files is a cached uniform value from programs that may no longer draw, so it does not show
  the pass state; the framebuffer-bind count does.
- **Resources:** the GPU texture count after each switch follows the baseline's own pattern (both
  grow by one texture per Low → Ultra round, from existing code). The after build holds one more
  texture than the baseline on tiers with a planar target (the target), and the mall holds about
  three more on every tier, most likely textures of objects that only the reflection camera sees
  (not proven).
- **Context loss:** after restore, frames continue at the same rate and the planar pass resumes.
- **Console:** the only errors are React's "synchronously unmount a root" warning during the
  context loss, in both builds (5 on plaza, 1 on mall).

`scripts/render-stability-check.mjs` was **not** run: it needs a signed-in session file
(`--session`), and none was available.

## Screenshots

Same camera and spawn, production builds, 2880 × 1800, scaled down. Characters and traffic move
between captures.

- `plaza-tiers-base-vs-after.webp`, `mall-tiers-base-vs-after.webp`,
  `mall1-tiers-base-vs-after.webp`: all four tiers, base left, after right.
- `plaza-low-windows-base-vs-after.webp`: Low windows were wall-coloured; now a cool Fresnel sky
  tint.
- `plaza-high-windows-base-vs-after.webp`: High windows; similar, slightly clearer environment
  reflection, no half-mirror grey.
- `plaza-ultra-fountain-base-vs-after.webp`: the lower pool shows a faint reflection of the upper
  bowl and column.
- `mall-ultra-water-base-vs-after.webp`: the mall pool was a flat tint; now the animated fountain
  shader.
- `mall-ultra-floor-base-vs-after.webp`, `mall-high-glass-base-vs-after.webp`: subtle; floor
  reflections show as soft darkening under planters and the info booth.
- `debug-*-raw-reflection.webp`: a temporary debug build that paints the raw planar sample
  (magenta = nothing reflected). It proves the mirror geometry is right (pool: the bowl and column;
  mall: storefronts, planters, trees). This build was not committed.

## Verdict

All per-tier bounds pass. The effects are deliberately subtle: the reflections are clearly present in
the debug view, but in normal play they read as soft depth in the water and floors, not as mirrors.
