# TASK-014 — Render stability evidence

Evidence for [`docs/specs/TASK-014-render-stability.md`](../../specs/TASK-014-render-stability.md),
recorded on 2026-12-07 on branch `fix/render-stability`. The implementation closes the two
code-confirmed black-frame paths (composer-unready ownership and WebGL context-loss presentation) and
applies only the two approved CPU/React cleanups. The original intermittent organic blink is **not
uniquely reproduced or proven fixed**; the honest disposition and the captured evidence are below.

## Result summary

- **Context presentation/recovery (pass):** forced loss hides the canvas immediately with the
  non-animated lost-context class and exposes the sky on Low and every composer tier; restoration
  keeps the same canvas, tier, roster, and HUD, rebuilds only the effects subtree, and reveals after
  two valid frames. A no-restore hold stays on the sky with a live HUD and no reload/retry loop.
- **Composer ownership (pass):** a priority-1 base render owns every frame until the composer is
  ready; the priority-2 composer owns it afterwards. Dev draw-call samples during forced cycles show
  either base-only (~1,172 calls) or composer-only (~1,987–2,005) frames, never zero and never the
  sum. All cold-start frames were non-black.
- **Whole-plaza Suspense (removed):** the blanket boundary around `PlazaScene` is gone; every asset
  retains a nearer local boundary. Forced GLTF/texture/HDRI re-suspension showed local fallbacks and
  recovery without whole-scene blanking.
- **Optimizations (pass):** a stationary 5 s interval adds zero camera projection updates and zero
  minimap store writes; walking adds zero projection updates, moving minimap samples continue, and
  zoom/reset/resize still update the projection.
- **Matched performance (pass):** all four tiers are inside the regression bounds (average ≤ 10%,
  p95 ≤ 15%). The largest change is Medium p95 +1.2%.
- **Organic blink (inconclusive):** four ten-minute soaks were run (dev and production, before and
  after). No context event, canvas remount, composer/asset event, page error, or confirmed black
  interval was observed. Four single-frame black screenshots were retained across phases; each had a
  normal immediate re-capture (80 ms later) and live renderer counters where available. They are
  recorded as unconfirmed captures, not as a proven organic mechanism. The task does not claim the
  user's original blink is fixed.

## Environment

| Item               | Value                                                                                                   |
| ------------------ | ------------------------------------------------------------------------------------------------------- |
| Host OS            | Bazzite 45 (Fedora Kinoite), kernel `7.3.5-ogc3.1.fc45.x86_64`                                          |
| CPU                | Intel Core i9-14900HX, 32 threads                                                                       |
| Integrated GPU     | Intel Raptor Lake-S UHD Graphics, Mesa 26.3.1, OpenGL 4.6 / OpenGL ES 3.2                               |
| Discrete GPU       | NVIDIA GeForce RTX 5070 Laptop present; not used for matched runs                                       |
| Browser            | Chromium 159.0.8154.6 (Chrome for Testing, Playwright cache), `--headless=new`, ANGLE over Mesa GL      |
| Actual renderer    | `ANGLE (Intel, Mesa Intel(R) Graphics (RPL-S), OpenGL ES 3.2)`                                          |
| Node / pnpm        | Node 24.23.0 / pnpm 12.26.0 (direct `~/.local/share/pnpm/bin/pnpm`; the `npx pnpm` wrapper hangs here)  |
| Desktop viewport   | 1440 × 900 CSS, `deviceScaleFactor: 2`; canvas backing 1440×900 / 1800×1125 / 2160×1350 per tier        |
| Mobile viewport    | 390 × 844 CSS, `deviceScaleFactor: 2`; Medium canvas backing 487×1055                                   |
| Persisted settings | Tier detected Medium (hardwareConcurrency 32); adapter `integrated`; control mode switched as tested    |
| Dev build          | Compose stack (`web` on 5173, API 8787, game server 8788), room online                                  |
| Production build   | `vite preview` on 127.0.0.1:4173, room offline; scene/render evidence only, not multiplayer performance |
| Screenshot scale   | 1:1 CSS pixels (1440×900 desktop, 390×844 mobile)                                                       |

The production bundle hashes prove the measured builds: pre-fix `index-ehGZyLMw.js` (1,753.50 kB),
post-fix `index-CkNxyciT.js` (1,755.35 kB).

## Commands and exact results

`npx pnpm` hangs on this host. The direct pnpm 12.26.0 binary was used and is recorded exactly; the
`check:render` commands are otherwise identical to the spec.

| Command                                                                                                                                                                                                                                                                                                                     | Result                                                                                                          |
| --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| `node scripts/render-stability-check.mjs --url http://localhost:5173/ --out docs/reviews/TASK-014/render-dev-before.json`                                                                                                                                                                                                   | Wrote report; 91/100 checks; 2 raw black captures (0 confirmed); expected guard/optimization failures           |
| `node scripts/render-stability-check.mjs --url http://localhost:5173/ --out docs/reviews/TASK-014/render-dev-after.json`                                                                                                                                                                                                    | Wrote report; 104/104 checks; soak 0 raw black captures                                                         |
| `node scripts/render-stability-check.mjs --url http://127.0.0.1:4173/ --out docs/reviews/TASK-014/render-production-before.json`                                                                                                                                                                                            | Wrote report; 78/84 checks; the six expected context-presentation/optimization checks fail; 1 raw black capture |
| `node scripts/render-stability-check.mjs --url http://127.0.0.1:4173/ --out docs/reviews/TASK-014/render-production-after.json`                                                                                                                                                                                             | Wrote report; 84/84 checks; soak 0 raw black captures                                                           |
| `env -u __NV_PRIME_RENDER_OFFLOAD -u __GLX_VENDOR_LIBRARY_NAME DRI_PRIME=0 PATH="$HOME/.local/share/pnpm/bin:$PATH" pnpm bench:fps --url http://127.0.0.1:4173/ --require-hardware --tier low --tier medium --tier high --tier ultra --dpr 2 --adapter integrated --out docs/reviews/TASK-014/bench-before-intel-run1.json` | Four tiers measured; hardware renderer confirmed                                                                |
| Same command with `bench-before-intel-run2.json`                                                                                                                                                                                                                                                                            | Four tiers measured; hardware renderer confirmed                                                                |
| Same command with `bench-after-intel-run1.json`                                                                                                                                                                                                                                                                             | Four tiers measured; hardware renderer confirmed                                                                |
| Same command with `bench-after-intel-run2.json`                                                                                                                                                                                                                                                                             | Four tiers measured; hardware renderer confirmed                                                                |
| `PATH="$HOME/.local/share/pnpm/bin:$PATH" pnpm --filter @the-simsis/web exec vitest run src/game/settings/contextLoss.test.ts src/game/settings/GraphicsConfig.test.ts src/game/settings/rendererInfo.test.ts src/game/loaders/assetCache.test.ts`                                                                          | 4 files, 34 tests passed                                                                                        |
| `PATH="$HOME/.local/share/pnpm/bin:$PATH" pnpm test`                                                                                                                                                                                                                                                                        | 6 packages passed (web 170, game-config 77, validation 21 = 268)                                                |
| `node scripts/verify-assets.mjs`                                                                                                                                                                                                                                                                                            | 20 files, 11.57 MiB, all checks passed                                                                          |
| `PATH="$HOME/.local/share/pnpm/bin:$PATH" pnpm check`                                                                                                                                                                                                                                                                       | See “Quality gates” below                                                                                       |
| Production bundle marker search for `__simsisRenderStability`, `renderStability`, `RenderStabilityProbe`                                                                                                                                                                                                                    | 0 matches in the post-fix build                                                                                 |
| Production startup with and without `?renderStability=1&debugFps=1`                                                                                                                                                                                                                                                         | No debug global, no overlay, canvas present and non-black in both cases                                         |

## 2.2 Hypothesis dispositions with runtime evidence

| #   | Disposition                                                                                                                                                                                                                                                                                                                                                                                       |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | **Refuted as an organic cause; redundant boundary removed.** The blanket `PlazaScene` Suspense was removed. Forced `resuspendAssets()` produced only local fallbacks (fallback capture mean luminance 126.55) and recovered to the normal scene (145.32, sky fraction 0.011) without whole-plaza blanking. No soak capture was correlated with a Suspense or loader event.                        |
| 2   | **Code-confirmed hazard, fixed and instrumented; organic contribution inconclusive.** The composer-unready window previously had no render owner. The priority-1/priority-2 gate now owns every frame. Forced cycle draw-call samples were base-only (~1,172) or composer-only (~1,987–2,005), never 0 or the sum. No organic black capture correlated with a composer mount/rebuild.             |
| 3   | **Application presentation gap confirmed, closed; organic event not observed.** No `webglcontextlost`/`restored` event occurred in any ten-minute soak. Forced loss now hides the canvas and exposes the sky; before the fix this Chromium already composited a lost canvas as transparent/sky (mean 192–199), not black, so the browser-specific black-canvas path could not be reproduced here. |
| 4   | **Refuted as a spontaneous trigger.** Zero canvas remounts and zero adapter writes across all four soaks; canvas identity stayed `canvas-1`/`check-canvas-1` inside each page. Deliberate adapter cycling still remounts by design (see Adapter section).                                                                                                                                         |
| 5   | **Refuted for recurring post-mount blinks.** Development StrictMode replay cannot explain the production soak. No recurring recovery chain was observed; no StrictMode removal was made.                                                                                                                                                                                                          |
| 6   | **Refuted as a CSS black exposure.** `.scene-layer` is transparent; the sky comes from `html`/`body`/`.app-root`. Control-mode switching changes only the wrapper cursor class; canvas visibility, identity, and background stayed unchanged. The new lost-context class has no transition/animation.                                                                                             |
| 7   | **Two inefficiencies confirmed and fixed.** Stationary 5 s pre-fix added 197 projection updates and 33 minimap writes; post-fix adds 0 and 0. Walking adds 0 projection updates, moving minimap samples continue, and zoom/reset/resize still update the projection.                                                                                                                              |
| 8   | **Refuted as a cache/black-frame source.** No production cache eviction caller exists; procedural textures are memoized/synchronous. Forced per-path re-suspension recovered without disposal or whole-scene blanking.                                                                                                                                                                            |

## Organic soak coverage

All soaks are ten active minutes at the detected default Medium tier, `integrated`, with walking in
both control modes, wheel zoom, chat, every panel, click-to-run, LOD movement, and a 1 Hz center
screenshot sampler. A black sample is re-captured immediately (80 ms) and, in dev, accompanied by the
corrected draw-call/FPS overlay.

| Phase                    | Samples | Raw black captures | Confirmed black intervals | Context events | Canvas remounts | Page errors | Browser exceptions |
| ------------------------ | ------- | ------------------ | ------------------------- | -------------- | --------------- | ----------- | ------------------ |
| Dev before               | 494     | 2                  | 0                         | 0              | 0               | 0           | 0                  |
| Dev after                | 496     | 0                  | 0                         | 0              | 0               | 0           | 0                  |
| Production before        | 490     | 1                  | 0                         | 0              | 0               | 0           | 0                  |
| Production after         | 490     | 0                  | 0                         | 0              | 0               | 0           | 0                  |
| Earlier production after | 490     | 1                  | 0                         | 0              | 0               | 0           | 0                  |

Reports: [`render-dev-before.json`](./render-dev-before.json),
[`render-dev-after.json`](./render-dev-after.json),
[`render-production-before.json`](./render-production-before.json), and
[`render-production-after.json`](./render-production-after.json).

### Captured black samples

All four captures show the WebGL scene layer black with the DOM name tags/speech bubbles still
visible. At each capture `contextLost` was false, the lost-context class was absent, the canvas
identity was unchanged, no panel was open, and there were no lifecycle events. The nearest activity
was `walk-forward` in every case. An immediate second capture was normal, and the dev overlay showed
active rendering:

| Phase / time                | First capture          | Second capture (80 ms) | Draw calls / FPS | Nearest activity | Image                                        |
| --------------------------- | ---------------------- | ---------------------- | ---------------- | ---------------- | -------------------------------------------- |
| Dev before / 73.4 s         | mean 2.98, black 98.1% | mean 180.84            | 1,993 / 39.1     | `walk-forward`   | [`soak-black-59.png`](./soak-black-59.png)   |
| Dev before / 475.8 s        | mean 3.08, black 98.0% | mean 180.67            | 2,023 / 37.4     | `walk-forward`   | [`soak-black-382.png`](./soak-black-382.png) |
| Production before / 401.2 s | mean 2.76, black 98.5% | mean 182.67            | not exposed      | `walk-forward`   | [`soak-black-324.png`](./soak-black-324.png) |
| Production after / 557.6 s  | mean 2.68, black 98.6% | mean 182.58            | not exposed      | `walk-forward`   | [`soak-black-450.png`](./soak-black-450.png) |

**Disposition:** these are **single-frame captures, not confirmed black intervals**. They recurred
before and after the fix, only during high-load walking, with no context/composer/asset correlation,
and each had a normal immediate re-capture. This evidence cannot distinguish a compositor/readback
capture artifact from a one-frame render gap. The organic user blink therefore remains
**inconclusive**, and the task does not claim it is fixed. The canonical final dev and production
soaks recorded zero raw black captures; the earlier production-after run retained one for honesty.

## Forced context loss and restoration

Forced loss calls `WEBGL_lose_context` through the dev probe (dev) or directly on the existing canvas
(production), waits 250 ms, captures, restores through the retained extension, and waits for
`!isContextLost()` plus the two-frame reveal. Canvas identities are the check-side instrumentation
ids; the dev snapshot id is shown where available.

| Tier   | Pre-fix visibility | Pre-fix loss mean / sky | Post-fix visibility / class | Post-fix loss mean / sky | Post-fix restored mean | Canvas identity |
| ------ | ------------------ | ----------------------- | --------------------------- | ------------------------ | ---------------------- | --------------- |
| Low    | visible            | 198.64 / 0.802          | hidden / present            | 198.64 / 0.802           | 110.71                 | 1 → 1           |
| Medium | visible            | 198.64 / 0.801          | hidden / present            | 198.64 / 0.801           | 145.30                 | 1 → 1           |
| High   | visible            | 198.64 / 0.801          | hidden / present            | 198.64 / 0.801           | 145.51                 | 1 → 1           |
| Ultra  | visible            | 198.64 / 0.801          | hidden / present            | 198.64 / 0.801           | 144.12                 | 1 → 1           |

Production loss means were 192.22 with sky 0.762/0.762/0.762/0.762. In both builds the pre-fix
browser composited the lost context as transparent/sky on this host, so the failure was the missing
application policy (no immediate hidden class), not a reproduced black canvas. Post-fix snapshots
reported `graphics` unchanged, `graphicsAdapter` unchanged, `controlMode` unchanged, the same canvas
id, and the same renderer label after restoration. The no-restore hold on High stayed
`visibility: hidden`, class present, HUD/chat live, mean 198.64, and no page error. The 250 ms
`context-lost.png` and the restored `context-restored.png` are the canonical final dev captures;
`context-lost-hold.png` is the no-restore hold. Mobile Medium behaved the same (hidden at loss, same
id, visible and non-black after restoration).

## Composer and render-ownership evidence

Cold-start captures at four offsets after the canvas appeared were all non-black on every tier
(before and after). The final dev cold-frame means were Low `198.94/127.48/110.46/110.53`, Medium
`198.94/145.17/145.15/145.13`, High `145.38/145.42/145.28/145.42`, and Ultra
`138.11/144.01/144.04/143.96`; production ranges were 108.4–192.4. The first frame is the sky, then
the lit scene; neither is black.

The corrected dev draw-call counter (one completed frame, all scene/shadow/composer passes) produced:

| Tier   | Steady calls | Steady samples (8 × 250 ms) | Cycle samples (base/composer)               |
| ------ | ------------ | --------------------------- | ------------------------------------------- |
| Low    | 1,187        | 1,174–1,185                 | 1,171–1,184 (base only; no composer)        |
| Medium | 2,007        | 1,989–1,999                 | 1,945–1,987 and one 1,172 base handoff      |
| High   | 1,989        | 1,985–1,989                 | 1,979–2,025                                 |
| Ultra  | 1,995        | 1,989                       | 1,172 base handoff and 1,987–1,988 composer |

No sample was zero and none approached the ~3,200-call sum of both paths, so each sampled frame had
exactly one rendering owner. One High and one Ultra cycle screenshot caught the sky (mean 198.64,
non-black) during the DPR/size repaint; the following capture and all post-cycle checks were the
normal scene. Composer cycles restored the exact tier and never lost the canvas identity.
`composer-rebuild.png` is the canonical valid post-cycle capture.

## Forced asset re-suspension

`resuspendAssets()` cleared the existing GLTF paths, the array-keyed grass PBR texture entry, and the
environment entry, then toggled and restored control mode. The immediate `asset-resuspended.png`
capture shows local loading fallbacks (mean 126.55); the scene recovered to mean 145.32, sky fraction
0.011, with `graphics: medium` and `controlMode: click` restored. No live geometry/material/texture
disposal ran, no graphics tier changed, and no whole-plaza blank or loader error appeared. The
independent asset verifier still reports 20 files / 11.57 MiB.

## Control-mode, panel, and resize isolation

| Measurement                        | Result                                                                       |
| ---------------------------------- | ---------------------------------------------------------------------------- |
| Wrapper class, click → keyboard    | `scene-canvas scene-canvas--click` → `scene-canvas`                          |
| Wrapper class, keyboard → click    | `scene-canvas` → `scene-canvas scene-canvas--click`                          |
| Canvas element id                  | `check-canvas-1` in all three states                                         |
| Canvas computed visibility         | `visible` in all three states                                                |
| `.scene-layer` computed background | `rgba(0, 0, 0, 0)` in all states (sky is on `html`/`body`/`.app-root`)       |
| Panels opened/closed               | 9 (missions, friends, shop, map, home, avatar, map, notifications, settings) |
| Post-panel visibility / capture    | visible, mean 113.65, not black                                              |
| Desktop resize                     | 1280 × 800 and back to 1440 × 900; same canvas, no black                     |

## Projection and minimap counters

The dev probe wraps `camera.updateProjectionMatrix` and counts `localPosition` reference changes;
`resetMetrics()` zeroes both. Both runs used keyboard control for the walk.

| Interval                  | Before projection / minimap | After projection / minimap |
| ------------------------- | --------------------------- | -------------------------- |
| Reset + 0.5 s initial     | 20 / 3                      | 0 / 0                      |
| Stationary 5 s            | 217 / 36 (Δ +197 / +33)     | 0 / 0 (Δ 0 / 0)            |
| Walking 5 s (no zoom)     | 411 / 72 (Δ +194 / +36)     | 0 / 24 (Δ 0 / +24)         |
| Wheel zoom                | 445                         | 33                         |
| Camera reset              | 461                         | 34                         |
| Viewport resize 1440→1280 | 489                         | 61                         |

The stationary minimap writes stopped after the first sample; moving samples continued with the
existing 0.14 s clock and current XZ. The 10 Hz network send and chat submit path were not changed.
The dev overlay/counter saves and restores `gl.info.autoReset`; production contains no FPS/probe
activation.

## Matched performance

Two isolated fresh runs per phase, same host, Chromium 159.0.8154.6, 1440 × 900 CSS, DPR 2,
`integrated`, `--require-hardware`, all four tiers, 30 s walk/chat/zoom, no concurrent GPU workload.
Medians (raw values in parentheses) and deltas:

| Tier   | Before avg (run1/run2) | After avg (run1/run2) | Δ avg | Before p95 (run1/run2) | After p95 (run1/run2) | Δ p95 |
| ------ | ---------------------- | --------------------- | ----- | ---------------------- | --------------------- | ----- |
| Low    | 60.0 (60.0/60.0)       | 60.0 (60.0/60.0)      | 0.0%  | 18.6 (18.6/18.6)       | 18.6 (18.6/18.6)      | 0.0%  |
| Medium | 40.5 (40.4/40.6)       | 40.35 (40.4/40.3)     | −0.4% | 28.6 (28.7/28.5)       | 28.95 (28.9/29.0)     | +1.2% |
| High   | 25.7 (25.8/25.6)       | 25.85 (25.9/25.8)     | +0.6% | 43.9 (43.6/44.2)       | 43.55 (43.2/43.9)     | −0.8% |
| Ultra  | 21.0 (21.0/21.0)       | 21.05 (21.2/20.9)     | +0.2% | 53.6 (53.3/53.9)       | 53.65 (53.2/54.1)     | +0.1% |

Both regression bounds hold (average ≤ 10%, p95 ≤ 15%), so no third run was required. This does not
claim any pre-existing p95 target was fixed: Intel High/Ultra still miss 16.67 ms, and the existing
TASK-005 targets and historical matrix remain as documented. Draw-call steady samples changed only
within noise: before 1,187 / 1,999 / 1,989 / 1,993; after 1,187 / 2,007 / 1,989 / 1,995.

The raw runs are [`bench-before-intel-run1.json`](./bench-before-intel-run1.json),
[`bench-before-intel-run2.json`](./bench-before-intel-run2.json),
[`bench-after-intel-run1.json`](./bench-after-intel-run1.json), and
[`bench-after-intel-run2.json`](./bench-after-intel-run2.json).

## Adapter replacement and StrictMode boundaries

The ten-minute soaks recorded zero adapter writes and zero Canvas remounts. Deliberate adapter
cycling was tested separately (opt-in `--adapter-cycle`, `--soak-minutes 0`):

| Build             | Remount ids                  | Adapter checks | Probe after remount | HUD/room | Result                                                                   |
| ----------------- | ---------------------------- | -------------- | ------------------- | -------- | ------------------------------------------------------------------------ |
| Dev after         | `check-canvas-1 → 2 → 3 → 4` | 3/3 pass       | present             | intact   | Each remount visible, non-black (mean ≈145.2), persisted adapter correct |
| Production before | `check-canvas-1 → 2 → 3 → 4` | 3/3 pass       | absent (correct)    | intact   | Same recovery; pre-existing remount exception present                    |
| Production after  | `check-canvas-1 → 2 → 3 → 4` | 3/3 pass       | absent (correct)    | intact   | Same recovery; pre-existing remount exception present                    |

All three opt-in runs logged three `NotFoundError: removeChild` console exceptions from React 19/R3F
during the deliberate Canvas remount. The same exceptions occur in the pre-fix production build, so
they are pre-existing and not introduced by TASK-014. Deliberate adapter remount behavior is
explicitly preserved by the spec; the adapter checks themselves pass. Reports:
[`adapter-cycle-dev-after.json`](./adapter-cycle-dev-after.json),
[`adapter-cycle-production-before.json`](./adapter-cycle-production-before.json), and
[`adapter-cycle-production-after.json`](./adapter-cycle-production-after.json).

Development StrictMode caused startup replay only; no recurring loss/recovery chain, remount, or
soak event occurred.

## Visual checks

Canonical final captures come from the final dev-after stability run; the `*-before.png` copies are
the pre-fix production baseline. All desktop captures are 1440 × 900; mobile captures are 390 × 844.

- [`desktop-low.png`](./desktop-low.png), [`desktop-medium.png`](./desktop-medium.png),
  [`desktop-high.png`](./desktop-high.png), [`desktop-ultra.png`](./desktop-ultra.png): scene
  composition, shadows, HDRI policy, Bloom/SSAO/Vignette/ACES per tier; `GraphicsConfig.ts` and
  `docs/art-direction.md` have no diff.
- [`context-lost.png`](./context-lost.png): sky fallback during forced loss, HUD live.
- [`context-restored.png`](./context-restored.png): same canvas/tier after restoration.
- [`composer-rebuild.png`](./composer-rebuild.png): valid scene during/after a forced composer cycle.
- [`asset-resuspended.png`](./asset-resuspended.png): local fallbacks during forced asset suspension.
- [`mobile-medium.png`](./mobile-medium.png) and
  [`mobile-context-restored.png`](./mobile-context-restored.png): mobile Medium and recovery.
- Pre-fix copies: [`context-lost-before.png`](./context-lost-before.png),
  [`context-restored-before.png`](./context-restored-before.png),
  [`composer-rebuild-before.png`](./composer-rebuild-before.png), and
  [`asset-resuspended-before.png`](./asset-resuspended-before.png). The desktop/mobile composition
  was unchanged; their pre-fix analyses remain in the baseline JSON.

## Quality gates

| Gate                                                         | Result                                                                                |
| ------------------------------------------------------------ | ------------------------------------------------------------------------------------- |
| Focused AC-19 vitest                                         | 4 files / 34 tests passed (exact command above)                                       |
| `PATH="$HOME/.local/share/pnpm/bin:$PATH" pnpm test`         | 6 packages, 268 tests passed                                                          |
| `PATH="$HOME/.local/share/pnpm/bin:$PATH" pnpm typecheck`    | 6 packages successful                                                                 |
| `PATH="$HOME/.local/share/pnpm/bin:$PATH" pnpm lint`         | Exit 0                                                                                |
| `PATH="$HOME/.local/share/pnpm/bin:$PATH" pnpm check`        | Exit 0: format, docs, lint, typecheck, 268 tests, all workspace builds                |
| `node scripts/verify-assets.mjs`                             | 20 files, 11.57 MiB, all checks passed                                                |
| Production bundle markers                                    | 0 matches for `__simsisRenderStability`, `renderStability`, `RenderStabilityProbe`    |
| Production startup without the flag                          | Canvas present, no global, no overlay                                                 |
| Production startup with `?renderStability=1&debugFps=1`      | Canvas present, no global, no overlay                                                 |
| `podman compose up --build -d` + health                      | db healthy, migrate exit 0, web 200, API 200, game server 200                         |
| `podman compose --profile test run --rm check`               | Exit 0; 3 workspace build tasks successful; 0 cached                                  |
| `podman compose --profile test run --rm smoke`               | Exit 0; “Container smoke passed” (room, emote/sit/collision/rate-limit checks)        |
| `PATH="$HOME/.local/share/pnpm/bin:$PATH" pnpm docs:check`   | `docs:check: OK (84 docs, 696 internal links, 10 external links skipped, 0 warnings)` |
| `PATH="$HOME/.local/share/pnpm/bin:$PATH" pnpm format:check` | `All matched files use Prettier code style!`                                          |

`podman compose ps` after the rebuild showed `the-simsis-db-1`, `the-simsis-api-1`,
`the-simsis-game-server-1`, and `the-simsis-web-1` up; the one-shot `migrate` service exited 0 before
the application services started. The stack was stopped with `podman compose down` (volume kept) at
the end of the work; the ports were left free.

## Documentation updated / verified no change

Updated in the same change: [`rendering-performance.md`](../../technical/rendering-performance.md),
[`testing.md`](../../technical/testing.md), [`development.md`](../../technical/development.md), and
this evidence set. Verified no change (no player-facing, protocol, persistence, architecture, or
visual-direction change): all Game Codex chapters, all ADRs and the ADR index, templates/governance,
`docs/README.md`, root `README.md`, `THIRD_PARTY_NOTICES.md`, the canonical
`docs/LIFE_SIMULATOR_AI_ARCHITECTURE.md`, `docs/art-direction.md`, `docs/reference/**`, and all
earlier task/spec/review records. `package.json` gained only the `check:render` script; the lockfile,
dependency manifests, compose/Containerfile, CI, Workers, shared packages, stores, net code, and
Supabase files have no diff.

## Known limitations and deviations

- **Organic blink not proven.** No correlated organic interval was reproduced; the four single-frame
  black captures are unconfirmed and recur before and after the fix. The task does not claim the
  user's original event is fixed.
- **Context-loss black canvas not reproduced on this browser/GPU.** Chromium 159 with the Intel Mesa
  stack composited a lost context as transparent/sky even before the guard; the fix still guarantees
  the non-animated sky presentation and in-place recovery on every tier.
- **Pre-existing adapter-remount exception.** Three React 19/R3F `removeChild` console exceptions
  occur during deliberate adapter remounts in both pre-fix and post-fix builds. The remount contract
  is explicitly out of scope; the opt-in adapter harness exits non-zero while its checks pass.
- **Forced-cycle sky repaint.** One High and one Ultra forced-cycle screenshot captured the sky (not
  black) during a DPR/size repaint; the following frame and all steady samples were normal.
- **Headless hardware.** All runs used headless Chromium on the Intel iGPU with hardware renderer
  verification. The NVIDIA GPU was present but not used for matched runs; no software renderer was
  accepted for the performance verdict.
- **Dev-server console noise.** React 19 reports “synchronously unmount a root” console errors during
  development Canvas teardown; they are dev-only and do not occur in the production soak
  (0 exceptions).
- **Evidence screenshot provenance.** Canonical PNG names are from the final dev-after run; the
  `*-before.png` copies are the pre-fix production baseline. Per-run screenshot analyses are embedded
  in the JSON reports, so numeric claims remain attributable even when a PNG name is reused.
- **`npx pnpm` wrapper.** It hangs on this host; direct pnpm 12.26.0 was used for every command. The
  app/test results are unaffected.

## Acceptance criteria

| AC    | Status           | Evidence / note                                                                                                                                       |
| ----- | ---------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| AC-01 | Pass             | Matched soaks, environment, lifecycle logs, and all eight dispositions above. Organic non-reproduction and captured outliers recorded.                |
| AC-02 | Pass             | Probe exposes all §8 operations; absent without the flag and in production.                                                                           |
| AC-03 | Pass             | Low and every composer tier hide immediately and expose sky; `context-lost.png`, no black/HUD teardown.                                               |
| AC-04 | Pass             | Same canvas id, tier, adapter, roster, HUD; effects-only revision rebuild.                                                                            |
| AC-05 | Pass             | `contextLoss.test.ts` covers races/cleanup; two-frame reveal; label refreshed; adapter path documented with pre-existing exception.                   |
| AC-06 | Pass             | High no-restore hold: hidden/sky for 2 s, HUD live, no reload/retry/error.                                                                            |
| AC-07 | Pass             | Cold frames non-black; cycle draw-call samples show base-only or composer-only, never 0/sum; `composer-rebuild.png`.                                  |
| AC-08 | **Inconclusive** | Final canonical soaks had no black captures; one earlier post-fix run captured one unconfirmed black; no correlation; organic blink not proven fixed. |
| AC-09 | Pass             | Blanket Suspense removed; local boundaries retained; forced re-suspension local-only.                                                                 |
| AC-10 | Pass             | GLTF/grass/HDRI re-suspension recovered without disposal/tier change; `asset-resuspended.png`.                                                        |
| AC-11 | Pass             | Control mode changes only the wrapper cursor class; canvas id/visibility/background stable; no transition.                                            |
| AC-12 | Pass             | Stationary/walking 5 s add 0 projection updates; zoom/reset/resize still update.                                                                      |
| AC-13 | Pass             | Stationary minimap writes stop; moving samples continue; 10 Hz/chat unchanged.                                                                        |
| AC-14 | Pass             | Corrected all-pass calls; `autoReset` saved/restored; production has no debug activation.                                                             |
| AC-15 | Pass             | Two hardware runs per phase; medians inside 10%/15% bounds; all raw runs retained.                                                                    |
| AC-16 | Pass             | Desktop tier PNGs match the pre-fix composition; config/art direction unchanged.                                                                      |
| AC-17 | Pass             | Desktop/mobile loss, restore, composer, movement, zoom, panels, modes all usable; required PNGs present.                                              |
| AC-18 | Pass             | No spontaneous adapter write/remount; deliberate remount recovers each adapter; pre-existing exception recorded.                                      |
| AC-19 | Pass             | Focused command: 4 files / 34 tests, exit 0.                                                                                                          |
| AC-20 | Pass             | `pnpm check`, asset verifier, container check/smoke; outputs below.                                                                                   |
| AC-21 | Pass             | Zero bundle markers; production startup with/without flag has no global/overlay; Workers untouched.                                                   |
| AC-22 | Pass             | Scope audit: no dependency/lockfile/protocol/store/i18n/migration/infrastructure/handbook/art-direction change.                                       |
| AC-23 | Pass             | This evidence links every required artifact and exact result.                                                                                         |
| AC-24 | Pass             | §14 documents updated; `docs:check` and `format:check` recorded below.                                                                                |

## Artifact index

- Reports: [`render-dev-before.json`](./render-dev-before.json),
  [`render-dev-after.json`](./render-dev-after.json),
  [`render-production-before.json`](./render-production-before.json),
  [`render-production-after.json`](./render-production-after.json).
- Benchmarks: [`bench-before-intel-run1.json`](./bench-before-intel-run1.json),
  [`bench-before-intel-run2.json`](./bench-before-intel-run2.json),
  [`bench-after-intel-run1.json`](./bench-after-intel-run1.json),
  [`bench-after-intel-run2.json`](./bench-after-intel-run2.json).
- Adapter opt-in: [`adapter-cycle-dev-after.json`](./adapter-cycle-dev-after.json),
  [`adapter-cycle-production-before.json`](./adapter-cycle-production-before.json),
  [`adapter-cycle-production-after.json`](./adapter-cycle-production-after.json).
- Required captures: [`context-lost.png`](./context-lost.png),
  [`context-restored.png`](./context-restored.png), [`composer-rebuild.png`](./composer-rebuild.png),
  [`asset-resuspended.png`](./asset-resuspended.png), [`desktop-low.png`](./desktop-low.png),
  [`desktop-medium.png`](./desktop-medium.png), [`desktop-high.png`](./desktop-high.png),
  [`desktop-ultra.png`](./desktop-ultra.png), [`mobile-medium.png`](./mobile-medium.png),
  [`mobile-context-restored.png`](./mobile-context-restored.png).
- Organic outliers: [`soak-black-59.png`](./soak-black-59.png),
  [`soak-black-324.png`](./soak-black-324.png), [`soak-black-382.png`](./soak-black-382.png),
  [`soak-black-450.png`](./soak-black-450.png); no-restore hold:
  [`context-lost-hold.png`](./context-lost-hold.png).
