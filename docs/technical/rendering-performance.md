# Rendering and Performance

> **Status:** living
> **Owner:** engineering
> **Last reviewed:** 2026-12-29
> **Source of truth:** `apps/web/src/game/GameCanvas.tsx`, `apps/web/src/game/settings/GraphicsConfig.ts`, `apps/web/src/game/loaders/mapPreload.ts`, `apps/web/src/game/maps/registry.ts`
> **Related spec:** `docs/specs/TASK-003-visual-upgrade.md`, `docs/specs/TASK-003-character-selection.md`, `docs/specs/TASK-004-documentation-system.md`, `docs/specs/TASK-005-performance-optimization.md`, `docs/specs/TASK-009-interaction-system.md`, `docs/specs/TASK-011-remote-emotes-and-action-motion.md`, `docs/specs/TASK-014-render-stability.md`, `docs/specs/TASK-015-fullscreen-and-contextmenu.md`, `docs/specs/TASK-016-visual-fidelity.md`, `docs/specs/TASK-017-prop-fidelity.md`, `docs/specs/TASK-019-glb-foliage-props.md`, `docs/specs/TASK-041-life-sim-realism.md`, `docs/specs/TASK-042-mall-atrium-redesign.md`, `docs/specs/TASK-043-photoreal-textures-plaza-rebuild.md`, `docs/specs/TASK-044-mall-density-photoreal-floors.md`
> **Related code:** `apps/web/src/game/scene/Lighting.tsx`, `apps/web/src/game/scene/Characters.tsx`, `apps/web/src/game/scene/CharacterActionOverlay.tsx`, `apps/web/src/game/settings/GraphicsEffects.tsx`, `apps/web/src/game/settings/WebGLContextGuard.tsx`, `apps/web/src/game/settings/contextLoss.ts`, `apps/web/src/game/settings/rendererInfo.ts`, `apps/web/src/game/dev/RenderStabilityProbe.tsx`, `apps/web/src/game/dev/AssetProbe.tsx`, `apps/web/src/game/dev/renderStats.ts`, `apps/web/src/game/dev/FpsCounter.tsx`, `apps/web/src/game/scene/Foliage.tsx`, `apps/web/src/game/scene/foliage.ts`, `apps/web/src/game/scene/glbModels.ts`, `apps/web/src/game/scene/InstancedGLB.tsx`, `apps/web/src/game/scene/GLBFoliage.tsx`, `apps/web/src/game/scene/GLBProps.tsx`, `apps/web/src/game/loaders/StagedGLB.tsx`, `apps/web/src/game/loaders/useAssetGLTF.ts`, `apps/web/src/game/loaders/ParkedPBRMaterial.tsx`, `apps/web/src/game/loaders/pbrTextureLifetime.ts`, `apps/web/src/game/scene/propMaterials.ts`, `apps/web/src/game/scene/geometryUV.ts`, `apps/web/src/game/scene/NeighborhoodDecor.tsx`, `apps/web/src/game/scene/plazaDetailGeometry.ts`, `apps/web/src/game/scene/mall/MallAtmosphere.tsx`, `scripts/benchmark-fps.mjs`, `scripts/measure-entry.mjs`, `scripts/render-stability-check.mjs`, `scripts/verify-assets.mjs`

## Purpose

Record what the browser actually renders today, how high-frequency state stays out of React, what
the graphics tiers change, and which performance claims are measured versus inferred. TASK-003
Phases 3.2–3.5 and the Remy/Kate character extension are implemented and approved by independent
review (2026-12-05). TASK-005 retunes the tier table for real hardware, adds a graphics-adapter
preference, a renderer-detection probe, and a zero-dependency Chromium/CDP benchmark harness.

## Current renderer

`GameCanvas` creates one React Three Fiber `Canvas` with an orthographic camera. The renderer reads
the persisted graphics tier and derives the canvas and effect settings from it.

| Setting          | Current value                                                                                                                   |
| ---------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| Camera           | Orthographic; initial position `[23, 27, 23]`, zoom `48`, near `0.1`, far `200`                                                 |
| Frame rate       | At most 30 FPS; see [Frame-rate cap](#frame-rate-cap-task-075).                                                                 |
| Camera follow    | `CameraRig` follows 32% of the local player position and smooths toward it.                                                     |
| Zoom             | Multiplier clamped to `0.72–1.9`; base zoom depends on viewport size.                                                           |
| Shadows          | Tiered: basic/hard at Low, percentage/PCF above Low; shadow-map size `512`/`1024`/`2048`/`2048`.                                |
| Shadow camera    | Orthographic, half-width by map (plaza 24); bias `-0.0004`, normal bias one texel of the map (TASK-083).                        |
| DPR              | `[1, dprCap]` with `1.0`/`1.25`/`1.5`/`1.5` per tier.                                                                           |
| Background       | Sky color `#cfe6f3`; matching fog from `46` outdoors on Medium and above, else `55`, to `80`/`100`/`115`/`130`.                 |
| Antialiasing     | The canvas on Low; SMAA after the effects on Medium and above (TASK-083).                                                       |
| Power preference | Mapped from the adapter preference: `auto`/`discrete` → `high-performance`; `integrated` → `low-power`.                         |
| Post-processing  | Low none; Medium/High/Ultra use `EffectComposer` with ACES tone mapping, SMAA and tiered bloom, contact shadows and vignette.   |
| Composer MSAA    | `4` on Low (unused — no composer); `0` on Medium/High/Ultra. Canvas `antialias` covers Low.                                     |
| Environment map  | 1K Kiara late-afternoon HDRI without its sun on Medium/High/Ultra; Low disables it and keeps the ambient and hemisphere lights. |
| Physics          | None; movement uses the shared world functions.                                                                                 |

The scene composition is `Lighting`, `Ground`, `DistantScene`, `Fountain`, `Cafe`, `Residence`,
`House`, `Playground`, `Nature`, `StreetFurniture`, `Npcs`, `PlayerAvatar`, `RemoteAvatars`, and
`CameraRig`.

## Graphics tiers

The frozen table in [`GraphicsConfig.ts`](../../apps/web/src/game/settings/GraphicsConfig.ts) is the
source of truth. The values below summarize it; code wins if they drift.

| Parameter                    | Low     | Medium     | High                | Ultra               |
| ---------------------------- | ------- | ---------- | ------------------- | ------------------- |
| Shadow map                   | 512     | 1024       | 2048                | 2048                |
| Shadow type                  | `hard`  | `pcf`      | `pcf`               | `pcf`               |
| Texture scale (TASK-043)     | 0.5     | 1.0        | 2.0                 | 2.0                 |
| Texture size shipped         | 512     | 1K         | 2K†                 | 2K†                 |
| HDRI enabled                 | No      | Yes        | Yes                 | Yes                 |
| HDRI resolution config       | 1K      | 1K         | 2K*                 | 2K*                 |
| Composer MSAA                | 4**     | 0          | 0                   | 0                   |
| SMAA (TASK-083)              | No      | Yes        | Yes                 | Yes                 |
| Contact shadows (reads)      | Off     | 6          | 6                   | 10                  |
| Bloom                        | Off     | Subtle     | Medium              | Full                |
| Vignette                     | Off     | Off        | Subtle              | Medium              |
| Point lights                 | 0       | 0          | 4                   | 4                   |
| Shadow point lights          | 0       | 0          | 0                   | 0                   |
| Fog far                      | 80      | 100        | 115                 | 130                 |
| Character LOD (full/low)     | 0 / 0** | 16 / 30    | 18 / 32             | 22 / 40             |
| Character cap                | 5       | 10         | 15                  | 20                  |
| DPR cap                      | 1.0     | 1.25       | 1.5                 | 1.5                 |
| Anisotropy                   | 1       | 2          | 4                   | 16                  |
| Post-processing              | Off     | On         | On                  | On                  |
| Material quality (TASK-041)  | `basic` | `standard` | `physical`          | `physical`          |
| Scene detail (TASK-041)      | `low`   | `medium`   | `high`              | `ultra`             |
| Planar reflection (TASK-058) | off     | off        | 256 px, every frame | 512 px, every frame |
| Planar floors (TASK-058)     | no      | no         | no                  | yes                 |
| Target FPS (TASK-075)        | 30      | 30         | 30                  | 30                  |

\* The 2K HDRI is not shipped. High/Ultra keep the 2K config label and the stronger environment
intensity (`1`) but load the 1K file; Medium uses `0.95`. Low disables the HDRI.

† `textureScale` also selects the texture file size (`resolutionForTextureScale`: ≤0.5 → 512, ≥2 →
2K, else 1K). Only six Poly Haven materials ship a 2K variant (road, pavement, facade, stucco, bark,
grass); every other material keeps its largest shipped size on High/Ultra. Mall canvas textures and
signs draw at 2× pixel size when `textureScale ≥ 2`.

\** `[0, 0]` is the capsule-only mode: every character allowed by the Low cap keeps a palette
silhouette and is never hidden by distance. The Low `composerMultisampling: 4` is unused because Low
mounts no composer; the value is a placeholder for symmetry.

Two configuration details matter when reviewing the renderer:

- Three r186+ removed `PCFSoftShadowMap`. `GameCanvas` maps the `hard` tier to `shadows="basic"` and
  every other tier to `"percentage"` (PCF). Ultra now states `pcf` directly; the prior `pcss` label
  was already falling back to PCF at runtime.
- The config also carries `lodDistances` for environment LOD. TASK-016 gives it a focused consumer:
  `Foliage` samples the camera follow target four times per second and resolves near/mid/far foliage
  at `[near, far]` with two world units of hysteresis. Character LOD remains a separate system.

### Effects pipeline

`GraphicsEffects` mounts no composer for Low. For the other tiers it renders:

| Tier   | Effects                                                         |
| ------ | --------------------------------------------------------------- |
| Medium | Contact shadows (6 reads), bloom `0.2`, ACES, SMAA              |
| High   | Contact shadows (6), bloom `0.28`, subtle vignette, ACES, SMAA  |
| Ultra  | Contact shadows (10), bloom `0.35`, medium vignette, ACES, SMAA |

Composer MSAA is `0` for Medium/High/Ultra: at high DPR it was the largest cost per pixel. How each effect works is in
[TASK-083](#task-083-one-sun-contact-shadows-leaves-and-clear-water).

The values are static: there is no bloom pulse, exposure adaptation, or animated vignette. That is
why the pipeline needs no separate `prefers-reduced-motion` branch; reduced-motion still applies to
HUD motion.

### Render ownership and context recovery (TASK-014)

`GameCanvas` mounts one R3F canvas and keeps the sky `<color>` and `<fog>` outside asset loading. The
blanket `<Suspense fallback={null}>` around `PlazaScene` is gone; every suspending asset keeps its
nearer local boundary:

| Asset                       | Local boundary                         |
| --------------------------- | -------------------------------------- |
| 1K HDRI environment         | `Lighting.tsx` (`SkyFallback`)         |
| Grass PBR ground            | `Ground.tsx` (`ProceduralGrassGround`) |
| Bench GLBs                  | `StreetFurniture.tsx`                  |
| Character base GLBs         | `CharacterModel.tsx`                   |
| Wave clip                   | `CharacterModel.tsx`                   |
| Sit/stand/talk action clips | `CharacterActionOverlay.tsx`           |

A forced cache re-suspension therefore falls back per asset and never blanks the whole plaza.

Two render paths are explicitly owned. `GraphicsEffects` has a mutable `composerReady` ref and a
priority-1 `useFrame` that calls `gl.render(scene, camera)`; the composer subtree mounts a small
readiness child that sets the ref in layout-effect setup and clears it in cleanup, and the
`EffectComposer` renders at priority `2`. The base hook is registered before the Low-tier return, so
hook order never changes with the tier. Consequences:

- Low: the base path renders exactly once per frame.
- Composer tier before the composer exists/rebuilds: the base path renders; the composer callback
  returns early because its state is null.
- Composer ready: the base path skips; the composer renders exactly once. No state has both paths or
  neither.

R3F disables its automatic render whenever a positive-priority subscription exists, so this gate
closes the cold-mount/rebuild window in `@react-three/postprocessing` where a positive render
priority previously suppressed the automatic render before a composer existed.

`WebGLContextGuard` adds the application presentation policy on top of Three's own renderer
restoration. On loss it calls `preventDefault()` idempotently with Three, adds
`scene-canvas--context-lost` to the WebGL canvas (a non-animated `visibility: hidden` in `base.css`),
and leaves the sky-colored app surface and the HUD/room mounted. On restoration it increments a
recovery revision, refreshes the renderer label, rebuilds only `<GraphicsEffects key={revision}>`,
and removes the hidden class only after the context reports not lost for two subsequent animation
frames. A duplicate loss/restore, a loss during the reveal, or an unmount cancels the pending chain
through the pure `contextLoss.ts` generation logic. The Canvas key remains
`scene-${graphicsAdapter}`: a context restoration never remounts the Canvas, scene assets, HUD, or
room connection.

The development probe `?renderStability=1` forces loss/restoration, composer cycles, and real
GLTF/texture/environment cache re-suspension without production instrumentation. See
[Development](development.md#dev-only-overlays).

### Pathfinding

The client-side A\* pathfinder runs on a static 2D nav-grid. Click-to-move plans on a 0.25-unit
body-clearance grid, built once per map and cached by `getNavGrid`
(`apps/web/src/game/world/activeWorld.ts`). It plans only on a new click or a re-plan, never per
frame, and is a pure CPU computation with no GPU cost. The grid, neighbour rules, re-plan limits and
measured cost are described in [Navigation](navigation.md).

`pathfinding.test.ts` and `worlds.test.ts` still time the raw A\* search on the 0.5-unit grid from
`createNavGrid` (p95 under 5 ms locally, 20 ms on CI). Those figures do not describe the 0.25-unit
click-to-move route.

## Graphics adapter preference

WebGL2 has no adapter enumeration API. The only relevant context attribute is `powerPreference`:
`'default'`, `'high-performance'`, or `'low-power'`. The browser, OS, and driver choose the physical
GPU. The app maps a user preference to a `powerPreference` hint and displays the actual detected
renderer string as information.

| User preference | Mapped `powerPreference` | Notes                                                         |
| --------------- | ------------------------ | ------------------------------------------------------------- |
| `auto`          | `high-performance`       | Default. Requests the high-performance GPU.                   |
| `discrete`      | `high-performance`       | Explicit dedicated-GPU request; currently equivalent to auto. |
| `integrated`    | `low-power`              | Requests the integrated/low-power GPU.                        |

Changing the adapter adds a `key` to the R3F `<Canvas>`, which unmounts and recreates the WebGL
context. The room WebSocket, HUD, chat, tier, appearance, locale, and local/remote positions survive
the remount. This is a request, not a guarantee — the browser and OS may ignore it.

### Renderer detection

`LiveEngineProbe`, inside the canvas, stores in `rendererInfo.ts` which engine draws. Settings shows it with the graphics card and the processor
(TASK-105). With WebGL the name of the card comes from `WEBGL_debug_renderer_info`; with WebGPU, from `adapter.info` and a
WebGL context of its own. Any of it may be missing, and then Settings says so. Nothing is stored, sent or logged.

## Benchmark harness

`scripts/benchmark-fps.mjs` is a zero-dependency Node 24+ script that launches a local Chromium/Chrome
through the DevTools Protocol, measures 1440 × 900 at DPR 1 and DPR 2, runs the 30 s walk/chat/zoom
scenario after warmup, and records the actual renderer, adapter, tier, canvas backing, average FPS,
p50/p95/max frame times, and console errors.

```sh
# Discovery order: CHROMIUM_BIN env, then chromium, chromium-browser, google-chrome,
# google-chrome-stable, then the Playwright Chromium cache. On this host the Playwright
# binary is ~/.cache/ms-playwright/chromium-1255/chrome-linux64/chrome.
npx pnpm --filter @the-simsis/web build
npx pnpm --filter @the-simsis/web exec vite preview --host 127.0.0.1 --port 4173
npx pnpm bench:fps --url http://127.0.0.1:4173/ --tier all --dpr 1 --dpr 2 \
  --adapter integrated --require-hardware --out docs/reviews/TASK-005/bench-intel.json
```

For the discrete GPU (Linux PRIME offload):

```sh
__NV_PRIME_RENDER_OFFLOAD=1 __GLX_VENDOR_LIBRARY_NAME=nvidia \
  npx pnpm bench:fps --url http://127.0.0.1:4173/ --tier high --tier ultra --dpr 2 \
  --adapter discrete --require-hardware --out docs/reviews/TASK-005/bench-nvidia.json
```

The Worker origin allowlist is only `http://localhost:5173` / `http://127.0.0.1:5173`, so the app
served on port 4173 runs offline: the room is unreachable and the chat step uses the local demo path.
Scene, fill-rate, effect, and camera measurements are still valid, but a run on 4173 cannot assert
room/server traffic. The script exits non-zero if WebGL2 is unavailable, no frames are produced, the
persisted tier/adapter does not match the request, or `--require-hardware` is set and the renderer is
software. It writes JSON and prints a compact summary. It remains a standalone script — it is not
imported by the app and does not appear in the production bundle.

### Scene flags and the blurred-backdrop caveat (TASK-045)

> **Caveat for every table below dated before 2026-12-15.** Without a session the canvas sits behind
> the login screen, which applies `filter: blur(14px)` and `transform: scale(1.04)` to
> `.scene-layer--blurred .scene-canvas`. Those runs measured the game plus a full-screen blur. Plaza
> Low on main reads 50 FPS blurred and 59.9 FPS unblurred. Use `--no-blur` for all new measurements.

| Flag                 | Effect                                                                       |
| -------------------- | ---------------------------------------------------------------------------- |
| `--map plaza\|mall`  | Spawns on that map (mall via the local travel path).                         |
| `--no-blur`          | Removes the login blur, transform and overlay before sampling.               |
| `--prefs '<json>'`   | Merges extra keys into `the-simsis-preferences` before load.                 |
| `--screenshot <png>` | Saves a frame after sampling (suffixed per tier, DPR and run).               |
| `--repeat N`         | Runs each cell N times.                                                      |
| `--counters`         | Reads draw calls, triangles and textures (needs a dev build, `?debugFps=1`). |
| `--tier all`         | Low, Medium, High and Ultra.                                                 |
| `--probe '<expr>'`   | Evaluates an expression after sampling and stores it under `probes`.         |
| `--sample-seconds N` | Changes the sampling window (minimum 6).                                     |

Adaptive quality must be pinned for fixed-preset runs: add `?adaptive=0` to the URL. Example:

```sh
npx pnpm bench:fps --url 'http://127.0.0.1:4173/?adaptive=0' --map mall --tier all --dpr 2 \
  --adapter integrated --require-hardware --no-blur --out /tmp/mall.json
```

Results: [`docs/reviews/TASK-045/evidence.md`](../reviews/TASK-045/evidence.md).

## Frame-rate cap (TASK-075)

The world and the character creator draw at most `MAX_FPS` (30) frames per second. Both canvases use `frameloop="never"`,
and `CappedFrameLoop` (`game/settings/CappedFrameLoop.tsx`) advances them on the screen refreshes that `FrameGate`
(`frameCap.ts`) accepts. The rest of the page keeps the refresh rate of the screen.

- **Pausing:** use the `paused` prop. The scene clock stands still meanwhile.
- **Waiting for a drawn frame:** one `requestAnimationFrame` no longer guarantees it. Use `onceSceneDrawn`.
- **Timers inside `useFrame`:** subtract the period instead of resetting to zero, or a period close to a multiple of
  33 ms loses a whole frame each time. The 10 Hz position messages do this.
- **Benchmarks:** `?fpsCap=0` lifts the cap, and `scripts/benchmark-fps.mjs` adds it unless the URL already has `fpsCap`.
  That script counts screen refreshes, so its numbers mean nothing with the cap on.

Measurements: [TASK-075 evidence](../reviews/TASK-075/evidence.md).

## Adaptive quality (TASK-046)

The chosen preset is a ceiling. `AdaptiveQualityMonitor` (renderless, inside the Canvas, `useFrame`
priority 0) feeds frame deltas to `AdaptiveQualityController` (`game/settings/adaptiveQuality.ts`),
which moves one rung at a time on this ladder:

| Rung | Op               | Change                           | Measured saving at High (Intel, mall) |
| ---- | ---------------- | -------------------------------- | ------------------------------------- |
| 1    | `dpr-step`       | DPR cap −0.25 (minimum 1)        | part of `dpr-1`                       |
| 2    | `reflection-off` | Planar reflection off (TASK-058) | not measured on its own               |
| 3    | `ssao-off`       | SSAO off                         | 17.3 → 27.4 FPS                       |
| 4    | `dpr-1`          | DPR cap 1                        | 17.3 → 28.4 FPS                       |
| 5    | `shadow-half`    | Sun shadow map ÷2 (minimum 512)  | 17.3 → 17.9 FPS                       |
| 6    | `bloom-off`      | Bloom off                        | 17.3 → 18.7 FPS                       |

Low has no rungs (already DPR 1, no SSAO or bloom, 512 shadows). Medium skips `reflection-off` (no
planar reflection) and `dpr-1` (its cap 1.25 steps straight to 1). Rungs are skipped per preset, so
a ladder level number means a different rung on each preset. Goal: 30 FPS
on every preset, the [frame-rate cap](#frame-rate-cap-task-075).

- **Decisions:** median of a 90-frame / 1.5 s window; step down after 2 s above 1.3 × budget, which
  leaves room for the uneven frames of 48 and 50 Hz screens; step up after 6 s at or below 1.05 × budget; 3 s cooldown;
  recovery hold doubles (cap 60 s) after a drop within 15 s of a recovery; frames outside
  (0, 1000] ms ignored.
- **Never adapted:** textures, materials, anisotropy, HDRI, fog, shadow type, vignette, LOD distances
  and character count.
- **State:** the level lives in a small external store (`useEffectiveGraphicsConfig.ts`) and changes
  only when the controller moves; no React state is written per frame. Level resets to 0 on preset,
  toggle or map change and on tab hide.
- **Dependency map:** `useEffectiveGraphicsConfig()` is read by `GameCanvas` (DPR cap), `Lighting`
  (shadow-map size, HDRI for A/B), `GraphicsEffects` (SSAO, bloom, vignette), `Foliage` and
  `Characters` (LOD, A/B only), and `Fountain` and `MallScene` (planar reflection size and interval,
  TASK-058). Everything else reads the preset.
- **No flash on resize:** a new pixel ratio or CSS size clears the canvas, and R3F applies it from a
  React commit that can land after the frame was drawn. `redrawOnResize`
  (`game/settings/redrawOnResize.ts`) draws again in the same task, so the browser never paints the
  cleared (black or sky-coloured) canvas. A paused canvas is redrawn when its loop resumes.
- **Runtime safety:** the EffectComposer resizes itself when `gl.getPixelRatio()` changes; toggling
  the ambient occlusion only rebuilds the effect pass.
- **Diagnostics:** `?adaptive=0|1`, `?gfxLevel=N`, `?gfxOps=a,b` (also `lod-near`, `vignette-off`,
  `hdri-off`, `post-off` for A/B only), and `window.__simsisAdaptiveQuality()`.
- **Measured:** Intel iGPU plaza Ultra 12.9 → 40.3 FPS, mall High 17.3 → 38.4 FPS; RTX 5070 Ultra
  unchanged at 54–60 FPS with the level held at 0. See
  [`docs/reviews/TASK-046/evidence.md`](../reviews/TASK-046/evidence.md).

## Measured performance (2026-12-07)

The harness was executed on the reference hardware with `--require-hardware`, Chromium 159.0.8154.6,
1440 × 900 CSS, and the 30 s walk/chat/zoom scenario. Full tables, idle runs, confirmation runs, and
the raw JSON are in [`docs/reviews/TASK-005/evidence.md`](../reviews/TASK-005/evidence.md). The DPR 2
pass/fail rows:

| Hardware               | Tier   | Canvas    | Avg FPS   | p50 ms    | p95 ms    | Max ms    |
| ---------------------- | ------ | --------- | --------- | --------- | --------- | --------- |
| Intel RPL-S UHD        | Low    | 1440×900  | 60.0      | 16.6–16.7 | 21.1–21.5 | 26.6–30.1 |
| Intel RPL-S UHD        | Medium | 1800×1125 | 31.0–31.6 | 31.4–32.0 | 40.3–41.2 | 49.3–50.0 |
| Intel RPL-S UHD        | High   | 2160×1350 | 20.8–20.9 | 47.6–47.9 | 57.2–57.4 | 64.6–68.4 |
| Intel RPL-S UHD        | Ultra  | 2160×1350 | 17.0      | 58.6–58.7 | 68.8–69.2 | 77.4–77.8 |
| NVIDIA RTX 5070 Laptop | Low    | 1440×900  | 60.0      | 16.6      | 21.1      | 29.7      |
| NVIDIA RTX 5070 Laptop | Medium | 1800×1125 | 60.0      | 16.6      | 23.5      | 27.6      |
| NVIDIA RTX 5070 Laptop | High   | 2160×1350 | 60.0      | 16.6      | 23.6–23.9 | 27.7–28.3 |
| NVIDIA RTX 5070 Laptop | Ultra  | 2160×1350 | 60.0      | 16.6      | 23.4–24.3 | 26.7–31.5 |

Renderer strings: Intel = `ANGLE (Intel, Mesa Intel(R) Graphics (RPL-S), OpenGL ES 3.2)`; NVIDIA =
`ANGLE (NVIDIA Corporation, NVIDIA GeForce RTX 5070 Laptop GPU/PCIe/SSE2, OpenGL ES 3.2)`.

What the matrix means:

- **Intel Low meets the 30 fps floor and the 60 fps goal**, with p95 and max inside the budget.
- **Intel Medium meets the 30 fps average (31.0–31.6) but misses the p95 target** (40.3–41.2 ms
  against 33.3 ms). An idle Medium run has the same p95, so the tail is inherent to the tier rather
  than caused by walk/chat/zoom. The §4.10 fallback ladder (start with SSAO off) is the recommended
  next change and was not applied in the measurement follow-up.
- **Intel High/Ultra are below 30 fps** (20.8–20.9 and 17.0 fps). Use Low or Medium on the integrated
  GPU.
- **RTX High/Ultra reach 60.0 fps average, p50 16.6 ms, and max ≤ 31.5 ms**, but miss the p95 ≤ 20 ms
  target (23.4–24.3 ms). The renderer string confirms the RTX 5070 is active, so this is a measured
  tail miss rather than an adapter fallback. The tail is about one dropped frame per ~20 and is
  plausibly PRIME compositing, GC, or the chat/zoom DOM work.
- **Low reaches exactly 60.0 fps on the RTX**, which shows the sampler and rAF cadence can hit the
  vsync cap; the p95 tail is present even at Low (21.1 ms), so it is not a tier-load effect.

An earlier matrix was taken while a leftover headless Chromium was rendering the same scene; it
depressed the numbers (for example Intel Medium 20.6–22.6). The clean runs above are the primary
evidence; the loaded runs are retained as a concurrency-stress appendix in the evidence. Do not
describe the p95 targets as met. The averages, p50, and max targets are met for Intel Medium and RTX
High/Ultra.

### TASK-014 matched production measurement (2026-12-07)

TASK-014 re-ran the production benchmark twice before and twice after its render fixes under matched
conditions: same host, Chromium 159.0.8154.6, 1440 × 900 CSS, `deviceScaleFactor: 2`, integrated
adapter, `--require-hardware`, and no concurrent GPU workload. The production bundle changed from
`index-ehGZyLMw.js` (1,753.50 kB, pre-fix) to `index-CkNxyciT.js` (1,755.35 kB, post-fix). The table
uses the median of the two runs and the raw JSON is
[`bench-before-intel-run1.json`](../reviews/TASK-014/bench-before-intel-run1.json),
[`bench-before-intel-run2.json`](../reviews/TASK-014/bench-before-intel-run2.json),
[`bench-after-intel-run1.json`](../reviews/TASK-014/bench-after-intel-run1.json), and
[`bench-after-intel-run2.json`](../reviews/TASK-014/bench-after-intel-run2.json).

| Tier   | Canvas    | Before avg FPS | After avg FPS | Δ avg | Before p95 | After p95 | Δ p95 |
| ------ | --------- | -------------- | ------------- | ----- | ---------- | --------- | ----- |
| Low    | 1440×900  | 60.0           | 60.0          | 0.0%  | 18.6 ms    | 18.6 ms   | 0.0%  |
| Medium | 1800×1125 | 40.5           | 40.35         | −0.4% | 28.6 ms    | 28.95 ms  | +1.2% |
| High   | 2160×1350 | 25.7           | 25.85         | +0.6% | 43.9 ms    | 43.55 ms  | −0.8% |
| Ultra  | 2160×1350 | 21.0           | 21.05         | +0.2% | 53.6 ms    | 53.65 ms  | +0.1% |

Every tier is inside the regression bounds (average ≤ 10%, p95 ≤ 15%), so no third run was required.
These numbers are the current commit's matched evidence; they do not retroactively change the
TASK-005 matrix above or claim that its p95 misses were fixed. The Medium average is higher than the
TASK-005 table because the renderer/scene code has changed since that measurement.

### TASK-042 material, lighting and plaza follow-up measurement (2026-12-14)

The third TASK-042 pass (polished mall floors, local lights, layered foliage, plaza decoration) was
measured on the same Intel Raptor Lake-S UHD iGPU with Chromium 159, 1440 × 900 CSS,
`deviceScaleFactor: 2`, `--adapter integrated`, `--require-hardware`, and the 30 s walk/chat/zoom
scenario, with three interleaved repeats per phase and tier (24 runs). The baseline was commit
`4b776fc` plus the saved pre-follow-up TASK-042 diff; the after runs used the complete working tree.
Each value is the median of three runs; the raw JSON, plan and log are under
[`docs/reviews/TASK-042/`](../reviews/TASK-042/benchmark-plan.md).

| Tier   | Canvas    | Baseline avg FPS | After avg FPS | Δ avg frame | Baseline p50 | After p50 | Δ p50 | Baseline p95 | After p95 | Δ p95 |
| ------ | --------- | ---------------- | ------------- | ----------- | ------------ | --------- | ----- | ------------ | --------- | ----- |
| Low    | 1440×900  | 51.8             | 60.0          | −2.64 ms    | 17.9 ms      | 16.7 ms   | −1.2  | 25.1 ms      | 18.6 ms   | −6.5  |
| Medium | 1800×1125 | 29.9             | 32.9          | −3.05 ms    | 32.3 ms      | 29.7 ms   | −2.6  | 42.2 ms      | 34.2 ms   | −8.0  |
| High   | 2160×1350 | 19.5             | 20.5          | −2.50 ms    | 49.3 ms      | 46.5 ms   | −2.8  | 54.1 ms      | 53.0 ms   | −1.1  |
| Ultra  | 2160×1350 | 16.1             | 17.1          | −3.63 ms    | 59.5 ms      | 55.8 ms   | −3.7  | 64.6 ms      | 63.6 ms   | −1.0  |

Every repeat (not only the medians) meets the gates: Medium average FPS ≥ 30 (32.9–33.1), average
frame-time delta ≤ +2.0 ms, p50 delta ≤ +2.0 ms, p95 delta ≤ +5.0 ms, and no console error in any
after run. The after build is not slower than the baseline on this host; part of the gain is host
noise (an interactive desktop and the local account stack were running), so read the table as "no
regression", not as a speed-up. High and Ultra stay below 30 FPS on this iGPU, as before. A discrete
GPU was not measured.

### TASK-016 visual-fidelity measurement (2026-12-08)

TASK-016 replaced the primitive cars, layered the foliage with instanced leaf cards, and added the
prepared CC0 hero surfaces. Both matrices were measured on the reference Intel Raptor Lake-S UHD iGPU
with Chromium 159, 1440 × 900 CSS, `deviceScaleFactor: 2`, `--adapter integrated`, `--require-hardware`,
and the 30 s walk/chat/zoom scenario. The baseline was the instrumentation-only commit on top of
merged TASK-014; the after runs used the final implementation. Each value is the median of three
runs; the raw JSON is under [`docs/reviews/TASK-016/`](../reviews/TASK-016/evidence.md). The host also
runs an interactive browser session, so absolute numbers vary between runs; run 3 of each matrix was
recorded under a visibly higher load.

| Tier   | Canvas    | Baseline avg FPS | After avg FPS | Δ avg frame | Baseline p50 | After p50 | Δ p50 | Baseline p95 | After p95 | Δ p95 |
| ------ | --------- | ---------------- | ------------- | ----------- | ------------ | --------- | ----- | ------------ | --------- | ----- |
| Low    | 1440×900  | 60.0             | 59.5          | +0.14 ms    | 16.7 ms      | 16.8 ms   | +0.1  | 19.0 ms      | 18.9 ms   | −0.1  |
| Medium | 1800×1125 | 37.3             | 37.3          | 0.00 ms     | 25.8 ms      | 26.6 ms   | +0.8  | 36.2 ms      | 30.9 ms   | −5.3  |
| High   | 2160×1350 | 23.7             | 25.0          | −2.19 ms    | 40.1 ms      | 39.9 ms   | −0.2  | 53.6 ms      | 44.9 ms   | −8.7  |
| Ultra  | 2160×1350 | 19.6             | 20.4          | −2.00 ms    | 50.0 ms      | 48.5 ms   | −1.5  | 61.4 ms      | 54.8 ms   | −6.6  |

Every TASK-016 §5 gate passes on these medians: Medium average FPS `37.3 ≥ 30`, average-frame-time
delta `0.00 ms`, p50 delta `+0.8 ms`, p95 delta `−5.3 ms`; Low/High/Ultra average and p50 deltas stay
inside ±1.5 ms. No production run logged a console error. The existing absolute High/Ultra misses
(20–25 FPS on this iGPU) are unchanged in kind and are reported, not hidden.

Matched frozen snapshots (`?debugFps=1`, same camera/clock, one fresh page per tier) give the
full-scene counters:

| Tier   | Baseline calls | After calls | Baseline triangles | After triangles | Δ triangles | Cap   |
| ------ | -------------- | ----------- | ------------------ | --------------- | ----------- | ----- |
| Low    | 1,198          | 942         | 174,750            | 177,654         | +2,904      | 3,000 |
| Medium | 2,014          | 1,631       | 1,020,269          | 1,021,453       | +1,184      | 5,500 |
| High   | 2,014          | 1,632       | 1,020,269          | 1,022,433       | +2,164      | 8,000 |
| Ultra  | 2,014          | 1,632       | 1,020,269          | 1,022,469       | +2,200      | 8,000 |

The car subsystem uses six draws for four cars; the trunk, branch, core, and card subsystem uses four
draws. Net calls never increase because the 32 primitive car meshes and the per-cluster canopy,
trunk, and branch meshes collapse into ten instanced draws.

Estimated unique texture payload (RGBA8 plus 4/3 mip overhead, scene enumeration) grows from
`109.67 MiB` to `116.67 MiB` on Low (`+7.0 MiB`, cap 12/16) and from `114.67 MiB` to `142.67 MiB` on
Medium/High/Ultra (`+28.0 MiB`, cap 36/40). The estimate returns to the same steady value after 20
Low↔Ultra swaps. The raw `gl.info.memory.textures` object count drifts from 153 to 165 across 20
rapid swaps (and on the pre-TASK-016 baseline as well); the scene-attached estimate does not move.
These are authored estimates, not driver VRAM.

Implementation details that matter to the budget:

- `TrafficCars` builds one tier geometry set (paint, glazing, dark trim, chrome, headlights,
  taillights) and writes four instance matrices per batch in a single `useFrame`. Car triangles per
  complete car are 652 Low, 988 Medium, and 1,052 High/Ultra, under the 1,000/1,600/2,200 caps.
- `Foliage` expands 90 clusters into one trunk draw, one branch draw, one core draw, and one card
  draw. Cards are a two-quad cross sampling the six-leaf atlas; near/mid/far selection uses the
  camera follow target at 4 Hz with two units of hysteresis, 90/45/0 cards, and 0.70/0.85/1.0 core
  scales. The authored card-area ratio is `1.064 ≤ 1.25`; the near combined ratio is `1.186 ≤ 1.75`.
- Low keeps the detail-1 core canopy shadow. Medium casts the same simplified shadow through a
  20-face proxy (1,800 shadow triangles instead of 7,200) that is hidden from the main render list.
  High/Ultra cast alpha-matched card shadows with `RGBADepthPacking`, `alphaTest 0.45`, and
  `DoubleSide`, and stop core shadow submission.
- The photographic materials load through `ParkedPBRMaterial`: preload, GPU upload, then a
  readiness-gated swap while the old material stays attached. `usePBRMaterial` refcounts each URL and
  only disposes/evicts a zero-user texture, so the shared 512 normal/roughness files survive 1K↔512
  swaps.
- `renderStats` enumerates scene textures on demand and estimates RGBA8 bytes with mip overhead; the
  dev snapshot distinguishes the full-scene working set from the probe's decode-all set (42 MiB vs
  44 MiB in the probe).

Recorded deviations in this area:

- **Opaque core base radius.** The authored 0.70/0.85/1.0 core scales multiply an inner 0.5-radius
  base. With a literal radius-1 base the near core diameter (1.4 × cluster scale) fully contains the
  1.35 × 1.15 card cross, hiding every leaf; the evidence screenshots show the difference. The card
  dimensions, core scale multipliers, and coverage caps are unchanged.
- **Medium shadow proxy.** Medium's canopy shadow is submitted from a detail-0 proxy instead of the
  90 detail-1 cores because one instanced bounding volume cannot be culled per tree; the raw core
  submission pushed the Medium triangle delta to +8,384 against the 5,500 cap. The visible shadow
  remains the simplified opaque canopy shadow.
- **Raw texture-object drift.** Rapid Low↔Ultra swaps leave a small number of cached/uploaded texture
  objects that the scene enumeration does not count; the same drift appears on the pre-TASK-016
  baseline and does not grow with the estimated payload.

## Scene materials and lighting

TASK-017 owns the canonical preset table in
[`propMaterials.ts`](../../apps/web/src/game/scene/propMaterials.ts). Every new consumer passes a
preset to `ParkedPBRMaterial`; the preset supplies the asset, canonical repeat/wrapping, normal
scale, roughness multiplier, metalness, environment intensity, and flat shading. Per-element color,
emissive color/intensity, and per-instance colors remain caller inputs because the existing palette
is authoritative. A per-element tint clone shares the staged material's texture objects; it does not
clone a texture or change a shared URL's transform.

Current lighting uses the 1K HDRI, without its sun, for ambient and reflections. The values are in
[`Lighting.tsx`](../../apps/web/src/game/scene/Lighting.tsx) and the place of the sun in
[`sunlight.ts`](../../apps/web/src/game/scene/sunlight.ts). Low has no HDRI. The `0.85` hemisphere
fallback exists only while an enabled HDRI is loading or has failed; it is not the Low-tier lighting.

- **Ground:** a 96 × 96 grass plane uses the Poly Haven grass set with a `#b4f0c4` tint and the
  canonical `32 × 32` repeat. Medium/High/Ultra load the shipped 1K JPG set; Low selects the prepared
  512 WebP variant. The plaza circle and path segments use the CC0 `Pavement 01` set (1024 albedo +
  512 data maps) with the current `#e2d4bd` tint; plaza curb rings, the outer sidewalk ring, path
  borders, and the small painted marker use the same pavement/masonry presets with their current
  tints. Rings and long strips use geometry-generated UVs (2.4-unit pavement tile) and keep the shared
  URL at repeat `[1,1]`. The pavement preset uses normalScale `0.48`, roughness `0.62`, and environment
  intensity `0.7` for a brighter, restrained reflective finish. Procedural pavement/grass remain the
  local fallbacks.
- **Roads:** both outer-road planes share one `Asphalt Floor` material with UVs generated from the
  geometry so one tile covers 2.3 × 2.3 world units and the URL keeps repeat `[1,1]`. Lane markings
  use the mineral masonry preset with a low normal scale; sidewalks use the pavement preset with
  geometry UVs. The previous flat materials stay attached until the maps are ready.
- **Buildings:** the café, residence, and house wall material uses the CC0 `Beige Wall 001` set with
  repeat `[2,2]`, normalScale `0.45`, and each building's existing tint. Roofs use the clay roof
  preset; foundations, chimneys, steps, fountain tiers, and planters use the mineral masonry preset;
  trim, doors, shutters, fences, and pergolas use raw or painted wood; hardware, rails, HVAC,
  drainpipes, and supports use brushed metal; awnings and umbrellas use linen; the façades' procedural
  plaster remains each wall's fallback.
- **Distant houses:** the twelve existing silhouettes keep their five meshes per house and receive
  facade, roof, glass, and masonry stoop presets. One staged facade base is tint-cloned per house; no
  geometry, transform, or draw count changed.
- **Benches:** the three `bench.glb` instances lack UVs. `ensureBoxUVs` projects local positions by
  dominant normal axis into 0.75-unit tiles once, mutating the cached shared geometry only when the
  `uv` attribute is absent. Three clones and later remounts reuse the same UV buffer; positions,
  normals, indices, and bounds are untouched. The GLB gets raw wood with metalness 0; the procedural
  fallback gets wood and metal.
- **Fountain:** the stone tiers use mineral masonry with the existing light/dark tints. The animated
  water normal is the same shared 256 procedural texture; the three ripple ring materials sample it with
  normalScale `0.10` and keep their per-ring opacity animation. TASK-039 replaced the flat water
  material with the tier-aware water shader below (the texture is still procedural, no new asset).
- **Playground:** sand uses the scripted Poly Haven set; timber/top boards use playground wood; frames,
  ropes, caps, and the seesaw use painted metal with per-role metalness; rubber-like seats/grips use
  metalness `0.05`; bolts use the fastener preset.
- **Street furniture:** café table tops and place settings use glazed mineral masonry, chairs use raw
  wood, legs/poles/supports use structural metal, umbrella canopies/trim use linen, pastry uses the
  sand preset with normalScale `0.20`, and the menu board uses wood with glazed strips.
- **Vegetation:** nine trees and seven bushes keep one instanced trunk draw, one instanced branch draw
  with the photographic bark set, one opaque-core draw, and one alpha-tested leaf-card draw. The
  opaque cores, decorative shrubs, 112 instanced flowers, and 160 grass tufts use the opaque garden
  leaf albedo with their existing per-instance colors and the shared foliage data maps. No new card,
  alpha sort, LOD threshold, shadow proxy, or collider was added.
- **Cars:** four decorative hatchbacks keep exactly six instanced draws (paint, glazing, tires/dark
  trim, rims, headlights, taillights). Paint keeps the TASK-016 maps; glazing reuses the clean crop as
  opaque glass; tires/dark trim use the rubber-like metal preset; chrome uses roughness `0.50` and
  metalness `0.70`; headlights/taillights use the lens preset with their existing emissive values.
- **Characters:** rigged character GLBs with `MeshStandardMaterial` clones for palette tinting; see
  the next section. No character material or model changed.
- **HUD:** DOM/CSS over the canvas, plus drei `Html` overlays for name tags, speech bubbles, and the
  café sign.

The 1K HDRI is the only environment map shipped. No 2K map, new environment map, post-processing
change, new building/ground model, or plaza re-layout is part of this build; TASK-019 adds only the
seven validated foliage/park GLBs described below.

### TASK-017 payload and counters

The TASK-017 payload arithmetic uses RGBA8 equivalents with 4/3 mip overhead: one 512 texture is
1,398,102 B, a 512 three-map set is 4,194,306 B, and a 1024 albedo plus two 512 data maps is
8,388,610 B. The expected net payload is 30,758,244 B (29.33 MiB) on Low and 39,146,852 B (37.33 MiB)
on Medium/High/Ultra; the hard caps are 32 MiB Low, 40 MiB Medium+, and 76 MiB transient. The measured
scene estimate is lower because the replaced procedural 256×256 maps leave the scene: +21.0 MiB Low
and +29.0 MiB Medium+, both inside the caps. `renderStats.test.ts` reproduces the arithmetic.

Frozen counters (one fresh page per tier, `?debugFps=1`, clock 26.944444 s, same camera/room state)
against the merged TASK-016 baseline:

| Tier   | Calls | Baseline calls | Triangles | Baseline triangles | Scene MiB | Baseline MiB | Net MiB |
| ------ | ----: | -------------: | --------: | -----------------: | --------: | -----------: | ------: |
| Low    |   942 |            942 |   177,654 |            177,654 |    137.67 |       116.67 |   +21.0 |
| Medium | 1,631 |          1,631 | 1,021,453 |          1,021,453 |    171.67 |       142.67 |   +29.0 |
| High   | 1,632 |          1,632 | 1,022,433 |          1,022,433 |    171.67 |       142.67 |   +29.0 |
| Ultra  | 1,632 |          1,632 | 1,022,469 |          1,022,469 |    171.67 |       142.67 |   +29.0 |

Draw calls are unchanged, triangles are exactly zero-delta, and the six car draws, foliage/flower/
grass batches, Medium canopy proxy, and distant-house mesh counts are unchanged. The
`ParkedPBRMaterial` loaders are renderless. Twenty Low↔Ultra swaps leave the scene estimate at
171.67 MiB with raw `gl.info.memory.textures` drifting 135→150 (the pre-existing cached/uploaded
object artifact; TASK-016 moved 153→165). The steady raw counts are 71 (Low) and 135 (Medium) versus
the 89/153 baseline; the scene estimate is the authoritative payload measure. Forced context loss/restoration returns the same
canvas and a visible scene.

### Matched production benchmarks

Three 30 s production runs per tier on the reference iGPU (1440×900 CSS, DPR 2, integrated adapter)
against the merged TASK-016 commit. Medians; raw JSON is in
[`docs/reviews/TASK-017/`](../reviews/TASK-017/evidence.md) (`final-baseline-run1..3.json`,
`final-after-run1..3.json`).

| Tier   | Baseline avg / p50 / p95 | After avg / p50 / p95 | Δ avg frame | Δ p50 | Δ p95 | Gate     |
| ------ | ------------------------ | --------------------- | ----------- | ----- | ----- | -------- |
| Low    | 60.0 / 16.7 / 19.2 ms    | 60.0 / 16.7 / 19.4 ms | 0.00 ms     | 0.0   | +0.2  | pass     |
| Medium | 37.9 / 26.3 / 30.2 ms    | 35.1 / 28.3 / 34.5 ms | +2.10 ms    | +2.0  | +4.3  | **fail** |
| High   | 25.1 / 39.7 / 44.3 ms    | 22.6 / 44.0 / 49.6 ms | +4.41 ms    | +4.3  | +5.3  | **fail** |
| Ultra  | 19.8 / 49.6 / 57.9 ms    | 19.0 / 52.4 / 58.8 ms | +2.12 ms    | +2.8  | +0.9  | **fail** |

Medium absolute FPS `35.1 ≥ 30` passes, but the Medium average/p50/p95 regression bounds and the
other-tier average/p50 bounds do not. A targeted optimization round then tested a distant/sub-40 px
albedo-only realization, all-512 textures, material-clone consolidation, and shadow-caster removal;
none produced a measurable improvement (the data-map-only ablation recovered ~1.3 ms but also removed
TASK-016 maps, which the task preserves). The distant realization was reverted. The fresh
back-to-back matrix is in
[`docs/reviews/TASK-017/evidence.md`](../reviews/TASK-017/evidence.md) § "AC-18 optimization round"
(Medium 35.1 vs 37.8, High 22.8 vs 25.1, Ultra 18.6 vs 20.2; Low was recorded under higher host load
in that run and passed in the earlier clean matrix). TASK-017 remains **BLOCKED** on AC-18: the
required photographic coverage costs roughly 2–4 ms on this iGPU, and no spec-compliant,
coverage-preserving subset was found that meets the gate. The existing absolute High/Ultra misses
(22.8/18.6 FPS) remain the TASK-005/TASK-014 limitation and are not fixed here.

## TASK-019 GLB foliage and park props

TASK-019 replaces the near-LOD geometry of the nine authored trees and the seven bushes, and four
procedural prop subsystems, with the seven validated CC0 GLBs. It does not change placements,
colliders, seats, point-light counts/settings, camera, DPR, effects, shadow bias/normal bias/map
size/frustum, or gameplay. Low is deliberately procedural-only with **zero TASK-019 requests**.

> **Shipped state (TASK-024, 2026-12-10).** The TASK-025 interim posture described below is
> superseded: the seven broadleaf near placements and the seven near bushes mount the hybrid
> composite of the [TASK-024 section](#task-024-hybrid-foliage-2026-12-10), and `paddock-tree.glb`
> is retired from the manifest, notices, verifier inventory, and filesystem (76 files /
> 16,750,970 B). The TASK-019 bullets in this section describe the original GLB substitution and
> are historical; cherry, shrub, prop, threshold, hysteresis, and cadence behavior are unchanged.

### Partition and fit

- `TREES`/`BUSHES` remain the source for authored placement. Medium/High/Ultra near placements show
  the GLB; mid/far/loading/error placements keep the existing trunk, branch, opaque core, and
  leaf-card implementation. The 4 Hz sampler and two-unit hysteresis are unchanged.
- At the spawn follow target `(0.256,1.728)`, the frozen fixture is Medium 3 near trees (2 cherry /
  1 broadleaf) + 6 mid, High 8 near (2 cherry / 6 broadleaf) + `south-west` mid, Ultra 9 near, and
  seven near bushes on every Medium+ tier. Low keeps its existing procedural near count (0 near
  trees, 2 near bushes) and never mounts the loader.
- Base target heights before authored scale are cherry `3.6185`, broadleaf `3.3825`, and shrub
  `0.915`. Uniform fits centre the source XZ footprint at the authored anchor and ground the lowest
  point at local Y=0. The exact final heights are `4.884975`/`3.720750`/`4.228125`/`4.059`/`3.551625`/
  `3.889875`/`4.228125`/`3.618500`/`4.059` for the nine trees and
  `0.777750`/`0.915`/`0.658800`/`0.823500`/`0.732`/`0.686250`/`0.594750` for the bushes.
- Props: lamps fit to 3.93 high with local +Z facing the plaza centre; the swing fits to 2.645 and
  keeps its existing seat sine (`sin(elapsed×1.25+phase)×0.3`, phases 0/1.6); the seesaw fits to
  0.675 with rotation `π/2+0.25` and stays static; the circular beds use
  `2.48/max(sourceSizeX,sourceSizeZ)` and are grounded. The unchanged lamp point lights stay at
  Y=3.3; the fitted lens centre is Y=3.55 (within 0.25).

### Instancing, materials, and shadows

- One parsed source per model. Static models use `InstancedGLB` batches keyed by source geometry +
  material + palette variant + shadow role. Swing/seesaw use one `cloneAssetScene` hierarchy each.
  Clones share geometry/materials/textures. Max capacity is exactly 73 matrices × 64 B = **4,672 B**:
  cherry 6, paddock 21, shrub 14 (shared wood 7 + green leaves 6 + pink leaves 1), lamps 8, beds 24.
  There is no instance-color buffer.
- Source geometry/material/texture ceilings are **28 / 25 / 3**, and the accepted set uses exactly
  28 unique source geometries, 24 source materials plus the shared pink shrub leaf variant, and
  three textures (two 512² cherry WebPs and one 256² bed WebP). The pink shrub leaf material is
  shared by the one pink placement; shrub wood is shared by both variants.
- All seven sources are OPAQUE. There is no MASK/BLEND material in the accepted set, so the §4.6
  alpha-cutout depth path is implemented but not exercised; cherry concrete pits, the paddock turf
  collar, and lamp lenses receive but do not cast. Foliage bark/leaves use metalness 0, roughness
  0.85–1.0, and environment intensity 0.2–0.25. Palette roles are `#7b5a43` bark, `#f2a9bd`/`#f7c2cf`
  blossom, `#6fa564`/`#7fb36f` broadleaf, `#8cb873` collar grass, `#d8c5aa` pit pavement, `#6fa564`
  green shrub, `#f2a9bd` pink shrub, and the lamp lens `#ffe5ae` / emissive `#ffc76a` at 1.6.
- `StagedGLB` keeps the procedural subtree attached until every source texture is uploaded through
  `gl.initTexture`, then hides that model's procedural near instances. A failure restores that exact
  local subtree; it does not blank the plaza, duplicate the GLB, or retry per frame. `disposeAssetCache`
  remains a retirement operation, not an LOD transition.

### Measured counters and texture payload

Fresh page per tier, `?debugFps=1`, clock 26.944444, 1440×900 CSS, DPR 1, HUD hidden. Baseline is
the branch-cut `84855a8`; after is the final branch.

| Tier   | Baseline calls / triangles | After calls / triangles |  Call cap |  Triangle cap |
| ------ | -------------------------- | ----------------------- | --------: | ------------: |
| Low    | 942 / 177,654              | **942 / 177,654**       | 942 exact | 177,654 exact |
| Medium | 1,631 / 1,021,453          | **1,513 / 1,020,307**   |     1,649 |     1,028,193 |
| High   | 1,632 / 1,022,433          | **1,506 / 1,018,319**   |     1,650 |     1,029,753 |
| Ultra  | 1,632 / 1,022,469          | **1,503 / 1,019,235**   |     1,650 |     1,029,749 |

The conservative all-selected expectations were 942 / 1,557 / 1,558 / 1,558 calls and
177,654 / 1,021,749 / 1,023,393 / 1,023,389 triangles. Measured counts are lower because the actual
procedural lamp/bed/swing geometry exceeds the §4.8 conservative table and the three receive-only
roles remove shadow triangles; no hard cap is exceeded. Scene-attached RGBA8+mip estimates are Low
144,354,004 B, Medium/High/Ultra 178,957,012 B (cap 196,782,804 B); the new 3 textures replace the
old bed's 512² soil texture in the scene estimate, so the steady total is actually lower than the
baseline. Instance matrices remain 4,672 B.

### Matched Intel frame-time matrix

Final production builds (`index-QuBlWMy8.js` baseline, `index-DiuBvLUU.js` after), all tiers, 30 s
walk/chat/zoom, 1440×900 CSS, DPR 2, `--adapter integrated`, `--require-hardware`. Medians of three
runs; raw JSON under [`docs/reviews/TASK-019/`](../reviews/TASK-019/evidence.md).

| Tier   | Baseline avg / p50 / p95 | After avg / p50 / p95     | Δ avg frame | Δ p50 | Δ p95 | Result        |
| ------ | ------------------------ | ------------------------- | ----------: | ----: | ----: | ------------- |
| Low    | 53.0 / 18.2 / 23.3 ms    | **54.5 / 17.5 / 22.8 ms** |    −0.52 ms |  −0.7 |  −0.5 | pass          |
| Medium | 34.9 / 28.5 / 32.4 ms    | **35.0 / 28.5 / 32.5 ms** |    −0.08 ms |   0.0 |  +0.1 | pass; ≥30 FPS |
| High   | 22.8 / 43.7 / 49.1 ms    | **22.6 / 43.8 / 49.9 ms** |    +0.39 ms |  +0.1 |  +0.8 | pass          |
| Ultra  | 18.8 / 52.8 / 58.3 ms    | **19.0 / 52.5 / 59.4 ms** |    −0.56 ms |  −0.3 |  +1.1 | pass          |

Low uses the isolated matched pair; the all-tier Low samples were thermally contaminated by the
interactive host session and are preserved as excluded runs. The High/Ultra absolute FPS limits
(22.6/19.0 FPS on this iGPU) are unchanged in kind and are reported, not claimed as 60 fps. No
production run logged a console error. The benchmark harness does not implement `--tier all`; the
equivalent four explicit `--tier` flags were used.

### Lifecycle and limitations

- Twenty Low↔Ultra swaps leave the scene-attached estimate constant (144,354,004 B Low /
  178,957,012 B Ultra) and the calls/triangles stable. Raw `gl.info.memory.textures` grows by one
  object per swap in both baseline and after runs (the pre-existing ParkedPBR cache artifact); the
  settled after count is +3 over baseline, exactly the three new GLB textures.
- Ten probe cycles each report 24/24 TASK-017 WebPs, 7/7 TASK-019 GLBs, 48 total WebPs, and zero
  probe errors. Two render-stability runs each pass 107/107 checks; six adapter remounts and four
  forced context-loss/restoration cycles return the same visible canvas. The transient Low→Ultra
  sampler peaks at 156 raw texture objects and 178,957,012 B scene estimate, then settles back.
- The accepted sources are opaque geometry, so the spec's MASK alpha-cutout shadow rule is not
  exercised; there are no opaque-card rectangles or double-darkened canopy shadows in the
  two-direction probe captures.

## Character runtime

> **Since TASK-062** the character GLBs are the MakeHuman bodies; see
> [MakeHuman characters](#task-062-makehuman-characters). This section describes the runtime around them.

`CharacterModel` loads a character GLB plus separate idle, walk, and run GLBs through the Phase 3.1
loader cache. The character GLB's embedded character clip (source name `mixamo.com`, renamed `Idle`)
is a seated pose and is not played; idle comes from `remy-idle.glb` / `kate-idle.glb`. Five shared
animation-only GLBs add SitDown, Sitting, StandUp, Talking, and SittingTalking; the TASK-019
inventory was 75 files / 16,524,878 bytes, including 14 character/animation GLBs and the seven
TASK-019 foliage/park models (superseded by TASK-024: 76 files / 16,750,970 bytes).

- **Fit:** every preset is fitted to `1.75` world units with `computeModelFit`; Diego's `0.82` scale
  is applied outside the fit group.
- **Retargeting:** only quaternion tracks are kept. Root translation and scale are dropped,
  `_$AssimpFbx$_Rotation` helper targets fall back to the base bone, unresolved tracks are ignored,
  and duplicates keep the exact target.
- **Mixer:** idle variants and actions with a `0.2` s crossfade; walking through the gait controller
  ([TASK-089](#task-089-gaits-feet-and-faces)).
- **Wave emote:** Optional one-shot override from `/assets/models/animations/wave.glb`. `LoopOnce`,
  `clampWhenFinished = true`, 0.2 s crossfade in/out. Movement cancels immediately. A trigger is
  eligible for `500 ms` after the client observes it; a fresh revision blocked by an overlay, clip
  load, or low LOD stays pending in a ref, while a stale one is consumed without playback. Remount or
  LOD return never replays. NPCs skip the Wave load. No React/Zustand write is added per frame.
- **Anchored/Talk overlay:** `CharacterActionOverlay` loads the catalog's action clips through one
  keyed `actionClips` map, each in its own error boundary. A pure reducer owns the generic
  enter/occupied/exit and three-second Talk states; the component samples XZ only inside the source
  settle window and the vertical offset only inside its independent window, using the same clamped
  animation clock as the mixer. The clip registry is read inside `useFrame`; there is no React state
  per frame. `Talking` is used while standing and `SittingTalking` while seated.
- **Trigger/debug refs:** Wave arbitration state, pending Talk, transition timing, and the keyed DEV
  character snapshot live in refs. The snapshot is read on demand by the committed probe; it is
  guarded by `import.meta.env.DEV` and is absent from the production bundle.
- **Measured actor collider:** a one-time `THREE.Box3` measurement of both presets produced shared
  game-config constants (`0.22` half-width, `0.08` walking radius, `0.09` shin depth, `0.28` seated
  body, `0.56` seated leg reach). Standing collision is two facing-aware circles; rotated benches
  use an oriented footprint. The nav grid is rebuilt from the same `PLAYER_RADIUS`; the p95
  pathfinding budget still holds. No per-frame measurement runs.
- **Wave/action coordination:** An active object/talk overlay stops an in-flight Wave and blocks a
  fresh one only while it stays inside the `500 ms` window, so a full-body Wave cannot blend with
  Sitting or Talking. The HUD Wave button is `aria-disabled` while seated or inside a sit/stand/talk
  window and does not send.
- **Tinting:** body/skin keeps its face map; hair, top, bottom, and shoes clone materials, remove the
  albedo map, and set the palette color. Eyes and eyelashes keep the original material. Skin
  roughness is `0.75`, hair `0.65`, clothing/shoes `0.85`; metalness is `0`.
- **Shadows:** body, hair, and clothing cast shadows; eyes and eyelashes receive but do not cast.
  Skinned meshes set `frustumCulled = false`; non-skinned geometry recomputes its bounding sphere.
- **LOD:** local player always full. Non-local characters use the tier distances with 2-unit
  hysteresis, checked four times per second. Low is a palette capsule with no mixer update; beyond
  the low distance the character is hidden. Name tags and bubbles hide with it. The low silhouette
  is a few hundred triangles and uses no new asset.
- **Count cap:** the local player occupies one slot; only the nearest `cap - 1` NPC/remote candidates
  are drawn. The order is sampled at 0.25 s from mutable runtime positions. Cap-excluded characters
  are hidden (no character draw calls), and their tags/bubbles are not rendered. Independently, the
  scene renders at most nine remotes because the room admits ten players.
- **Cosmetics (TASK-040 slice 40C):** `applyCosmetics` runs in `CharacterModel` after the tint and
  only for a character that has equipment (the local player and the Avatar studio); with nothing
  worn it returns a no-op handle and allocates nothing, so every other character and the empty-wardrobe
  case cost exactly what they did before.
  - Colour/pattern variants clone the already-tinted source material once per (source material,
    variant) in a `WeakMap`; the grey pattern textures are generated once (64 px canvas) and shared.
    No GLB is fetched and no texture ships.
  - Accessory and hairpiece parts are unit box/sphere/cylinder geometries shared across all
    characters, scaled per part, with one cached `MeshStandardMaterial` per colour. The worst
    combination worn at once (hat, glasses, bag, hairpiece) is about a dozen small meshes, a few
    hundred triangles, and no extra textures.
  - Attachment frames (bone rest rotation and scale) are captured once per loaded model, never per
    frame. Re-applying disposes nothing shared; `restore()` removes the anchor groups and puts the
    original materials and visibility back.
  - Accessory parts cast shadows only on the High and Ultra tiers; Low and Medium draw them without
    a shadow pass. The low-LOD silhouette uses the worn colours through `resolveCosmeticColors`
    instead of mounting the rig.
  - There is no per-frame React or Zustand write; a layout effect re-runs the layer only when the
    equipment, the appearance or the shadow setting changes.
- **Fallback:** every character subtree uses `AssetBoundary` with the procedural `AvatarModel` as both
  the loading and error fallback; the reset key includes the character, idle, walk, and run paths.

## High-frequency state

The renderer keeps world state out of React:

| State                         | Where it lives                                | React involvement                                                              |
| ----------------------------- | --------------------------------------------- | ------------------------------------------------------------------------------ |
| Local position and rotation   | `localPlayerRuntime` mutable object           | A throttled minimap sample writes `localPosition`.                             |
| Local movement keys           | `useKeyboard` ref                             | Only the panel-open boolean is subscribed.                                     |
| Local action snapshot         | `localActions` external store                 | `useSyncExternalStore`; publishes only on action/timer.                        |
| Remote positions and motion   | `remoteRuntime` map                           | Roster changes come from the room store.                                       |
| Character animation phase     | `useFrame`, mixer, and refs                   | None per frame.                                                                |
| Character LOD level           | Throttled local state                         | One write at most every `0.25` s when a threshold moves.                       |
| Character nearest-first order | Mutable module store + `useSyncExternalStore` | Re-sorted at most every `0.25` s.                                              |
| Camera position and zoom      | `useFrame` mutating the R3F camera            | Store changes only for zoom/reset. Projection rebuilds only when zoom changes. |
| Network snapshots             | About 10 Hz from `PlayerAvatar`               | None; the client sends imperatively.                                           |
| Minimap sample                | About every `0.14` s                          | One store write only when XZ changed.                                          |
| Debug FPS overlay             | Dev-only DOM refs and `useFrame` sampler      | No React state; compiled out of production.                                    |

The minimap sample is the only per-frame-adjacent React store write. Do not add another one for a
position, animation, or camera value. Add a mutable runtime field and read it inside `useFrame`
instead. A stationary avatar publishes the first sample and then nothing until its XZ changes; a
stable zoom produces no camera projection rebuild while walking.

The TASK-014 counter evidence (dev probe, 5 s intervals) is: pre-fix stationary 5 s added 197
projection updates and 33 minimap writes; post-fix stationary 5 s added 0 and 0, walking 5 s added
0 projection updates and 24 minimap samples, and zoom/reset/resize still increased the projection
counter. Full snapshots are in
[`render-dev-before.json`](../reviews/TASK-014/render-dev-before.json) and
[`render-dev-after.json`](../reviews/TASK-014/render-dev-after.json).

## Fullscreen resize

TASK-015 requests browser fullscreen on `document.documentElement`, not on the canvas. The HUD,
toast, and native panel dialogs therefore remain inside the fullscreen document while the existing
full-viewport `.app-root` / `.scene-layer` / `.scene-canvas` layout expands.

- React Three Fiber keeps ownership of canvas resizing through its existing viewport/ResizeObserver
  path. The task adds no resize polling loop, no manual backing-resolution write from React, no second
  WebGL context, and no change to DPR caps, graphics tiers, post-processing, models, or textures.
- Fullscreen state is event-driven through `fullscreenchange` and the `useFullscreen` external store;
  it is not a per-frame or persisted preference. The renderer still does not read fullscreen state in
  `useFrame`.
- TS-07/TS-08 manually check CSS and backing canvas dimensions before and after enter/exit and click a
  known ground location after each transition. TASK-015 evidence records the measured viewport and
  canvas values; this is not a new FPS claim.

## Performance evidence and current limits

The project targets at least 30 fps on the Intel Raptor Lake-S UHD iGPU at 1440 × 900 CSS,
`deviceScaleFactor: 2`, default Medium, and 60 fps-class on the RTX 5070 Laptop GPU at High/Ultra.
The 2026-12-07 measured matrix above meets the Intel Low target, the Intel Medium average, and the
RTX average/p50/max targets, but misses the Intel Medium and RTX p95 targets. Treat the p95 targets
as goals, not as met claims; the raw numbers, confirmation runs, loaded-run appendix, and limitations
are in [`docs/reviews/TASK-005/evidence.md`](../reviews/TASK-005/evidence.md).

**Historical TASK-005 measurement (2026-12-05).** These numbers are kept for the performance record
and are not the current inventory or test totals:

| Check                                     | Result                                                         |
| ----------------------------------------- | -------------------------------------------------------------- |
| `npx pnpm test`                           | Web 63, game-config 17, validation 9; all passed               |
| `npx pnpm --filter @the-simsis/web build` | `dist/assets/index-*.js` 1,698.24 kB / 474.56 kB gzip          |
| `node scripts/verify-assets.mjs`          | 14 files, 10.35 MiB total, all checks passed                   |
| `npx pnpm check`                          | Exit 0 (format, docs, lint, typecheck, tests, build)           |
| Container smoke                           | Passed; web/API/game-server health 200 and room join succeeded |
| Production bundle search for `debugFps`   | 0 matches; the dev FPS overlay is excluded                     |
| Production bundle search for `assetProbe` | 0 matches; the dev probe is excluded                           |

The current verifier (2026-12-09, TASK-019) reports **75 files, 16,524,878 bytes (15.76 MiB)** and
all checks passing; the current
TASK-009 interaction check adds sit/stand/talk/speech coverage, and TASK-011 adds remote Wave/Talk
mixer checks plus source-window motion traces. TASK-011's keyed character debug registry is guarded by
`import.meta.env.DEV`; the production-bundle search for `__simsisCharacterDebug` reports 0 matches in
the evidence. The detailed baseline, final, and ablation matrices are in
[`docs/reviews/TASK-005/evidence.md`](../reviews/TASK-005/evidence.md).

Other current limits:

- Foliage now consumes environment `lodDistances`; fog and the distant scene still provide the
  horizon treatment. The far procedural foliage LOD keeps the opaque core only; Medium+ near
  placements use the staged GLBs described above.
- The 2K HDRI is not shipped; High/Ultra use the 1K file at the stronger intensity.
- The character GLBs are shipped at float precision with WebP textures, not
  `KHR_mesh_quantization`; the animation GLBs keep float keyframes and use no geometry/texture
  compression. This was a recorded deviation to keep bind-pose fitting correct. The files remain
  inside the 5 MiB per-file cap and the 20,448,154-byte effective total cap.
- Raw Mixamo sources remain in prior Git history (about 124 MB) even though the current tree and
  container context exclude them; removing history requires an unauthorized destructive rewrite.
- A pre-existing drei `Html` StrictMode development warning remains. It is dev-only and independent
  of TASK-003.
- TASK-014's ten-minute soaks did not reproduce a correlated organic black interval. Four single-frame
  black screenshots were retained (two dev-before, one production-before, one earlier production-after
  run); each had a normal capture 80 ms later, live renderer counters where available, and no
  context/composer/asset event. The application-side code-confirmed paths are fixed, but the user's
  original organic blink is not uniquely proven fixed. See
  [`docs/reviews/TASK-014/evidence.md`](../reviews/TASK-014/evidence.md).
- Deliberate adapter changes still remount the Canvas as designed. That path raises a pre-existing
  React 19/R3F `removeChild` console exception in Chromium; it exists before and after TASK-014 and is
  outside the remount contract.

## Adding a map to preload (TASK-034)

Boot preloading is map-generic. One runner (`apps/web/src/game/loaders/mapPreload.ts`) owns the
worker pool, byte progress and the progress channel; a map only contributes a descriptor. The
session gate in `App.tsx` never reads the descriptor, so login and the map backdrop stay configured
rather than assumed.

A descriptor (`MapDescriptor`) declares:

- `id` and `labelKey` (the loading-screen label, a `MessageKey`);
- `assets`: PBR texture maps, GLTF/scene files, environment maps, audio or other heavy files, each
  with a stable `id`, a same-origin `url` and a `group`;
- optional `procedural` generator ids from `game/textures.ts` to warm.

To add a map:

1. Create `apps/web/src/game/maps/<map>.ts` and export its descriptor. Reuse the manifest helpers
   (`ALL_ASSET_ENTRIES`, `selectTextureVariant`) when the map uses the shared asset system; a map
   with its own files just lists URLs.
2. Import it in `apps/web/src/game/maps/registry.ts` and add it to `MAP_REGISTRY`. Add a translation
   key for `labelKey` in `packages/game-config/src/i18n.ts`.
3. Nothing else changes. `App.tsx` resolves the boot map with `resolveBootMapId` (default `plaza`,
   `?map=<id>` to exercise a new one), `preloadBootMap` streams it, and `BootScreen` binds its label
   to the descriptor. The same descriptor drives the runner's `preloadMapGroup`, the hook point a
   future real-time player/asset streaming caller can use without a new code path.

The test `apps/web/src/game/loaders/mapPreload.test.ts` proves a synthetic second map (`harbour`)
preloads through the same boot adapter, reports monotonic progress to 100 %, loads only one group on
request, and records a failed asset without aborting the run.

## Mall rendering budget (TASK-040 slice 40B)

The mall is fully procedural: `MALL_MAP.assets` is empty, so entering it downloads nothing. Draw cost
is kept flat by construction:

- Shop racks are two `InstancedMesh` objects for the whole mall (one draw call each); counters,
  walls and the floor are a handful of plain boxes; signs are small canvas textures (one per shop,
  generated once).
- The **Low** tier draws the floor as a flat colour (no tile texture, `textureScale` at most 0.5) and
  keeps the plaza's other Low-tier limits. Medium and High add the tile texture and shadows.
- Lighting uses the plaza HDRI only in the plaza; the mall uses a hemisphere fallback and a larger
  shadow frustum (extent 34 against 24).
- The camera follows closer in the mall (`cameraFollow` 0.9) so the interior fills the screen.
- Plaza assets are not purged on entering the mall, so memory stays at the plaza level plus the mall's
  small buffers. A purge-on-travel step is a later optimisation.

Frame-time measurements for the mall are in
[`docs/reviews/TASK-040/40B.md`](../reviews/TASK-040/40B.md).

## Shopping-center realism by tier (TASK-041)

`GraphicsConfig` carries two fields that scenes read to decide how much to draw. They are static per
tier, never React state, and nothing is allocated per frame.

| Field             | Low     | Medium     | High       | Ultra      |
| ----------------- | ------- | ---------- | ---------- | ---------- |
| `materialQuality` | `basic` | `standard` | `physical` | `physical` |
| `detail`          | `low`   | `medium`   | `high`     | `ultra`    |

- **Mall furniture and fixtures** (`apps/web/src/game/scene/mall/`) are built from procedural
  geometry per kind and `detail` level (`PartBuilder`), cached and shared across instances. Detail
  raises counts and trim: plants use 2, 4 or 7 leaf lobes on Low, Medium and High/Ultra, flowers
  appear from Medium up, and the escalator steps use fewer segments on Low. `mallGeometry.test.ts`
  checks that every kind builds at every level and gains detail on higher tiers.
- **Shop fit-outs** (TASK-069, `shopGeometry.ts`, `shopMaterials.ts`, `shopPalette.ts`) build each
  ground-floor shop from its floor plan (`SHOP_LAYOUTS` in game-config) with `PartBuilder.group`, one
  merged geometry per slot per shop. A shop renders with tinted copies of nine slots (wall paint, trim,
  frames, accent, upholstery, four cloth colours) that share the mall's textures and shader programs, so
  it costs a few small materials and no extra compile; `ShopFitout` frees only its own copies. The
  floor overlay is a flat-colour plane 6 mm above the oak planks (none for Atelier Norte), so it carries
  no grain map and no planar reflection (Ultra's mirror share on shop floors is the oak's only).
- **Mall materials** follow `materialQuality` (`mallMaterials.ts`): `basic` (Low) is flat colour,
  `standard` (Medium) adds roughness and metalness with grain, weave and tile detail, and `physical`
  (High, Ultra) adds clearcoat floors and stone, sheen fabric and reflective glass. The follow-up adds
  separate tile/plank/wood/lawn relief maps, mineral grain, and alpha-cut `leafCard` geometry around
  smaller canopy cores. The polished tile floor uses roughness `0.22`, clearcoat `0.92`, and
  clearcoatRoughness `0.055`; `mallMaterials.test.ts` pins those values and the Low/Medium fallbacks.
- **Indoor light** on the mall maps is a warm hemisphere light plus one directional light and
  `MallAtmosphere`: a 256-resolution procedural soft-box environment with ceiling strips, plus the
  existing tier-capped local lights. Ground and first-floor gameplay and `MallProbe` share that exact
  component and the normal `GraphicsEffects` pipeline, so the probe no longer hides reflections or
  post-processing.
- **Clothes and accessories** (`apps/web/src/game/cosmetics/`): Low keeps the original pattern
  texture; Medium adds a woven normal map and smoother pattern (a grain map on shoes); High/Ultra
  switch to physical materials with fabric sheen (clearcoat on shoes). The six modelled accessories
  (gym sack, satchel, crossbody bag, cap, felt hat, round spectacles) are plain geometry built once,
  with no new texture file.
- **No new asset is downloaded.** Every texture is generated at load into a small canvas, and the
  mall maps still declare no assets.

### Plaza material and decoration follow-up (TASK-042)

- `plazaDetailGeometry.ts` builds five-petalled flower heads, one shared octagonal timber planter
  geometry, and the fountain's merged curved streams. Low keeps simple flower heads and no stream
  geometry; Medium/High/Ultra increase flowers, grass and stream counts without changing colliders.
- `FlowerInstances` and `GrassTufts` rewrite instance matrices and bounding spheres when their staged
  material or geometry changes. This prevents the R3F batch reconstruction during PBR staging from
  leaving every instance at the origin.
- `NeighborhoodDecor` reuses the photographic wood/metal/masonry/glass presets for a bus shelter,
  bicycles, bins, outer benches and flower boxes beyond the ±13.5 walkable bounds. It adds no people,
  interactions or blockers.
- `plazaDetailGeometry.test.ts` checks geometry, tier detail, determinism and bounds. The dev-only
  `PlazaProbe` renders the same plaza lighting, materials and effects without accounts, avatars or
  NPCs for reference screenshots.

Not measured yet: frame time per tier for the new mall, and the draw-call count of the first floor.
Run the matched benchmark (see "Benchmark harness") before relying on any number for TASK-041.

## Debug FPS overlay

Development builds support:

```text
http://localhost:5173/?debugFps=1
```

The overlay shows a smoothed frame rate, draw calls, triangles, geometry and texture counts, and an
on-demand RGBA8-equivalent texture-memory estimate. The sampler writes text content through DOM refs,
not React state. The module is lazy-loaded behind `import.meta.env.DEV` and is absent from the
production bundle. With `?debugFps=1`, `window.__simsisVisualFidelity.getSnapshot()` also returns the
tier, selected texture variants, renderer string, counters, unique texture dimensions, estimated
bytes, and the four traffic transforms; it is absent in production. A dev-only `setTier` helper
applies an existing tier, and `freezeAt` stops the render clock for matched screenshots.

For the TASK-048 travel-memory harness, `?debugFps=1` also installs
`window.__simsisTravel(mapId): Promise<void>` (dev builds only). It walks through the current map's
door to `mapId` with the normal `travelThroughPortal` path and resolves after the first rendered
frame once the target map is playable (cover gone, `finishTravel` done). It resolves at once when
`mapId` is already loaded, and rejects when no door of the current map leads there, when another
transition is running, or after 60 s. The trip only finishes for a signed-in session, as in the game:
signed out, the boot view stays on the login screen and the promise times out.

TASK-048 resource lifecycle rules, from a WebGL texture probe over six plaza ↔ mall round trips
(live textures grew by about 53 per round trip before, and stay flat at 150 in the plaza and 98 in
the mall after):

- **Cloned skeletons.** Every `SkeletonUtils` clone owns new `Skeleton` objects, and each allocates
  a float bone texture on first draw. Clone skinned GLBs with `useClonedAssetScene` or
  `useGLTFInstance` (`game/loaders/useAssetGLTF.ts`), which call `disposeClonedSkeletons` on
  unmount. A bare `cloneAssetScene` in a component leaks one texture per skeleton per mount.
- **Render-target environments.** three.js caches the PMREM of a cube render-target environment
  per texture and does not free it when that texture is disposed. A component that renders its own
  environment must reuse one target for the session (see `SharedCubeEnvironment` in
  `mall/MallAtmosphere.tsx`) instead of mounting drei's `<Environment>` with children per visit.
  File- and preset-based `<Environment>` is not affected.
- **Disposal hooks take stable inputs.** An effect that disposes an array of textures must receive
  a memoized array; a new array each render frees and re-uploads live textures (fixed in
  `MallSigns.tsx`).
- **No explicit `undefined` material parameters.** three.js warns once per material; default
  optional colours (`emissive = '#000000'`).

The draw-call number is the accumulated count of the last completed frame, not the final fullscreen
pass and not a multi-frame accumulation. While mounted, the sampler saves `gl.info.autoReset`, sets
it to `false`, reads the preceding frame's counts at the start of every priority-0 callback, and
resets `gl.info` before that frame's scene/shadow/composer passes. Texture inventory enumeration runs
once after loading or a tier change and on demand, never per frame. Cleanup restores the prior
`autoReset`. TASK-014 samples were Low `1,187`, Medium `2,007`, High `1,989`, Ultra `1,995` calls; a
double base+composer render would be roughly the sum, and a missed render would be zero. The harness
also samples the overlay during forced composer cycles and records either base-only (~1,172) or
composer-only (~1,987–2,005) values, never zero or the sum. This is the development instrumentation
for the priority-1/priority-2 ownership gate; production has no overlay.

## Profiling guidance

1. Run `npx pnpm --filter @the-simsis/web build` and serve the production build; the dev server is not
   a performance measurement.
2. Use `?debugFps=1` in a development build for a quick signal, then use the browser performance
   panel for frame time, draw calls, triangles, texture memory, and garbage-collection pauses. Add
   `&renderStability=1` to force context/composer/asset recovery and read the counters.
3. Record a walk, a zoom, a chat open/close, a panel open, and a graphics-tier switch. Note that a
   tier change reconfigures shadows, DPR, fog, materials, lights, and the effect composer without a
   page reload.
4. Test at 1440 × 900 and at a 390 × 844 viewport. Confirm the HUD does not push the scene into a
   pathological resize path.
5. Check the network cadence: movement stays near 10 Hz, chat sends only on submit, and no new message
   type is added for a visual-only effect.
6. Run `node scripts/verify-assets.mjs` after any asset change; it checks signatures, clips,
   attribution coverage, extension allowlist, raw-source ignore, and the current budget.

Do not add a performance library or a paid profiling service. Browser dev tools and the existing
signals are sufficient for this prototype.

## Verification

```sh
npx pnpm --filter @the-simsis/web typecheck
npx pnpm --filter @the-simsis/web build
node scripts/verify-assets.mjs
npx pnpm bench:fps --url http://127.0.0.1:4173/ --tier medium --dpr 2 --adapter integrated
```

Forced render-stability and screenshot evidence:

```sh
node scripts/render-stability-check.mjs --url http://localhost:5173/ \
  --out docs/reviews/TASK-014/render-dev-after.json
node scripts/render-stability-check.mjs --url http://127.0.0.1:4173/ \
  --out docs/reviews/TASK-014/render-production-after.json
```

Inspect [`GameCanvas.tsx`](../../apps/web/src/game/GameCanvas.tsx),
[`GraphicsConfig.ts`](../../apps/web/src/game/settings/GraphicsConfig.ts),
[`GraphicsEffects.tsx`](../../apps/web/src/game/settings/GraphicsEffects.tsx),
[`WebGLContextGuard.tsx`](../../apps/web/src/game/settings/WebGLContextGuard.tsx),
[`contextLoss.ts`](../../apps/web/src/game/settings/contextLoss.ts),
[`rendererInfo.ts`](../../apps/web/src/game/settings/rendererInfo.ts),
[`Lighting.tsx`](../../apps/web/src/game/scene/Lighting.tsx),
[`Characters.tsx`](../../apps/web/src/game/scene/Characters.tsx), and
[`CameraRig.tsx`](../../apps/web/src/game/systems/CameraRig.tsx) to confirm the renderer, shadow,
DPR, LOD, adapter, recovery, and data-flow claims above.

## Related sources

- [`GameCanvas.tsx`](../../apps/web/src/game/GameCanvas.tsx) — canvas, camera, DPR, shadows, fog,
  effects, and suspense.
- [`GraphicsConfig.ts`](../../apps/web/src/game/settings/GraphicsConfig.ts) — the authoritative tier
  table, adapter types, and power-preference mapping.
- [`GraphicsEffects.tsx`](../../apps/web/src/game/settings/GraphicsEffects.tsx) — Bloom, SSAO,
  Vignette, ACES presets, and the priority-1/priority-2 render-ownership gate.
- [`WebGLContextGuard.tsx`](../../apps/web/src/game/settings/WebGLContextGuard.tsx) and
  [`contextLoss.ts`](../../apps/web/src/game/settings/contextLoss.ts) — context loss/restoration
  presentation and race-safe recovery.
- [`RenderStabilityProbe.tsx`](../../apps/web/src/game/dev/RenderStabilityProbe.tsx) — dev-only
  forced reproduction and counters.
- [`render-stability-check.mjs`](../../scripts/render-stability-check.mjs) — zero-dependency
  Chromium/CDP stability, screenshot, and lifecycle harness.
- [TASK-014 evidence](../reviews/TASK-014/evidence.md) — matched soaks, forced tests, counters, and
  performance evidence.
- [`rendererInfo.ts`](../../apps/web/src/game/settings/rendererInfo.ts) — name of the graphics
  card from a WebGL context.
- [`CameraRig.tsx`](../../apps/web/src/game/systems/CameraRig.tsx) — follow, zoom, reset, and
  imperative camera updates.
- [`useFullscreen.ts`](../../apps/web/src/ui/hud/useFullscreen.ts) — standard Fullscreen API adapter
  and the event-driven fullscreen snapshot.
- [`Lighting.tsx`](../../apps/web/src/game/scene/Lighting.tsx) — HDRI, sun, fill, and shadow setup.
- [`Ground.tsx`](../../apps/web/src/game/scene/Ground.tsx) and
  [`textures.ts`](../../apps/web/src/game/textures.ts) — PBR grass and procedural pavement.
- [`CharacterModel.tsx`](../../apps/web/src/game/scene/CharacterModel.tsx),
  [`characterAnimation.ts`](../../apps/web/src/game/scene/characterAnimation.ts), and
  [`characterTint.ts`](../../apps/web/src/game/scene/characterTint.ts) — character rendering,
  animation, tinting, and LOD.
- [`assetManifest.ts`](../../apps/web/src/game/loaders/assetManifest.ts) and
  [`FpsCounter.tsx`](../../apps/web/src/game/dev/FpsCounter.tsx) — asset inventory and dev-only
  counter.
- [TASK-003 visual upgrade spec](../specs/TASK-003-visual-upgrade.md) and
  [character-selection spec](../specs/TASK-003-character-selection.md) — tier and character scope.
- [TASK-005 performance optimization spec](../specs/TASK-005-performance-optimization.md) — tier
  retune, adapter preference, benchmark harness, and measured evidence.
- [TASK-005 evidence](../reviews/TASK-005/evidence.md) — baseline, final matrix, and ablations.
- [Phase 3.4 evidence](../reviews/TASK-003/phase-3.4-evidence.md) and
  [Phase 3.5 evidence](../reviews/TASK-003/phase-3.5-evidence.md) — tier and LOD evidence.
- [TASK-001 completion spec](../specs/TASK-001-completion.md) — the original performance constraints.
- [TASK-015 fullscreen and context-menu spec](../specs/TASK-015-fullscreen-and-contextmenu.md) —
  root-element fullscreen, R3F resize ownership, and manual transition checks.
- [TASK-015 evidence](../reviews/TASK-015/evidence.md) — measured fullscreen viewport, canvas, and
  click-alignment results.
- [Assets and licensing](assets-licensing.md) — asset budget and verification.

## TASK-024 hybrid foliage (2026-12-10)

The seven broadleaf near placements and the seven near bushes render a **hybrid composite**: the
textured trunk (and ground-disc) meshes of two validated CC0 GLB models, with their flat canopy meshes
**hidden at render** and replaced by a deterministic procedural leaf-card canopy.

- **Mapping.** `TREE_MODEL_MAP` sends `west-1`, `west-2`, `north-east`, `north-west` to `oliveTree`
  and `east-1`, `east-2`, `south-west` to `figTree`; the two cherry placements are unchanged.
  `FOLIAGE_TARGET_HEIGHT` is `3.6185 / 3.3825 / 2.80 / 0.915` and `FOLIAGE_GROUND_SINK` is
  `0 / 0.09 / 0.09 / 0`, so the two new models land on the grass plane at `Y = -0.09`.
- **Hidden canopy meshes.** `HIDDEN_CANOPY_MATERIALS` is probe-derived
  (`oliveTree: ['leaf', 'stone']`, `figTree: ['leaf']`, `shrubClump: ['grass']`); the olive `stone`
  kerb ring joined the hidden set under the section 13 item 6 walk-under remedy.
  `InstancedGLB.buildResources` skips a hidden material before any batch, material clone, or depth
  material is created — no runtime `visible`, `layers`, or `scale` mutation, no geometry swap, no
  per-frame check. `InstancedGLB.test.ts` pins the invariant: a hidden material name yields zero
  batches, clones, and depth materials; a visible one yields exactly one batch per geometry +
  material + role.
- **Static envelopes.** `CANOPY_ENVELOPE` holds canopy-mesh bounds in source units as literals; no
  `Box3`, no geometry traversal, no per-frame work.
- **Composite shape.** Four shells (`[1.0, 0.78, 0.56, 0.36]`), six clusters per tree and four per
  shrub, opaque smooth cores at `COMPOSITE_CORE_SCALE 0.62`, card edge
  `CANOPY_CARD_EDGE_RATIO * meanRadius`, and a deterministic `Math.imul` hash for the tilt. Card
  direction, yaw, and tilt depend only on the card index, so a higher tier adds outer cards without
  moving inner ones.
- **Batching.** One `InstancedMesh` for every composite card and one for every core lump, both
  reusing the existing card/core geometry and the existing staged materials. Capacity is allocated
  at the Ultra maximum on every Medium+ tier (`1,610` cards, `70` cores) so a tier switch only
  changes `count`. The composite adds exactly **three draw calls** in the main and shadow passes
  (cards main, cards shadow, cores main); counted whole-frame with the composer's normal pass it is
  five, which the composite-disabled diagnostic measures directly.
- **Cutout shadows.** The card batch casts through the shared `cardDepthMaterial` (`alphaTest 0.45`,
  `DoubleSide`, `RGBADepthPacking`); cores receive and do **not** cast. Both new GLBs are all-`OPAQUE`,
  so the GLB MASK path stays implemented-but-unexercised and the exercised cutout path is the **card**
  path. In `three@0.187.0` `WebGLShadowMap.getDepthMaterial` overwrites the custom depth material's
  `side`, `alphaMap`, `alphaTest`, and `map` from the visible material, so adding `shadowSide` to the
  depth material alone would be inert — no change was made.
- **Readiness coupling.** A composite model's trunk placements become active only once the model is in
  the committed `readyModels` set, and the procedural instances are removed in a layout effect of that
  same commit, so the trunk batch, the composite instances, and the removal of the procedural canopy
  happen together. A staged-material delay, a forced asset re-suspension, or a blocked load therefore
  shows the procedural subtree alone — never a trunk without a canopy and never a canopy without its
  trunk or ground disc. A failed load is forgotten from the loader cache so the next explicit remount
  stages the model again; nothing retries on its own.

### Re-derived budgets (caps are hard maxima; counters measured 2026-12-10)

| Tier   |    Triangle cap | Draw-call cap | Measured calls / triangles | Scene-attached bytes |
| ------ | --------------: | ------------: | -------------------------: | -------------------: |
| Low    | 177,654 (exact) |   942 (exact) |              942 / 177,654 |          144,354,004 |
| Medium |       1,026,143 |         1,512 |          1,507 / 1,026,143 |          181,753,216 |
| High   |       1,034,949 |         1,508 |          1,503 / 1,034,949 |          181,753,216 |
| Ultra  |       1,041,475 |         1,505 |          1,500 / 1,041,475 |          181,753,216 |

The triangle caps are the section 16 Amendment 2 three-pass maxima. They were re-derived from the
post-TASK-019 measured baseline (`1,020,307 / 1,018,319 / 1,019,235`) with one main pass, one
directional shadow pass, and the composer's SSAO normal pass: a caster is submitted three times and a
receive-only mesh twice. That model reproduces every measured total to the unit, and
[`counters/composite-disabled-diagnostic.json`](../reviews/TASK-024/counters/composite-disabled-diagnostic.json)
records the direct measurement of the composite's whole-frame contribution per tier (cards hidden,
cores hidden, both hidden). The section 4.11 two-pass table (`1,023,295 / 1,028,731 / 1,033,231`) is
superseded and must not be reused. Draw-call caps are unchanged and the measured counts sit inside
them; the section 4.11 expected values (`1,511 / 1,507 / 1,504`) were derived on the same two-pass
model and are reported, not enforced.

**Three-pass counting lesson (durable).** Whole-frame counter models for Medium/High/Ultra must count
three scene passes (main + shadow + composer normal pass); Low counts two. Any future budget
arithmetic that omits the composer pass under-counts every caster by one main-pass submission.

Textures: `GLB_TEXTURE_BUDGET_BYTES` **4,194,306** (three 512² RGBA8+mip), steady bound
**183,151,318 B** (below TASK-019's 196,782,804 B outer bound), Low baseline **144,354,004 B**
unchanged, **6** unique GLB textures, and **no new foliage/garden texture** — both resolve to their
single `512` variant at every tier.

Resources: 28 source geometries, 25 non-depth material variants, 6 unique GLB textures,
**111,104 B** authored instance-matrix storage (the runtime foliage GLB plus composite allocation is
108,800 B at every Medium+ tier, inside that ceiling), and **20,160 B** composite instance-colour
storage.

**Honest notes.**

- TASK-019's own Ultra cap was `1,029,749`; the re-derived Ultra cap is `1,041,475`, i.e. **11,726
  triangles (1.14 %) above it**. The composite's card and core triangles are new geometry that did not
  exist when the TASK-019 caps were derived, so those caps are superseded for this task. The binding
  constraints are the frame-time gates and the caps above; TASK-021's amendment must consume the new
  caps and the three-pass model.
- The three-pass caps equal the single recorded measurement, so they carry **zero headroom** at the
  reference room state. A different roster or character LOD state moves the whole-frame counters by a
  few hundred triangles (the reviewer measured `+296` triangles and `+30` calls on Medium in a session
  with one extra visible guest). Any future increase requires re-measurement and re-derivation.
- After the walk-under remedy the olive `stone` mesh is hidden, and its `concrete` 512² image is then
  referenced only by a hidden mesh. `StagedGLB` still uploads it (about 1,398,102 B estimated), so the
  section 4.5 item 5 "no wasted texture upload" assertion **fails for olive after the remedy**. This is
  recorded as a finding, not hidden; no cap is exceeded because the bound was derived with three
  textures.
- The cherry is not a composite model. Its trunk batch can appear one passive effect before its
  procedural canopy is removed (pre-existing TASK-019 behavior, unchanged here); the drill report
  records those samples as `glb-overlap`.

**Evidence.** [`docs/reviews/TASK-024/evidence.md`](../reviews/TASK-024/evidence.md) indexes the
close-up gate, the frozen counter snapshots, the matched benchmarks, the blocked-asset drills
(`blocked/report.json`), the lifecycle runs (`counters/lifecycle.json`, `probe-cycles.json`,
`transient.json`), and the independent review
([`review.md`](../reviews/TASK-024/review.md)).

## TASK-039 realistic fountain water (2026-12-13)

The fountain water was one flat blue `MeshStandardMaterial`. It is now a light patch of
`MeshStandardMaterial` in [`waterSurface.ts`](../../apps/web/src/game/scene/waterSurface.ts); there
is no planar reflection, refraction pass, render target, or new texture. The shared procedural
water normal (`createWaterNormalTexture`) now tiles nine integer-frequency waves with slightly
sharpened crests instead of three smooth ones; it is still 256 px and generated once.

| Level | Tier   | Water shading                                                                                |
| ----- | ------ | -------------------------------------------------------------------------------------------- |
| 0     | Low    | One scrolling normal layer, shallow-to-deep tint, sky-colour fresnel tint, no env reflection |
| 1     | Medium | + second counter-scrolling normal layer, HDRI fresnel reflection, outward ripple rings       |
| 2     | High   | + soft sun sparkle (emissive), thin rim foam band                                            |
| 3     | Ultra  | + third fine normal layer, tighter second sparkle lobe                                       |

- **Animation:** every pool reads one shared `uWsTime` uniform that `Fountain.tsx` writes in
  `useFrame` through `WaterClock.set`; there is no React state per frame and no texture offset
  animation (the old `waterNormal.offset` write is gone; the ripple-ring meshes now keep a static
  normal).
- **Ripples:** concentric rings spread outward from where water falls: from the basin rim on the
  lower pool (`2.1 m`), the middle lip (`1.0 m`), and the jet (`0.08 m`), computed from the pool-local
  position in the shader (`wsLocal`), with an exponential falloff.
- **Programs:** one per level through `customProgramCacheKey` (`water-surface:<level>`); the three
  pools only differ in uniform values.
- **Depth tint and foam:** tint and foam use the radius relative to each pool (shallow at the rim,
  deep at the centre). Foam only exists on High and Ultra.
- **Jet and droplets:** use a separate plain translucent `MeshStandardMaterial` (no normal map).
- **Not done:** falling-water curtains and a particle spray; the existing nine animated droplets
  stay. Edge fade is the rim foam band, not a depth-buffer soft edge.

Matched host benchmark (headless Chromium, Intel RPL-S integrated via ANGLE, DPR 1, 30 s per tier;
raw files in `docs/reviews/TASK-039/`; baseline is `main` at `3d9f151`):

| Tier   | Baseline FPS / p95 ms | After run 1 | After run 2 |
| ------ | --------------------- | ----------- | ----------- |
| Low    | 59.2 / 19.8           | 59.4 / 19.5 | 59.7 / 20.3 |
| Medium | 37.5 / 34.2           | 40.1 / 32.2 | 34.7 / 36.9 |
| High   | 30.6 / 38.3           | 29.9 / 39.1 | 30.0 / 38.6 |
| Ultra  | 26.8 / 44.1           | 26.4 / 45.6 | 26.9 / 43.1 |

Worst average change is -7.5 % (Medium run 2) and worst p95 change is +7.9 % (same run); Medium
run 1 was +6.9 % faster, so Medium's spread is host noise (single baseline run) rather than a
trend.

All tiers are inside the project's average <= 10 % and p95 <= 15 % regression bounds. Single-frame
maxima are first-use shader compile and texture-upload stalls on this host and appear in the
baseline as well.

## TASK-038 building surfaces (2026-12-13)

Buildings now sample physical-size PBR surfaces instead of per-face 0..1 UVs.
[`buildingSurface.ts`](../../apps/web/src/game/scene/buildingSurface.ts) patches a per-consumer
material clone (three.js `Material.clone()` does not copy `onBeforeCompile`) so the albedo, normal,
and roughness lookups use one metre-based projection: walls 2.2 m, plinth 1.6 m, roof 2.0 m on a
slope-aligned frame, trim 1.6 m. Dominant-axis box projection picks the face, so a tile is the same
size on every face and nothing stretches. Geometry, draw calls, and shadow casters are unchanged.

| Level | Tiers        | Adds                                                               |
| ----- | ------------ | ------------------------------------------------------------------ |
| 0     | Low          | World projection only (no extra texture lookups or noise)          |
| 1     | Medium       | Value-noise tint variation, ground grime gradient, roughness drift |
| 2     | High / Ultra | Faint rain streaks on walls                                        |

- **Programs:** one per surface kind and level, keyed `building-surface:<kind>:<level>` through
  `customProgramCacheKey`; clones are disposed with their consumer.
- **Textures:** `building.stucco` and `building.render` (CC0 Poly Haven `White Stucco 02` and
  `Plastered Wall 02`) ship as 1024 albedo plus 512 normal/roughness; Low loads the 512 albedo.
  `building.glass` reuses the existing car-paint maps. 8 new files, 599,408 B, group cap 655,360 B.
- **Not done:** no baked AO map (cavity/grime is shader-computed), and no edge-wear pass (an
  edge mask produced artifacts on smooth cone normals and fillets). `DistantScene` houses are
  unchanged.
- **Tools:** `scripts/prepare-building-textures.py` regenerates the maps;
  `scripts/capture-plaza.mjs` captures the plaza at any tier for before/after review.

Matched host benchmark (headless Chromium, Intel RPL-S integrated via ANGLE, DPR 1, 30 s per tier,
raw files in `docs/reviews/TASK-038/`; baseline is `main` at `3d9f151`):

| Tier   | Baseline FPS / p95 ms | After run 1 | After run 2 |
| ------ | --------------------- | ----------- | ----------- |
| Low    | 59.7 / 20.0           | 59.6 / 19.8 | 59.5 / 20.1 |
| Medium | 34.3 / 37.6           | 33.0 / 38.3 | 33.3 / 35.6 |
| High   | 29.5 / 39.8           | 28.7 / 40.1 | 28.1 / 40.9 |
| Ultra  | 26.2 / 45.5           | 25.3 / 46.2 | 27.6 / 42.6 |

Worst average change is -4.7 % (High run 2), worst p95 change is +2.8 %: inside the project's
average ≤ 10 % and p95 ≤ 15 % regression bounds. Single-frame maxima (up to 1.3 s on Medium+) also
appear in the baseline (804 ms High) and are first-use shader compile and texture upload stalls on
this host; they are not part of the average or p95 bounds. Absolute FPS on the headless iGPU
stays the known TASK-005/014 limitation.

## TASK-043 measurement note

Medium on the Intel iGPU (dpr 2) measured 33.7-34.1 FPS after the photoreal texture tiers and plaza rebuild, against
29.8-30.7 FPS for the committed `HEAD` build in a matched, interleaved five-repeat run: the gates pass. Earlier unmatched runs
(29-31 FPS) came from a slower session. See [`docs/reviews/TASK-043/benchmark-evidence.md`](../reviews/TASK-043/benchmark-evidence.md).

## TASK-044 mall floors note

The mall draws procedural textures first, then `applyMallPhotoTextures` swaps CC0 marble and oak plank
photographs onto the `tileFloor` and `plankFloor` materials by tier (Low none, Medium 1K, High and
Ultra 2K). The swap is in place with no React re-render and a failed download keeps the procedural look.
The mall frame cost was not measured in a matched benchmark; the Medium gate remains the plaza run in
[`docs/reviews/TASK-043/benchmark-evidence.md`](../reviews/TASK-043/benchmark-evidence.md).

## TASK-049 shader warm-up, mall tessellation and plaza batching

- **Compile for the pipeline that draws.** three.js keys a program on the bound render target, and
  Medium and above draw into the composer's buffer. `compileForPipeline()` (`boot/SceneCompiler.tsx`)
  binds a 1 × 1 scratch target during `compileAsync` when the composer is mounted. Compiling against
  the canvas instead relinks every program on its first visible frame (0.8–1.6 s plaza stalls).
- **Late content.** Anything that mounts after boot (characters, `InstancedGLB` trees) calls
  `useWarmCompile(subtree)` (`game/scene/warmCompile.ts`): the subtree stays hidden until its
  programs report ready, or 3 s at most. New late-loading GLB components should do the same.
- **Not covered.** `WebGLRenderer.compile` does not build shadow-pass depth materials or upload
  textures; the remaining first-seconds stall is tracked in `docs/tasks/TASK-052.md`.
- **Mall tessellation.** `PartBuilder` picks cylinder, sphere and rounded-box segments from the
  part's radius on High and Ultra, keeping silhouettes within 0.5 device pixels at the closest zoom
  (`mall/geometryKit.ts`). Ultra 7.40 M → 3.01 M triangles.
- **Static batching.** `<StaticMerge>` bakes hand-built plaza props per material, shadow flags and
  20 m ground cell on Medium and above (`GraphicsConfig.staticMerge`); plaza High 2,270 → 1,076 draw
  calls. Low keeps separate meshes: the bake measured about 5% slower there. Moving, transparent,
  skinned, instanced or multi-material meshes are never merged.
- Evidence: [`docs/reviews/TASK-049/evidence.md`](../reviews/TASK-049/evidence.md).

## TASK-050 half-resolution ambient occlusion

> Superseded by [TASK-083](#task-083-one-sun-contact-shadows-leaves-and-clear-water): there is no normal pass any more, and
> every tier runs at half size. The WebGPU trial keeps its own occlusion.

- **Rule.** `GraphicsConfig.ssaoResolutionScale` sets the SSAO resolution relative to the composer
  buffer: Medium and High 0.5, Ultra 1 (Low has no SSAO).
- **How.** Below 1, `GraphicsEffects` passes `resolutionScale` to `EffectComposer`, which inserts a
  `DepthDownsamplingPass`; `SSAO` inherits the scale and upsamples depth-aware. The normal pass (a
  second scene render) is resized to the same scale and restored to 1 when SSAO unmounts.
- **Cost.** Integrated GPU, medians: plaza Medium 28.1 → 37.0 FPS, plaza High 18.5 → 22.7, mall
  Medium 32.6 → 41.2, mall High 19.4 → 24.8. Sample counts are unchanged.
- **Do not** set `resolutionScale` on the composer without SSAO: it only exists to feed the
  downsampled normal/depth buffer.
- Evidence: [`docs/reviews/TASK-050/evidence.md`](../reviews/TASK-050/evidence.md).

## CI benchmark smoke (TASK-051 part 1)

A `bench-smoke` job in `.github/workflows/ci.yml` runs after `Quality gates` on every pull request
and on `main`. It builds `@the-simsis/web`, serves the production build with `vite preview` on
`127.0.0.1:4173`, and runs `scripts/bench-smoke.mjs`.

- **What it runs:** the Low tier on `plaza` and then `mall`, at DPR 1, a 10 s sampling window, with
  `--no-blur`. Each map runs through `scripts/benchmark-fps.mjs` without `--require-hardware`.
- **Renderer:** the GitHub runner has no GPU, so Chromium uses SwiftShader (`--use-angle=swiftshader
--enable-unsafe-swiftshader`, set by `bench-smoke.mjs` unless `CHROME_FLAGS` is set). CI adds
  `--no-sandbox` because the runner is a throwaway machine.
- **Pass rule:** a map fails only when the page does not reach scene-ready (no canvas, no frames in
  the window, or stored preferences not applied), when the harness exits non-zero, or when the WebGL
  context reports lost. Scene-ready is the harness's canvas and frame check: the app has no explicit
  ready signal yet.
- **Not a performance claim:** FPS and frame times in the output are recorded for reference only.
  SwiftShader numbers are not comparable with hardware runs and have no threshold.
- **Output:** `bench-smoke-results/` holds `plaza-low.json`, `mall-low.json` and `summary.json`. The
  workflow uploads it as the artifact `bench-smoke-low` (14 days). The directory is git-ignored.
- **Local run:** build and serve the app (`pnpm --filter @the-simsis/web build`, then
  `vite preview --port 4173`), then run `node scripts/bench-smoke.mjs --url http://127.0.0.1:4173/`.
  It exits 0 on pass and 1 on failure.
- **Chromium start:** the harness waits up to 45 s for Chromium's DevTools address
  (`BENCH_CHROME_LAUNCH_TIMEOUT_MS`). The earlier 10 s limit failed a cold start on a CI runner
  ("Failed to obtain DevTools WebSocket URL") while the app itself was fine.

Part 2 (RTX baseline, four presets, both maps) and part 3 (loading metrics) are tracked in
`docs/tasks/TASK-051.md`.

## TASK-047 compressed texture and mesh pilot

The plaza grass (all tiers) and five plaza props load as KTX2 textures and meshopt GLBs from
`/assets/optimized/` by default; `?ktx2=0` loads the source WebP/JPEG/GLB files for comparison. The
URL swap lives in `game/loaders/compressedAssets.ts`; `usePBRMaterial` picks `KTX2Loader` when every
map of a set has a KTX2 variant and flips the V axis through the texture transform, because KTX2
rows are stored top-down.

Measured on an Intel iGPU, plaza, DPR 2, interleaved off/on, 3 repeats: Medium 24.7 → 27.4 FPS,
High 14.6 → 16.8, Ultra 12.1 → 13.8, Low capped at 60 both ways. Grass texture memory on High falls
from about 33.5 MB (RGBA8) to 8.4 MB (BPTC). Evidence: `docs/reviews/TASK-047/runtime-pilot.md`.
Discrete and mobile GPUs are not measured.

## TASK-058 reflections, glass and water (2026-12-17)

Spec: [`TASK-058`](../specs/TASK-058-reflections-water-materials.md). Evidence:
[`docs/reviews/TASK-058/evidence.md`](../reviews/TASK-058/evidence.md).

- **Environment map first.** Glass, floors and water use the HDRI (plaza) or the soft-box cube
  (mall) that was already loaded. No screen-space reflections (not in `postprocessing` 6, would need
  a new dependency) and no refraction pass.
- **One selective planar reflector per map.**
  [`planarReflection.ts`](../../apps/web/src/game/scene/reflections/planarReflection.ts) renders the
  scene mirrored across a horizontal plane into one half-float target with mipmaps. The plaza uses
  it for the lower fountain pool (High and Ultra); the mall uses it for the tile and parquet floors
  (Ultra only). Its camera is fitted to the visible part of the surface, so off-screen surfaces
  render nothing. Both passes reuse the existing shadow map and hide the reflecting materials
  while rendering. The fountain runs at priority −1. The mall floor runs at 0.5 after the
  gameplay camera update.
- **No recompiles from adaptive quality.** The preset decides whether a material compiles the planar
  path; adaptive quality only stops the reflector (`reflection-off` rung, second on High
  and Ultra) and flips the `uPrActive` uniform. Adaptive never turns it on above the preset.
- **Mirror share.** Seen from the high game camera, water and floor Fresnel is about 4 %, so the
  physical term alone was invisible. A per-material uniform blends a fixed share of the reflection
  into the lit colour: pool 0.35, tile 0.12, parquet 0.06.
- **Glass** ([`glassSurface.ts`](../../apps/web/src/game/scene/glassSurface.ts)): metalness 0,
  Schlick Fresnel. Transparent glass outputs premultiplied colour with `alpha = a + F × (1 − a)` so
  the reflection is not cut by the opacity. Low (no environment map) gets a Fresnel sky tint.
- **Water.** The TASK-039 shader gains orthographic-correct Fresnel, a slow analytic swell (High+),
  impact foam where the jets land, and a constant-depth mode. The mall pool now reuses it instead of
  a flat material.

Measured cost (integrated Intel GPU, DPR 2, 3 interleaved repeats, medians; base is `main`
`c917973`):

| Map   | Tier  | Base FPS / p95 ms | After FPS / p95 ms | FPS change | p95 change |
| ----- | ----- | ----------------- | ------------------ | ---------- | ---------- |
| plaza | High  | 26.9 / 40.1       | 25.2 / 42.9        | −6.3 %     | +7.0 %     |
| plaza | Ultra | 16.2 / 67.9       | 15.8 / 69.1        | −2.5 %     | +1.8 %     |
| mall  | High  | 26.5 / 40.5       | 26.6 / 40.6        | +0.4 %     | +0.2 %     |
| mall  | Ultra | 16.9 / 63.8       | 15.6 / 70.4        | −7.7 %     | +10.3 %    |

Low and Medium are unchanged within noise (no planar pass). The mall Ultra floor pass is the most
expensive part: about 465 extra draw calls per frame (1288 → 1753). All tiers stay inside the
average ≤ 10 % and p95 ≤ 15 % bounds. The 60 FPS High and Ultra targets were already missed by the
baseline on this GPU at DPR 2.

## TASK-059 garments, hair cards and secondary motion

Characters now render separate garment meshes, hair cards and a few simulated parts
([spec](../specs/TASK-059-character-realism.md), code in
[`wardrobe/`](../../apps/web/src/game/wardrobe/)). Budgets per tier live in `wardrobeQuality.ts`:

| Field                          | Low    | Medium   | High                          | Ultra        |
| ------------------------------ | ------ | -------- | ----------------------------- | ------------ |
| Fabric maps                    | Albedo | + normal | + roughness, sheen, clearcoat | Same as High |
| Garment segments, rings/m      | 14, 14 | 18, 20   | 24, 28                        | 32, 36       |
| Hair card density, segments    | 0.4, 3 | 0.65, 4  | 1, 5                          | 1.35, 6      |
| Spring rate                    | 20 Hz  | 30 Hz    | 60 Hz                         | 60 Hz        |
| Simulated characters, distance | 1, 8 m | 4, 12 m  | 8, 16 m                       | 14, 22 m     |

- **Preset is the ceiling.** `effectiveMotionBudget` lowers only the simulation with each adaptive
  rung (half the character cap, also for cloth, 15 % less distance, springs at most 30 Hz from
  rung 3); it never raises a value and never rebuilds geometry. A preset change rebuilds the
  garments, which are cached per model, item and tier.
- **Scheduler.** `motionScheduler.ts` ranks characters once per frame per camera: the local player
  first, then the nearest ones inside the frustum and the tier distance, up to the cap. The others
  hold their rest pose. The creator preview canvas has its own budget. The existing capsule LOD for
  far non-local characters is unchanged.
- **Warm-up.** The TASK-049 shader warm-up restarts when the wardrobe structure changes, so new
  garment and hair programs compile before their first draw.
- **Cost.** One default character in the probe goes from 13 to 17 draw calls; a full outfit with a
  bag, cap and hood is 47. On the integrated GPU the plaza benchmark stays within the bounds on every
  tier (High −5.0 % FPS, others within noise); the worst-case simulation is 0.28 ms CPU per
  character per frame on Ultra. Numbers: [evidence](../reviews/TASK-059/evidence.md).

## TASK-096 cloth

[Specification](../specs/TASK-096-cloth-simulation.md) · [Evidence](../reviews/TASK-096/evidence.md) ·
[How it moves](character-animation.md#cloth-task-096)

| Field                     | Low       | Medium     | High                     | Ultra                    |
| ------------------------- | --------- | ---------- | ------------------------ | ------------------------ |
| Characters with cloth     | None      | The player | The player and 3 nearest | The player and 7 nearest |
| Particles of a skirt      | —         | 16 × 8     | 20 × 10                  | 24 × 12                  |
| The same, of other people | —         | —          | 16 × 8                   | 16 × 8                   |
| Substeps                  | —         | 60 Hz      | 60 Hz                    | 60 Hz                    |
| Curtains of the flat      | One shape | One shape  | Cloth                    | Cloth                    |

- **Budget.** All cloth together aims at 1 ms of CPU for each frame (`CLOTH_BUDGET_MS` in `motionScheduler.ts`), as a mean of the last frames.
  Curtains and carried clothes (`sheetClock.ts`) leave less of it for the characters. Over it the farthest characters go back
  to the bones first, never the player, and they return when the total would stay under 90 %.
- **Memory.** Every array of the solver is a `Float32Array` made with the garment. The weights of a garment are shared by all who wear it, and the last one frees them.
- **Why this method.** The older Verlet solver changed its stiffness with the steps, and each quality has its own. Compute shaders need WebGPU, which not every player has,
  and do not pay off with some hundreds of particles. A physics engine in WebAssembly is a large dependency for a small part of it.
- **Low** does not load the cloth files.

## TASK-098 blanket

[Specification](../specs/TASK-098-sleep-pyjamas.md) · [Evidence](../reviews/TASK-098/evidence.md)

| Field                 | Low     | Medium  | High    | Ultra   |
| --------------------- | ------- | ------- | ------- | ------- |
| Points of the blanket | 22 × 24 | 22 × 32 | 28 × 40 | 32 × 44 |
| Moves as cloth        | No      | Yes     | Yes     | Yes     |

- **Shape first.** `blanketShape.ts` lays the blanket on a height field of the body, so it goes through nothing. The solver only adds how far it swings over that, up to 6 cm.
- **At rest.** The solver runs only while somebody pulls the blanket or turns. With only breathing, the shape is laid again ten times a second; without a body, not at all.
- **Beds.** A bed in use leaves the merged furniture and is drawn apart until they are up. The time of the cloth counts in the budget of `CLOTH_BUDGET_MS`.

## TASK-061 character surfaces and mall reflection cadence

[Specification](../specs/TASK-061-character-rendering-realism.md) ·
[Evidence](../reviews/TASK-061/evidence.md)

- **Face geometry.** `characterHead.ts` adjusts the nose, cheeks and chin in bind space. It
  transforms the authored normals with the same deformation and retains the UVs, element indices
  and skin weights. Character instances share one refined geometry per source mesh, released with
  the source asset. The wardrobe and facial-hair builders read the refined geometry.
- **Hair and clothing.** The Original hairstyle and its dye retain authored strand luminance and
  coverage. Both presets use the authored eyelash cutouts. Remy's opacity masks were restored from
  his original FBX into the existing hair and body atlas textures. The card hairstyles follow a shaped hairline and facial-hair cards use
  a sparser atlas over the existing stubble layer. Existing skin and fabric materials have softer
  highlights. Wood, glass, water, shadows and the asset registry retain their existing settings.
- **Ultra mall floor.** The existing 512 px planar target updates every second frame while the
  camera is stationary. A change to the camera transform or projection refreshes the pass in the
  same frame. The fountain keeps its preset cadence and its earlier frame order.
- **WebGPU feasibility.** (Decision of that task; since [TASK-105](#task-105-webgpu-beside-webgl-2) WebGPU can be chosen in Settings.) Keep the current WebGL 2 renderer. The production renderer has GLSL
  material hooks in the building, water, glass, hair and planar paths, WebGL render targets,
  renderer-specific KTX2 capability detection, and a WebGL effects composer. An equivalent
  Three.js WebGPU prototype needs representative translations to TSL/Node Materials, a reflection
  pass and matching post-effects. Three.js can fall back to a WebGL 2 backend from its WebGPU
  renderer; the fallback still uses the new material pipeline. A simple renderer swap would
  leave important comparison workloads out. No prototype or WebGPU performance numbers were
  produced. [Three.js WebGPURenderer migration guide](https://threejs.org/manual/pages/webgpurenderer)

### TASK-061 follow-up: WebGPU character pilot

In the Vite development server, open
`http://localhost:5173/?characterProbe=1&renderer=webgpu&model=remy&cam=headFront`.
Remove `renderer=webgpu` to capture the same scene on the game's current renderer. The lab records
`webgpu` only when the native backend initializes. `webgpu-webgl2-fallback` means the new renderer
started on its WebGL backend, while `webgl2` means the original renderer.

The existing [character capture script](../../scripts/capture-character.mjs) accepts a per-shot
`expectBackend` and optional `expectClip`. For example, a High-tier Kate capture with
`query: "model=kate&motion=sit&cam=front&renderer=webgpu"`, `wait: 4`, and
`expectClip: "Sitting"` checks that the rig reached the seated loop. A shot that expects
`webgpu` fails if the browser silently falls back.

The cutover still requires ports for native hair tint, building and glass surfaces, water and
planar reflections, the post-processing pipeline, and renderer recovery and diagnostics.
Validate compressed texture loading and avatar skinning across tiers. Complete visual comparisons
and interleaved signed-in measurements on both live maps before choosing a default renderer.

The pilot was exercised at 960 × 600, DPR 1 and High quality. Remy's full rig rendered on legacy
WebGL and on the new renderer's WebGL fallback. Kate's fallback capture reached the `Sitting` loop.
The assertion-enabled captures reported no browser errors. The initial browser runs used fallback:
headless Chromium on Intel and NVIDIA, and installed Chrome on Intel, selected the WebGL fallback.
Remy's front curl opening is visible in both captures. His hair dye looks darker on the fallback,
which also demonstrates why the native-hair shader port is a visual parity requirement. The
separate OpenBot browser reported that it could find no WebGPU adapter. The shipped Remy and Kate
assets both have zero expression targets in their GLB meshes.

Headless Firefox Nightly 164.0a1 on Linux verified native WebGPU on Intel RPL-S and an NVIDIA
GeForce RTX 5070 Laptop GPU. Each run selected one Vulkan driver, confirmed the loaded driver
and its GPU device, and read a known value back from a GPU buffer on a non-fallback adapter.
At 960 × 600, DPR 1 and High quality, all eight captures passed across the two GPUs and two
backends. Each capture drew a full rig with nonzero triangles, and Kate's seated captures
reached the `Sitting` clip. No browser errors were reported. Some Intel runs logged texture
preload warnings for the plaza environment.

A repeat Intel capture with `model=remy&pose=still&cam=headFront&hair=1&hairColor=3&freeze=5`
confirmed that Remy's selected blond dye renders brown on native WebGPU. The two captures also
show a difference in the background color. The live-map results below cover the separate game
renderer.

The local container smoke passed, and two independent signed-in accounts completed a room join
and Wave relay over WebSockets. The zero-soak render-stability run passed all 104 checks, including
the 390 × 844 recovery and HUD checks. The harness now selects the localized control group and
waits for the chosen mode to become active before testing keyboard movement and minimap updates.

The signed-in browser interaction check captures the desktop stand endpoint in the frame that
completes the animation, before the queued walk starts. It checks that recorded position against
the 0.05-unit tolerance and checks queued walking separately. The mobile bench check uses touch
input at 390 × 844.

The full interaction check passed in hardware-accelerated Chromium with separate local accounts.
The desktop stand ended at the expected point (0.000 units of error), then resumed walking.
On the emulated phone, tapping the bench and then the Sit action reached the full `Sitting` loop.

### Live-map verification

The live-renderer check used a local signed-in account on the plaza and both mall floors.
Temporary diagnostics in the local web container selected native WebGPU in Firefox Nightly
on the Intel RPL-S GPU. They checked the initialized backend, the authenticated room, the target
map and preset, the visible HUD, and nonzero scene draws to the canvas.

| Path                                                                               | Observed result                                                                                                                                                                    |
| ---------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Renderer swap with existing live-map code                                          | The plaza failed at the WebGL anisotropic-filtering capability lookup. The mall failed at WebGL context recovery and the post-processing composer's context-attributes lookup.     |
| Native WebGPU on Low, with a texture capability adapter and WebGL recovery omitted | The plaza and both mall floors reached their signed-in rooms and presented geometry. The plaza fountain and mall pool had visibly different water shading from the WebGL controls. |
| Native WebGPU on plaza High and mall Ultra with the texture capability adapter     | The existing post-processing composer still failed during initialization on all three maps.                                                                                        |

With the composer omitted and the shader warmup directed at the canvas, the plaza presented
High-tier geometry. Both mall floors still showed the HUD over a blank scene while the renderer
reported draws to offscreen targets. Omitting planar reflections reduced the offscreen draws
and still produced no map image at Ultra on either floor.

The WebGL baseline used Chromium with the Intel RPL-S GPU at 1440 × 900 and DPR 1. Adaptive
quality was disabled. The benchmark checked the signed-in room and preset before and after each
10-second idle sample, following 10 seconds of warmup. The figures are medians of three runs.

| Live view         | Preset | WebGL FPS | WebGL p95 frame time |
| ----------------- | ------ | --------: | -------------------: |
| Plaza             | High   |      34.4 |              36.2 ms |
| Mall ground floor | Ultra  |      25.2 |              49.8 ms |
| Mall upper floor  | Ultra  |      29.2 |              41.1 ms |

Native WebGPU did not run the same visual workload. The diagnostic previews therefore provide
no matched FPS comparison. The production renderer should stay on WebGL until the native path
has equivalent post-processing, lighting, water, glass, and reflections and passes live-map
graphics and timing checks.

### WebGPU live effects port

The [WebGPU live effects spec](../specs/webgpu-live-effects.md) ports the live-map effects that
blocked the comparison above. It was only behind `?renderer=webgpu` until [TASK-105](#task-105-webgpu-beside-webgl-2) put it
in Settings. The WebGPU modules load only when it is used.

- **Water and planar reflections:** the GLSL patches stay as they are. Each patched material also
  records a descriptor (`scene/nodePatches.ts`). `webgpu/nodeMaterialPatches.ts` wraps the
  renderer's classic-to-node material conversion and builds TSL nodes from those descriptors. The
  nodes read the same uniform holders, so one per-frame write drives both back ends.
- **Post-processing:** `webgpu/GraphicsEffectsWebGPU.tsx` builds a `RenderPipeline` with bloom,
  contact shadows, a vignette and the ACES output transform. It reads the same tier and
  adaptive settings as the WebGL composer. `MipmapBloomNode.ts` ports the composer's mipmap blur, and
  since TASK-105 `ContactOcclusionNode.ts` ports its contact shadows in place of three's GTAO.
- **Low output:** Low mounts no pipeline. `webgpu/displayOutput.ts` draws straight to the canvas and
  tone-maps and encodes each surface before fog and blending, as WebGL does. It patches
  `NodeMaterial.prototype.setupOutput` once. The mode persists between frames. If the warm-up
  compiled outside it, the pipelines would have the wrong sample count and be built twice.
- **WebGL-only calls:** the anisotropy lookup, context-loss guard, renderer label and shader warmup
  target take back-end-neutral paths.
- **Glass, building and hair:** `webgpu/surfaceNodePatches.ts` ports these GLSL patches the same
  way. Fabric and character tint use plain material properties that the node conversion already
  handles. Three.js r187 shares one node build among materials with the same
  render-object key (the `customProgramCacheKey` plus which properties are set), so the ports read colours, textures and uniforms from the material being
  drawn (`webgpu/drawnMaterial.ts`). Water and planar reflections build per object.
- **WebGL fallback:** when WebGPU is missing, has no adapter or its code fails to load, WebGL
  starts on the same canvas (`data-renderer="webgl-fallback"`). When the start fails after the
  canvas holds a WebGPU context, or the device is lost later, `GameCanvas` replaces the canvas and
  the new one uses WebGL until the page reloads (`liveRendererFactory.ts`). A console warning names
  the reason.

Three WebGPU-specific defects were found and fixed during verification. The first two share one
cause: Three.js re-uploads per-object uniforms and re-checks texture bindings on every render only
for materials it treats as node-driven. It judges that on the scene's material, not on the
converted copy. Each patched scene material now carries its water or reflection node.

- **Destroyed reflection texture:** resizing the planar reflection target destroys its GPU texture.
  Transparent materials kept a bind group that pointed at the destroyed texture, which raised a GPU
  validation error on plaza High. The reflection node also reads the current target on every
  access.
- **Frozen water:** static water meshes kept their first water time, so the mall pool and the upper
  fountain pools stopped moving. Two captures 1.5 s apart showed no change in the mall pool on
  WebGPU before the fix. After it, the pool changes between the two captures as much as on WebGL
  (RMSE 0.018 versus 0.019).
- **Dark mall pool:** the first water port bent ripple normals in the mesh's local XY plane. That
  plane is correct for the fountain discs, but the mall pool is a box top facing local +Y, so its
  normals pointed sideways and the water rendered dark slate. The port now uses the UV-derived
  tangent frame, as the GLSL `tbn` does.

Two more defects only showed up when a lost device switched the live map to WebGL:

- **Frozen page in Firefox:** destroying a WebGPU device while its canvas context is still
  configured stopped animation frames for the whole page, so the replacement WebGL canvas never
  drew and only the sky was visible. Three.js does not unconfigure the context, so the renderer's
  `dispose()` now does it first.
- **Failing skinned draws:** three's WebGPU back end replaces some narrow integer vertex
  arrays (for example a 16-bit `skinIndex`) with 32-bit copies on the shared attribute and keeps
  them. Cached character models kept a 32-bit `skinIndex`, which WebGL binds as an integer
  attribute, so every skinned draw failed with `GL_INVALID_OPERATION`. The renderer records each
  widened array and restores its original type before the switch and when it is disposed.

Headless Firefox Nightly with native WebGPU rendered the plaza and both mall floors on Low, High
and Ultra on both the Intel RPL-S and NVIDIA RTX 5070 Laptop GPUs. All 18 runs reached the
signed-in room with the requested map and preset, used the native backend and reported zero
uncaptured GPU errors. The only browser error was React's synchronous-root-unmount warning, which
also appears on WebGL.

Intel captures were compared with WebGL captures of the same views at 1440 × 900 and DPR 1. RMSE is
0.013 to 0.023 on every preset, where two captures of one unchanged view already differ by about
0.012. The remaining differences are movement between captures and faint GTAO contact shadows: the
WebGL SSAO has no visible effect at its current settings.

The fallback was checked in the same headless Firefox setup. With WebGPU turned off, the plaza
started on WebGL on the same canvas (RMSE 0.015 against a plain WebGL capture). A simulated device
loss on plaza High and mall Ultra, on both the Intel and NVIDIA GPUs, replaced the canvas and
rendered the map on WebGL 2. A probe over six frames after the switch counted zero failing draws,
and the page kept running 17 to 34 animation frames per second. The same held when the GPU
adapter changed before the loss. After the switch, plaza High measured RMSE 0.035 against a plain
WebGL capture.

A matched WebGL benchmark against the branch base (plaza High, plaza Ultra and mall Ultra, three
interleaved rounds on Intel) kept every pair within a 10% FPS drop and a 15% p95 rise. Medians and
raw results are in the [evidence file](../reviews/webgpu-live-effects/evidence.md).

In Chromium, a real GPU process crash switched the map to WebGL within 5 s at desktop size and in
phone emulation.

A second matched benchmark compared WebGPU with WebGL on one build (Intel, three interleaved
rounds). Every pair stayed within the same limits. Median FPS, WebGL → WebGPU: plaza Low and High
60 → 60 (the browser's cap), plaza Ultra 42.6 → 52.8, mall High 57 → 60, mall Ultra 37.7 → 34.1.

To benchmark WebGPU, add `?renderer=webgpu` to `--url`. On Linux, also set
`CHROME_FLAGS="--enable-unsafe-webgpu --enable-features=Vulkan"` for both renderers.

Remaining gaps:

- The shader warmup compiles placeholder meshes with empty geometry. On WebGPU, some runs log a
  `Vertex attribute "position" not found on geometry` warning; WebGL skips them silently. It has no
  visible effect.
- After a fallback, the page stays on WebGL until it reloads. After a second GPU crash within about
  two minutes, Chromium blocks 3D for the page on either renderer until a reload.
- No physical phone was tested, and WebGPU was benchmarked on Intel only.

### TASK-105: WebGPU beside WebGL 2

[Specification](../specs/TASK-105-webgpu-default.md) · [ADR-0010](../adr/ADR-0010-webgpu-beside-webgl.md) ·
[Evidence](../reviews/TASK-105/evidence.md)

The limits were set beforehand: WebGPU may not lose more than 5 % of the frames or 1.5 ms at p95 against WebGL. It loses at most
4.7 % of the frames, but p95 rises more than that in several scenes, so WebGL 2 stays the default. The figures are in the evidence.

**Choosing the card.** With WebGPU, `settings/webgpuSupport.ts` asks for the fast card and for the economical one. If they are two, the
fast one first paints a small canvas that is read back (`settings/adapterProbe.ts`), because on Linux a browser may offer a dedicated
card that cannot show its picture on the page. If that fails, the integrated card draws. With one card nothing is tried.

**Even frames.** WebGL makes the page wait when the card is behind; WebGPU takes every frame and shows them in bursts.
`settings/frameQueue.ts` leaves at most three frames with the card and draws the next one as soon as one ends. Without it, p95 in the mall
in Ultra on Intel was 50 ms against 21 on WebGL. With one the card idles between frames, and with two a fast card at 120 Hz misses refreshes.

**Measuring it.** Count the frames that the browser presents (`Display::FrameDisplayed` in a trace), with the HUD hidden. Times between
animation frames hide the bursts, and the time of the first draw call is not comparable between the engines. A desktop in use spoils the
samples: an off-screen `gamescope --backend headless -r 120` on the card to measure gives a fixed rate.

**Choosing the engine.** `settings/rendererBackend.ts` takes, in this order, `?renderer=webgpu` or `?renderer=webgl`, the choice in
Settings (WebGL 2 by default), and for Automatic, WebGPU. `liveRendererFactory.ts` then works like this:

| What happens                                                | Result                                            |
| ----------------------------------------------------------- | ------------------------------------------------- |
| No WebGPU, no adapter, a software adapter, too few features | WebGL on the same canvas, no download of WebGPU   |
| Two failed sessions in a row in the last 7 days             | The same                                          |
| The graphics card needs more than 8 s, or the start fails   | A new canvas with WebGL                           |
| The graphics card is lost while playing                     | A new canvas with WebGL for the rest of the visit |

`settings/rendererHealth.ts` keeps the memory in `the-simsis-renderer-health`. Its mark is written before the start and taken away when
the page is hidden or closed, so a tab that dies leaves it behind. A forced engine neither reads nor writes it.

**One way to change a shader.** `scene/nodePatches.ts` takes the GLSL and the description for WebGPU together, and
`webgpu/nodeMaterialPatches.ts` and `webgpu/surfaceNodePatches.ts` build the TSL. A test lists every `onBeforeCompile` of the source.

**What made WebGPU slower, and the fix:**

- A `select()` between two colours wrote the whole lighting of a reflecting floor into both branches. It cost 9 ms per frame on
  Ultra in the mall. Put the condition in a weight, never around a lit colour.
- Each draw costs the processor more than on WebGL, so `StaticMerge` also merges on Low with WebGPU.
- three smoothed edges in half floats and then copied the result; `webgpu/edgeSmoothing.ts` uses 8 bits and draws straight to the canvas.
- Every shadow map has a colour that the game never reads; `webgpu/shadowUpdates.ts` makes it one channel.

**Memory.** three's WebGPU renderer keeps a record, with its buffers, of each object it has drawn until its material is disposed. The
materials of the game are shared, so every change of map left about 1.2 MB behind. `webgpu/forgetRemoved.ts` drops what left the scene.

**What may not be missing from a frame.** While a map compiles in the background, three leaves out what is not ready. A material with
`userData.mustNotWait` is compiled at once (`webgpu/coversFirst.ts`): the veil of TASK-094 uses it.

**Lambert materials.** three lights them with `scene.environment` on WebGL only; `webgpu/lambertEnvironment.ts` does it on WebGPU.

**A texture that arrives late.** WebGPU looks at the textures of a still object only on its first draw. The leaf mat is therefore uploaded by
the renderer when its worker answers (`onLeafMatArrival`).

## TASK-062 MakeHuman characters

[Specification](../specs/TASK-062-makehuman-characters.md) ·
[Evidence](../reviews/TASK-062/evidence.md)

- **Loading:** the body GLB (with eyes, lashes, brows and the default outfit) loads first; the textures
  and every worn item load separately, only for looks on screen. The whole pool is 62 MB on disk, but a
  player downloads only what is worn near them.
- **Sharing:** source geometry and textures are shared and cached by file. Each character has its own
  material for each worn item. Outfit-specific cuts (skin hidden by a garment, hair under a hat,
  a waistband) are index lists over the shared vertices. The outfit releases its materials and
  references to the cuts when it changes or leaves the scene.
- **Draw calls:** each worn piece is one skinned draw. Hidden skin is removed instead of drawn underneath.
- **Hair:** alpha-tested strands write depth, so they need no sorting. There is no hair simulation on
  these meshes, so the per-frame spring work of TASK-059 runs only for bags.
- **Cut-outs are solid** (TASK-085). **Do not use `alphaToCoverage` on anything**: three.js then leaves the softened edge in the
  alpha of the picture instead of 1, and alpha in the canvas is opacity. The page behind it, almost white, shows through as single
  white pixels on hair, seams and hems. The composer has one sample for each pixel, so nothing was gained either. The creator needs
  the same rule more, because its canvas is transparent on purpose. The script `white-pixels.mjs` of
  [`scripts/perf`](../../scripts/perf/README.md) counts such holes.
- **Compilation:** the model stays hidden until its shaders link (3 s at most), as before.

## TASK-070 eating and drinking

Food, plate and cutlery geometry is built once per item and bite and shared by every character; a bite swaps a
geometry or hides a mesh. An item adds one to seven meshes for its holder. The arm poses run only for characters
that hold or eat something. Mall frame rates did not change, and nine characters eating at once stayed at 60 FPS
on an Intel integrated GPU at Medium. Numbers: [evidence](../reviews/TASK-070/evidence.md).

## TASK-078 surroundings of the flat

The camera is orthographic and never turns, so what is around the flat moves on the screen as one flat picture. It is drawn once
when the map opens, not every frame:

- `surroundingsPlan.ts` works out, from the address, what there is at each side of the storey. It is pure and tested.
- `surroundingsScene.ts` builds it as a scene of its own from the façades, street fixtures and furniture of the game, in their
  Low shapes and flat materials on every tier.
- `BlurredPicture` draws it into a 1008 × 756 half-float target and blurs it in two passes of 17 shifted copies. It needs no
  shader of its own and gives the same picture on WebGPU, which reads it turned over (TASK-105). `FlatSurroundings` shows the texture behind the flat: one draw call.

It is drawn again when the address or the neighbours change, or after a lost context. The scene is thrown away each time; only the
texture stays (about 6 MB, plus the depth buffer). `OwnBalcony` is real geometry in front of the picture. Measurements are in the
[evidence](../reviews/TASK-078/evidence.md).

## TASK-086 the wall of the terrace

The wall between the flat and its terrace is between the terrace and the camera, so it is no longer in the shell of the flat:

- `facade.ts` builds what goes away (`buildFacade`), the kerb and the frame of the door, which stay in the shell, and the two glazed
  leaves. `stopAtFacade` is for the pointer: a click on the wall is not one on the terrace behind it.
- `facadeView.ts` decides when it is down. `TerraceFacade` works it out every frame and only changes `visible` on a group that is
  always mounted, so nothing is built, compiled or rendered by React when the player goes through the door. The awning follows it.
- It goes at once and not little by little: a fade needs transparent copies of its materials, and moving it needs motion.
- To look at it without an account: `?mallProbe=1&map=house&px=-6.2&pz=-0.3&cx=-2.5&add=dining-chair@-8,14,0`.

It adds some twenty draw calls while it is up, and none of its own but the door while it is down. Measurements are in the [evidence](../reviews/TASK-086/evidence.md).

## TASK-087 using the furniture

- `ActivityStage` puts the doors, the food, the tools, the body and the hands where they are at a moment of the work, for cooking, serving, storing,
  washing up and the wardrobe. Its plan is made once (`plan`), and nothing is stored between frames, so a dish that is resumed or a reload shows the
  same moment. `ActivityStage.test.ts` runs through all of it.
- A piece in use is taken out of the merged furniture of the home and drawn in parts that move (`articulated furniture`); afterwards it goes
  back. Its builders are the ones of the home, which mark the parts that open, so the finished pieces have the same geometry as before.
- No light is added, because a new one compiles every material again: the oven, the hob and the fridge glow with emissive materials.
- Low has simpler props and no steam.
- Only the dish on the worktop and the dirty plates stay in the scene when nobody uses anything.
- To look at one moment without an account: `?mallProbe=1&map=house&do=cook:roast-chicken:4&at=30`. The top of `MallProbe.tsx` has every option.

Measurements are in the [evidence](../reviews/TASK-087/evidence.md).

## TASK-091 the bathroom and the mosaic

- `planBathroom`, shared with the room, says what is done, where and when; `visitTimeline.ts` turns seconds into where the body is and what is on; and
  `BathroomStage` puts the lid, the clothes, the water and the hands where they are. Nothing is stored between frames. There is one stage for
  each visit, of this window or of another one.
- **The mosaic** (`modesty/`) is a veil since TASK-094; see [below](#task-094-the-veil).
- What is off is a set of parts (`MODESTY`). `WornOutfit` leaves out those garments, the default ones too, and gives the skin back. Their files
  stay loaded, so dressing takes no request. It is built again four times in each direction.
- `workLayer.ts` can also sit the body on something, from a toilet to the bottom of a bathtub, put the feet together and move each foot on its own. The feet
  are then its own and `footPlanting` lets go of them.
- The simple figure of the lowest graphics has the same zones as bands of a small texture (`capsulePicture`).
- Only a toilet in use is taken out of the merged furniture, because of its lid.
- To look at one moment without an account: `?mallProbe=1&map=house&visit=shower&at=20&cx=-4&cz=-2&zoom=260`. The top of `MallProbe.tsx` has every option.

Measurements are in the [evidence](../reviews/TASK-091/evidence.md).

## TASK-094 the veil

- `bareParts` (`makehuman/wornLooks.ts`) says which parts of the body have nothing over them, from what is off and what has loaded. `WornOutfit` hides
  the default garments by it and `veiledZones` turns it into the pelvis, the groin and the chest, so the clothes and the veil cannot disagree.
- `buildVeil` copies the skin of a zone, fills its hollows, moves it outwards and gives it the bones of the body: it is posed by the GPU as the
  skin is, and nothing is worked out each frame. The opacity of each point fades to nothing at the edge.
- It is two layers in one geometry and one draw call, the one on the skin first. What is behind loses its outline, which looks like a blur with no
  second drawing of the scene. The inner layer has the exact weights of the skin, so it never lets it through; the outer one has them smoothed, so a
  joint bends in a curve. Each layer costs about 0.07 ms of GPU on an integrated one: with four, Ultra dropped frames during a shower.
- **Order.** The veil is transparent, writes depth and has `renderOrder` -1: it is drawn after the opaque scene, which hides it, and before the glass, the water, the
  steam and the foam. Writing depth also keeps the ambient occlusion from drawing the hollows of the body over it.
- Its normals are mostly those of a cylinder, so the light does not tell the shape of what is below.
- A veil is made once for each body and zone, in 10 to 60 ms on a desktop, the first time it is needed, and kept with the file of the body. The body file is read whole, because the drawn body has no skin under the clothes.
- The underwear painted on the skin (`packSkin` in `scripts/makehuman/pack.mjs`) stays under it. If its bands change, change those of `veilDensity`; a test
  compares the two.
- To look at it: `?mallProbe=1&map=house&visit=shower&who=kate&at=26&follow=0,12,.45`, with `renderer=webgpu`, `skin=`, `wear=` or `lod=low`.

Measurements are in the [evidence](../reviews/TASK-094/evidence.md).

## TASK-095 shower and toilet animation

- `showerMotion.ts` interpolates authored hand and body targets; `bathroomTurn.ts` staggers the foot targets during each pivot. Both sample the existing visit clock.
- `BathroomStage` updates articulated fixtures before solving the hands. `ShowerWater` clips spray against head and shoulder proxies and reuses an instanced splash batch. A separate bounded instanced foam batch follows the lather and rinse beats.
- A visible remote participant uses the full rig during a shower or toilet visit even on Low, so fixture contact can be animated. Idle and bathtub LOD policy is unchanged. The modesty layer and clothing thresholds did not change.
- The house probe accepts `follow=60,18,.5,fixed` for a camera that tracks translation without orbiting as the character turns. Omit `at` to play the visit from the start.

See the [audit and verification](../reviews/TASK-095/evidence.md).

## TASK-082 workers, boxes and the front door

- `deliveryPlan` (shared with the room) says who does what and when; `jobTimeline.ts` turns the seconds since the door was opened
  into where a worker is and how far the box is open. Both are pure. Nothing is stored between frames, so a reload in the middle
  shows the same moment.
- `JobProps` holds what one worker handles: hand truck, box, piece, protection and folded cardboard. A box is one geometry of some
  60 to 140 quads (`Carton`) that is written again only while it moves; it costs one draw call. The cardboard is one drawn texture of
  512 or 1024 pixels for all of them, and a plain colour on Low.
- `workLayer.ts` puts the hands, back and knees of a character on something, over the clip and with the arm rig of TASK-070.
  `legRig.ts` keeps the feet on the floor. It does nothing for a character without a `work` pose.
- The workers are mounted, hidden, from the moment something is on order, so their models, clothes and shaders are ready when the
  door opens.
- The leaf of the front door left the shell of the flat to move on its own: two more draw calls at home, always. The rest exists only
  during a delivery.
- To look at one moment without an account: `?mallProbe=1&map=house&deliver=fridge-white@30,9,0&at=12`.

Measurements are in the [evidence](../reviews/TASK-082/evidence.md).

## TASK-084 furniture in parts

- The builders of the furniture mark where the part of each step begins with `builder.step()`. The finished piece ignores it;
  `StepBuilder` (`assembly/parts.ts`) collects one geometry per material for each step. `builder.inside()` draws what only shows while a
  piece is built, and `builder.dressing()` what only the finished one has, such as books.
- `AssemblyStage` puts parts, piles, screws, tool and hands where they are at a moment of a step, for a worker or for the player.
  `partsLayout.ts` (piles on free floor), `standing.ts` (where to stand), `contacts.ts` (screws) and `track.ts` (what and when) decide, and
  are pure. Nothing is stored between frames.
- A closed box is one draw call. The parts are made when somebody opens it, and thrown away when the piece is finished and drawn with the
  rest of the home. A piece being built costs from about 10 draw calls to some 40 for a wardrobe, and the same again for its shadows.
- The player's character follows `performer.ts` while they build; the room keeps them where they began.
- To look at one moment without an account: `?mallProbe=1&map=house&empty=1&build=1&box=wardrobe@28,0,0:0&at=60`, or
  `deliver=desk@26,14:w` for the workers. The top of `MallProbe.tsx` has every option.

Measurements are in the [evidence](../reviews/TASK-084/evidence.md).

## TASK-090 hands that work

[Specification](../specs/TASK-090-fluid-animation.md) · [Evidence](../reviews/TASK-090/evidence.md)

Only the pose of who works or eats costs more: one more joint in each shoulder, the hips and two joints of the back, for one or two
people at a time. No asset, draw call or material changed. In the plaza, Low passes its limits; Medium, High and Ultra are not
proven, because single repeats of those tiers are outside in a comparison of the same scene.

## TASK-089 gaits, feet and faces

[Specification](../specs/TASK-089-character-fidelity.md) · [Evidence](../reviews/TASK-089/evidence.md) ·
[How it works](character-animation.md)

- **One skeleton for all meshes of a character.** Every mesh of a clone used to have a copy, and each one worked out and
  uploaded all bone matrices. `cloneAssetScene` shares one. Twelve people use 43 textures instead of 112.
- **The face is a mesh of its own** with 3,401 vertices, so only they carry the 19 shapes: about 1 MB of video memory for each
  body, shared by everybody who has it. Hats and hoods that cut the face make a copy; most do not touch it.
- **Teeth and tongue are drawn only behind open lips.** A person costs one draw call more, and one more in the shadow pass.
- **Posing costs about 0.03 ms** for each person and frame with the mixer, the feet and the twist joints.

| Setting | Feet on the floor | Faces move up to |
| ------- | ----------------- | ---------------- |
| Low     | Local player      | 5 m              |
| Medium  | Everybody         | 9 m              |
| High    | Everybody         | 14 m             |
| Ultra   | Everybody         | 20 m             |

People further away than the character LOD distance are silhouettes and pose nothing.

## TASK-083 one sun, contact shadows, leaves and clear water

[Specification with the audit](../specs/TASK-083-photoreal-rendering.md) · [Evidence](../reviews/TASK-083/evidence.md)

- **One sun.** `SUN_POSITION` (`scene/sunlight.ts`) is the only place that says where it is: shadows, sparkles on water, the
  surroundings of the flat and the turn of the sky read it. It stands to the left of the camera, so walls that face +z are lit and
  walls that face +x are in shade. **A sun behind the camera hides every shadow behind its object.**
- **The HDRI has no sun.** `withoutSun` (`scene/skyLight.ts`) limits the radiance to 6 when the file is decoded, through the
  `extensions` hook of drei's `<Environment>`. **Do the same with any new outdoor HDRI**: the sun of a photograph lights walls
  again, and the filtered map gives it no shadow.
- **Contact shadows** (`settings/contactOcclusion.ts`). One pass at half size reads the depth of the finished picture, works out
  the way each surface faces from it, and stores occlusion and distance. The effect pass takes the mean of 4 × 4 blocks, in which
  every pixel looked in its own direction, weighted by distance. The composer has **no normal pass**: a frame is the main pass, the
  shadow pass and the planar reflection, if any. Counting models of earlier tasks that add a third scene pass no longer hold.
- **Edges.** `GraphicsConfig.smaa` adds SMAA after tone mapping. The glow (`settings/glow.ts`) works at half the size of the picture, which pays for most of it.
- **Glow.** The threshold is 1.2, over a white wall in the sun. A new emissive surface glows only over that.
- **Foliage** (`scene/foliageSurface/`). `useLeafSurface` covers any solid shape in the leaf mat, in metres, whatever its UVs;
  `useLeafCard` lights cards of loose leaves like the crown they belong to. The mat is a 512 px texture drawn once per visit from the
  six leaves of Leaf Set 001. On Low both return the material they are given.
- **Scattered light** (`scene/subsurface.ts`) replaces `RE_Direct` for skin and leaves. It compiles to nothing with hard shadows.
- **Water** (`scene/waterSurface.ts`). On Medium and above the body is opaque: the shader bends the line of sight, finds the point
  of the bottom and applies the absorption of the way there and back. `createWaterTexture` holds the normal of the waves in RGB and
  the light that the same waves throw on the bottom in alpha.
- **Textures that change** must keep their size, like the leaf mat: WebGPU fails on a texture that is destroyed and made again
  while something is using it.

Measured cost of a frame (integrated Intel GPU, DPR 2, production builds, medians of three repeats):

| Map   | Preset | GPU ms      | CPU ms    | Draw calls    | Texture memory (MB) |
| ----- | ------ | ----------- | --------- | ------------- | ------------------- |
| plaza | Low    | 4.6 → 4.6   | 4.7 → 4.7 | 1,386 → 1,394 | 90 → 90             |
| plaza | Medium | 14.8 → 13.1 | 6.4 → 4.4 | 1,094 → 685   | 322 → 309           |
| plaza | High   | 27.3 → 25.7 | 8.5 → 6.6 | 1,279 → 872   | 497 → 478           |
| plaza | Ultra  | 49.2 → 27.6 | 9.2 → 6.7 | 1,276 → 869   | 552 → 479           |
| mall  | Low    | 2.5 → 2.5   | 2.3 → 2.3 | 713 → 700     | 32 → 32             |
| mall  | Medium | 16.2 → 14.0 | 4.7 → 3.3 | 1,312 → 889   | 144 → 135           |
| mall  | High   | 30.6 → 28.4 | 5.1 → 3.8 | 1,398 → 947   | 313 → 298           |
| mall  | Ultra  | 55.8 → 34.4 | 8.4 → 6.4 | 1,908 → 1,457 | 376 → 306           |
| house | Low    | 0.9 → 0.9   | 0.5 → 0.5 | 92 → 92       | 32 → 32             |
| house | Medium | 5.8 → 5.2   | 1.0 → 0.7 | 193 → 127     | 137 → 124           |
| house | High   | 8.9 → 8.2   | 1.1 → 0.8 | 194 → 128     | 252 → 232           |
| house | Ultra  | 12.7 → 8.6  | 1.2 → 0.8 | 194 → 128     | 306 → 232           |

With vertical sync on, High gains 6 %, Ultra from 18 to 51 %, and Low and Medium stay within noise.
