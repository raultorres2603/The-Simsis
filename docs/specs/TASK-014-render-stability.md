# TASK-014 — Render Stability and Intermittent Black-Screen Repair

## 1. Title and task ID

- **Title:** TASK-014 — Render Stability and Intermittent Black-Screen Repair
- **Task ID:** TASK-014
- **Spec path:** `docs/specs/TASK-014-render-stability.md`
- **Status:** READY for implementation
- **Inspected state:** 2026-12-07, `main` at commit `93ef9da`; the Orchestrator-owned TASK-014,
  TASK-015, and TASK-016 records were untracked and were not edited. Inspected the canonical
  handbook, art direction, documentation portal/governance/template, current renderer, loaders,
  procedural textures, stores, styles, browser/performance probes, installed R3F/Three/postprocessing
  source, and the rendering/testing/development references. The installed dependency versions are
  R3F `9.8.2`, `@react-three/postprocessing` `3.2.2`, and Three `0.187.0`.
- **Dependencies:** No implementation dependency. TASK-016 receives any asset/performance findings;
  TASK-015 remains independent. The implementation branch is `fix/render-stability`, cut from `main`.
  `docs/tasks/TASK-014.md` is Orchestrator-owned and is not an Implementer editing target.
- **Readiness:** No blocking product, architecture, cost, security, protocol, or visual-direction
  decisions. The organic report does not identify a unique trigger, so this spec mandates an
  instrumentation-first diagnosis and fixes both code-confirmed black-frame paths rather than
  guessing. Inability to reproduce the organic blink must be reported honestly and is not, by
  itself, an implementation blocker. Missing `WEBGL_lose_context` or required hardware blocks only
  the affected evidence criterion; it does not permit a fabricated pass.
- **Acceptance criteria:** 24 testable criteria in §11.

## 2. Context

The user reports that, during gameplay, the game “blinks on black some times,” and also requests
safe performance improvements based on browser-game best practices. The black-blink repair has
priority. A performance change is approved here only when it is small, preserves the current visual
intent, and has an objective before/after measurement.

### 2.1 Confirmed rendering lifecycle

`GameCanvas.tsx:202-242` creates the only plaza R3F canvas. Its sky color and fog are outside the
scene Suspense boundary (`GameCanvas.tsx:224-228`), the canvas key depends only on the persisted
adapter preference (`GameCanvas.tsx:203-215`), and Medium/High/Ultra mount the post-processing
composer (`GraphicsEffects.tsx:58-80`; `GraphicsConfig.ts:87-154`). The first-load tier is Low on
`hardwareConcurrency <= 4` and Medium otherwise (`useGameStore.ts:113-118,133-134`). Low mounts no
composer, so its `composerMultisampling: 4` placeholder is unused
(`GraphicsConfig.ts:63-85`; `GraphicsEffects.tsx:62`). All active composer tiers currently have SSAO
enabled and `composerMultisampling: 0`.

The installed composer source confirms a concrete cold-start/rebuild hazard. Its `composerState`
starts as `null`, construction occurs in an effect, its frame callback returns while that state is
null, and children mount only after state exists
(`apps/web/node_modules/@react-three/postprocessing/src/EffectComposer.tsx:201-234,265-287,365-371`).
Its positive render priority disables R3F's automatic render, including during that unready period.
R3F's own update loop renders automatically only when `internal.priority` is zero
(`apps/web/node_modules/@react-three/fiber/dist/events-e51d7528.esm.js:1306-1328,17529-17541`). A
cold mount or actual composer recreation can therefore leave a frame with neither automatic nor
composer rendering.

Three itself already listens for context loss/restoration: it prevents the default loss behavior,
marks rendering lost, and reinitializes GL state on restoration
(`apps/web/node_modules/three/src/renderers/WebGLRenderer.js:1117-1147,1641-1651`). The application
has no corresponding presentation lifecycle, diagnostics, or composer recovery policy. Consequently,
the required application fix must complement Three rather than recreate the renderer blindly.

### 2.2 Hypothesis audit

| #   | Verdict                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        | File and line evidence                                                                                                                                                              |
| --- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | **Refuted as the current whole-scene organic black-screen cause; retained as a defensive gap.** Every current suspending plaza asset already has a nearer local boundary: HDRI (`Lighting.tsx:20-31`), grass (`Ground.tsx:180-188`), benches (`StreetFurniture.tsx:101-112`), base characters (`CharacterModel.tsx:640-665`), Wave (`CharacterModel.tsx:500-513`), and action clips (`CharacterActionOverlay.tsx:343-359`). The blanket `GameCanvas.tsx:226-228` fallback is redundant. If it did catch, the still-mounted sky background would show an empty sky, not a justified black clear. No production cache-eviction caller was found. | `GameCanvas.tsx`, all listed boundaries, `useAssetGLTF.ts:189-209`, `usePBRMaterial.ts:100-117`                                                                                     |
| 2   | **Confirmed for cold mount and real composer rebuilds; not confirmed as a random steady-tier flip.** The unready/null render interval is described above. In the current tier table, `enableNormalPass={ssao !== null}` is true on every mounted composer, and camera/scene objects are stable during ordinary play. Low-to-Medium transitions mount a composer; other tier changes alter effects without a demonstrated spontaneous normal-pass flip.                                                                                                                                                                                         | `GraphicsEffects.tsx:33-45,58-80`; `GraphicsConfig.ts:87-154`; installed `EffectComposer.tsx:201-287`                                                                               |
| 3   | **Confirmed as an unhandled application presentation/recovery path.** No app-owned `webglcontextlost`/`webglcontextrestored` listener exists. `auto` and `discrete` request `high-performance`; `integrated` requests `low-power`. GPU switching/driver loss is therefore a plausible organic contributor, but the organic event is not yet proven. Three already performs low-level restoration.                                                                                                                                                                                                                                              | `GraphicsConfig.ts:181-191`; `GameCanvas.tsx:209-223`; installed `WebGLRenderer.js:1117-1147`                                                                                       |
| 4   | **Refuted as a spontaneous remount source.** The only adapter setter call outside the store is the Settings button handler. `publishRendererLabel` updates a separate external store and cannot change `graphicsAdapter`. Persisted rehydration is a startup concern, not a recurring gameplay trigger. Deliberate adapter changes must retain their existing Canvas remount behavior.                                                                                                                                                                                                                                                         | `GameCanvas.tsx:203-215`; `useGameStore.ts:120-145,209-237`; `SettingsPanel.tsx:38-44,101-113`; `rendererInfo.ts:67-104`; `RendererInfoProbe` at `GameCanvas.tsx:51-64`             |
| 5   | **Refuted for random post-mount blinks; relevant only to development startup.** `main.tsx:7-18` mounts `StrictMode`. Development effect replay/R3F disposal can explain an initial flash or forced context-loss log, not a recurring production-only mechanism. StrictMode must not be removed as a “fix.” R3F disposal explicitly calls `forceContextLoss`.                                                                                                                                                                                                                                                                                   | `main.tsx:14-18`; installed R3F `events-e51d7528.esm.js:1081-1128`                                                                                                                  |
| 6   | **Refuted as a black CSS exposure.** `html`, `body`, and `.app-root` use the sky background; `.scene-layer` has no opacity/transition/animation; `.scene-canvas--click` changes only the cursor. No scene opacity or black-background class swap exists. The sky is an appropriate non-black recovery surface.                                                                                                                                                                                                                                                                                                                                 | `base.css:49-71,109-133,196-205`                                                                                                                                                    |
| 7   | **No per-frame React-world-state or roster-key defect confirmed; two small CPU/React inefficiencies confirmed.** `CameraRig` mutates camera objects imperatively but calls `updateProjectionMatrix()` every frame even at fixed zoom. `PlayerAvatar` writes a new minimap position every 0.14 s even when stationary. Character LOD writes only on threshold changes at 0.25 s sampling, and NPC/remote keys are stable IDs.                                                                                                                                                                                                                   | `CameraRig.tsx:12-22,37-68`; `Characters.tsx:98-135,321-329,779-809,953-975`                                                                                                        |
| 8   | **No procedural-texture promise invalidation or runtime cache eviction confirmed; broad batching is not justified by existing evidence.** Procedural surfaces are memoized and synchronous, not Suspense promises. GLB clones share geometry/materials, vegetation already reuses geometry and instances small plants, and skinned-mesh culling is an existing deliberate correction. Existing measurements identify fill rate/composer/shadow work, not static draw calls, as the primary cliff. Only the two low-risk optimizations in §4.5 and dev-metric correctness are approved.                                                         | `textures.ts:368-409`; `useAssetGLTF.ts:38-54`; `Nature.tsx:253-399,407-438`; `CharacterModel.tsx:311-320`; `docs/technical/rendering-performance.md` measured performance sections |

The exact organic trigger remains unknown until the runtime procedure in §4.1 is executed. The two
code-confirmed black-frame mechanisms—composer-unready rendering and WebGL context loss—must both be
closed regardless of which one caused the user's particular incident.

## 3. Goal

Make the plaza continuously present a non-black, recoverable image through ordinary play, composer
creation/recreation, asset re-suspension, and WebGL context loss/restoration, while preserving the
room, HUD, graphics tiers, and approved visual effects. Add deterministic development diagnostics and
production-verifiable recovery, remove the redundant whole-scene Suspense blanking path, and apply
only two measured low-risk optimizations: eliminating redundant camera projection updates and
unchanged minimap-store writes. The result is not a renderer replacement, a visual downgrade, a new
graphics feature, a new dependency, or a claim that an unreproduced organic root cause was proven.

## 4. Functional requirements

### 4.1 Instrumentation-first diagnosis and reproducible evidence

- **FR-01 — Capture the baseline before changing render behavior.** Add only the development probe
  and corrected dev draw-call sampling first. Record the commit SHA, browser/version, OS, actual
  renderer, viewport/DPR, persisted tier/adapter, dev versus production mode, and online/offline
  status. Do not use a software renderer for a hardware-performance verdict.
- **FR-02 — Attempt an organic reproduction in both builds.** In the Vite development build and the
  production preview, run a ten-minute baseline soak at the detected default tier while walking,
  zooming, opening/closing panels, chatting, switching control modes, and crossing character LOD
  distances. Repeat the same final soak after the fix. Record `webglcontextlost`,
  `webglcontextrestored`, `webglcontextcreationerror`, page visibility, resize, tier/adapter changes,
  canvas identity, asset loader activity, and console errors. A black interval correlated with a
  composer mount/rebuild, Suspense fallback, or context event identifies that mechanism. If no
  organic blink occurs, record “not reproduced” and the exact coverage; never infer success from a
  shorter idle run.
- **FR-03 — Force each suspected mechanism before and after the fix.** Provide deterministic context
  loss/restoration, composer unmount/remount, and live asset-cache re-suspension runs. The pre-fix
  result must capture the observed failure or explicitly state that the forced case already passed;
  the post-fix result must use the same timing and viewport. Production context loss must also be
  forced through the browser's own canvas context, without any app debug global.
- **FR-04 — Publish a hypothesis disposition.** `docs/reviews/TASK-014/evidence.md` must update all
  eight rows from §2.2 with runtime evidence: confirmed, refuted, or still inconclusive. It must
  distinguish “code-confirmed hazard fixed” from “organic root cause uniquely proven.” No new
  architecture or tier change may be introduced to make a diagnosis fit.

### 4.2 Development-only forced-reproduction contract

- **FR-05 — Add one opt-in probe.** Add lazy-loaded `RenderStabilityProbe` behind
  `import.meta.env.DEV` and `?renderStability=1`, following the existing FPS/probe exclusion pattern.
  It must create no visible UI and no user-facing copy. Expose only
  `window.__simsisRenderStability` with the operations and snapshot fields in §8.
- **FR-06 — Force loss without production instrumentation.** The probe retains the current
  `WEBGL_lose_context` extension for a matching loss/restore pair and reports when the extension is
  unavailable. The production check obtains the extension directly from the existing canvas through
  CDP/DevTools. Never ship the extension harness or query activation in the production bundle.
- **FR-07 — Force real cache re-suspension safely.** The development `resuspendAssets()` operation
  clears the existing drei GLTF, grass texture, and environment cache entries by their existing
  per-path APIs, then forces an ordinary scene render by temporarily toggling `controlMode` and
  restoring it. It must not dispose a live texture, geometry, material, or GLTF, must not change the
  graphics tier, and must restore control mode. `cyclePostProcessing()` temporarily switches the
  current tier to Low (or Medium when starting on Low) and restores the original tier so the real
  composer cold-mount path is exercised. These operations are test-only and must never run on a
  timer during normal gameplay.

### 4.3 WebGL context-loss presentation and restoration

- **FR-08 — Register a lifecycle guard.** Mount `WebGLContextGuard` inside the Canvas. Register
  native `webglcontextlost` and `webglcontextrestored` listeners on `gl.domElement`, prevent the
  default on loss (idempotently with Three), update React state only on these discrete lifecycle
  events, and remove listeners/cancel pending callbacks on cleanup. Duplicate events must not create
  duplicate recovery revisions or callback chains.
- **FR-09 — Never expose the browser's black lost-context canvas.** On loss, immediately add
  `scene-canvas--context-lost` to the existing canvas. In `base.css`, that class sets
  `visibility: hidden` with no transition or animation, revealing the existing sky-colored scene/app
  surface. Do not use `preserveDrawingBuffer`, a continuous screenshot copy, an opaque black overlay,
  or a page reload. The HUD and room connection remain mounted and usable. If no restoration arrives,
  the sky fallback remains instead of a permanent black canvas; no retry/remount loop is allowed.
- **FR-10 — Restore in place with a bounded readiness handoff.** On restoration, increment a local
  `contextRestoreRevision`, refresh the renderer label from the live context, and rebuild only the
  post-processing subtree by using that revision as its key. Keep `scene-${graphicsAdapter}` as the
  Canvas key: restoration must not remount the Canvas, plaza assets, HUD, or room connection. Keep
  the canvas hidden until the context reports not lost and two subsequent animation frames have run.
  Invalidate stale callbacks if another loss occurs or the guard unmounts. A newly mounted Canvas
  (including deliberate adapter changes and development StrictMode replay) must clear any inherited
  hidden state through the same valid-context/two-frame path.

### 4.4 Suspense and post-processing stability

- **FR-11 — Remove the whole-plaza Suspense fallback.** Remove the blanket
  `<Suspense fallback={null}>` around `PlazaScene` in `GameCanvas.tsx`; retain the independent debug
  lazy boundaries. Keep `<color>` and `<fog>` mounted outside asset loading. Retain every local
  `AssetBoundary` listed in §2.2 and its existing visible/procedural loading and error fallbacks. Do
  not change production loader caches or add timed cache eviction. The forced re-suspension test
  must prove that only the affected asset subtree falls back, not the entire plaza.
- **FR-12 — Add an explicit base-render/composer readiness gate.** `GraphicsEffects` must own a
  mutable `composerReady` ref and a small context child that sets it in layout-effect setup and
  clears it in cleanup. All new hooks, including the base-render hook, must execute unconditionally
  before any Low-tier return (or the component must be split so tier changes never change hook
  order). Use a base-render `useFrame` at priority `1` and set the composer's `renderPriority={2}`.
  The frame behavior is fixed:
  - Low, or a composer tier whose composer is not ready: the priority-1 callback calls
    `gl.render(scene, camera)` exactly once.
  - A ready composer tier: the priority-1 callback does not render and the priority-2 composer
    renders exactly once.
  - No state may have both paths rendering, and no state may have neither path rendering. The
    existing `frameloop="always"` default is unchanged, and no React state is written per frame.
- **FR-13 — Preserve the effects and their configuration.** Keep
  `enableNormalPass={ssao !== null}`, `SsaoEffect`'s normal-pass guard, Bloom/SSAO/Vignette/ACES,
  every tier preset, `multisampling={config.composerMultisampling}`, and the Low no-composer policy.
  Do not statically allocate a normal pass on Low, remove SSAO to hide the defect, replace the
  composer library, or add a post-processing dependency. The readiness gate covers cold mounts,
  actual dependency rebuilds, deliberate tier cycles, and context-restoration rebuilds.

### 4.5 Approved low-risk optimizations and measurement correctness

- **FR-14 — Update camera projection only when projection inputs change.** In `CameraRig.tsx`, keep
  the existing snap branch update. In the smoothing branch, compare the camera's zoom before and
  after the existing smoothing assignment and call `updateProjectionMatrix()` only when the zoom
  value changed. Camera translation/look-at continues every frame; base zoom and viewport formulas,
  follow factor, smoothing, reset behavior, and zoom limits are unchanged. At stable zoom, walking
  alone must cause zero projection updates. Zoom, resize, and camera reset must still update the
  projection and produce the same visual result.
- **FR-15 — Do not publish an unchanged minimap sample.** In `PlayerAvatar`, retain the existing
  0.14 s sampling clock and mutable runtime positions, but keep a ref to the last published XZ.
  Publish the first sample, then call `setLocalPosition` only when X or Z differs from the last
  published value. While moving, cadence and values remain unchanged; while stationary, repeated
  identical writes stop. The 10 Hz network clock and all movement/action behavior remain untouched.
- **FR-16 — Make the existing dev draw-call counter meaningful with a composer.** In dev-only
  `FpsCounter.tsx`, preserve DOM-ref writes and no React state per frame. While mounted, save and set
  `gl.info.autoReset = false`. On **every** priority-0 frame callback, read the preceding frame's
  accumulated render counts and then call `gl.info.reset()` before the current frame's render passes;
  continue updating the visible overlay text only at the existing 0.5 s sample window. Restore the
  prior `autoReset` value on cleanup. The displayed calls must include all scene/shadow/composer
  passes from one frame rather than only the last fullscreen pass or an accumulation of many frames.
  AssetProbe remains a loader/asset sanity tool, not an FPS benchmark.
- **FR-17 — No additional optimization without new evidence.** Do not batch the buildings, disable
  frustum culling, freeze dynamic shadow maps, change LOD/caps, lower texture/effect quality, or
  rewrite frame loops in this task. Record other measured opportunities as follow-up recommendations
  in the evidence, with TASK-016 as the asset-fidelity destination where relevant.

### 4.6 Verification and delivery evidence

- **FR-18 — Run the dedicated stability probe.** Add zero-dependency `scripts/render-stability-check.mjs`
  and root `package.json` script `check:render`. It may reuse the established Node 24 Chromium/CDP
  approach but must not add a package. It must support the dev debug API and production direct-canvas
  context loss, capture lifecycle events/canvas identity, exercise all four tiers, save JSON and
  timestamped screenshots, and exit non-zero on an uncaught browser error, a lost canvas identity,
  failed restoration, or an all-black post-recovery capture.
- **FR-19 — Measure before and after under matched conditions.** Use the production benchmark in
  §12, two fresh runs per phase on the same host with no concurrent GPU workload. Record all tiers at
  1440 × 900 CSS, DPR 2, integrated adapter, and `--require-hardware`. Use the median of the two runs
  for comparison; if average FPS differs by more than 15%, run a third pair and report all runs. A
  final average-FPS regression over 10% or p95 regression over 15% on the same tier requires another
  isolated confirmation run and correction or an explicit `BLOCKED` result; it must not be hidden by
  selecting the best run. Do not claim that an existing frame-time target was fixed unless its actual
  threshold is met.
- **FR-20 — Prove the optimizations independently of FPS noise.** Use the dev probe counters to show
  zero stationary projection updates after initialization, continued updates on zoom/resize/reset,
  no repeated stationary minimap writes after the first sample, and moving minimap samples at the
  existing cadence. Capture the corrected draw-call counter and renderer/frame-time data before and
  after. No FPS improvement claim is required for these CPU/React cleanups when the objective counts
  improve and the matched performance regression bounds hold.

## 5. Non-functional requirements

- **Zero cost and no new dependencies.** Use the existing React/R3F/Three/drei/postprocessing,
  Vitest, browser, and Node built-ins. `package.json` may gain only `check:render`; the lockfile and
  dependency manifests otherwise remain unchanged. No paid profiler, runner, service, card, or trial.
- **No network or authority change.** No WebSocket message, cadence, payload, HTTP route, Worker,
  Durable Object, Supabase schema, RLS policy, or migration changes. Production preview performance
  remains offline on port 4173 and must not be described as multiplayer load testing.
- **Performance.** Preserve all DPR caps, tier targets/presets, 10 Hz movement snapshots, existing
  animation/update cadences, and the 60 fps/DPR-cap rules. Avoid new per-frame allocation in the
  added render gate. Do not enable `preserveDrawingBuffer` or add continuous image readback to the
  production renderer.
- **Reliability.** Loss, duplicate loss, restore, repeated restore, loss-during-restore, unmount, and
  deliberate adapter replacement must not leave stale callbacks or a hidden healthy canvas. Every
  frame has exactly one selected rendering path. Missing context restoration yields a stable sky,
  not black or a reload loop.
- **Determinism.** Forced tests use explicit actions and recorded timings, not random cache eviction
  or periodic context loss. Test setup restores tier, control mode, renderer-info settings, listeners,
  and caches. No production behavior depends on a query parameter.
- **Cross-platform.** Use repository-relative paths and Node 24 built-ins. Do not assume a particular
  Chromium absolute path; follow existing `CHROMIUM_BIN` discovery. Record unsupported browser/GPU
  limitations instead of treating them as passes.
- **Accuracy.** Current behavior, forced-proxy results, organic observations, and future
  recommendations must be separate. Do not equate a screenshot with FPS evidence or a forced proxy
  with proof of the user's original event.
- **Accessibility.** No new player UI is introduced. The existing HUD, focus behavior, 44 px targets,
  reduced-motion handling, and textual status must remain intact at desktop and mobile viewports.
  The recovery canvas class has no animation and does not alter accessibility tree behavior.
- **i18n.** All artifacts and debug identifiers are English. No new player-facing string is approved;
  therefore no dictionary change is needed and Spanish remains the default locale.
- **Security.** The forced-loss/cache hooks are development-only and excluded from production. No
  secrets, renderer fingerprints, player data, or room data may be added to logs beyond the existing
  non-sensitive renderer/room-status diagnostics. Server authority and client-input validation are
  unchanged.
- **Maintainability.** Use the existing store, asset-boundary, renderer-info, lazy-debug, and CDP
  patterns. Do not fork dependency source, add a second world store, or duplicate tier/effect values.
- **Reviewability.** Every claim links to exact source, JSON, command output, screenshot/frame
  capture, or a recorded limitation in `docs/reviews/TASK-014/evidence.md`. The Reviewer must be able
  to repeat the forced tests without relying on an organic blink.

## 6. Out of scope

- Removing or replacing Bloom, SSAO, Vignette, ACES tone mapping, `EffectComposer`, R3F, Three, or any
  other approved stack element.
- Adding dependencies, environment maps, post-processing features, adaptive DPR, dynamic quality, a
  frame-time governor, or `preserveDrawingBuffer`.
- Changing `GraphicsConfig.ts` values, visual intent, default-tier detection, DPR caps, quality-tier
  behavior, `powerPreference` mapping, or the persisted adapter preference contract.
- Removing `StrictMode`, changing the existing deliberate adapter-remount setting, or adding an
  automatic page reload/remount loop.
- Static-building batching, broad material/geometry refactoring, disabling frustum culling, shadow
  architecture changes, new LOD rules, asset compression, or asset fidelity work (TASK-016).
- Fullscreen/context-menu work (TASK-015), new gameplay, UI panels, context-loss copy, controls, or
  localization changes.
- Protocol/server/API/validation/database/RLS/migration/deployment changes and any hosted deployment.
- Editing `docs/LIFE_SIMULATOR_AI_ARCHITECTURE.md`, `docs/art-direction.md`, or `docs/reference/**`.
- Any optimization beyond FR-14 through FR-16 without a separately approved, measured specification.

## 7. Affected modules and files

### New files

| Path                                                  | Purpose                                                                                          |
| ----------------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| `apps/web/src/game/settings/WebGLContextGuard.tsx`    | Native context lifecycle listeners and recovery handoff inside the Canvas.                       |
| `apps/web/src/game/settings/contextLoss.ts`           | Pure/testable lifecycle generation and recovery scheduling logic; no React/R3F dependency.       |
| `apps/web/src/game/settings/contextLoss.test.ts`      | Loss/restore, duplicate-event, stale-frame, cleanup, and valid-context tests.                    |
| `apps/web/src/game/dev/RenderStabilityProbe.tsx`      | Lazy DEV-only forced context, composer, asset re-suspension, and metric probe.                   |
| `scripts/render-stability-check.mjs`                  | Zero-dependency Chromium/CDP stability and screenshot/JSON harness.                              |
| `docs/reviews/TASK-014/evidence.md`                   | Root-cause matrix, exact commands/results, before/after metrics, manual checks, and limitations. |
| `docs/reviews/TASK-014/render-dev-before.json`        | Pre-fix dev forced repro/soak results.                                                           |
| `docs/reviews/TASK-014/render-dev-after.json`         | Post-fix dev forced repro/soak results.                                                          |
| `docs/reviews/TASK-014/render-production-before.json` | Pre-fix production direct-canvas forced results.                                                 |
| `docs/reviews/TASK-014/render-production-after.json`  | Post-fix production direct-canvas forced results.                                                |
| `docs/reviews/TASK-014/bench-before-intel-run1.json`  | First matched pre-fix production benchmark.                                                      |
| `docs/reviews/TASK-014/bench-before-intel-run2.json`  | Second matched pre-fix production benchmark.                                                     |
| `docs/reviews/TASK-014/bench-after-intel-run1.json`   | First matched post-fix production benchmark.                                                     |
| `docs/reviews/TASK-014/bench-after-intel-run2.json`   | Second matched post-fix production benchmark.                                                    |
| `docs/reviews/TASK-014/context-lost.png`              | Non-black sky fallback during forced context loss.                                               |
| `docs/reviews/TASK-014/context-restored.png`          | Restored scene after forced context restoration.                                                 |
| `docs/reviews/TASK-014/composer-rebuild.png`          | Valid scene during/after a forced composer cycle.                                                |
| `docs/reviews/TASK-014/asset-resuspended.png`         | Local asset fallback/recovery without whole-scene blanking.                                      |
| `docs/reviews/TASK-014/desktop-low.png`               | Final desktop Low visual check.                                                                  |
| `docs/reviews/TASK-014/desktop-medium.png`            | Final desktop Medium visual check.                                                               |
| `docs/reviews/TASK-014/desktop-high.png`              | Final desktop High visual check.                                                                 |
| `docs/reviews/TASK-014/desktop-ultra.png`             | Final desktop Ultra visual check.                                                                |
| `docs/reviews/TASK-014/mobile-medium.png`             | Final 390 × 844 scene/HUD visual check.                                                          |
| `docs/reviews/TASK-014/mobile-context-restored.png`   | Final mobile context-restoration check.                                                          |

### Modified files

| Path                                             | Change                                                                                                                                                                                                |
| ------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `apps/web/src/game/GameCanvas.tsx`               | Remove blanket scene Suspense, add context guard/recovery revision and canvas class, refresh renderer probe on restore, mount the lazy dev probe. Keep the Canvas key and graphics settings contract. |
| `apps/web/src/game/settings/GraphicsEffects.tsx` | Add priority-1 base render/readiness ref and priority-2 composer; preserve every effect and preset.                                                                                                   |
| `apps/web/src/game/systems/CameraRig.tsx`        | Gate redundant projection-matrix updates without changing camera behavior.                                                                                                                            |
| `apps/web/src/game/scene/Characters.tsx`         | Skip unchanged minimap-store publications; preserve sampling, movement, and network cadence.                                                                                                          |
| `apps/web/src/game/dev/FpsCounter.tsx`           | Correctly accumulate dev renderer counts across all passes and restore renderer settings on cleanup.                                                                                                  |
| `apps/web/src/styles/base.css`                   | Add the non-animated lost-context visibility class over the existing sky surface.                                                                                                                     |
| `package.json`                                   | Add only the zero-dependency `check:render` script.                                                                                                                                                   |
| `docs/technical/rendering-performance.md`        | Document the actual lifecycle, readiness gate, local boundaries, optimizations, and measured evidence.                                                                                                |
| `docs/technical/testing.md`                      | Add the new unit/browser/manual coverage and exact commands/results.                                                                                                                                  |
| `docs/technical/development.md`                  | Document the opt-in render-stability flag and local check/benchmark commands.                                                                                                                         |

### Explicitly untouched

| Path / area                                                                                                                     | Reason                                                                                                                      |
| ------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| `apps/web/src/game/settings/GraphicsConfig.ts` and `GraphicsConfig.test.ts`                                                     | No tier, DPR, target, adapter mapping, or visual-quality change is approved; run the existing tests.                        |
| `apps/web/src/game/settings/rendererInfo.ts` and `rendererInfo.test.ts`                                                         | Existing parser/store already supports safe refresh; GameCanvas invokes it on recovery. Run, do not rewrite, the tests.     |
| `apps/web/src/game/loaders/useAssetGLTF.ts`, `usePBRMaterial.ts`, `GLTFModel.tsx`, `AssetErrorBoundary.tsx`, `assetManifest.ts` | Local boundaries/cache APIs are already correct; the dev probe uses them without live disposal or production cache changes. |
| `apps/web/src/game/textures.ts`                                                                                                 | Procedural textures are synchronous/memoized and not a confirmed Suspense or black-frame source.                            |
| `apps/web/src/game/dev/AssetProbe.tsx`                                                                                          | Existing independent asset sanity probe needs no behavior change.                                                           |
| `apps/web/src/state/useGameStore.ts`, `apps/web/src/state/useRoomStore.ts`, `apps/web/src/net/**`                               | Store/network contracts and room lifecycle remain intact.                                                                   |
| `apps/api/**`, `apps/game-server/**`, `packages/game-types/**`, `packages/validation/**`, `supabase/**`                         | No protocol, authority, validation, or persistence work.                                                                    |
| `pnpm-lock.yaml`, dependency manifests other than the root script field                                                         | No dependency addition/update.                                                                                              |
| `compose.yaml`, `Containerfile`, `.github/**`                                                                                   | No infrastructure or CI change; existing container checks are verification only.                                            |
| `docs/LIFE_SIMULATOR_AI_ARCHITECTURE.md`, `docs/art-direction.md`, `docs/reference/**`                                          | Canonical/reference sources are protected and unchanged.                                                                    |
| `docs/tasks/TASK-014.md`                                                                                                        | Orchestrator-owned record; the Implementer reports evidence to the Orchestrator rather than editing it.                     |

## 8. Data and API contracts

Runtime network, persistence, graphics preference, and localization contracts are unchanged. No new
WebSocket/HTTP message, table, migration, RLS policy, secret, asset URL, or production global is
introduced. `graphics`, `graphicsAdapter`, `controlMode`, and the existing `scene-${graphicsAdapter}`
key retain their meanings.

The only new application-facing contract is development-only and is available when both
`import.meta.env.DEV` and `?renderStability=1` are active:

| Member                                         | Contract                                                                                                                                                                                                                                                                                                                                       |
| ---------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `window.__simsisRenderStability.loseContext()` | Returns `false` when `WEBGL_lose_context` is unavailable; otherwise retains the extension, calls `loseContext()`, and returns `true`. Does not synthesize a DOM event.                                                                                                                                                                         |
| `restoreContext()`                             | Returns `false` without a retained extension; otherwise calls `restoreContext()` on that same extension and returns `true`.                                                                                                                                                                                                                    |
| `cyclePostProcessing()`                        | Returns a Promise. Saves the current tier, switches to Low (Medium if starting Low), waits at least two animation frames, restores the exact original tier, and settles after two more frames.                                                                                                                                                 |
| `resuspendAssets()`                            | Returns a Promise. Clears existing GLTF/grass/environment suspense-cache entries by path without disposal, toggles control mode to force a render, restores the original mode, and settles after the restoration frames.                                                                                                                       |
| `resetMetrics()`                               | Zeroes only the dev counters listed below; it does not reset game/world state.                                                                                                                                                                                                                                                                 |
| `getSnapshot()`                                | Returns a new plain object containing `timestamp`, `graphics`, `graphicsAdapter`, `controlMode`, `contextLost`, `canvasVisibility`, `canvasId`, `contextLostEvents`, `contextRestoredEvents`, `projectionUpdates`, `minimapWrites`, and the existing safe renderer label. Values come from live state/DOM/dev refs, not per-frame React state. |

`canvasId` changes only when an actual Canvas mount supplies a new canvas, allowing the check to
prove context restoration did not remount it. Dev-only wrapping of `camera.updateProjectionMatrix`
and subscription to `localPosition` reference changes may supply the two counters; cleanup must
restore the original camera method and unsubscribe. No counter is sent over the network or persisted.

The production check uses CDP/DevTools to call the same standard WebGL extension on the existing
canvas and to attach temporary event listeners. That test instrumentation is outside the shipped app
and leaves no `__simsisRenderStability` global. `check:render` writes only the named evidence files
and uses the existing safe local Chromium discovery/environment pattern.

## 9. Security considerations

- The development query flag must be dead-code eliminated with the lazy probe in production. A
  production bundle search must find no `__simsisRenderStability`, `renderStability`, or
  `RenderStabilityProbe` marker. The legitimate production `webglcontextlost` listener is not a debug
  backdoor and remains.
- Forced context loss affects only the tester's own local canvas. It provides no room privilege,
  remote input, identity, economy, inventory, ownership, reward, or admission capability.
- Dev cache clearing must never call live-resource disposal; use the existing cache APIs only in the
  opt-in local test and restore preferences afterward.
- Evidence may contain browser version, viewport, tier, and the already-supported renderer string,
  but no credentials, tokens, user names beyond fixture data, room player lists, machine-specific
  absolute paths, or personal browsing data.
- No new client input crosses a trust boundary, so there is no new validation or RLS requirement.
  Existing server authority, room validation, and every current RLS policy remain untouched.
- The browser check launches only a local discovered Chromium against a local URL, writes only under
  `docs/reviews/TASK-014/`, and inherits no deployment credentials. It must not deploy, access a paid
  service, or kill a user's interactive browser.

## 10. Free-tier and deployment impact

| Area                               | Task use                                                  | Free-tier / deployment impact                                               | Guardrail                                                                                                        |
| ---------------------------------- | --------------------------------------------------------- | --------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| Browser rendering                  | Context/readiness fixes and two CPU/React optimizations   | No provider quota or recurring cost; no hosted asset or bandwidth increase. | No new asset, dependency, continuous readback, or visual-quality change.                                         |
| Local Chromium/CDP                 | Forced repro, screenshots, counters, and performance runs | Local execution only; no browser service or paid runner.                    | Existing discovery and cleanup; no production deployment or external browser endpoint.                           |
| Root tooling                       | `check:render` and existing `check`/`bench:fps`           | No package download beyond the already-installed workspace.                 | `package.json` script only; lockfile unchanged; stability probe is not added to CI.                              |
| Cloudflare Workers/Durable Objects | Existing local dev room and optional smoke verification   | No topology, request, CPU, connection, or deployment change.                | No Worker diff; no WebSocket cadence/message change.                                                             |
| Supabase                           | Existing local migration/smoke only                       | No hosted schema, auth, storage, or free-tier usage change.                 | No migration, secret, RLS, or hosted database action.                                                            |
| CI/deployment                      | Existing PR quality gate verifies the change              | No new paid minutes or deployment pipeline.                                 | Do not deploy. Any deployment remains subject to explicit user approval and current provider-limit verification. |

## 11. Acceptance criteria (testable)

- [ ] **AC-01 — Baseline and hypothesis evidence.** The evidence records the matched dev and
      production ten-minute baseline/final soak coverage, environment/renderer, lifecycle log, and all
      eight §2.2 dispositions. Any non-reproduction or still-inconclusive item is stated explicitly; no
      unique organic root cause is claimed without a correlated observation.
- [ ] **AC-02 — Deterministic dev probe.** `?renderStability=1` exposes every §8 operation/field and
      successfully forces real context loss/restoration, a composer cold cycle, and local asset
      re-suspension. Without the flag, or in production, the global is absent.
- [ ] **AC-03 — Non-black context-loss presentation.** For Low and every composer tier, forced loss
      immediately hides the canvas and exposes the sky with no animated transition. The timestamped
      `context-lost.png` and lifecycle log show no black recovery overlay, page reload, or HUD/room
      teardown.
- [ ] **AC-04 — In-place context restoration.** After restoration, the same canvas identity, room
      status/roster, local runtime position, tier, and adapter are preserved; only the effects subtree
      receives the recovery revision. The scene and current tier's effects render again without a full
      Canvas remount.
- [ ] **AC-05 — Recovery race correctness.** The canvas becomes visible only with a valid restored
      context and two subsequent animation frames; the renderer label is refreshed. Unit/browser checks
      cover duplicate events, a second loss before reveal, unmount cleanup, and a deliberate adapter
      replacement, with no stale callback or permanently hidden healthy canvas.
- [ ] **AC-06 — Missing restoration remains safe.** A forced loss without `restoreContext()` leaves
      the sky fallback and live HUD for the observed interval, produces no automatic reload/remount
      loop, and generates no uncaught application error.
- [ ] **AC-07 — Composer readiness has no empty render owner.** Cold production startup and repeated
      Low ↔ Medium ↔ High ↔ Ultra cycles render the base scene until each composer is ready, then only
      the composer. Instrumentation confirms exactly one rendering path per frame and no black frame in
      the `composer-rebuild.png` sequence/log.
- [ ] **AC-08 — Final gameplay soak.** The final ten-minute dev and production active-gameplay soaks
      produce no black blink, uncaught error, spontaneous adapter/Canvas remount, or stuck recovery
      state. If an organic blink still occurs, its event correlation is recorded and the task is not
      reported as fixed.
- [ ] **AC-09 — No whole-plaza Suspense blanking path.** The blanket `PlazaScene` Suspense is gone;
      sky/fog remain mounted and every current suspender retains its nearer local boundary. Code
      inspection and the forced loader test show that no current asset can fall back to the whole
      canvas.
- [ ] **AC-10 — Safe asset re-suspension.** Forced GLTF, grass texture, and HDRI re-suspension shows
      only the existing local procedural/loading fallback and then recovers, without whole-scene
      blanking, live-resource disposal, a graphics-tier change, or an unrecoverable loader error;
      `asset-resuspended.png` and the loader log are retained.
- [ ] **AC-11 — CSS/control-mode isolation.** Switching control modes changes only cursor/input
      behavior and does not alter canvas visibility, scene opacity, canvas key, or background color.
      The lost-context CSS class is the only new visibility path and has no transition.
- [ ] **AC-12 — Camera projection optimization.** At stable zoom after initialization, a five-second
      walk records zero `projectionUpdates`; mouse-wheel zoom, a viewport resize, and camera reset each
      increase the counter and produce the same expected framing/projection as before. No camera
      position/follow smoothing behavior changes.
- [ ] **AC-13 — Minimap/network cadence preservation.** After the initial sample, five stationary
      seconds record zero new `minimapWrites`; movement resumes samples at the existing approximately
      0.14 s cadence with current XZ. Room movement messages remain at the existing approximately 10 Hz
      cadence and chat remains submit-only.
- [ ] **AC-14 — Correct dev metrics and cleanup.** With the composer active, the dev counter reports
      accumulated frame counts rather than only the final fullscreen pass; repeated mounts do not leave
      `gl.info.autoReset` changed. Production behavior and bundle contain no FPS/probe debug activation.
- [ ] **AC-15 — Matched performance evidence.** Both pre/post benchmark sets include all four tiers,
      two isolated hardware runs, actual renderer/canvas backing, frame-time data, and corrected
      draw-call samples. Confirmed final average FPS does not regress by more than 10% and p95 by more
      than 15% against the matched median, or the result is reported `BLOCKED` with every run retained.
- [ ] **AC-16 — Visual and tier integrity.** Final desktop screenshots for Low/Medium/High/Ultra show
      the same scene composition, HDRI policy, shadows, Bloom/SSAO/Vignette/ACES behavior, DPR caps, and
      LOD/caps as the baseline. `GraphicsConfig.ts` and `docs/art-direction.md` have no diff.
- [ ] **AC-17 — Desktop and mobile recovery.** At 1440 × 900 and 390 × 844, context loss/restoration,
      a composer cycle, movement, zoom, panel open/close, and control-mode switching leave a readable
      scene and usable HUD with no black flash or layout regression. Required final PNGs are present.
- [ ] **AC-18 — Adapter/StrictMode boundaries.** An ordinary soak produces no adapter-preference
      write or Canvas remount. Deliberately selecting each adapter still recreates the Canvas and
      recovers through the valid-context/two-frame path. Development StrictMode causes at most startup
      replay, not recurring post-mount recovery.
- [ ] **AC-19 — Focused automated tests pass.** The new context lifecycle tests cover every FR-08 to
      FR-10 edge, and this command exits 0:
      `npx pnpm --filter @the-simsis/web exec vitest run src/game/settings/contextLoss.test.ts src/game/settings/GraphicsConfig.test.ts src/game/settings/rendererInfo.test.ts src/game/loaders/assetCache.test.ts`.
- [ ] **AC-20 — Full quality, asset, and container gates.** `npx pnpm check` and
      `node scripts/verify-assets.mjs` exit 0. A rebuilt Podman stack is healthy;
      `podman compose --profile test run --rm check` and
      `podman compose --profile test run --rm smoke` exit 0, followed by recorded `podman compose down`.
      Exact outputs, or the precise environmental blocker, are retained.
- [ ] **AC-21 — Production debug exclusion and bundle stability.** The production build contains no
      `__simsisRenderStability`, `renderStability`, or `RenderStabilityProbe` marker, while the real
      context guard remains. The room join and production startup work with the probe flag absent or
      present. No debug code is added to the Workers.
- [ ] **AC-22 — Contracts and scope invariants.** No dependency/lockfile, protocol, Worker,
      validation, store-shape, network cadence, i18n dictionary, migration, infrastructure, canonical
      handbook, art-direction, TASK-015, or TASK-016 diff appears. The root manifest diff is limited to
      `check:render`.
- [ ] **AC-23 — Complete review evidence.** `docs/reviews/TASK-014/evidence.md` links every required
      JSON/PNG, the exact commands and observed results, renderer info, corrected draw-call/frame-time
      samples, projection/minimap counters, visual/manual checks, known limitations, and any deviations.
      No result is claimed without reading it.
- [ ] **AC-24 — Documentation contract satisfied.** Every §14 required document is updated in the
      same change, metadata/links are accurate, verified-no-change tracks remain untouched,
      `npx pnpm docs:check` and `npx pnpm format:check` pass, and the Orchestrator receives the evidence
      needed to complete `docs/tasks/TASK-014.md`.

## 12. Test scenarios

### TS-01 — Instrumented organic baseline and final soak

1. Start the dev stack with `podman compose up --build -d`; separately build and serve production
   with `npx pnpm --filter @the-simsis/web build` and
   `npx pnpm --filter @the-simsis/web exec vite preview --host 127.0.0.1 --port 4173`.
2. Attach the zero-dependency lifecycle monitor, record the environment and initial canvas identity,
   and run ten active minutes at the detected default tier in each build.
3. Include walking, zoom, chat, all panels, both control modes, and LOD movement. Record every black
   interval and its nearest lifecycle/asset/composer event.
4. Expected: the evidence distinguishes reproduced events from non-reproduction. Repeat after the
   fix; AC-08 requires no remaining black interval.

### TS-02 — Forced WebGL loss and restore on every tier

1. Open dev `http://localhost:5173/?renderStability=1`, wait for assets, mark the canvas identity,
   call `loseContext()`, capture the loss state after 250 ms, then call `restoreContext()`.
2. Repeat on Low, Medium, High, and Ultra, and once without restoring for at least two seconds.
3. In production preview, perform the same loss/restore by evaluating the standard extension on the
   existing canvas through CDP, not through an app global.
4. Expected: immediate sky rather than black, same canvas identity after restore, effects recovered,
   no full remount, and no-restore case remains sky with a live HUD (AC-03 through AC-06).

### TS-03 — Loss/restore race and deliberate adapter replacement

1. Run the focused `contextLoss.test.ts` cases for duplicate loss/restore, a second loss before the
   two-frame reveal, stale-frame cancellation, and unmount cleanup.
2. In dev, issue a second loss during recovery and then restore normally; select each adapter in
   Settings while the room is connected.
3. Expected: no stale reveal, hidden healthy canvas, duplicate recovery revision, or room/HUD reset;
   deliberate adapter changes still remount as before (AC-05 and AC-18).

### TS-04 — Composer cold mount and tier-cycle matrix

1. Run production cold startup with cache disabled and record the initial render sequence on every
   tier.
2. In dev call `cyclePostProcessing()` repeatedly and also use Settings to traverse
   Low → Medium → High → Ultra → Low.
3. Capture frames during the unready interval and after each effect set is ready; inspect render
   ownership and console output.
4. Expected: base rendering covers every unready interval, ready composer rendering is exclusive,
   and every original effect returns without black frames (AC-07 and AC-16).

### TS-05 — Real GLTF/PBR/HDRI re-suspension

1. Load the plaza fully, then call `resuspendAssets()` while idle.
2. Observe grass, bench/character models, Wave/action clips, and environment loading boundaries;
   capture the local fallback and recovered scene.
3. Open `?assetProbe=1` afterward as an independent loader sanity check and run
   `node scripts/verify-assets.mjs`.
4. Expected: only local fallbacks appear, no live disposal or whole-plaza fallback occurs, and all
   assets recover without errors (AC-09, AC-10, and AC-20).

### TS-06 — CSS, control mode, and StrictMode isolation

1. Toggle click/keyboard mode repeatedly during movement and inspect canvas class/key/computed
   visibility and background.
2. Compare a development cold mount with a production cold mount; then continue the active soak.
3. Expected: only the cursor class changes in ordinary control-mode use, StrictMode affects only
   development startup, and neither creates a recurring black mechanism (AC-11 and AC-18).

### TS-07 — Projection and minimap counters

1. Call `resetMetrics()`, stand still for five seconds, then walk for five seconds without zooming;
   save `getSnapshot()` after each interval.
2. Exercise wheel zoom, camera reset, and desktop/mobile viewport resize; verify projection values
   and framing visually.
3. Observe `minimapWrites` stationary and moving, and independently sample room movement traffic.
4. Expected: stable-zoom walking adds no projection updates, zoom/resize/reset still update, repeated
   stationary minimap writes stop, moving samples and network cadence remain unchanged (AC-12 and
   AC-13).

### TS-08 — Dedicated automated stability harness

1. With the dev stack running, execute
   `npx pnpm check:render --url http://localhost:5173/ --out docs/reviews/TASK-014/render-dev-after.json`.
2. With production preview running, execute
   `npx pnpm check:render --url http://127.0.0.1:4173/ --out docs/reviews/TASK-014/render-production-after.json`.
3. Use the corresponding `*-before.json` commands before behavior edits. Capture the required PNGs
   alongside each final JSON.
4. Expected: both final commands exit 0, all tiers recover, production uses no app debug global, and
   any failure produces a non-zero exit plus retained logs (AC-02 through AC-10 and AC-21).

### TS-09 — Matched production performance and draw calls

1. Before render-behavior edits, build/serve production and run this twice with `before` and run
   numbers `1`/`2`:

   ```sh
   env -u __NV_PRIME_RENDER_OFFLOAD -u __GLX_VENDOR_LIBRARY_NAME DRI_PRIME=0 \
     npx pnpm bench:fps --url http://127.0.0.1:4173/ --require-hardware \
     --tier low --tier medium --tier high --tier ultra --dpr 2 --adapter integrated \
     --out docs/reviews/TASK-014/bench-before-intel-run1.json
   ```

2. Add instrumentation-only dev draw-call capture at `?debugFps=1&renderStability=1`, then apply the
   fixes and repeat the production command with `after` filenames and run numbers.
3. Compare matched medians and apply the third-run/regression rule in FR-19. Record all raw runs,
   actual renderer, corrected calls, and objective projection/minimap deltas.
4. Expected: AC-15 holds and no unsupported claim is made about pre-existing FPS targets.

### TS-10 — Desktop/mobile visual and interaction pass

1. At 1440 × 900, capture every tier, then force context recovery and a composer cycle; open/close
   every panel and test zoom/movement/chat/control modes.
2. At 390 × 844, repeat Medium context recovery, composer cycling, zoom, movement, menu/panel use,
   and control-mode switching; capture the required mobile PNGs.
3. Expected: no black flash, visual/tier change, clipped HUD, focus regression, or unusable control;
   the scene recovers and the HUD remains usable (AC-16 and AC-17).

### TS-11 — Automated quality, asset, production, and container gates

1. Run the focused tests in AC-19, `node scripts/verify-assets.mjs`, and `npx pnpm check`.
2. Search the built output for all three debug markers and confirm zero matches; run production
   startup with and without `?renderStability=1`.
3. Rebuild with `podman compose up --build -d`, inspect `podman compose ps` and web/API/game-server
   health, then run the container `check` and `smoke` profiles and `podman compose down`.
4. Expected: every command exits 0, markers are absent, the real app/room works, and exact output is
   recorded; otherwise report the precise blocker rather than a pass (AC-19 through AC-22).

### TS-12 — Documentation and historical records

1. Update the three Engineering Manual paths in §14 with actual behavior, commands, and measured
   results; verify every no-change track and protected file.
2. Run `npx pnpm docs:check` and `npx pnpm format:check`, manually open changed internal links, and
   supply the evidence summary to the Orchestrator for `docs/tasks/TASK-014.md`.
3. Expected: all §14 fields are satisfied, documentation matches executable behavior, and historical
   records preserve their original evidence (AC-23 and AC-24).

## 13. Open questions and assumptions

### Open questions

- Which browser, GPU, graphics tier, and build produced the user's original blink? This is useful
  diagnostic context but non-blocking because all tiers, both builds, and both code-confirmed black
  paths are covered.
- Did the original event correlate with a context-loss event or a composer mount/rebuild? Only the
  instrumented run can answer this. If it remains unreproduced, the final report must say so rather
  than blocking the defensive fixes or claiming a unique root cause.
- Is `WEBGL_lose_context` exposed by the test browser, and is the reference hardware available for
  matched performance runs? Lack of either blocks the corresponding evidence criterion only and
  must be reported exactly; another browser/GPU cannot be presented as the same measurement.

### Assumptions

- The locked/installed R3F, postprocessing, and Three behavior inspected for this spec remains the
  implementation baseline; no dependency update is part of TASK-014.
- The existing local `AssetBoundary` fallbacks are the intended loading/error presentation. Removing
  only the redundant top-level boundary does not require a new fallback design or new player copy.
- A sky-colored, non-animated fallback is preferable to a black canvas during an unrenderable
  context-loss interval. It is a failure presentation, not a new art-directed gameplay state.
- The production preview on port 4173 remains offline. Its scene/render results are valid, but its
  chat path is local/demo and its results are not multiplayer performance evidence.
- Existing frame-time targets and known p95 misses remain as documented unless the new matched
  benchmark actually changes them; TASK-014 does not inherit or silently retune TASK-012.

### Risks and mitigations

| Risk                                                                             | Mitigation                                                                                                                                                            |
| -------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| The organic blink is too rare to reproduce reliably.                             | Keep ten-minute active soaks, but prove both fixes with deterministic forced tests; label the organic cause inconclusive when necessary.                              |
| The base-render gate accidentally double-renders or skips a frame.               | Fixed priority `1`/`2` ownership and layout-effect readiness cleanup; assert every readiness state and capture cold/rebuild sequences.                                |
| Removing blanket Suspense exposes an overlooked suspender.                       | Inventory every current loader in §2.2, retain all local boundaries, and force GLTF/PBR/HDRI re-suspension before approval.                                           |
| Context restoration races with another loss, StrictMode, or adapter replacement. | Generation/cancellation logic, valid-context plus two-frame reveal, focused unit tests, and browser canvas-identity checks.                                           |
| Rebuilding effects on restoration causes a second flash.                         | Keep the Canvas and assets mounted, use the base-render gate while the effects subtree is unready, and capture the restored effect output.                            |
| Hiding the lost canvas replaces black with a temporary sky-only view.            | This is the deliberate safe failure presentation; restoration is automatic and short in the forced test, and no permanent visual/tier change is made.                 |
| Performance numbers are noisy or contaminated by another GPU workload.           | Use isolated matched fresh runs, medians, a third-run rule, conservative regression bounds, and raw evidence; rely on objective counters for the small optimizations. |
| Dev metrics themselves alter renderer state or leak into production.             | Save/restore `autoReset` and camera methods, unsubscribe on cleanup, guard with `import.meta.env.DEV`, and search the production bundle.                              |
| Existing documented p95 misses are mistaken for TASK-014 regressions.            | Compare only matched before/after runs and retain existing limits; do not claim unrelated frame-time targets were fixed.                                              |

## 14. Documentation impact

- **Documentation required:** yes.
- **Reason:** This task changes render failure behavior, Suspense/composer ownership, development
  diagnostics, and measured performance guidance. Current engineering references must describe the
  executable behavior and verification, while the player-facing Game Codex and durable architecture
  remain unchanged.
- **Game Codex:** `docs/game/controls.md` — `none — no new control, context-loss UX, or player-facing
behavior is added`; `docs/game/hud.md` — `none — HUD structure and copy are unchanged`;
  `docs/game/systems.md` — `none — gameplay/network systems are unchanged`;
  `docs/game/art-bible.md` — `none — visual targets, palette, tier intent, and assets are unchanged`;
  `docs/game/README.md`, `docs/game/vision.md`, `docs/game/world.md`, `docs/game/characters.md`,
  `docs/game/content-voice.md`, `docs/game/roadmap.md` — `none — no player-facing design, narrative,
content, voice, or roadmap change`.
- **Engineering Manual:** `docs/technical/rendering-performance.md` — **update required** with the
  context-loss/restoration lifecycle, non-black CSS presentation, local Suspense inventory,
  priority-1/priority-2 readiness ownership, recovery-only effects rebuild, projection/minimap
  optimizations, corrected dev draw-call semantics, matched before/after measurements, and remaining
  limits. Add this spec and the new actual source paths to metadata and update `Last reviewed` only
  after verification. `docs/technical/testing.md` — **update required** with
  `contextLoss.test.ts`, `check:render`, the exact focused/full commands, forced dev/production
  scenarios, desktop/mobile manual coverage, and dated actual results. `docs/technical/development.md` —
  **update required** with `?renderStability=1`, `?debugFps=1&renderStability=1`, the local
  `check:render` usage, and production-preview constraints. `docs/technical/README.md` —
  `none — no new Engineering Manual entry point or reading-path change`;
  `docs/technical/architecture.md`, `docs/technical/networking.md`, `docs/technical/persistence.md`, `docs/technical/deployment.md` —
  `none — module/trust boundaries, protocols, persistence, and deployment are untouched`;
  `docs/technical/assets-licensing.md` — `none — no asset, license, or manifest change`;
  `docs/technical/agents-workflow.md`, `docs/technical/documentation.md` — `none — workflow/governance is unchanged`.
- **ADRs:** `docs/adr/ADR-0001-zero-cost-stack.md`, `docs/adr/ADR-0002-durable-objects-over-colyseus.md`, `docs/adr/ADR-0003-local-postgres-auth-shim.md`, `docs/adr/ADR-0004-debian-slim-workerd.md`, and `docs/adr/README.md` — `none — this is a reversible rendering bug
fix/local optimization within the approved stack, not a durable architecture, provider, cost,
security, persistence, deployment, or visual-direction decision`.
- **Templates/governance:** `docs/templates/spec.md`, `docs/technical/documentation.md`, `AGENTS.md`,
  `.opencode/agents/orchestrator.md`, `.opencode/agents/specifier.md`,
  `.opencode/agents/implementer.md`, `.opencode/agents/reviewer.md` — `none — the existing template,
four-role workflow, and documentation rules already cover this task`.
- **Root/project docs:** `README.md` — `none — setup and project overview do not change; optional
diagnostics belong in the Engineering Manual`; `THIRD_PARTY_NOTICES.md` — `none — no new dependency
or asset`; `package.json` is a tooling manifest, not documentation, and receives only the specified
  script; `docs/README.md` — `none — no new documentation entry point, ownership, source-of-truth, or
map change`; `docs/LIFE_SIMULATOR_AI_ARCHITECTURE.md` and `docs/art-direction.md` —
  `none — protected canonical content is explicitly out of scope`.
- **Historical records:** `docs/specs/TASK-014-render-stability.md` — **create with this specification**;
  preserve it as the in-flight scope record. `docs/tasks/TASK-014.md` — **Orchestrator update required**
  to reference this spec, record READY/implementation/review status, copy this documentation impact,
  and link results; the Implementer does not edit the Orchestrator-owned record.
  `docs/reviews/TASK-014/evidence.md` and the exact JSON/PNG artifacts listed in §7 — **Implementer
  creation required** with raw before/after evidence and limitations. No earlier task, spec, or review
  record is renamed, deleted, or rewritten.
- **Validation:** Run `npx pnpm docs:check` and `npx pnpm format:check` after the docs updates, and
  `npx pnpm check` for the complete gate. Manually verify all changed metadata paths and internal
  links, confirm the three updated Engineering Manual documents retain their required
  Purpose/Verification/Related sources sections, confirm the new evidence links resolve, and inspect
  the diff to prove the Game Codex, ADRs, templates/governance, root docs, canonical handbook, art
  direction, and earlier historical records were not changed. Record exact command results and manual
  checks in `docs/reviews/TASK-014/evidence.md`; the Reviewer independently verifies them.
