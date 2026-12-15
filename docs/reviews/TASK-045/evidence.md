# TASK-045 evidence — graphics audit and reproducible baseline

Measured 2026-12-15 on the reference laptop: Intel RPL-S iGPU (`ANGLE (Intel, Mesa Intel(R) Graphics
(RPL-S), OpenGL ES 3.2)`) and NVIDIA GeForce RTX 5070 Laptop through PRIME offload, headless Chromium,
1440 × 900 CSS at DPR 2, production `vite preview` builds, 30 s walk/chat/zoom scenario after warmup.
Steam was running in the background during every run. All runs exited 0 with no console errors.

Raw JSON is in [`json/`](json/), screenshots (resized to 1440 px WebP) in [`screenshots/`](screenshots/).

## 1. Audit finding: earlier sessionless runs measured a blurred backdrop

Without a signed-in session the game canvas sits behind the login screen. The stylesheet applies
`filter: blur(14px)` and `transform: scale(1.04)` to `.scene-layer--blurred .scene-canvas`, so the
browser composites a full-screen blur every frame. Every sessionless benchmark before TASK-045
(TASK-005 to TASK-044) therefore measured the game plus that blur, not the game as a player sees it.
The new `--no-blur` flag removes the filter, the transform and the login overlay before sampling.

| Main build, Intel, DPR 2 | Legacy (blurred) FPS | Fixed (`--no-blur`) FPS   |
| ------------------------ | -------------------- | ------------------------- |
| Plaza Low                | 50.0                 | 59.9                      |
| Plaza Medium             | 17.6                 | 25.2                      |
| Plaza High               | 10.7                 | 15.2                      |
| Plaza Ultra              | 8.1                  | 13.6                      |
| Mall Low                 | 51.0                 | 60.0                      |
| Mall Medium              | 12.4                 | 31.4                      |
| Mall High                | 10.0                 | 17.2                      |
| Mall Ultra               | 14.3                 | 12.8 (repeats 14.1, 14.1) |

Files: `legacy-plaza-intel.json`, `legacy-mall-intel.json`, `fixed-*-main.json`. Example of the
blurred frame: [`screenshots/legacy-blurred-plaza.webp`](screenshots/legacy-blurred-plaza.webp).

## 2. Matched baseline: main vs this branch (adaptive off)

`?adaptive=0` on the branch so the controller cannot change anything. Avg FPS / p50 / p95 / max ms.

| Scene        | Canvas    | Main                        | Branch                      |
| ------------ | --------- | --------------------------- | --------------------------- |
| Plaza Low    | 1497×936  | 59.9 / 16.7 / 18.5 / 25.3   | 59.9 / 16.7 / 18.6 / 33.5   |
| Plaza Medium | 1872×1170 | 25.2 / 37.3 / 53.8 / 376.9  | 24.4 / 39.0 / 55.9 / 387.1  |
| Plaza High   | 2246×1404 | 15.2 / 63.3 / 72.8 / 834.4  | 17.1 / 55.8 / 64.9 / 664.5  |
| Plaza Ultra  | 2246×1404 | 13.6 / 68.1 / 79.7 / 1164.3 | 12.9 / 71.8 / 80.6 / 1484.5 |
| Mall Low     | 1497×936  | 60.0 / 16.7 / 18.3 / 23.3   | 60.0 / 16.7 / 18.1 / 24.1   |
| Mall Medium  | 1872×1170 | 31.4 / 31.7 / 36.9 / 47.1   | 31.4 / 31.7 / 36.9 / 47.0   |
| Mall High    | 2246×1404 | 17.2 / 57.8 / 64.2 / 69.4   | 17.3 / 57.7 / 64.3 / 69.6   |
| Mall Ultra   | 2246×1404 | 12.8 / 77.5 / 85.7 / 96.0   | 11.0 / 79.0 / 120.9 / 693.1 |

Repeats of the noisy rows (`r2-*.json`): Mall Ultra main 14.1 and 14.1, branch 14.1 and 13.9; Plaza
High branch 12.4 and 17.3. The mall rows match within noise, so the branch adds no measurable cost.
Plaza rows swing by ±2 FPS between identical runs because of the stalls in section 4.

## 3. Discrete GPU (RTX 5070 Laptop, Ultra, DPR 2, adaptive off)

| Scene       | Avg FPS | p50 ms | p95 ms | Max ms |
| ----------- | ------- | ------ | ------ | ------ |
| Plaza Ultra | 54.4    | 16.7   | 18.9   | 1186.7 |
| Mall Ultra  | 60.0    | 16.7   | 19.0   | 24.1   |

Files: `r5-rtx-fixed-*.json`. Only Ultra was measured on the RTX; Low to High are not re-measured.

## 4. Renderer counters (dev build, `?debugFps=1&adaptive=0`, 6 s sample)

| Scene        | Draw calls | Triangles | Textures |
| ------------ | ---------- | --------- | -------- |
| Plaza Low    | 1,378      | 228,384   | 79       |
| Plaza Medium | 2,220      | 1,415,355 | 148      |
| Plaza High   | 2,216      | 1,588,961 | 148      |
| Plaza Ultra  | 2,213      | 1,754,767 | 148      |
| Mall Low     | 646        | 315,710   | 34       |
| Mall Medium  | 1,210      | 1,704,935 | 79       |
| Mall High    | 1,289      | 3,924,129 | 90       |
| Mall Ultra   | 1,289      | 7,158,869 | 90       |

Files: `counters-*.json`. The FPS columns in those files come from the dev server and are not
comparable with the production rows above.

## 5. Findings that drive follow-up work

- **SSAO and resolution dominate frame cost** on the iGPU (see the TASK-046 A/B table).
- **Mall Ultra draws 7.16 M triangles**, 1.8 × High and 23 × Low.
- **The plaza has periodic 0.8–1.6 s stalls** (max ms column) on main and on the branch, on the
  Intel iGPU and on the RTX. The mall has none, so the cause is plaza-specific and probably on the
  CPU or main thread, not fill rate. Tracked in TASK-049.
- **The plaza uses about 2× the mall's draw calls** at every tier.

## 6. Not measured

Texture memory in bytes, JS heap growth across travel, loading time, Low to High on the RTX, and any
other hardware. One machine, one run per cell except where repeats are listed.
