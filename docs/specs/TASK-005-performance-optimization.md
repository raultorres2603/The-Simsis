# TASK-005 — Performance Optimization and Graphics Adapter Preference

## 1. Title and task ID

- **Title:** TASK-005 — Performance Optimization and Graphics Adapter Preference
- **Task ID:** TASK-005
- **Spec path:** `docs/specs/TASK-005-performance-optimization.md`
- **Status:** READY for implementation
- **Inspected state:** 2026-12-05, branch `animations-characters`, commit `715cb1a` (TASK-003
  approved), clean working tree. Inspected `apps/web/src/game/GameCanvas.tsx`,
  `apps/web/src/game/settings/GraphicsConfig.ts`, `apps/web/src/game/settings/GraphicsEffects.tsx`,
  `apps/web/src/game/settings/GraphicsConfig.test.ts`, `apps/web/src/game/scene/Lighting.tsx`,
  `Ground.tsx`, `Nature.tsx`, `Characters.tsx`, `CharacterModel.tsx`, `DistantScene.tsx`,
  `StreetFurniture.tsx`, `apps/web/src/state/useGameStore.ts`,
  `apps/web/src/ui/panels/SettingsPanel.tsx`, `packages/game-config/src/i18n.ts`,
  `packages/game-config/src/world.ts`, `apps/web/src/net/roomClient.ts`,
  `apps/web/src/net/RoomConnection.tsx`, `scripts/verify-assets.mjs`, the asset manifest and
  character GLB evidence, `docs/specs/TASK-003-visual-upgrade.md`,
  `docs/specs/TASK-003-character-selection.md`, `docs/tasks/TASK-003.md`,
  `docs/reviews/TASK-003/*evidence.md`, `docs/technical/rendering-performance.md`,
  `docs/technical/development.md`, `docs/technical/testing.md`, `docs/README.md`,
  `docs/technical/documentation.md`, `docs/templates/spec.md`, and the Game Codex pages listed in
  §14.
- **Dependencies:** TASK-003 visual upgrade and character selection approved (2026-12-05); TASK-004
  documentation system approved; the user supplied the baseline measurements and the graphics
  adapter requirement on 2026-12-05. The Orchestrator must create `docs/tasks/TASK-005.md` before the
  Implementer starts. The Implementer must not edit that task record.
- **Readiness:** No blocking product, architecture, cost, or security decisions. The tier values,
  adapter mapping, detection behavior, benchmark method, and measurement-gated fallback ladder are
  fixed below. The only external dependency is access to the RTX 5070 Laptop GPU through PRIME
  offload for the discrete measurements; if the browser cannot expose it, AC-07 and AC-08 are
  `BLOCKED`, not waived or guessed.
- **Acceptance criteria:** 28 testable criteria in §11. The Orchestrator should record the count in
  `docs/tasks/TASK-005.md`.

## 2. Context

### 2.1 Current renderer and measured baseline

The current renderer is a single React Three Fiber `Canvas` in `GameCanvas.tsx` with an orthographic
camera, `dpr={[1, config.dprCap]}`, `gl={{ antialias: true, powerPreference: 'high-performance' }}`,
and the tiered `GraphicsEffects` composer. The approved TASK-003 tier table in `GraphicsConfig.ts`
drives shadows, DPR, fog, point lights, character LOD/count, anisotropy, and post-processing.

Accepted baseline supplied by the user. Viewport: 1440 × 900 CSS, `deviceScaleFactor: 2`, headless
Chromium hardware ANGLE, Linux Mesa. The values below are the starting evidence; the exact sampling
window of the prior harness was a short idle rAF sample at spawn, so TASK-005 must run its own 30 s
walk/chat/zoom baseline and label the scenario in every table.

| Hardware / actual renderer                        | Tier   | Adapter request    | Canvas backing | Average FPS | Notes                           |
| ------------------------------------------------- | ------ | ------------------ | -------------- | ----------- | ------------------------------- |
| Intel Raptor Lake-S UHD (`ANGLE (Intel, Mesa …)`) | Low    | `high-performance` | 1440 × 900     | 60.2        | DPR cap 1.0; no composer        |
| Intel Raptor Lake-S UHD                           | Medium | `high-performance` | 2160 × 1350    | 14.6        | DPR cap 1.5; Bloom+SSAO(8)      |
| Intel Raptor Lake-S UHD                           | High   | `high-performance` | 2520 × 1575    | 8.9         | DPR cap 1.75; SSAO(16)          |
| Intel Raptor Lake-S UHD                           | Ultra  | `high-performance` | 2520 × 1575    | 9.3         | DPR cap 1.75; SSAO(32); shadows |
| Intel Raptor Lake-S UHD                           | Medium | `high-performance` | 1440 × 900     | ~50         | Separate DPR 1 run              |
| NVIDIA RTX 5070 Laptop GPU (PRIME offload)        | Low    | `high-performance` | 1440 × 900     | 60.1–60.2   | Vsync-capped                    |
| NVIDIA RTX 5070 Laptop GPU (PRIME offload)        | Medium | `high-performance` | 2160 × 1350    | 60.1–60.2   | Vsync-capped                    |
| NVIDIA RTX 5070 Laptop GPU (PRIME offload)        | High   | `high-performance` | 2520 × 1575    | 60.1–60.2   | Vsync-capped                    |
| NVIDIA RTX 5070 Laptop GPU (PRIME offload)        | Ultra  | `high-performance` | 2520 × 1575    | 60.1–60.2   | Vsync-capped                    |

The baseline shows the cliff is fill rate plus the composer's MSAA/SSAO and the shadow passes, not
character animation:

- Low at DPR 1.0 with no composer is 60 fps on the Intel iGPU while the environment draw calls are
  still present, so static geometry is not the primary limiter at 1440 × 900.
- Medium at DPR 1.0 is about 50 fps; the same tier at DPR 1.5 drops to 14.6 fps. The 2.25× pixel
  increase plus 4× composer MSAA, SSAO's normal pass, and the 1024 shadow map dominate.
- High and Ultra add SSAO samples (16/32), a 2048/4096 shadow map, and (on Ultra) two point-light
  shadow casters. The RTX has ample headroom at every tier (vsync-capped), so High/Ultra are
  discrete-GPU tiers in practice.

Headless Chromium with the default ANGLE path selected the Intel iGPU even though the app already
requests `powerPreference: 'high-performance'`. The RTX was reachable only with
`__NV_PRIME_RENDER_OFFLOAD=1` and `__GLX_VENDOR_LIBRARY_NAME=nvidia`. This is the adapter boundary
described in §2.3; the app must display the actual renderer and must not promise a physical GPU.

### 2.2 Bottleneck analysis and priority

The following order is evidence-based and controls the size of this task. It uses the accepted
baseline and the executable scene composition, not guesses.

1. **Composer MSAA and composer passes (highest).** `GraphicsEffects.tsx` mounts `EffectComposer`
   with `multisampling={4}` on Medium/High/Ultra. SSAO adds a normal pass; Bloom adds mipmap passes;
   every composer tier pays ACES tone mapping. At 2160 × 1350–2520 × 1575, 4× MSAA on the composer's
   render targets is the largest single multiplier.
2. **Pixel count / DPR caps.** The canvas backing is 1.5×–1.75× CSS at high DPI. The Tier table's DPR
   caps turn a 2.25×–3.06× CSS-to-backing increase into a 1.56×–2.25× increase. Fill rate is the
   dominant reason Low (DPR 1.0) is 60 fps while Medium (DPR 1.5) is 14.6 fps.
3. **SSAO.** SSAO runs 8/16/32 samples with `rings={4}` and requires a normal pass. On Medium the
   normal pass plus SSAO is a second scene render at composer resolution. Reducing samples or
   removing SSAO on a tier is a direct per-pixel win.
4. **Shadow maps and point-light shadows.** The directional sun uses 512/1024/2048/4096 maps.
   Ultra additionally marks the first two of the four street lamps as shadow casters
   (`shadowCastingPointLights: 2`), which is 6 cube faces per light, 12 extra shadow passes at
   512 × 512, plus the directional pass. The point lights exist only at four lamp positions; the old
   `maxPointLights: 6` never created six lights, so the real Ultra cost is the two shadow casters.
5. **Anisotropy and texture sampling.** The grass plane uses a 1K PBR set with a 32 × 32 repeat and
   tier anisotropy 1/4/8/16. At grazing angles, 16× anisotropic sampling is expensive on the Intel
   iGPU and adds little at the default isometric angle. Texture memory is not the current cliff; the
   grass set is 1K on every tier.
6. **Character LOD and skinning (secondary).** Kate is about 59,192 faces / 36,856 vertices / 93
   bones; Remy is about 35,196 faces / 23,770 vertices / 111 bones. At spawn the local player plus
   three Kate and two Remy NPCs is roughly 282k–306k faces, all full-detail because every NPC is
   within 10 units. The baseline still points at fill rate/post/shadow, not the animation mixer, so
   TASK-005 only moves the distance LOD thresholds closer and keeps the existing caps; it does not
   add decimated assets or hide players.
7. **Draw calls and static geometry (secondary).** The component source contains roughly 366 static
   `<mesh>` elements before map expansion: Café 53, Residence 74, House 63, Playground 39,
   StreetFurniture 66, DistantScene 32, Fountain 16, plus nine trees and seven bushes built from
   repeated canopy/trunk meshes. Low at 60 fps with the same environment draw calls at DPR 1.0 shows
   that static batching would not address the observed Medium/High cliff. TASK-005 records
   `renderer.info.render.calls` from the dev overlay as diagnostic evidence but does not refactor
   building geometry.
8. **React/DOM overlays (measure only).** The HUD, chat, and drei `Html` name tags/bubbles/sign are
   real DOM. The current renderer writes React state only for UI events and the throttled minimap
   sample; there is no per-frame world state. The benchmark includes chat open/type/submit and zoom so
   any DOM layout cost appears in the p95/max. No overlay rewrite is planned unless the measurement
   shows a specific regression; no new message type or per-frame store write is allowed.

### 2.3 WebGL adapter boundary

WebGL2 has no adapter enumeration API. The only relevant context attribute is `powerPreference`:
`'default'`, `'high-performance'`, or `'low-power'`. The browser, OS, and driver choose the physical
GPU; Chrome may keep the integrated GPU even when `'high-performance'` is requested, and a browser may
ignore a later change until the WebGL context is recreated. `WEBGL_debug_renderer_info` exposes an
unmasked vendor/renderer string in Chromium-family browsers, but it is optional and can be masked or
absent. TASK-005 therefore:

- maps a user preference to `powerPreference` and recreates the Canvas context for a new request;
- displays the actual detected renderer string as information, with a localized fallback;
- never claims that a physical GPU was selected or that the setting forces one;
- never sends the renderer string or the preference to the server.

## 3. Goal

Restore smooth, sustained frame rates on the hardware actually available without removing approved
features or changing the art direction: at least 30 fps sustained on the Intel Raptor Lake-S UHD iGPU
at 1440 × 900 CSS with `deviceScaleFactor: 2` in the default tier, and 60 fps-class behavior on the
RTX 5070 Laptop GPU at High/Ultra, while adding an honest graphics-adapter preference (auto,
dedicated, integrated), a detected-renderer display, and a repeatable measured benchmark. The result
is a tuned renderer and a documented performance contract, not a visual redesign, a new renderer, a
protocol change, or a set of new game features.

## 4. Functional requirements

### 4.1 Tier retune

`apps/web/src/game/settings/GraphicsConfig.ts` is the executable source of truth. The starting values
for TASK-005 are below. The Medium fallback ladder in §4.10 may change only Medium's SSAO, DPR, bloom,
and shadow map if the mandatory measurement fails; no other tier may drift without a documented
measurement.

| Parameter                   | Low        | Medium  | High       | Ultra     |
| --------------------------- | ---------- | ------- | ---------- | --------- |
| Shadow map                  | 512        | 1024    | 2048       | 2048      |
| Shadow type                 | `hard`     | `pcf`   | `pcf`      | `pcf`     |
| Texture scale               | 0.5        | 1.0     | 1.0        | 1.0       |
| HDRI enabled                | No         | Yes     | Yes        | Yes       |
| HDRI resolution config      | `1k`       | `1k`    | `2k`\*     | `2k`\*    |
| Composer MSAA               | 0 (unused) | 0       | 0          | 0         |
| SSAO                        | Off        | Low (8) | Medium (8) | High (16) |
| Bloom                       | Off        | Subtle  | Medium     | Full      |
| Vignette                    | Off        | Off     | Subtle     | Medium    |
| Point lights                | 0          | 0       | 4          | 4         |
| Shadow-casting point lights | 0          | 0       | 0          | 0         |
| Fog far                     | 80         | 100     | 115        | 130       |
| Character LOD (full/low)    | 0 / 0\*\*  | 16 / 30 | 18 / 32    | 22 / 40   |
| Character cap               | 5          | 10      | 15         | 20        |
| DPR cap                     | 1.0        | 1.25    | 1.5        | 1.5       |
| Anisotropy                  | 1          | 2       | 4          | 8         |
| Post-processing             | Off        | On      | On         | On        |
| Target FPS                  | 30         | 30      | 60         | 60        |

\* The 2K HDRI is still not shipped. High/Ultra keep the stronger `environmentIntensity` path and
load the existing 1K file. This is unchanged from TASK-003.

\*\* `[0, 0]` remains the capsule-only mode. Low never shows a full GLB character.

The table changes from the approved TASK-003 values are deliberate:

- Composer MSAA 4 → 0 on Medium/High/Ultra. The renderer's canvas `antialias` remains enabled for the
  Low default framebuffer; the composer path no longer pays 4× multisampled render targets.
- DPR caps 1.5/1.75/1.75 → 1.25/1.5/1.5. At `deviceScaleFactor: 2` this moves Medium from
  2160 × 1350 to 1800 × 1125 and High/Ultra from 2520 × 1575 to 2160 × 1350.
- Ultra shadow map 4096 → 2048 and Ultra `pcss` → `pcf`. Three r186+ already fell back to PCF; the
  config now states the supported path explicitly.
- Point-light shadow casters 2 → 0 on Ultra. Point lights remain at all four lamp positions (4 on
  High/Ultra); the old `6` never existed because `StreetFurniture.tsx` creates only four lamps.
- SSAO sample counts 16 → 8 on High and 32 → 16 on Ultra. The `medium` and `high` radii and
  intensities stay at their approved values; only the sample counts drop. Medium keeps the `low`
  preset (8 samples, radius 0.3, intensity 0.5). The `ssao` union and preset names are unchanged.
- Anisotropy 4/8/16 → 2/4/8. The grass set stays 1K; only sampling cost changes.
- Character full/low distances 20/35, 20/35, 25/45 → 16/30, 18/32, 22/40. Caps stay 10/15/20; no
  character is hidden more aggressively at spawn, and the local player remains full detail.

### 4.2 Composer and effects

- Add `composerMultisampling: number` to `GraphicsConfig` with the values above. `GraphicsEffects`
  passes it to `EffectComposer` instead of the hardcoded `multisampling={4}`.
- Change `SSAO_PRESETS.medium.samples` from 16 to 8 and `SSAO_PRESETS.high.samples` from 32 to 16.
  Keep the existing radii, intensities, and the `'off' | 'low' | 'medium' | 'high'` config union so
  the tier's contact-shadow character is preserved while the sample cost halves.
- Keep the existing Bloom `mipmapBlur`, ACES tone mapping, static values, and reduced-motion
  behavior. Do not add SMAA, FXAA, exposure adaptation, or animated effects.
- `enableNormalPass` remains `ssao !== null`; Medium with SSAO off therefore does not allocate or run
  the normal pass.
- The Low tier mounts no composer, as today.

### 4.3 Shadows and point lights

- The directional sun keeps `Lighting.tsx`'s frustum, bias, normal bias, and `shadow-radius` logic.
  Only `shadowMapSize` and the Ultra `shadowType` value change through the tier table.
- Set `shadowCastingPointLights: 0` for High and Ultra. The four street lamps keep their warm point
  lights; no lamp light casts a cube shadow.
- `maxPointLights` becomes 4 on High and Ultra. This matches the four actual lamp positions and
  prevents the documentation from claiming six lights.
- Do not change the point-light color, intensity, distance, or decay. Do not add new lights.
- `GameCanvas` keeps `shadows={config.shadowType === 'hard' ? 'basic' : 'percentage'}`.

### 4.4 DPR, textures, and anisotropy

- `GameCanvas` continues to use `dpr={[1, config.dprCap]}`. The final caps are 1.0/1.25/1.5/1.5,
  subject only to the Medium fallback ladder.
- `Ground.tsx` continues to read `config.anisotropy` for the pavement and grass PBR materials.
  `usePBRMaterial` clamps to the renderer's maximum anisotropy.
- No texture resolution or asset changes. The grass PBR set stays 1K, the paved surfaces stay
  procedural at `max(128, 512 × textureScale)`, and the HDRI stays the shipped 1K file.
- No adaptive DPR, dynamic resolution, or frame-time governor. The tier cap is deterministic and
  measured; hidden resolution changes are out of scope (§6).

### 4.5 Characters

- `Characters.tsx` continues to read `characterLodDistances` and `characterCountCap` from the tier.
  The algorithm, 2-unit hysteresis, 0.25 s sampling, nearest-first order, name-tag/bubble hiding, and
  local-player full detail are unchanged.
- The tier LOD distances become 16/30 (Medium), 18/32 (High), and 22/40 (Ultra). No cap changes.
- `CharacterModel.tsx` is not restructured. Do not add decimated GLBs, atlas materials, or new
  character assets. The capsule silhouette remains the low LOD.
- If the ablation shows character rendering above 20% of frame time after the composer/shadow fixes,
  record it in the evidence and recommend a separate character-optimization task. Do not hide more
  players or reduce caps in TASK-005.

### 4.6 Graphics adapter preference

- Add `GraphicsAdapterPreference = 'auto' | 'discrete' | 'integrated'` and
  `GRAPHICS_ADAPTER_PREFERENCES` in `GraphicsConfig.ts`.
- Add `getAdapterPowerPreference(preference): 'high-performance' | 'low-power'`:
  - `auto` → `high-performance` (the default; request the dedicated GPU when the browser honors it).
  - `discrete` → `high-performance`.
  - `integrated` → `low-power`.
- Add `isGraphicsAdapterPreference(value): value is GraphicsAdapterPreference` for persistence
  validation.
- Add to `useGameStore`:
  - `graphicsAdapter: GraphicsAdapterPreference` default `'auto'`;
  - `setGraphicsAdapter(preference): void`.
  - Include `graphicsAdapter` in `partialize`; validate it in `merge` with
    `isGraphicsAdapterPreference`. Do not bump the persist version; the field is additive and a
    missing value falls back to the current default.
- `GameCanvas` reads `graphicsAdapter`, maps it with `getAdapterPowerPreference`, passes the result to
  `gl.powerPreference`, and adds a `key` to `<Canvas>` that includes the adapter preference so a
  change unmounts and recreates the WebGL context. The rest of the app stays mounted:
  `RoomConnection`, the HUD, the chat, and the room WebSocket are outside the Canvas subtree.
- Changing the adapter must not reload the page, reset `graphics`, appearance, locale, chat, or the
  local/remote runtime positions, or disconnect the room. The 3D view restarts and may briefly show
  the sky background while the cached scene remounts; document that trade-off in the Settings hint
  and in `docs/technical/rendering-performance.md`.
- This is a request, not a guarantee. Do not promise deterministic GPU selection in code, copy, tests,
  or docs.

### 4.7 Renderer detection and display

- Add `apps/web/src/game/settings/rendererInfo.ts` with:
  - `parseRendererLabel(gl)` — reads `WEBGL_debug_renderer_info` from a WebGL2 context and returns the
    trimmed `UNMASKED_RENDERER_WEBGL` string, then the vendor string if the renderer is empty, else
    `null`. It must catch a missing extension, a lost context, and non-string values.
  - A module-level external store: `publishRendererLabel`, `subscribeRendererLabel`,
    `getRendererLabelSnapshot`, and `useRendererLabel` (via `useSyncExternalStore`). The snapshot is
    a primitive string or `null`; publishing the same value must not notify.
- Add a small `RendererInfoProbe` inside the R3F `<Canvas>` in `GameCanvas.tsx`:
  - `const gl = useThree((state) => state.gl);`
  - In a `useEffect` keyed by `gl`, call
    `publishRendererLabel(parseRendererLabel(gl.getContext()))`.
  - Return `null`. It runs once per Canvas mount and writes no React state.
- Do not create a second persistent WebGL canvas or context for detection. Use the live R3F context.
  The string is informational, is not persisted, and is never sent over the network.
- In `SettingsPanel.tsx`, display `t('settings.graphics.adapter.detected', { renderer })` when a label
  exists, otherwise `t('settings.graphics.adapter.unknown')`. Use a real text node (not color-only)
  with `aria-live="polite"` so an adapter remount can update it.
- If the extension is masked or unavailable, the UI must show the localized unavailable text and must
  not crash or invent a GPU name.

### 4.8 Default-tier heuristic

- Keep the existing `detectGraphicsSetting()` heuristic in `useGameStore.ts`:
  `navigator.hardwareConcurrency <= 4 ? 'low' : 'medium'`. It remains the initial default; the
  persisted `graphics` value wins after hydration.
- Do not auto-switch the tier from the renderer string in TASK-005. The renderer string is optional,
  maskable, and spoofable; auto-switching would override an explicit user choice and cause a
  first-load quality reconfiguration. The default Medium is the tuned integrated-GPU target, and the
  measured RTX baseline is already 60 fps at Medium. The detected renderer and the performance matrix
  let the user choose High/Ultra on a discrete GPU.
- `docs/technical/rendering-performance.md` and the Game Codex systems page must state the default and
  the recommended tiers for the measured hardware; the Settings adapter note explains the
  browser/OS override and the 3D restart. Do not claim that Medium is the best visual tier on a
  discrete GPU; it is the safe default.

### 4.9 Benchmark harness

Add `scripts/benchmark-fps.mjs` (Node 24+, zero dependencies) and a root script
`"bench:fps": "node scripts/benchmark-fps.mjs"`.

The harness must:

1. Launch a local Chromium/Chrome through the DevTools Protocol. Resolve the binary from
   `CHROMIUM_BIN` first, then common `chromium`, `chromium-browser`, `google-chrome`, and
   `google-chrome-stable` executables, then the Playwright Chromium cache. Never hardcode a home
   directory. Exit with a clear message if no browser is found.
2. Use a fresh temporary profile, `--headless=new`, a 1440 × 900 window, `--hide-scrollbars`,
   `--use-angle=gl`, `--enable-gpu`, `--ignore-gpu-blocklist`,
   `--disable-background-timer-throttling`, `--disable-renderer-backgrounding`, and
   `--disable-backgrounding-occluded-windows`. Accept extra Chrome flags through
   `CHROME_FLAGS`/`--chrome-arg` and inherit `process.env` so PRIME offload variables work.
3. Connect with the Node global `WebSocket` (no `ws`/Puppeteer/Playwright dependency), enable
   `Page`, `Runtime`, and `Network`, call `Page.bringToFront`, and set focus emulation.
4. Apply `Emulation.setDeviceMetricsOverride({ width: 1440, height: 900, deviceScaleFactor: dpr,
mobile: false })` for DPR 1 and DPR 2. Do not use a Chrome `--force-device-scale-factor` flag; the
   CSS viewport must stay 1440 × 900.
5. Store the requested tier and adapter in the existing `the-simsis-preferences` localStorage entry
   before reload:
   `state.graphics = tier`, `state.graphicsAdapter = adapter`. Preserve every other saved field.
   Validate the tier/adapter strings before writing. If the persisted key or store shape changes, fail
   with a clear message instead of silently measuring the wrong tier.
6. Wait for the production scene to render (canvas present, `canvas.width > 0`, no pending startup
   errors), then warm up for 3 s. Run 30 s of `requestAnimationFrame` sampling with a deterministic
   action sequence unless `--idle` is passed:
   - 0–10 s: hold `KeyW` through CDP `Input.dispatchKeyEvent` with
     `code: 'KeyW'`, `key: 'w'`, `windowsVirtualKeyCode: 87`, `nativeVirtualKeyCode: 87`
     (keyDown at start, keyUp at 10 s). The app's `useKeyboard` reads `event.code`.
   - 10–20 s: focus `.chat-input` with `Runtime.evaluate`, insert a short ASCII message with
     `Input.insertText`, press `Enter` (`keyDown`/`keyUp`, `key: 'Enter'`, `code: 'Enter'`,
     `windowsVirtualKeyCode: 13`) to submit, then blur. The local demo path is acceptable when the
     room is offline.
   - 20–30 s: dispatch two wheel events over the canvas center (`x: 720`, `y: 450`, `deltaX: 0`,
     `deltaY: -120` at 20 s and `+120` at 25 s) through `Input.dispatchMouseEvent`.
7. Record at least: date, URL, Chrome version, flags/env labels, actual renderer/vendor from
   `WEBGL_debug_renderer_info`, `hardware: true|false` (false for SwiftShader/llvmpipe/software),
   requested adapter, mapped power preference, tier, CSS size, deviceScaleFactor, canvas
   `width`/`height`, `window.devicePixelRatio`, frame count, duration, average FPS,
   p50/p95/max frame time (nearest-rank percentiles), action sequence, and console errors.
8. Exit non-zero if WebGL2 is unavailable, no frames are produced, or `--require-hardware` is set and
   the renderer is software. Write JSON to `--out` and print a compact summary.
9. Remain a standalone script: it must not be imported by the app or appear in the production bundle.

The harness does not start or stop Vite. The documented flow is:

```sh
npx pnpm --filter @the-simsis/web build
npx pnpm --filter @the-simsis/web exec vite preview --host 127.0.0.1 --port 4173
npx pnpm bench:fps --url http://127.0.0.1:4173/ --tier all --dpr 1 --dpr 2 \
  --adapter integrated --out docs/reviews/TASK-005/bench-intel.json
```

For the discrete GPU:

```sh
__NV_PRIME_RENDER_OFFLOAD=1 __GLX_VENDOR_LIBRARY_NAME=nvidia \
  npx pnpm bench:fps --url http://127.0.0.1:4173/ --tier high --tier ultra --dpr 2 \
  --adapter discrete --out docs/reviews/TASK-005/bench-nvidia.json
```

The Implementer must verify the actual renderer string before recording a discrete result. If it does
not contain `NVIDIA`/`RTX 5070`, the run is an Intel run and must be labeled as such.

### 4.10 Measurement gate and fallback ladder

The following measurements are mandatory before the final commit:

1. **Baseline confirmation.** On the starting commit (or the current tree before the performance
   edits), run the harness for Intel Low/Medium/High/Ultra at DPR 2 with the 30 s scenario and record
   the actual renderer. The accepted baseline in §2.1 is context; the Implementer's own run is the
   before/after reference. If it differs by more than 20 %, explain the scenario, thermal state, or
   environment difference.
2. **Ablation matrix.** On the Intel iGPU, run short (10–15 s) ablations with temporary edits, then
   revert every ablation edit before the final diff:
   - composer off vs on at Medium DPR 1.25;
   - composer MSAA 4 vs 0 at High DPR 1.5;
   - SSAO on vs off at Medium DPR 1.25;
   - Bloom on vs off at Medium DPR 1.25;
   - DPR 1.0 vs 1.25 vs 1.5 at Medium;
   - shadows off vs 1024/2048 at Medium/High;
   - point-light shadows 2 vs 0 at Ultra;
   - shadow map 4096 vs 2048 at Ultra;
   - full characters vs capsule-only at Medium/High.

   Record the deltas and use them to justify the final table. The plan is fixed; the ablation is
   confirmation, not permission to redesign the renderer.

3. **Final pass/fail runs.** Use the production build, the 30 s walk/chat/zoom scenario, and two runs
   for each pass/fail row. Report both; the acceptance decision uses the lower average. If the two
   runs differ by more than 15 %, run a third and report all three.
4. **Medium fallback ladder.** Start with the §4.1 values. If Intel Medium at DPR 2 misses average
   ≥ 30 fps or p95 ≤ 33.3 ms:
   - set Medium `ssao: 'off'` and re-measure;
   - if still missing, set Medium `dprCap: 1.0` and re-measure;
   - if still missing, set Medium `bloom: 'off'` and re-measure (ACES tone mapping stays);
   - if still missing, set Medium `shadowMapSize: 512` and re-measure (last resort);
   - if still missing, stop and report `BLOCKED` with the actual numbers. Do not invent a pass.

   Update `GraphicsConfig.ts`, `GraphicsConfig.test.ts`, the docs table, and the evidence with the
   final values.

5. **High/Ultra on Intel.** The specified values are the visual floor. Do not remove SSAO, bloom,
   HDRI, or the directional shadow, and do not lower High/Ultra below DPR 1.5, to chase 30 fps on the
   Intel iGPU. Measure and report. If High/Ultra are below 30, the evidence must recommend
   Low/Medium on the integrated GPU. If they reach 30, report that result honestly.
6. **RTX regression check.** The RTX baseline is vsync-capped at 60. After the changes, High/Ultra
   must remain 60-class. If they fall below 58 fps, investigate the adapter (actual renderer), the
   context, and the effect/shadow changes; do not lower visuals to mask a regression.
7. **Aliasing check.** If Medium passes with at least 10 % headroom and the visual review finds
   composer aliasing objectionable, set Medium `composerMultisampling: 2` and re-run. Keep 2 only if
   Medium still passes; otherwise keep 0. High/Ultra stay 0.

### 4.11 Preserved invariants

- **Server authority and protocol.** No change to `apps/game-server/**`, `apps/api/**`,
  `packages/game-types/**`, or `packages/validation/**`. `PROTOCOL_VERSION` stays 1. No new message
  types, movement cadence, chat cooldown, room admission, 8 KiB cap, or position validation change.
- **Store contract.** Only `graphicsAdapter`/`setGraphicsAdapter` are added to `useGameStore`; the
  existing `graphics` field and every other field/action keep their shape. The persist key
  `the-simsis-preferences` and version 1 stay unchanged. `useRoomStore` is untouched.
- **World.** `WORLD_BOUNDS`, `COLLIDERS`, `FOUNTAIN`, `PLAYER_RADIUS`, `PLAYER_SPEED`, and
  `moveWithCollision` are unchanged. Assets and coordinates are unchanged.
- **No per-frame React state.** No new store writes, React state, or DOM writes inside `useFrame`.
  The adapter change and renderer probe are mount/UI events only; the throttled minimap sample is the
  only existing frame-adjacent store write.
- **i18n and accessibility.** Every new user-facing string goes through `@the-simsis/game-config`
  i18n keys in `es` and `en`. Controls keep `aria-pressed`, visible focus, 44 px targets, textual
  status, and reduced-motion behavior. No hardcoded prose.
- **No new dependency, asset, service, or secret.** `pnpm-lock.yaml` does not gain a package; no
  `public/assets/**` file changes; no paid tooling; no secret leaves the server boundary.

## 5. Non-functional requirements

- **Zero cost and no new dependencies.** The adapter setting, renderer probe, and benchmark use
  existing React/Three/R3F APIs, the Node 24 built-in `WebSocket`, `fetch`, `child_process`, and the
  local Chrome/Chromium binary. Do not add Playwright, Puppeteer, `ws`, Lighthouse, or a paid
  profiling service.
- **Performance contract.**
  - Intel Raptor Lake-S UHD, 1440 × 900 CSS, `deviceScaleFactor: 2`, default Medium: average ≥ 30 fps,
    p95 ≤ 33.3 ms, max ≤ 66.7 ms over the 30 s walk/chat/zoom scenario.
  - Intel Low at DPR 2: average ≥ 30 fps (goal 60), p95 ≤ 33.3 ms, max ≤ 66.7 ms.
  - RTX 5070 Laptop GPU, High/Ultra at DPR 2: 60-class (average ≥ 58 fps, p50 ≤ 17 ms, p95 ≤ 20 ms,
    max ≤ 33.3 ms), with the actual NVIDIA renderer string recorded.
  - High/Ultra on Intel: measured and reported. A ≥ 30 fps result is a goal, not a reason to remove
    approved visual features. If missed, recommend Low/Medium on the integrated GPU.
  - DPR 1 rows for every tier are diagnostic; report them but do not use them to waive the DPR 2
    targets.
- **Reliability and resource safety.** Adapter switches recreate the Canvas and dispose the old
  renderer/context. Repeated switches (at least 10) must keep one canvas, avoid context-exhaustion
  warnings, and keep the room WebSocket open. Renderer detection must handle missing extension,
  masked strings, and lost contexts without throwing.
- **Determinism.** Fixed DPR caps and fixed tier values; no adaptive resolution or frame governor.
  Use the same warmup, action sequence, viewport, and Chrome flags for before/after. Two runs per
  pass/fail row; report both and use the lower average.
- **Cross-platform.** Paths must work on Linux hosts with spaces in the repository path; no hardcoded
  home directory in the benchmark; LF line endings; Prettier 100 columns.
- **Accuracy.** The spec, docs, and evidence must distinguish measured, reported, inferred, and
  unsupported results. The only supported hardware claims are the actual Intel RPL-S iGPU and the
  actual RTX 5070 Laptop GPU when the renderer string matches. Do not claim Intel UHD 620, Iris Xe,
  GTX 1650, RTX 3060, or any other unmeasured device.
- **Accessibility.** The adapter group uses the existing `aria-pressed` segmented-button pattern,
  visible focus, 44 px targets, a labeled group, and a textual detected-renderer line. The Settings
  panel remains usable at 1440 × 900, 1280 px, 820 px, 600 px, and 390 × 844; long renderer strings
  wrap without horizontal scroll. Reduced motion remains unaffected because the effects are static.
- **i18n.** Add keys to both `es` and `en`; `MessageKey` must remain complete. Spanish is the default.
  The renderer string itself is hardware data, not translated; the label and fallback are translated.
- **Security.** The renderer string is read locally and displayed; it is never sent to the server,
  persisted, or used for authorization. The adapter preference is a client-side rendering hint. No
  new trust boundary, RLS, secret, or user-generated input is introduced.
- **Maintainability.** Keep the tier table in one frozen module; keep the adapter mapping and renderer
  parser in small pure functions with tests; keep the probe out of the frame loop; link docs to code
  instead of duplicating volatile values.
- **Reviewability.** Every performance claim in the evidence names the hardware, actual renderer,
  adapter request, tier, viewport/DPR, Chrome version/flags, scenario, and p50/p95/max. A reviewer can
  rerun the script and compare.

## 6. Out of scope

- Animation triggers, emotes, new clips, and character-content work.
- New character/building/prop assets, decimated character LOD GLBs, KTX2/Basis texture compression,
  texture atlases, or geometry merging/batching refactors. The baseline shows the cliff is not static
  draw calls; a future task can batch if CPU-bound evidence appears.
- Adaptive DPR, dynamic resolution, or a frame-time governor. Fixed caps keep tiers deterministic.
- WebGPU, a new renderer, a new post-processing library, or a new effect (SMAA/FXAA/TAA/SSR).
- A mobile-specific preset below Low.
- Shipping the 2K HDRI or any new asset.
- Server, Durable Object, API, protocol v1, validation, database, RLS, auth, economy, or room changes.
- Deployment, CDN, R2, paid services, paid tooling, or card-required trials.
- Changes to `docs/LIFE_SIMULATOR_AI_ARCHITECTURE.md`, `docs/art-direction.md`,
  `docs/reference/plaza-style.webp`, or the approved TASK-003 historical records.
- Editing `docs/tasks/TASK-005.md`; the Orchestrator owns it.

## 7. Affected modules and files

### New files

| Path                                              | Purpose                                                                     |
| ------------------------------------------------- | --------------------------------------------------------------------------- |
| `apps/web/src/game/settings/rendererInfo.ts`      | Renderer-info parser, external store, and `useRendererLabel` hook.          |
| `apps/web/src/game/settings/rendererInfo.test.ts` | Parser fallback and external-store tests.                                   |
| `scripts/benchmark-fps.mjs`                       | Zero-dependency Chromium/CDP FPS and frame-time harness.                    |
| `docs/reviews/TASK-005/evidence.md`               | Implementer evidence: baseline, final matrix, ablations, limitations.       |
| `docs/reviews/TASK-005/bench-intel.json`          | Raw Intel benchmark output (or a dated JSON name).                          |
| `docs/reviews/TASK-005/bench-nvidia.json`         | Raw NVIDIA benchmark output (or a dated JSON name).                         |
| `docs/reviews/TASK-005/tier-low-1440.png`         | 1440 × 900 Low screenshot after the retune.                                 |
| `docs/reviews/TASK-005/tier-medium-1440.png`      | 1440 × 900 Medium screenshot after the retune.                              |
| `docs/reviews/TASK-005/tier-high-1440.png`        | 1440 × 900 High screenshot after the retune.                                |
| `docs/reviews/TASK-005/tier-ultra-1440.png`       | 1440 × 900 Ultra screenshot after the retune.                               |
| `docs/reviews/TASK-005/settings-adapter-1440.png` | Settings adapter block and detected renderer at 1440 × 900.                 |
| `docs/reviews/TASK-005/settings-adapter-390.png`  | Settings adapter block at 390 × 844.                                        |
| `docs/tasks/TASK-005.md`                          | Orchestrator-owned task record; the Implementer must not create or edit it. |

The evidence JSON/screenshot names may be date-stamped; the Implementer must link the actual files
from `evidence.md`. The task record is listed for completeness and is created by the Orchestrator,
not the Implementer.

### Modified files

| Path                                                | Change                                                                                                                  |
| --------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| `apps/web/src/game/GameCanvas.tsx`                  | Map adapter to `powerPreference`, add the Canvas remount key, mount `RendererInfoProbe`.                                |
| `apps/web/src/game/settings/GraphicsConfig.ts`      | New tier values, `composerMultisampling`, adapter union/list/guard/mapping.                                             |
| `apps/web/src/game/settings/GraphicsEffects.tsx`    | Use `config.composerMultisampling`; reduce High/Ultra SSAO sample counts to 8/16 while keeping their radii/intensities. |
| `apps/web/src/game/settings/GraphicsConfig.test.ts` | Update the expected tier table; add adapter mapping/guard tests.                                                        |
| `apps/web/src/state/useGameStore.ts`                | Add `graphicsAdapter`/`setGraphicsAdapter`, persist, and validate on merge.                                             |
| `apps/web/src/ui/panels/SettingsPanel.tsx`          | Add the adapter group, detected renderer, and honest note.                                                              |
| `apps/web/src/styles/panels.css`                    | Add `.settings-hint--renderer { overflow-wrap: anywhere; }` (or equivalent wrapping) for the long renderer string.      |
| `packages/game-config/src/i18n.ts`                  | Add adapter labels, description, detected/unknown, and restart note in `es` and `en`.                                   |
| `package.json`                                      | Add `"bench:fps": "node scripts/benchmark-fps.mjs"`. No dependency change.                                              |
| `README.md`                                         | Mention the adapter preference and the measured performance status in the graphics bullet.                              |
| `docs/technical/rendering-performance.md`           | Primary renderer/tier/adapter/benchmark/measurement reference.                                                          |
| `docs/technical/development.md`                     | Document `bench:fps`, Chromium discovery, PRIME offload, and the preview workflow.                                      |
| `docs/technical/testing.md`                         | Add benchmark/adapter tests, test counts, manual performance checks, and evidence rules.                                |
| `docs/game/README.md`                               | Update the Graphics row and measured status.                                                                            |
| `docs/game/hud.md`                                  | Document the adapter block, detected renderer, note, and accessibility.                                                 |
| `docs/game/systems.md`                              | Update the tier table, LOD distances, adapter behavior, and local-only persistence.                                     |
| `docs/game/controls.md`                             | Add the adapter choice to the Settings controls.                                                                        |
| `docs/game/art-bible.md`                            | Update the tiered effect/shadow/DPR statements and TASK-005 status; do not change the canonical art direction.          |
| `docs/game/roadmap.md`                              | Add TASK-005 and replace the "unmeasured target-GPU" next step with the measured result when approved.                  |
| `docs/specs/TASK-005-performance-optimization.md`   | This spec; status updates are owned by the Orchestrator.                                                                |

### Explicitly untouched

| Path / area                                                                            | Reason                                                                |
| -------------------------------------------------------------------------------------- | --------------------------------------------------------------------- |
| `apps/game-server/src/**`, `apps/api/src/**`                                           | No server or API change.                                              |
| `packages/game-types/src/**`, `packages/validation/src/**`                             | Protocol v1 and validation schemas unchanged.                         |
| `packages/game-config/src/world.ts`, `gameplay.ts`, `palette.ts`                       | Colliders, bounds, movement, and palette unchanged.                   |
| `apps/web/src/net/**`, `apps/web/src/state/useRoomStore.ts`                            | Room client/store unchanged; the adapter remount must not touch them. |
| `apps/web/src/game/scene/**` except the files listed above                             | Scene geometry, characters, colliders, and materials unchanged.       |
| `apps/web/src/ui/**` except `panels/SettingsPanel.tsx`                                 | HUD behavior and copy unchanged.                                      |
| `apps/web/src/styles/**` except `panels.css`                                           | No layout or theme change.                                            |
| `apps/web/public/assets/**`                                                            | No new or changed assets; asset budget stays 14 files / 10.35 MiB.    |
| `supabase/**`, `compose.yaml`, `Containerfile`                                         | No database, RLS, container, or deployment change.                    |
| `pnpm-lock.yaml`                                                                       | No dependency change.                                                 |
| `THIRD_PARTY_NOTICES.md`                                                               | No new asset or dependency.                                           |
| `docs/LIFE_SIMULATOR_AI_ARCHITECTURE.md`, `docs/art-direction.md`, `docs/reference/**` | Canonical; link only, never rewrite.                                  |
| `docs/tasks/TASK-003.md`, `docs/specs/TASK-003-*.md`, `docs/reviews/TASK-003/**`       | Historical; do not rewrite.                                           |
| `docs/templates/**`, `AGENTS.md`, `.opencode/agents/**`                                | No workflow, template, or role change.                                |

## 8. Data and API contracts

### 8.1 Graphics adapter preference

```ts
export type GraphicsAdapterPreference = 'auto' | 'discrete' | 'integrated';

export const GRAPHICS_ADAPTER_PREFERENCES: readonly GraphicsAdapterPreference[] = [
  'auto',
  'discrete',
  'integrated',
];

export function isGraphicsAdapterPreference(value: unknown): value is GraphicsAdapterPreference;

export function getAdapterPowerPreference(
  preference: GraphicsAdapterPreference,
): 'high-performance' | 'low-power';
```

Mapping: `auto` and `discrete` → `high-performance`; `integrated` → `low-power`. `auto` and
`discrete` are currently equivalent at the WebGL attribute level; the labels differ so the user's
intent is explicit, and a future browser capability can refine the mapping. `powerPreference` is a
hint; the detected renderer is the only evidence of what the browser chose.

### 8.2 Graphics config additions and final values

`GraphicsConfig` adds `composerMultisampling: number`. The final starting values are the table in
§4.1. The `ssao` union stays `'off' | 'low' | 'medium' | 'high'`; the High/Ultra sample counts inside
`GraphicsEffects.tsx` drop to 8/16 while their radii and intensities stay unchanged. The
frozen-config and LOD-tuple tests continue to assert immutability.

If the Medium fallback ladder changes SSAO, DPR, bloom, or shadow map, the config, test table, docs,
and evidence must all change in the same implementation. No other tier may drift.

### 8.3 Game store

```ts
// Added to useGameStore
graphicsAdapter: GraphicsAdapterPreference; // default: 'auto'
setGraphicsAdapter: (preference: GraphicsAdapterPreference) => void;
```

- Persist key: `the-simsis-preferences`; version stays `1`.
- `partialize` adds `graphicsAdapter`.
- `merge` uses `isGraphicsAdapterPreference(saved?.graphicsAdapter)` and otherwise keeps the current
  default. No new migration is needed; a missing field is valid old state.
- `setGraphicsAdapter` does not change `graphics`, the room, or the protocol.

### 8.4 Renderer info contract

`apps/web/src/game/settings/rendererInfo.ts`:

```ts
export function parseRendererLabel(
  gl: Pick<WebGLRenderingContext, 'getExtension' | 'getParameter'> | null,
): string | null;

export function publishRendererLabel(label: string | null): void;
export function subscribeRendererLabel(listener: () => void): () => void;
export function getRendererLabelSnapshot(): string | null;
export function useRendererLabel(): string | null;
```

Behavior:

- Prefer `UNMASKED_RENDERER_WEBGL`, then `UNMASKED_VENDOR_WEBGL`; trim whitespace; return `null` if
  the extension, context, or strings are unavailable.
- The store is module-level, holds one primitive, and notifies only on change.
- The probe runs once per Canvas mount; the label is not persisted or transmitted.
- The hook uses `useSyncExternalStore` with the same snapshot for server and client; this is a
  client-only app, but the pattern must not read a browser global during render.

### 8.5 Canvas and remount contract

`GameCanvas` passes:

```tsx
gl={{ antialias: true, powerPreference: getAdapterPowerPreference(graphicsAdapter) }}
key={`scene-${graphicsAdapter}`}
```

The key change unmounts the Canvas subtree and creates a new WebGL2 context with the new
`powerPreference`. `RoomConnection`, `Hud`, and the room client remain mounted. The persist store,
local/remote runtime positions, and scene asset cache are outside the Canvas or module-level and
survive the remount.

### 8.6 Benchmark JSON contract

`scripts/benchmark-fps.mjs` writes one JSON object per run (or an array per invocation) with at least:

```json
{
  "date": "2026-12-05T00:00:00.000Z",
  "url": "http://127.0.0.1:4173/",
  "chromeVersion": "158.0.0.0",
  "flags": ["--headless=new", "--use-angle=gl"],
  "env": ["__NV_PRIME_RENDER_OFFLOAD=1", "__GLX_VENDOR_LIBRARY_NAME=nvidia"],
  "renderer": "ANGLE (Intel, Mesa Intel(R) Graphics (RPL-S), OpenGL ES 3.2)",
  "vendor": "Google Inc. (Intel)",
  "hardware": true,
  "adapter": "integrated",
  "requestedPowerPreference": "low-power",
  "tier": "medium",
  "css": [1440, 900],
  "deviceScaleFactor": 2,
  "canvas": [1800, 1125],
  "devicePixelRatio": 1.25,
  "scenario": ["walk", "chat", "zoom"],
  "frames": 1400,
  "durationMs": 30000,
  "avgFps": 42.1,
  "p50Ms": 23.1,
  "p95Ms": 31.2,
  "maxMs": 52.0,
  "consoleErrors": []
}
```

The exact field names may differ, but the evidence must expose the same facts. `hardware: false` is
required for SwiftShader/llvmpipe/software so no one can mistake it for a target-GPU result.

### 8.7 No network, protocol, or database change

- `PROTOCOL_VERSION` stays `1`; `ClientMessage` and `ServerMessage` are unchanged.
- No new WebSocket message, HTTP endpoint, room field, database column, migration, or RLS policy.
- `apps/game-server`, `apps/api`, `packages/game-types`, `packages/validation`, and `supabase/**` are
  untouched.
- The adapter preference and detected renderer never enter a room payload or HTTP request.

### 8.8 i18n keys

Add to both `es` and `en`:

| Key                                     | Spanish                                                                                                     | English                                                                                          |
| --------------------------------------- | ----------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| `settings.graphics.adapter`             | `Adaptador gráfico`                                                                                         | `Graphics adapter`                                                                               |
| `settings.graphics.adapter.auto`        | `Automático`                                                                                                | `Auto`                                                                                           |
| `settings.graphics.adapter.discrete`    | `GPU dedicada`                                                                                              | `Dedicated GPU`                                                                                  |
| `settings.graphics.adapter.integrated`  | `GPU integrada`                                                                                             | `Integrated GPU`                                                                                 |
| `settings.graphics.adapter.description` | `Solicita la GPU de alto rendimiento. El navegador o el sistema operativo pueden ignorar esta preferencia.` | `Requests the high-performance GPU. The browser or operating system may ignore this preference.` |
| `settings.graphics.adapter.detected`    | `Detectado: {renderer}`                                                                                     | `Detected: {renderer}`                                                                           |
| `settings.graphics.adapter.unknown`     | `Renderizador no disponible`                                                                                | `Renderer unavailable`                                                                           |
| `settings.graphics.adapter.note`        | `Cambiar el adaptador reinicia la vista 3D, no la sala ni el chat.`                                         | `Changing the adapter restarts the 3D view, not the room or chat.`                               |

The renderer string is hardware data and is inserted as a translation parameter, not translated. The
existing `settings.graphics.*` keys stay unchanged.

### 8.9 CSS contract

Reuse `.settings-section`, `.segmented`, `.segmented--wrap`, `.segmented__button`, and
`.settings-hint`. Add `.settings-hint--renderer { overflow-wrap: anywhere; }` so a long
`ANGLE (…)` string wraps at 390 × 844 and 1280 px without horizontal scroll. Do not add a new theme
token or a new control style.

## 9. Security considerations

- **No new trust boundary.** The adapter preference, tier, and renderer label are client-side
  rendering hints/data. The server ignores them; positions, chat, names, appearances, rooms, and
  admission remain server-validated as today. No RLS or database change.
- **No secrets.** No `.env`, `.dev.vars`, token, service-role key, or provider credential is added.
  `SUPABASE_SERVICE_ROLE_KEY` remains server-only and untouched.
- **Renderer string privacy.** `WEBGL_debug_renderer_info` can reveal hardware; TASK-005 displays it
  only in the local Settings panel. Do not log it to a server, persist it, include it in telemetry
  (none exists), or use it for authorization. The benchmark JSON is local review evidence, not
  production telemetry.
- **Input validation.** The persisted `graphics` and `graphicsAdapter` values are re-validated on
  hydration with the existing type guards. The benchmark validates its CLI values before writing
  localStorage. No user-supplied string is interpolated into a URL, query, or server message.
- **Context remount.** Recreating the Canvas must dispose the old renderer; do not leak WebGL contexts
  or leave multiple canvases alive. The repeated-switch test is a security/resource check as well as a
  performance check.
- **Benchmark sandbox.** The local harness may use `--no-sandbox` only for a local, fresh profile
  running the local preview; never deploy that flag or run untrusted remote URLs. The script inherits
  environment variables for PRIME; it must not print secrets.
- **No new dependency.** The benchmark uses Node built-ins; there is no supply-chain addition.

## 10. Free-tier and deployment impact

| Area                                 | TASK-005 use                                                         | Free-tier / deployment impact                | Guardrail                                                                    |
| ------------------------------------ | -------------------------------------------------------------------- | -------------------------------------------- | ---------------------------------------------------------------------------- |
| Cloudflare Pages (static web)        | Small JS/CSS delta for the adapter UI/probe; no new assets           | Negligible; within the existing free tier    | No new asset files; keep the production bundle free of benchmark code.       |
| Cloudflare Workers / Durable Objects | None                                                                 | None                                         | Do not touch `apps/api`, `apps/game-server`, or `wrangler.jsonc`.            |
| Supabase                             | None                                                                 | None                                         | Do not touch migrations, RLS, auth, or keys.                                 |
| GitHub repository                    | New spec, task record, evidence JSON/tables, screenshots, one script | Adds roughly 5–10 MB; no LFS needed          | Keep screenshots compressed; do not commit raw benchmark profiles.           |
| Local development / benchmark        | Local Chromium via CDP; PRIME offload for NVIDIA                     | No paid service; no card; no cloud profiling | Use the host's existing Chrome/Chromium; no Playwright/Puppeteer dependency. |
| CDN / R2 / external hosting          | Not used                                                             | None                                         | Do not add a CDN, R2 bucket, or deployment workflow.                         |

The lower DPR caps and effect reductions reduce client GPU/battery load; they do not change network
traffic, server capacity, or the 8 KiB/10 Hz/750 ms protocol limits. The benchmark is local evidence,
not a deployed endpoint.

## 11. Acceptance criteria (testable)

### Benchmark and measurement

- [ ] **AC-01 — Benchmark harness.** `scripts/benchmark-fps.mjs` runs with Node 24 and no new package,
      launches local Chromium through CDP, measures 1440 × 900 at DPR 1 and DPR 2, runs the 30 s
      walk/chat/zoom scenario after warmup, and records actual renderer, adapter, tier, canvas backing,
      average FPS, p50/p95/max, and console errors. It exits non-zero on missing WebGL2/no frames and
      supports `--require-hardware`.
- [ ] **AC-02 — Baseline confirmation.** The Implementer records its own pre-change baseline on the
      starting tree for Intel Medium/High/Ultra at DPR 2 (and RTX High/Ultra when reachable) with the
      actual renderer strings. The accepted baseline is quoted as context; any >20 % difference is
      explained. No baseline row is copied from an unsupported GPU.
- [ ] **AC-03 — Ablation matrix.** The evidence contains before/after frame-time deltas for composer
      MSAA, composer on/off, SSAO, DPR, shadows, Ultra point-light shadows, Ultra shadow-map size, and
      full-vs-capsule characters. Every temporary ablation edit is reverted; `git diff` contains only
      the final changes.
- [ ] **AC-04 — Intel Medium target.** At 1440 × 900 CSS, `deviceScaleFactor: 2`, adapter
      `integrated` (or `auto` only if the actual renderer is the Intel RPL-S iGPU), the final default
      Medium tier measures average ≥ 30 fps, p95 ≤ 33.3 ms, and max ≤ 66.7 ms in the 30 s scenario.
      The evidence records the actual renderer string and both runs (lower average used).
- [ ] **AC-05 — Intel Low target.** The same viewport/adapter on Low measures average ≥ 30 fps,
      p95 ≤ 33.3 ms, max ≤ 66.7 ms; the expected result is 60 fps. No software renderer is accepted as
      evidence.
- [ ] **AC-06 — Intel High/Ultra honesty.** High and Ultra are measured at the same viewport/adapter.
      If a tier averages ≥ 30 fps, the evidence reports it. If it is below 30, the evidence states the
      actual number and recommends Low/Medium on the integrated GPU. The criterion fails only if the
      measurement is missing or a claim is dishonest.
- [ ] **AC-07 — RTX High target.** With adapter `discrete` and the PRIME environment, the actual
      renderer contains `NVIDIA`/`RTX 5070`, and High at DPR 2 measures 60-class (average ≥ 58 fps,
      p50 ≤ 17 ms, p95 ≤ 20 ms, max ≤ 33.3 ms). If the browser cannot expose the NVIDIA renderer, the
      criterion is `BLOCKED`, not passed or waived.
- [ ] **AC-08 — RTX Ultra target.** Same evidence and thresholds for Ultra. If the actual renderer is
      Intel, the run is labeled Intel and does not satisfy this criterion.
- [ ] **AC-09 — Frame spikes.** For every passing target row, the 30 s walk/chat/zoom scenario has
      max ≤ 2× the tier budget (66.7 ms for the 30 fps floor, 33.3 ms for the 60-class RTX target).
      Spikes caused by asset loading must be outside the sampled window; a repeat run confirms.
- [ ] **AC-10 — Fixed caps.** The final DPR caps are 1.0/1.25/1.5/1.5, with only the documented
      Medium fallback allowed. No adaptive resolution, frame-time governor, or hidden per-frame DPR
      change exists.

### Adapter preference and detection

- [ ] **AC-11 — Preference mapping.** `auto` and `discrete` map to `high-performance`; `integrated`
      maps to `low-power`; the guard accepts exactly the three values. Unit tests cover the mapping
      and rejection of invalid values.
- [ ] **AC-12 — Preference persistence.** `graphicsAdapter` survives a reload; a missing or invalid
      persisted value falls back to `auto`; the persist key stays `the-simsis-preferences` and the
      version stays `1`. Unit/browser evidence records this.
- [ ] **AC-13 — Renderer detection.** Settings displays the actual
      `WEBGL_debug_renderer_info` renderer string, or the localized unavailable fallback when the
      extension/context is missing. Tests cover a normal renderer, a vendor-only fallback, an empty
      string, and a null/missing extension without throwing.
- [ ] **AC-14 — Adapter UI and copy.** The Settings panel has a labeled three-option group with
      `aria-pressed`, visible focus, 44 px targets, both `es` and `en`, the detected-renderer line, and
      a note that the browser/OS may ignore the request and that the 3D view restarts. No hardcoded
      prose; `MessageKey` typechecks.
- [ ] **AC-15 — Context remount and room continuity.** Selecting each adapter recreates the Canvas
      with the new `powerPreference` without a page reload. `navigationCount` stays 1; the room
      WebSocket stays open and the status remains online/reconnecting as before; tier, appearance,
      locale, chat, and runtime positions are preserved. Ten switches keep one canvas and produce no
      context-exhaustion/context-loss errors.
- [ ] **AC-16 — Default-tier honesty.** The first-load default remains
      `hardwareConcurrency <= 4 ? low : medium`; the adapter setting does not silently change the tier.
      The docs state the recommended tiers for the measured Intel and RTX hardware, and the UI shows
      the detected renderer instead of promising a physical GPU. No renderer-string-based auto-switch
      is added.
- [ ] **AC-17 — Adapter limitation.** Code comments, UI copy, and `docs/technical/rendering-performance.md`
      state that WebGL2 cannot enumerate or force a physical GPU, that `powerPreference` is a hint,
      and that the detected string is informational. No deterministic-selection claim appears in
      tests, docs, or evidence.

### Invariants and quality

- [ ] **AC-18 — Protocol and server invariants.** `PROTOCOL_VERSION` is 1; no new message types;
      `apps/game-server/**`, `apps/api/**`, `packages/game-types/**`, `packages/validation/**`, and
      `supabase/**` are unchanged. The 8 KiB cap, 750 ms chat cooldown, 10 Hz cadence, admission, and
      position validation are untouched.
- [ ] **AC-19 — Store and world contract.** Only `graphicsAdapter`/`setGraphicsAdapter` are added to
      `useGameStore`; existing fields/actions and the persist shape are unchanged. World bounds,
      colliders, fountain, player radius/speed, and movement are unchanged; world tests pass.
- [ ] **AC-20 — i18n purity.** All new copy resolves in both locales; no hardcoded user-facing prose
      in JSX/TSX; the renderer string is the only non-translated value.
- [ ] **AC-21 — No per-frame React state.** The probe publishes once per Canvas mount; the adapter
      change is a UI event; no new `useFrame` store write, React state, or DOM write is added. The
      minimap sample remains the only frame-adjacent store write.
- [ ] **AC-22 — Accessibility.** The adapter controls meet the existing WCAG 2.2 AA patterns: visible
      focus, 44 px targets, textual state, readable at 1280/820/600/390, no horizontal scroll from the
      renderer string. Reduced-motion behavior is unchanged.
- [ ] **AC-23 — Visual integrity.** 1440 × 900 screenshots exist for Low/Medium/High/Ultra after the
      retune; High/Ultra remain visually distinct; Medium retains HDRI and directional shadows, and
      retains bloom unless the §4.10 fallback explicitly disables it; characters remain readable; no
      missing assets or console errors. Any Medium fallback is documented as the measured trade-off.
- [ ] **AC-24 — Quality gates.** `npx pnpm format:check`, `npx pnpm docs:check`, `npx pnpm lint`,
      `npx pnpm typecheck`, `npx pnpm test`, `npx pnpm build`, and `npx pnpm check` all exit 0.
- [ ] **AC-25 — Assets and containers.** `node scripts/verify-assets.mjs` still reports 14 files and
      10.35 MiB with no asset diff; `podman compose --profile test run --rm check` and
      `podman compose --profile test run --rm smoke` pass; no new service, secret, or deployment
      workflow.
- [ ] **AC-26 — Production bundle.** The built app contains no benchmark code and no dev-only
      `debugFps`/`FpsOverlay` module; `?debugFps=1` still does nothing in production. The benchmark
      script is not imported by the app. No new package appears in `pnpm-lock.yaml`.
- [ ] **AC-27 — Documentation.** Every path in §14 is updated or explicitly verified, `docs:check`
      passes, and the Implementer did not edit `docs/tasks/TASK-005.md`.
- [ ] **AC-28 — Evidence honesty.** Every performance claim names the actual hardware/renderer,
      adapter request, tier, viewport/DPR, Chrome version/flags, scenario, and p50/p95/max. No claim
      is made for Intel UHD 620, Iris Xe, GTX 1650, RTX 3060, or any other unmeasured device; a
      screenshot is never presented as an FPS result.

## 12. Test scenarios

### TS-01 — Baseline confirmation

1. Start from the implementation branch before the performance edits. Build the web app:
   `npx pnpm --filter @the-simsis/web build`.
2. Serve the production build with
   `npx pnpm --filter @the-simsis/web exec vite preview --host 127.0.0.1 --port 4173`.
3. Run `npx pnpm bench:fps --url http://127.0.0.1:4173/ --tier medium --tier high --tier ultra --dpr 2 --adapter integrated --out ...`.
4. Expected: the actual renderer is the Intel RPL-S iGPU, the canvas backing is 2160 × 1350 /
   2520 × 1575 for the old caps, and the numbers are near the accepted baseline. If the RTX is
   requested, use the PRIME environment and confirm the renderer string before recording.

### TS-02 — Final Intel matrix

1. Apply the final tier/adapter changes and rebuild. Serve the production build.
2. Run the harness for all four tiers at DPR 1 and DPR 2 with `--adapter integrated`, 30 s walk/chat/zoom.
3. Expected: Low ≥ 30 (expected 60), Medium ≥ 30 with p95 ≤ 33.3 ms and max ≤ 66.7 ms; High/Ultra
   are measured and reported. Every row includes the actual renderer and canvas backing.
4. If Medium fails, follow the §4.10 ladder and rerun. Record the final config and both runs.

### TS-03 — Final NVIDIA matrix

1. Build and serve the production app.
2. Run with
   `__NV_PRIME_RENDER_OFFLOAD=1 __GLX_VENDOR_LIBRARY_NAME=nvidia npx pnpm bench:fps --tier high --tier ultra --dpr 2 --adapter discrete --out ...`.
3. Expected: the actual renderer contains NVIDIA/RTX 5070; High/Ultra are 60-class. If the renderer is
   Intel, stop and label the run as Intel; do not claim the discrete target.

### TS-04 — Ablations

1. On the Intel iGPU, temporarily toggle each ablation in §4.10 and run 10–15 s samples with the same
   viewport and actions.
2. Expected: a table of deltas showing which passes dominate. Revert every edit, rebuild, and confirm
   `git diff` has no ablation leftovers. The final values are justified by the deltas and the ladder.

### TS-05 — Adapter UI and persistence

1. Open Settings at 1440 × 900. Select Auto, Dedicated, and Integrated in turn.
2. Expected: each button shows `aria-pressed`; the detected renderer line is visible; the note explains
   the hint and the 3D restart; both locales render complete labels.
3. Reload. Expected: the selected adapter persists; the detected renderer reflects the new context; an
   invalid stored value falls back to Auto; the persist key/version are unchanged.

### TS-06 — Adapter remount and room continuity

1. Join the room in a browser with the local stack. Open the Network panel and record the WebSocket
   count and `navigationCount`.
2. Switch adapter preferences 10 times.
3. Expected: no page reload; `navigationCount` stays 1; the room WebSocket count stays 1 and the status
   stays connected; tier, appearance, locale, chat, and local/remote positions survive; one canvas
   remains; no context-loss/exhaustion errors.

### TS-07 — Renderer detection fallback

1. Unit-test `parseRendererLabel` with a normal extension, a vendor-only response, an empty string, a
   null extension, and a null context.
2. In the browser, verify the Settings line updates after an adapter remount; if the extension is
   masked/unavailable, verify the localized unavailable text appears and no exception is logged.
3. Expected: no crash, no invented GPU name, and no network request carrying the renderer string.

### TS-08 — Default-tier and recommendation honesty

1. Clear site data. Load with the Intel iGPU at 1440 × 900 DPR 2. Expected: Medium is selected and is
   the measured ≥ 30 tier; Low is available.
2. Repeat with the RTX via PRIME. Expected: the detected renderer is NVIDIA; Medium remains the default
   (60 fps), and High/Ultra are available and recommended in the docs.
3. Repeat with a software renderer if available. Expected: the app is explicitly not a hardware result;
   the docs do not claim a pass. No automatic tier switch occurs from the renderer string.

### TS-09 — Visual and accessibility pass

1. Capture 1440 × 900 screenshots for Low/Medium/High/Ultra and the Settings adapter block; capture
   390 × 844 for the Settings panel.
2. Expected: warm late-afternoon mood, readable characters/faces, soft directional shadows, no missing
   assets, distinct High/Ultra effects, no horizontal overflow, and the detected string wraps.
3. Check focus-visible, 44 px targets, `aria-pressed`, both locales, reduced motion, and focus
   restoration after closing the panel.

### TS-10 — Invariants and quality gates

1. Run `git diff --stat` and inspect the touched files against §7. Confirm no server, protocol,
   validation, world, net, room-store, Supabase, container, asset, or lockfile change.
2. Run `npx pnpm check`, `node scripts/verify-assets.mjs`,
   `podman compose --profile test run --rm check`, and
   `podman compose --profile test run --rm smoke`.
3. Search the production bundle for `debugFps`, `FpsOverlay`, and benchmark identifiers; expected 0.
   Confirm no per-frame store write was added.

### TS-11 — Tier switching

1. Change graphics tiers through Settings without reloading.
2. Expected: DPR/shadows/fog/effects/LOD update within 2 s; the room stays connected; the selected
   tier persists; no console errors; the adapter selection is unchanged.

## 13. Open questions and assumptions

### Open questions

None blocking. The user has fixed the baseline, the adapter behavior, the priority (Intel Medium
≥ 30; High/Ultra 30 if achievable without gutting the look; 60 on RTX), and the no-new-dependency
boundary. The measurement-gated Medium fallback and the RTX PRIME check are defined in §4.10.

### Assumptions

- The available Intel GPU is the `ANGLE (Intel, Mesa Intel(R) Graphics (RPL-S), OpenGL ES 3.2)`
  renderer in the baseline; the RTX is reachable through PRIME offload as reported by the user. If
  either assumption changes, record the actual renderer and do not relabel the result.
- The 1440 × 900 CSS viewport plus `deviceScaleFactor: 2` is the high-DPI target. DPR 1 is diagnostic.
- The default tier remains Medium on machines with more than four hardware threads. The user can
  choose Low/High/Ultra; the adapter setting does not auto-change the tier.
- The production preview with no game server uses the local chat demo; the chat action still exercises
  the DOM/React path. Room continuity is tested separately with the local stack or a configured build.
- The 2K HDRI remains unshipped; no asset changes are required for TASK-005.
- The accepted baseline was sampled with a short idle rAF window; the new harness uses a 30 s
  walk/chat/zoom scenario. The evidence must label both scenarios and not compare them as identical.
- Chrome/Chromium is available on the host. The harness may not be runnable in the container image
  because it needs a browser binary and GPU access; it is local evidence, not a CI gate.

### Risks and mitigations

| Risk                                                    | Mitigation                                                                                                                                         |
| ------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| Browser ignores `powerPreference`; Intel remains active | Display the actual renderer; keep the note; never claim the request chose a GPU. Benchmark with PRIME for NVIDIA.                                  |
| RTX cannot be exposed in headless Chrome                | Use `__NV_PRIME_RENDER_OFFLOAD=1`/`__GLX_VENDOR_LIBRARY_NAME=nvidia`; try headful if needed; if still unavailable, mark AC-07/08 `BLOCKED`.        |
| Adapter remount leaks WebGL contexts                    | Repeated-switch test; rely on R3F disposal; add a narrowly scoped context-loss cleanup only if the test shows a leak.                              |
| Medium still misses 30 at DPR 1.25                      | Follow the §4.10 ladder: SSAO off, then DPR 1.0, then bloom off, then shadow 512; document the final values.                                       |
| High/Ultra miss 30 on Intel                             | Report the actual values and recommend Low/Medium; do not remove SSAO/bloom/HDRI/directional shadows or lower DPR below 1.5.                       |
| RTX regresses below 58                                  | Verify the actual renderer is NVIDIA; inspect the diff and effect/shadow changes; do not mask a regression by lowering visuals.                    |
| Composer aliasing at MSAA 0                             | Visual review; if Medium has ≥10 % headroom and aliasing is objectionable, try Medium `composerMultisampling: 2` and keep only if it still passes. |
| Benchmark noise/thermal variation                       | 3 s warmup, 30 s run, two runs per pass/fail row, report both, use the lower average; rest the laptop between adapters if needed.                  |
| Renderer string is masked, spoofed, or absent           | Show the localized unavailable fallback; never use it for security or authorization; the adapter remains a hint.                                   |
| Adapter/context change flashes the scene                | The Settings panel obscures most of it; the sky-colored app background remains; document the restart note.                                         |

## 14. Documentation impact

- **Documentation required:** yes.
- **Reason:** The task changes the executable tier table, adds a user-facing adapter preference and
  detected-renderer display, establishes a repeatable benchmark and measured performance matrix, and
  changes the visual trade-offs for Medium/High/Ultra. The current Engineering Manual and Game Codex
  would otherwise contradict the code.
- **Game Codex:**
  - `docs/game/README.md` — update the Graphics row and measured/performance status; mention the
    adapter preference and detected renderer.
  - `docs/game/hud.md` — document the Settings adapter group, detected-renderer line, browser/OS
    override note, 3D-restart trade-off, and accessibility state.
  - `docs/game/systems.md` — update the tier table, character LOD distances, adapter mapping,
    default-tier heuristic, and local-only persistence.
  - `docs/game/controls.md` — add the adapter choice to the Settings controls.
  - `docs/game/art-bible.md` — update the tiered shadow/DPR/SSAO/point-light statements and TASK-005
    status; keep the canonical art direction unchanged.
  - `docs/game/roadmap.md` — add TASK-005 and replace the unmeasured target-GPU next step with the
    measured matrix/limitations once approved.
- **Engineering Manual:**
  - `docs/technical/rendering-performance.md` — primary update: renderer, tier table, composer
    MSAA/SSAO, shadows/point lights, DPR/anisotropy, character LOD, adapter boundary/mapping/detection,
    default-tier heuristic, benchmark commands, baseline/final/ablation tables, supported versus
    unsupported GPU claims.
  - `docs/technical/development.md` — add `npx pnpm bench:fps`, Chromium discovery/`CHROMIUM_BIN`,
    PRIME offload variables, the preview workflow, and the fact that the benchmark is local evidence,
    not a CI gate; keep `?debugFps=1` documented as dev-only.
  - `docs/technical/testing.md` — add the benchmark harness/adapter tests, update test counts and
    manual performance/a11y rows, and state that screenshots are not FPS evidence.
  - `docs/technical/assets-licensing.md` and `docs/technical/architecture.md` — none; no asset,
    dependency, provider, or architecture-boundary change. If the implementer discovers a contract
    change, stop and escalate instead of editing these silently.
- **ADRs:** none — the adapter limitation and remount are a client-side rendering behavior within the
  existing WebGL2/R3F stack, documented in `docs/technical/rendering-performance.md`; no stack,
  provider, storage, or architecture decision is introduced.
- **Templates/governance:** none — `docs/templates/**`, `AGENTS.md`, and `.opencode/agents/**` are
  unchanged. The new `bench:fps` command is documented as a project command, not a governance change.
- **Root/project docs:** `README.md` — update the graphics bullet with the adapter preference and the
  measured performance status. `THIRD_PARTY_NOTICES.md` — none; no new asset or dependency.
  `package.json` gains only the `bench:fps` script (code/config, listed in §7).
- **Historical records:**
  - `docs/tasks/TASK-005.md` — the Orchestrator creates/updates it from `docs/templates/task.md` with
    status, spec path, 28 acceptance criteria, baseline matrix, documentation impact, and evidence
    links. The Implementer must not create or edit it.
  - `docs/specs/TASK-005-performance-optimization.md` — this spec; the Orchestrator owns status/closeout
    updates. It is historical after approval.
  - `docs/reviews/TASK-005/evidence.md` — the Implementer creates the evidence: baseline/final/ablation
    tables, exact commands, actual renderer strings, Chrome flags/env, screenshots, known limitations,
    unsupported claims, and the Medium fallback decision.
  - `docs/reviews/TASK-005/bench-intel.json`, `docs/reviews/TASK-005/bench-nvidia.json`, and the
    screenshots listed in §7 — created by the Implementer; linked from `evidence.md`.
  - Do not rewrite `docs/tasks/TASK-003.md`, `docs/specs/TASK-003-*.md`, or
    `docs/reviews/TASK-003/**`; they are historical.
- **Validation:** `npx pnpm docs:check`; `npx pnpm format:check`; `npx pnpm lint`;
  `npx pnpm typecheck`; `npx pnpm test`; `npx pnpm build`; `npx pnpm check`;
  `node scripts/verify-assets.mjs`; `podman compose --profile test run --rm check`;
  `podman compose --profile test run --rm smoke`; and the `npx pnpm bench:fps` commands in §4.9 for
  the evidence tables. Manual checks: both locales, 1440 × 900 / 390 × 844, adapter switching and
  persistence, room continuity, reduced motion, and no console errors.
