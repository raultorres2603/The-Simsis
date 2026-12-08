# Rendering and Performance

> **Status:** living
> **Owner:** engineering
> **Last reviewed:** 2026-12-07
> **Source of truth:** `apps/web/src/game/GameCanvas.tsx`, `apps/web/src/game/settings/GraphicsConfig.ts`
> **Related spec:** `docs/specs/TASK-003-visual-upgrade.md`, `docs/specs/TASK-003-character-selection.md`, `docs/specs/TASK-004-documentation-system.md`, `docs/specs/TASK-005-performance-optimization.md`, `docs/specs/TASK-009-interaction-system.md`, `docs/specs/TASK-011-remote-emotes-and-action-motion.md`, `docs/specs/TASK-014-render-stability.md`
> **Related code:** `apps/web/src/game/scene/Lighting.tsx`, `apps/web/src/game/scene/Characters.tsx`, `apps/web/src/game/scene/CharacterActionOverlay.tsx`, `apps/web/src/game/settings/GraphicsEffects.tsx`, `apps/web/src/game/settings/WebGLContextGuard.tsx`, `apps/web/src/game/settings/contextLoss.ts`, `apps/web/src/game/settings/rendererInfo.ts`, `apps/web/src/game/dev/RenderStabilityProbe.tsx`, `scripts/render-stability-check.mjs`
> **Related spec:** `docs/specs/TASK-003-visual-upgrade.md`, `docs/specs/TASK-003-character-selection.md`, `docs/specs/TASK-004-documentation-system.md`, `docs/specs/TASK-005-performance-optimization.md`, `docs/specs/TASK-009-interaction-system.md`, `docs/specs/TASK-011-remote-emotes-and-action-motion.md`, `docs/specs/TASK-015-fullscreen-and-contextmenu.md`
> **Related code:** `apps/web/src/game/scene/Lighting.tsx`, `apps/web/src/game/scene/Characters.tsx`, `apps/web/src/game/scene/CharacterActionOverlay.tsx`, `apps/web/src/game/settings/GraphicsEffects.tsx`, `apps/web/src/game/settings/rendererInfo.ts`, `apps/web/src/ui/hud/useFullscreen.ts`

## Purpose

Record what the browser actually renders today, how high-frequency state stays out of React, what
the graphics tiers change, and which performance claims are measured versus inferred. TASK-003
Phases 3.2–3.5 and the Remy/Kate character extension are implemented and approved by independent
review (2026-12-05). TASK-005 retunes the tier table for real hardware, adds a graphics-adapter
preference, a renderer-detection probe, and a zero-dependency Chromium/CDP benchmark harness.

## Current renderer

`GameCanvas` creates one React Three Fiber `Canvas` with an orthographic camera. The renderer reads
the persisted graphics tier and derives the canvas and effect settings from it.

| Setting          | Current value                                                                                                    |
| ---------------- | ---------------------------------------------------------------------------------------------------------------- |
| Camera           | Orthographic; initial position `[23, 27, 23]`, zoom `48`, near `0.1`, far `200`                                  |
| Camera follow    | `CameraRig` follows 32% of the local player position and smooths toward it.                                      |
| Zoom             | Multiplier clamped to `0.72–1.9`; base zoom depends on viewport size.                                            |
| Shadows          | Tiered: basic/hard at Low, percentage/PCF above Low; shadow-map size `512`/`1024`/`2048`/`2048`.                 |
| Shadow camera    | Orthographic `[-24, 24, 24, -24, 1, 80]`; bias `-0.0004`, normal bias `0.025`.                                   |
| DPR              | `[1, dprCap]` with `1.0`/`1.25`/`1.5`/`1.5` per tier.                                                            |
| Background       | Sky color `#cfe6f3`; matching fog from near `55` to far `80`/`100`/`115`/`130`.                                  |
| Antialiasing     | Enabled.                                                                                                         |
| Power preference | Mapped from the adapter preference: `auto`/`discrete` → `high-performance`; `integrated` → `low-power`.          |
| Post-processing  | Low none; Medium/High/Ultra use `EffectComposer` with ACES tone mapping plus tiered Bloom/SSAO/Vignette.         |
| Composer MSAA    | `4` on Low (unused — no composer); `0` on Medium/High/Ultra. Canvas `antialias` covers Low.                      |
| Environment map  | 1K Kiara late-afternoon HDRI on Medium/High/Ultra; Low disables it and keeps ambient `0.16` + hemisphere `0.32`. |
| Physics          | None; movement uses the shared world functions.                                                                  |

The scene composition is `Lighting`, `Ground`, `DistantScene`, `Fountain`, `Cafe`, `Residence`,
`House`, `Playground`, `Nature`, `StreetFurniture`, `Npcs`, `PlayerAvatar`, `RemoteAvatars`, and
`CameraRig`.

## Graphics tiers

The frozen table in [`GraphicsConfig.ts`](../../apps/web/src/game/settings/GraphicsConfig.ts) is the
source of truth. The values below summarize it; code wins if they drift.

| Parameter                | Low     | Medium  | High       | Ultra     |
| ------------------------ | ------- | ------- | ---------- | --------- |
| Shadow map               | 512     | 1024    | 2048       | 2048      |
| Shadow type              | `hard`  | `pcf`   | `pcf`      | `pcf`     |
| Texture scale            | 0.5     | 1.0     | 1.0        | 1.0       |
| HDRI enabled             | No      | Yes     | Yes        | Yes       |
| HDRI resolution config   | 1K      | 1K      | 2K*        | 2K*       |
| Composer MSAA            | 4**     | 0       | 0          | 0         |
| SSAO                     | Off     | Low (8) | Medium (8) | High (16) |
| Bloom                    | Off     | Subtle  | Medium     | Full      |
| Vignette                 | Off     | Off     | Subtle     | Medium    |
| Point lights             | 0       | 0       | 4          | 4         |
| Shadow point lights      | 0       | 0       | 0          | 0         |
| Fog far                  | 80      | 100     | 115        | 130       |
| Character LOD (full/low) | 0 / 0** | 16 / 30 | 18 / 32    | 22 / 40   |
| Character cap            | 5       | 10      | 15         | 20        |
| DPR cap                  | 1.0     | 1.25    | 1.5        | 1.5       |
| Anisotropy               | 1       | 2       | 4          | 8         |
| Post-processing          | Off     | On      | On         | On        |
| Target FPS               | 30      | 30      | 60         | 60        |

\* The 2K HDRI is not shipped. High/Ultra keep the 2K config label and the stronger environment
intensity (`0.6`) but load the 1K file; Medium uses `0.55`. Low disables the HDRI.

\** `[0, 0]` is the capsule-only mode: every character allowed by the Low cap keeps a palette
silhouette and is never hidden by distance. The Low `composerMultisampling: 4` is unused because Low
mounts no composer; the value is a placeholder for symmetry.

Two configuration details matter when reviewing the renderer:

- Three r186+ removed `PCFSoftShadowMap`. `GameCanvas` maps the `hard` tier to `shadows="basic"` and
  every other tier to `"percentage"` (PCF). Ultra now states `pcf` directly; the prior `pcss` label
  was already falling back to PCF at runtime.
- The config also carries `lodDistances` for environment LOD, but the current scene does not run a
  separate environment LOD system beyond fog and the existing distant scene. Character LOD is the
  implemented distance system.

### Effects pipeline

`GraphicsEffects` mounts no composer for Low. For the other tiers it renders:

| Tier   | Effects                                                        |
| ------ | -------------------------------------------------------------- |
| Medium | Bloom subtle (`0.15`), SSAO low (8 samples), ACES tone mapping |
| High   | Bloom medium (`0.2`), SSAO medium (8), Vignette subtle, ACES   |
| Ultra  | Bloom full (`0.25`), SSAO high (16), Vignette medium, ACES     |

Composer MSAA is `0` for Medium/High/Ultra; the canvas `antialias` covers Low. The prior `4×`
composer MSAA was the largest single per-pixel cost at high DPR and has been removed.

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

The client-side A\* pathfinder runs on a static 2D nav-grid with these characteristics:

| Parameter         | Value                                    |
| ----------------- | ---------------------------------------- |
| Grid dimensions   | 54 × 54 (2,916 cells)                    |
| Cell size         | 0.5 world units                          |
| Grid memory       | ~3 KiB (`Uint8Array` of 2,916 bytes)     |
| A\* workspace     | ~70 KiB worst-case (heap + score arrays) |
| Neighbor topology | 8-directional, corner cutting disabled   |
| Heuristic         | Octile distance (admissible, consistent) |
| Worst-case budget | < 5 ms per call                          |
| Measured p95      | ~0.4 ms (development host, 2026-12-06)   |
| Post-processing   | Single-pass line-of-sight simplification |
| Re-path cooldown  | 250 ms                                   |

The grid is built once at module load from the canonical collider list and `PLAYER_RADIUS`.
Pathfinding is a pure CPU computation with no GPU cost. The follower issues movement at the existing
10 Hz cadence; no new network messages are added. The benchmark test fails if p95 exceeds 5 ms.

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

`rendererInfo.ts` reads `WEBGL_debug_renderer_info` from the live R3F WebGL2 context via a
`RendererInfoProbe` component inside the Canvas. The result is stored in a module-level external
store and consumed by `useRendererLabel` (via `useSyncExternalStore`). The label is informational, is
not persisted, and is never sent over the network.

The Settings panel shows `Detectado: {renderer}` when the extension is available, or
`Renderizador no disponible` when it is masked or absent. The `WEBGL_debug_renderer_info` extension
can be absent, masked, or lost; every path returns `null` rather than throwing.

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

## Scene materials and lighting

- **Ground:** a 96 × 96 grass plane uses the 1K Poly Haven grass PBR set with a `#b4f0c4` tint and a
  `32 × 32` repeat. The pavement circle, rings, and five path segments use procedural
  albedo/normal/roughness maps at `512 * textureScale` (minimum `128`) with tier anisotropy. The
  procedural grass texture remains the error fallback.

  **Partial deviation:** AC-06 asks texture resolution to match the graphics setting. All four tiers
  use the same 1K grass PBR set; only the procedural pavement follows `textureScale`. This is a
  partial deviation, accepted to keep the 15 MiB asset budget. Do not claim tier-matched grass
  resolution.

- **Lighting:** the 1K HDRI provides ambient and reflections; environment intensity is `0.6` for
  High/Ultra and `0.55` for Medium. Ambient is `0.16`, the hemisphere fill is `0.32`, the warm sun is
  `2.25` at `[14, 22, 10]` (`#fff2d8`), and the cool fill is `0.24` at `[-12, 10, -10]`
  (`#bcdcff`). Low disables the HDRI entirely; ambient `0.16` and hemisphere `0.32` remain. The
  `0.85` hemisphere fallback exists only inside the enabled-HDRI `AssetBoundary`, while the HDRI is
  loading or has failed; it is not the Low-tier lighting.
- **Buildings and props:** the café, residence, house, and playground use procedural plaster, stone,
  and shingle PBR material sets. Three benches use `bench.glb` with a procedural fallback. The
  fountain uses stone PBR materials and an animated water normal map.
- **Vegetation:** nine trees and seven bushes use layered procedural canopies; four flower beds add
  60 instanced flowers, three wild patches add 52, and 160 grass tufts use one instanced mesh.
- **Distant scene:** twelve simplified houses, two roads, sidewalks, lane markings, and four looping
  cars remain procedural and outside the walkable bounds.
- **Characters:** rigged Remy/Kate GLBs with `MeshStandardMaterial` clones for palette tinting; see
  the next section.
- **HUD:** DOM/CSS over the canvas, plus drei `Html` overlays for name tags, speech bubbles, and the
  café sign.

The 1K HDRI is the only environment map shipped. A 2K map would push the asset budget close to the
15 MiB verifier limit and is not part of this build.

## Character runtime

`CharacterModel` loads a character GLB plus separate idle, walk, and run GLBs through the Phase 3.1
loader cache. The character GLB's embedded character clip (source name `mixamo.com`, renamed `Idle`)
is a seated pose and is not played; idle comes from `remy-idle.glb` / `kate-idle.glb`. Five shared
animation-only GLBs add SitDown, Sitting, StandUp, Talking, and SittingTalking; the full shipped
inventory is 20 files / 11.57 MiB, including 14 character/animation GLBs.

- **Fit:** every preset is fitted to `1.75` world units with `computeModelFit`; Diego's `0.82` scale
  is applied outside the fit group.
- **Retargeting:** only quaternion tracks are kept. Root translation and scale are dropped,
  `_$AssimpFbx$_Rotation` helper targets fall back to the base bone, unresolved tracks are ignored,
  and duplicates keep the exact target.
- **Mixer:** Idle/Walk/Run with a `0.2` s crossfade. Run requires `4.2` units/s for `0.25` s; current
  movement is `3.4`, so normal play uses Walk. Missing clips degrade Run → Walk → Idle.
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

The current verifier (2026-12-07) reports **20 files, 11.57 MiB** and all checks passing; the current
TASK-009 interaction check adds sit/stand/talk/speech coverage, and TASK-011 adds remote Wave/Talk
mixer checks plus source-window motion traces. TASK-011's keyed character debug registry is guarded by
`import.meta.env.DEV`; the production-bundle search for `__simsisCharacterDebug` reports 0 matches in
the evidence. The detailed baseline, final, and ablation matrices are in
[`docs/reviews/TASK-005/evidence.md`](../reviews/TASK-005/evidence.md).

Other current limits:

- The tier config includes environment `lodDistances`, but no separate environment LOD system consumes
  them yet; fog and the existing distant scene provide the current horizon treatment.
- The 2K HDRI is not shipped; High/Ultra use the 1K file at the stronger intensity.
- The character GLBs are shipped at float precision with WebP textures, not
  `KHR_mesh_quantization`; the animation GLBs keep float keyframes and use no geometry/texture
  compression. This was a recorded deviation to keep bind-pose fitting correct. The files remain
  inside the 5 MiB per-file and 15 MiB total budgets.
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

## Debug FPS overlay

Development builds support:

```text
http://localhost:5173/?debugFps=1
```

The overlay shows a smoothed frame rate and the renderer draw-call count. The sampler writes text
content through DOM refs, not React state. The module is lazy-loaded behind `import.meta.env.DEV` and
is absent from the production bundle.

The draw-call number is the accumulated count of the last completed frame, not the final fullscreen
pass and not a multi-frame accumulation. While mounted, the sampler saves `gl.info.autoReset`, sets
it to `false`, reads the preceding frame's counts at the start of every priority-0 callback, and
resets `gl.info` before that frame's scene/shadow/composer passes. Cleanup restores the prior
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
- [`rendererInfo.ts`](../../apps/web/src/game/settings/rendererInfo.ts) — renderer detection,
  external store, and `useRendererLabel` hook.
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
