# Testing

> **Status:** living
> **Owner:** qa
> **Last reviewed:** 2026-12-15
> **Source of truth:** `package.json`, `turbo.json`
> **Related spec:** `docs/specs/TASK-001-completion.md`, `docs/specs/TASK-003-character-selection.md`, `docs/specs/TASK-003-visual-upgrade.md`, `docs/specs/TASK-004-documentation-system.md`, `docs/specs/TASK-005-performance-optimization.md`, `docs/specs/TASK-009-interaction-system.md`, `docs/specs/TASK-011-remote-emotes-and-action-motion.md`, `docs/specs/TASK-014-render-stability.md`, `docs/specs/TASK-015-fullscreen-and-contextmenu.md`, `docs/specs/TASK-016-visual-fidelity.md`, `docs/specs/TASK-017-prop-fidelity.md`, `docs/specs/TASK-019-glb-foliage-props.md`, `docs/specs/TASK-041-life-sim-realism.md`, `docs/specs/TASK-042-mall-atrium-redesign.md`, `docs/specs/TASK-043-photoreal-textures-plaza-rebuild.md`, `docs/specs/TASK-055-needs-system.md`
> **Related code:** `packages/game-config/src/shop.test.ts`, `apps/web/src/shop/shopApi.test.ts`, `scripts/prepare-glb-foliage-props.mjs`, `scripts/test-prepare-glb-foliage-props.mjs`, `apps/web/src/game/scene/glbModels.test.ts`, `apps/web/src/game/scene/foliage.test.ts`, `apps/web/src/game/loaders/assetManifest.test.ts`, `apps/web/src/game/dev/renderStats.test.ts`, `apps/web/src/game/scene/InstancedGLB.tsx`, `apps/web/src/game/loaders/StagedGLB.tsx`, `scripts/verify-assets.mjs`, `packages/game-config/src/world.test.ts`, `packages/game-config/src/interactables.test.ts`, `apps/web/src/game/scene/actionStateMachine.test.ts`, `apps/web/src/game/interactions/actionExecutor.test.ts`, `apps/web/src/game/scene/characterAnimation.test.ts`, `apps/web/src/state/speechBubbles.test.ts`, `apps/web/src/game/settings/GraphicsConfig.test.ts`, `apps/web/src/game/settings/rendererInfo.test.ts`, `apps/web/src/game/settings/contextLoss.test.ts`, `scripts/render-stability-check.mjs`, `apps/web/src/game/systems/sceneContextMenu.test.ts`, `apps/web/src/ui/hud/useFullscreen.test.ts`, `apps/web/src/game/scene/trafficGeometry.test.ts`, `apps/web/src/game/loaders/pbrTextureLifetime.test.ts`, `apps/web/src/game/scene/propMaterials.test.ts`, `apps/web/src/game/scene/geometryUV.test.ts`, `scripts/test_prepare_prop_fidelity_assets.py`, `apps/web/src/game/scene/mall/mallMaterials.test.ts`, `apps/web/src/game/scene/plazaDetailGeometry.test.ts`, `apps/web/src/game/dev/MallProbe.tsx`, `apps/web/src/game/dev/PlazaProbe.tsx`

## Purpose

Describe the test layers that exist, the commands that run them, the checks that are still manual,
and what to add when a change touches UI, networking, persistence, rendering, or documentation. A
passing command is evidence; a claim without a command is not.

## Test layers

| Layer                    | What it covers                                                                                                                                     | Where it runs                           |
| ------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------- |
| Shared unit tests        | World bounds, prop colliders, seated separation geometry, move budget, step clamp, palette/preset normalization.                                   | Vitest in `packages/game-config`        |
| Interaction catalog      | Bench catalog, per-action/per-seat geometry, contact search, validation rules, synthetic chair, click hit testing.                                 | Vitest in `packages/game-config`        |
| Validation tests         | Join/move/profile/chat/action schemas, character enum/default, invalid indexes, server payloads.                                                   | Vitest in `packages/validation`         |
| Web data tests           | HUD fixtures, locale parity, 33 selectable avatar options, category coverage.                                                                      | Vitest in `apps/web`                    |
| Asset manifest tests     | Path uniqueness (44), attribution, required clips, texture fallback, provenance, shared variant paths, resolution selection.                       | Vitest in `apps/web`                    |
| Traffic geometry tests   | Six merged car batches, attribute schemas, tier triangle caps, detail parts, palette, legacy motion/wrap samples, shadow casters.                  | Vitest in `apps/web`                    |
| Foliage tests            | 90 cluster layout, card dimensions, 90/45/0 LOD selection, hysteresis, core scales, palette, authored coverage ratios, card geometry.              | Vitest in `apps/web`                    |
| Texture lifetime tests   | Shared-URL retain/release, zero-user eviction, out-of-order cleanup, re-retain after eviction, whole-asset retirement.                             | Vitest in `apps/web`                    |
| Render stats tests       | Texture de-duplication, RGBA8 + 4/3 mip estimate, cube faces, scene enumeration, snapshot assembly.                                                | Vitest in `apps/web`                    |
| TASK-016 probe/lifecycle | 24-file decode, zero probe errors, per-map fallback, tier swaps, context restoration, remounts.                                                    | Dev browser + `docs/reviews/TASK-016`   |
| Character runtime tests  | Clip thresholds/hold/fallback, action mapping, retarget/remap, mesh classification, tinting.                                                       | Vitest in `apps/web`                    |
| Graphics config tests    | Four-tier table, frozen configs, persisted-value guard, adapter mapping/guard.                                                                     | Vitest in `apps/web`                    |
| Renderer info tests      | Parser fallback, external store notification.                                                                                                      | Vitest in `apps/web`                    |
| Render lifecycle tests   | Duplicate loss/restore, loss-during-restore, two-frame reveal, stale-frame cancellation, unmount cleanup, inherited hidden state.                  | Vitest in `apps/web`                    |
| Click-to-move tests      | Screen-to-world orthographic unprojection and distance helpers.                                                                                    | Vitest in `apps/web`                    |
| Interaction state tests  | Room action map, observation time, generic occupancy, stale timestamps, speech bubble cap/expiry, seated prediction, source-window transitions.    | Vitest in `apps/web`                    |
| Render stability probe   | Forced context loss/restoration, composer cold cycles, asset re-suspension, projection/minimap counters, screenshot/black analysis.                | `scripts/render-stability-check.mjs`    |
| Type checks              | Strict TypeScript across six workspace packages.                                                                                                   | `tsc --noEmit` per package              |
| Production build         | Vite bundle plus `wrangler deploy --dry-run` for both Workers.                                                                                     | Turborepo                               |
| Formatting and lint      | Prettier and ESLint across project-owned files, with limits of complexity, length and nesting that only shrink.                                    | Root scripts                            |
| Container smoke          | Web/API/game-server health, join, emotes, sit → immediate stand, late-join seat/approach state, two seats, disconnect-free, collision, rate limit. | `scripts/container-smoke.mjs`           |
| Browser interaction      | Desktop/mobile menu, source-window sit/stand, remote Wave/Talk mixer + NPC exclusion, active clips, badge, bubble, two-tab seat visibility.        | `scripts/browser-interaction-check.mjs` |
| Container gate           | The full `pnpm check` inside the application image.                                                                                                | Compose `check` profile                 |
| Documentation check      | Required files, metadata, links, indexes, templates, spec section 14, secrets.                                                                     | `scripts/check-docs.mjs` (TASK-004)     |
| Manual visual and a11y   | Responsive layout, panels, focus, contrast, reduced motion, locale switching, characters, graphics.                                                | Browser evidence under `docs/reviews`   |

## Current suites

The 2026-12-07 run is the dated source for these counts; do not treat them as a permanent contract.

| File                                                                                                                                                                   | Focus                                                                                                                                       | Tests |
| ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- | ----- |
| [`world.test.ts`](../../packages/game-config/src/world.test.ts)                                                                                                        | Bounds, prop blockers, derived bench colliders, café table rims, spawn walkability, seated segment checks.                                  | 11    |
| [`gameplay.test.ts`](../../packages/game-config/src/gameplay.test.ts)                                                                                                  | Time-authoritative movement, 10 Hz snapshots, catch-up cap, budget, emote cooldown.                                                         | 13    |
| [`interactables.test.ts`](../../packages/game-config/src/interactables.test.ts)                                                                                        | Bench catalog, seat poses, contact search, overlapping click radii, free-seat choice, transforms, validation, synthetic chair.              | 20    |
| [`actions.test.ts`](../../packages/game-config/src/actions.test.ts)                                                                                                    | Execution modes, clip roles, source phase windows, guards, derived clip union.                                                              | 8     |
| [`characters.test.ts`](../../packages/game-config/src/characters.test.ts)                                                                                              | Preset union, default, guard, and label keys.                                                                                               | 4     |
| [`palette.test.ts`](../../packages/game-config/src/palette.test.ts)                                                                                                    | Legacy/missing/invalid `characterModel` normalization and index clamping.                                                                   | 6     |
| [`pathfinding.test.ts`](../../packages/game-config/src/pathfinding.test.ts)                                                                                            | Grid invariants, open/collider/L-shape paths, corner cutting, unreachable targets, snap, benchmark (p95 < 5 ms locally; CI envelope below). | 15    |
| [`index.test.ts`](../../packages/validation/src/index.test.ts)                                                                                                         | Valid/invalid joins, enum default, strict keys, server messages, emotes, actions.                                                           | 21    |
| [`data.test.ts`](../../apps/web/src/ui/data.test.ts)                                                                                                                   | Locale parity, fixtures, friend presets, 63-option count.                                                                                   | 5     |
| [`assetManifest.test.ts`](../../apps/web/src/game/loaders/assetManifest.test.ts)                                                                                       | File list (20), attribution, clips, grass maps, character model paths, six animation roles.                                                 | 12    |
| [`assetCache.test.ts`](../../apps/web/src/game/loaders/assetCache.test.ts)                                                                                             | Per-path suspense-cache clearing, not one combined array key.                                                                               | 2     |
| [`clickToMove.test.ts`](../../apps/web/src/game/systems/clickToMove.test.ts)                                                                                           | Screen-to-world orthographic unprojection, pixel round-trip, corner cases, CSS-pixel/DPR regression, page offset, and distance helper.      | 12    |
| [`characterAnimation.test.ts`](../../apps/web/src/game/scene/characterAnimation.test.ts)                                                                               | Retarget/remap, sway of the hips, upper-body clips, cache, Wave preparation, pending/start/expiry arbitration, one-shot/loop roles.         | 34    |
| [`gaitController.test.ts`](../../apps/web/src/game/scene/motion/gaitController.test.ts)                                                                                | Loops in step, start, stop and turn, exact stride, personal gaits, walls.                                                                   |
| [`characterMotion.test.ts`](../../apps/web/src/game/scene/motion/characterMotion.test.ts)                                                                              | Both shipped bodies with the shipped clips: sliding, depth in the floor, jolts, slopes, stairs, teleports, long and empty frames.           |
| [`inertialBlend.test.ts`](../../apps/web/src/game/scene/motion/inertialBlend.test.ts), [`twistLayer.test.ts`](../../apps/web/src/game/scene/motion/twistLayer.test.ts) | Cuts without a jump; twist joints and split weights.                                                                                        |
| [`face.test.ts`](../../apps/web/src/game/scene/face/face.test.ts)                                                                                                      | Shapes of both files, blinking, eyes, speech, eating, sleep, reduced motion.                                                                |
| [`test-canonical-rig.mjs`](../../scripts/test-canonical-rig.mjs)                                                                                                       | A pose of an old skeleton bends the skin the same way on the canonical one; joint order of the garments.                                    |
| [`characterTint.test.ts`](../../apps/web/src/game/scene/characterTint.test.ts)                                                                                         | Body mesh mapping, shared-material clones, eyes, unknown meshes, disposal.                                                                  | 8     |
| [`useRoomStore.test.ts`](../../apps/web/src/state/useRoomStore.test.ts)                                                                                                | Latest-emote/action maps, observation time, generic occupancy, revision counters, stale/cleanup behavior.                                   | 14    |
| [`speechBubbles.test.ts`](../../apps/web/src/state/speechBubbles.test.ts)                                                                                              | Two visible bubbles, fading displacement, per-player isolation, expiry.                                                                     | 5     |
| [`seatedObstacles.test.ts`](../../apps/web/src/game/systems/seatedObstacles.test.ts)                                                                                   | Seated-circle prediction, blocking, and escape behavior.                                                                                    | 3     |
| [`actionStateMachine.test.ts`](../../apps/web/src/game/scene/actionStateMachine.test.ts)                                                                               | Source-window progress, holds, cancellation, queued movement, Talk lifetime/deferral, missing-clip fallback, revision guard, sampling.      | 25    |
| [`remoteActionTriggers.test.ts`](../../apps/web/src/game/interactions/remoteActionTriggers.test.ts)                                                                    | Remote enter/occupied/exit/Talk triggers, stale stand, Wave separation, synthetic anchor.                                                   | 8     |
| [`localActions.test.ts`](../../apps/web/src/game/interactions/localActions.test.ts)                                                                                    | Seated/talk/stand Wave blocking windows.                                                                                                    | 4     |
| [`actionExecutor.test.ts`](../../apps/web/src/game/interactions/actionExecutor.test.ts)                                                                                | Hit-test → contact → settle, stand/cancel, in-footprint recovery, queued Walk/Run, occupied-seat fallback.                                  | 6     |
| [`GraphicsConfig.test.ts`](../../apps/web/src/game/settings/GraphicsConfig.test.ts)                                                                                    | Tier table, frozen configs, persisted-value guard, adapter mapping/guard.                                                                   | 14    |
| [`adaptiveQuality.test.ts`](../../apps/web/src/game/settings/adaptiveQuality.test.ts)                                                                                  | Ladders per preset, deepest-rung bounds, sustained degrade, spikes ignored, recovery, hysteresis, backoff, reset, URL overrides.            | 19    |
| [`rendererInfo.test.ts`](../../apps/web/src/game/settings/rendererInfo.test.ts)                                                                                        | Parser fallback, external store notification.                                                                                               | 11    |
| [`sceneContextMenu.test.ts`](../../apps/web/src/game/systems/sceneContextMenu.test.ts)                                                                                 | Scene ancestry, null/non-element, editable/HUD exclusions, default prevention, no propagation.                                              | 14    |
| [`useFullscreen.test.ts`](../../apps/web/src/ui/hud/useFullscreen.test.ts)                                                                                             | Enter/exit, external Esc event, unsupported/missing/rejected paths, pending sharing, cleanup, locale keys.                                  | 15    |

The latest recorded run (2026-12-14, TASK-044) is web 567, game-config 155, game-server 35, and
validation 24. The command output remains the source of truth.

## Commands

### Full host gate

```sh
npx pnpm check
```

The current `check` script runs `format:check`, `docs:check`, `lint`, `typecheck`, `test`, and `build`.
Run the individual commands while iterating:

```sh
npx pnpm format:check
npx pnpm lint
npx pnpm typecheck
npx pnpm test
npx pnpm build
npx pnpm docs:check
```

### Narrow tests

```sh
npx pnpm --filter @the-simsis/game-config exec vitest run src/world.test.ts
npx pnpm --filter @the-simsis/game-config exec vitest run src/gameplay.test.ts
npx pnpm --filter @the-simsis/game-config exec vitest run src/characters.test.ts src/palette.test.ts
npx pnpm --filter @the-simsis/game-config exec vitest run src/pathfinding.test.ts
npx pnpm --filter @the-simsis/game-config exec vitest run src/interactables.test.ts
npx pnpm --filter @the-simsis/validation exec vitest run src/index.test.ts
npx pnpm --filter @the-simsis/web exec vitest run src/ui/data.test.ts
npx pnpm --filter @the-simsis/web exec vitest run src/game/systems/clickToMove.test.ts
npx pnpm --filter @the-simsis/web exec vitest run src/game/systems/seatedObstacles.test.ts
npx pnpm --filter @the-simsis/web exec vitest run src/game/loaders/assetManifest.test.ts
npx pnpm --filter @the-simsis/web exec vitest run src/game/scene/characterAnimation.test.ts
npx pnpm --filter @the-simsis/web exec vitest run src/game/scene/actionStateMachine.test.ts
npx pnpm --filter @the-simsis/web exec vitest run src/game/interactions/localActions.test.ts
npx pnpm --filter @the-simsis/web exec vitest run src/game/interactions/actionExecutor.test.ts
npx pnpm --filter @the-simsis/web exec vitest run src/state/speechBubbles.test.ts
npx pnpm --filter @the-simsis/web exec vitest run src/state/useRoomStore.test.ts
npx pnpm --filter @the-simsis/web exec vitest run src/game/settings/GraphicsConfig.test.ts
npx pnpm --filter @the-simsis/web exec vitest run src/game/settings/rendererInfo.test.ts
npx pnpm --filter @the-simsis/web exec vitest run src/game/systems/sceneContextMenu.test.ts
npx pnpm --filter @the-simsis/web exec vitest run src/ui/hud/useFullscreen.test.ts
```

### Committed browser interaction check (TASK-009/TASK-010/TASK-011)

```sh
npx pnpm check:browser --out docs/reviews/TASK-011
```

The stack must be running (`podman compose up --build -d`) and a Chromium binary must be available.
The script uses `CHROMIUM_BIN`, a system Chromium, or the Playwright cache. It opens a desktop tab, a
short-lived peer author, and a mobile tab.

- The peer authors a Wave and a chat while the desktop observes through the keyed
  `__simsisCharacterDebug` registry. The check asserts the remote Wave and Talk mixer actions are
  running with effective weight `> 0` within `250 ms`, the remote bubble text matches, the store
  revision was consumed, and every NPC stays wave-free.
- The desktop flow checks the menu, immediate stand after sit, stopped Wave overlays, active
  `SitDown`/`Sitting`/`StandUp` clips through the dev-only hooks, seated badge, speech bubble, and
  disabled Wave button.
- Source-window traces assert SitDown starts at the contact (within `0.4` of the seat), holds
  through source `1.8 s`, settles only in `1.8–2.9 s`, reaches the seat within `0.05`, and has a
  per-frame step at most `0.17`; StandUp holds through `1.2 s`, settles in `1.2–2.4 s`, lifts the
  seated offset in `0.8–1.9 s`, keeps the click target queued, and starts Walk/Run after completion.
  Total sit and stand travel is bounded by `0.35`. A walking player is also kept out of the seated
  leg circle.
- It also checks the second-tab seated badge, the mobile menu/sit flow, and a post-stand Run.

It writes screenshots when `--out` is passed and fails on any browser console error. It is a local
integration probe, not part of `pnpm check` or a performance measurement.

### Benchmark (TASK-005)

```sh
npx pnpm bench:fps --url http://127.0.0.1:4173/ --tier medium --dpr 2 --adapter integrated
```

### Graphics baseline and adaptive quality (TASK-045, TASK-046)

```sh
# Unit tests: ladder, bounds, hysteresis, cooldown, backoff, URL overrides (19 tests)
npx pnpm --filter @the-simsis/web exec vitest run src/game/settings/adaptiveQuality.test.ts

# Fixed-preset baseline, unblurred scene, adaptive quality pinned off
npx pnpm bench:fps --url 'http://127.0.0.1:4173/?adaptive=0' --map plaza --tier all --dpr 2 \
  --adapter integrated --require-hardware --no-blur --out /tmp/plaza.json

# Adaptive run that records the controller state at the end
npx pnpm bench:fps --url 'http://127.0.0.1:4173/?adaptive=1' --map mall --tier high --dpr 2 \
  --adapter integrated --require-hardware --no-blur \
  --probe 'window.__simsisAdaptiveQuality?.()' --out /tmp/mall-adaptive.json

# One effect at a time (A/B), or a pinned ladder level
#   ?gfxOps=ssao-off   ?gfxOps=dpr-1   ?gfxLevel=5
#   (level N = first N rungs of that preset's ladder; TASK-058 added `reflection-off` as rung 2
#   on High and Ultra, so High/Ultra levels from TASK-046 evidence are now one rung shallower)
```

Always pass `--no-blur` for sessionless runs: without it the numbers include the login screen's
full-screen blur. Evidence: `docs/reviews/TASK-045/` and `docs/reviews/TASK-046/`.

### Render-stability check (TASK-014)

```sh
# Dev build (adds ?renderStability=1&debugFps=1 automatically)
node scripts/render-stability-check.mjs --url http://localhost:5173/ \
  --out docs/reviews/TASK-014/render-dev-after.json

# Production preview (direct WEBGL_lose_context; no app debug global)
node scripts/render-stability-check.mjs --url http://127.0.0.1:4173/ \
  --out docs/reviews/TASK-014/render-production-after.json
```

The developer script (`pnpm check:render` / `node scripts/render-stability-check.mjs`) runs a
ten-minute active soak at the detected default tier, then forces loss/restoration on Low, Medium,
High, and Ultra, a no-restore hold, composer cycles, local GLTF/texture/HDRI re-suspension, control
mode and panel interaction, a resize, dev projection/minimap counters, and a 390 × 844 mobile
recovery. It records lifecycle events, canvas identity, cold-start frames, screenshots, and corrected
draw-call samples, and exits non-zero on an uncaught browser exception, a lost canvas identity, a
failed restoration, a confirmed black interval, or a creation error. `--soak-minutes 0` shortens the
iteration run; `--adapter-cycle` is an opt-in deliberate-remount test that reproduces a pre-existing
React 19/R3F `removeChild` console exception and therefore exits non-zero while its adapter checks
pass.

Dated results (2026-12-07, Chromium 159.0.8154.6, Intel RPL-S UHD, 1440 × 900 at DPR 2, the room
online for dev and offline for production):

| Run                              | Checks   | Result                                                                    |
| -------------------------------- | -------- | ------------------------------------------------------------------------- |
| Dev before                       | 91/100   | Expected guard/optimization failures; 2 raw black captures (unconfirmed)  |
| Dev after                        | 104/104  | All checks pass; soak 0 raw black captures                                |
| Production before                | 78/84    | Only the six expected context-presentation/optimization checks fail       |
| Production after                 | 84/84    | All checks pass; canonical soak 0 raw black captures                      |
| Adapter cycle (opt-in, dev/prod) | 3/3 each | Each deliberate remount recovers; 3 pre-existing `removeChild` exceptions |

The raw JSON, PNGs, and the honest organic-blink correlation are in
[`docs/reviews/TASK-014/evidence.md`](../reviews/TASK-014/evidence.md). Screenshots are layout and
presentation evidence, not FPS evidence.

### Pathfinding benchmark and CI jitter

`pathfinding.test.ts` warms the JIT for 200 discarded runs and then measures 200 timed runs of the
worst-case diagonal path, logging `median`, `p95`, the applied budget and whether it is running in CI.

| Environment           | Median budget | p95 budget |
| --------------------- | ------------- | ---------- |
| Local                 | < 5 ms        | < 5 ms     |
| CI (`process.env.CI`) | < 10 ms       | < 20 ms    |

The 5 ms figure is the TASK-008 budget measured on the reference machine (local p95 ≈ 0.4 ms).
GitHub-hosted runners are shared and were measured at p95 5.27 ms for the same path, so CI asserts a
documented jitter envelope instead of a wall that fails on scheduler noise; the median bound keeps a
real algorithmic regression visible in both environments. The measured values are always printed, so a
CI pass still shows the actual numbers. Observed on the first CI run after this change
(run 47886247364): `median=0.246ms p95=0.434ms ci=true` — inside the strict 5 ms bound as well, which
confirms the earlier 5.27 ms failure was cold-start noise from the single-run warmup, not a
regression.

The benchmark harness is local evidence, not a CI gate. It requires a browser binary and GPU access.
Screenshots are not FPS evidence. See
[`scripts/benchmark-fps.mjs`](../../scripts/benchmark-fps.mjs) and
[Development](development.md).

### Assets and containers

```sh
node scripts/verify-assets.mjs
podman compose --profile test run --rm check
podman compose --profile test run --rm smoke
```

`smoke` expects a running stack with healthy web/API/game-server services and a completed migration.
It probes emote broadcast/cooldown, sit and stand broadcasts, late-join seat-centre and contact
authority, the seated movement lock, seat occupancy, two seats on one bench, seated-player and
seated-leg collision, disconnect-free seats, and the action rate limit. It is a network smoke test, not a unit test.

### Release pipeline and rehearsal of production (TASK-092)

`pnpm test:release` tests the rules of a release, every phase and its failures with providers in memory, and the policy of the workflows. The CI job
"Production bundle, database and accounts" also builds the production files, applies every migration to a disposable Supabase, runs
`verify-local-supabase.sh` and then the same checks that run after a deployment. Commands: [Deployment](deployment.md#verification).

`pnpm security:scan` also looks for secrets with Gitleaks, in documents and tests too. What was checked by hand is in `.gitleaksignore`.

### Manual visual and accessibility pass

Use a browser at these viewports and record screenshots or notes under `docs/reviews/`:

| Viewport   | What to check                                                                     |
| ---------- | --------------------------------------------------------------------------------- |
| 1440 × 900 | HUD at rest, the menu and all its panels, chat, focus-visible, no console errors. |
| 1280 px    | Visible HUD text is at least 12 px; labels do not clip.                           |
| 820 px     | Menu at the bottom right, bottom-sheet panels, no overlap.                        |
| 844 × 390  | Notices beside the money, the chat over the keyboard, no overlap.                 |
| 390 × 844  | No horizontal scroll, safe areas, readable chat, two-finger zoom, usable panels.  |

The committed `check:browser` probe covers the desktop menu/sit/bubble/Wave-block/stand flow, the
mobile menu/sit flow, and the two-tab seated badge. The manual pass below is still required for the
full HUD, panels, and accessibility.

TASK-014's render-stability pass adds these manual/browser checks on the same day:

- 1440 × 900, each tier: cold start, forced loss (sky, no black, HUD/room live), restoration (same
  canvas, tier, roster), and a composer Low/Medium cycle. Screenshots:
  [`desktop-low.png`](../reviews/TASK-014/desktop-low.png),
  [`desktop-medium.png`](../reviews/TASK-014/desktop-medium.png),
  [`desktop-high.png`](../reviews/TASK-014/desktop-high.png),
  [`desktop-ultra.png`](../reviews/TASK-014/desktop-ultra.png),
  [`context-lost.png`](../reviews/TASK-014/context-lost.png),
  [`context-restored.png`](../reviews/TASK-014/context-restored.png), and
  [`composer-rebuild.png`](../reviews/TASK-014/composer-rebuild.png).
- Every panel opens/closes at 1440 × 900; control-mode switching changes only the cursor/input mode,
  never the canvas identity, visibility, or background.
- 390 × 844, Medium: context loss/restoration, composer cycle, zoom, movement, menu/panel use, and
  control-mode switching. Screenshots:
  [`mobile-medium.png`](../reviews/TASK-014/mobile-medium.png) and
  [`mobile-context-restored.png`](../reviews/TASK-014/mobile-context-restored.png).

The exact browser, viewport/DPR, tier, adapter, lifecycle log, and all numeric checks are in
[`docs/reviews/TASK-014/evidence.md`](../reviews/TASK-014/evidence.md).

Also check:

- both `ES` and `EN` locales, including long Spanish labels;
- opening and closing every panel with the close button, `Escape`, and a backdrop click;
- focus restoration to the opener;
- movement disabled while a panel is open and while typing in a field;
- the Avatar panel's split creator layout, live 3D preview, light/dark stage toggle, Man/Woman
  segmented control, five labelled colour groups, name validation, Save, Discard, and the X/Escape
  discard path, at desktop 1440 and mobile 390;
- changing a creator value keeps `the-simsis-preferences` byte-identical until Save, and Discard
  leaves the store and storage unchanged;
- the Settings panel's Low/Medium/High/Ultra buttons, both locales, immediate switching, and
  persistence after reload;
- character and graphics behavior: standing Idle, walking Walk, a profile update swapping Man/Woman,
  NPC presets, tint changes after Save, and a blocked GLB falling back to the procedural avatar;
- distance LOD and the nearest-first cap at each tier, including hidden tags/bubbles;
- the notice of the connection when the room server is stopped, and that a message stays written;
- online join and chat with two browser tabs when the stack is running;
- right-clicking a bench, or holding a finger on it, opens the action menu in both control modes and a left click only walks; Escape and the backdrop close it,
  and Sit walks to the bench before the sit-down starts;
- sit/stand with two tabs: a seat is exclusive, a stand frees it, and each client sees the other's
  seated pose and speech bubble;
- movement is locked while seated, any click/key stands up, and the stand point is outside the bench;
- chat produces a talk overlay and a bubble that fades after five seconds, with at most two per
  player;
- `prefers-reduced-motion` removes HUD motion and mobile backdrop blur;
- online/away status is textual, not color-only;
- contrast and focus rings at the target sizes;
- right-clicking the 3D scene never opens the native menu, while right-clicking chat text, the composer, a
  panel, and a HUD button keeps the native menu and copy/paste;
- the fullscreen button enters and exits real browser fullscreen; `Enter` and `Space` activate it,
  browser `Esc` exits it, the icon and localized `aria-label` follow `fullscreenchange`, the HUD stays
  visible, and the canvas CSS/backing dimensions track the viewport with click-to-move alignment;
- at 390 × 844 the fullscreen and zoom controls stay reachable at 44 × 44, there is no horizontal
  overflow, and an unsupported or rejected request shows exactly one localized toast.

## TASK-016 visual-fidelity checks

The narrow files and commands added by TASK-016:

```sh
npx pnpm --filter @the-simsis/web exec vitest run src/game/scene/trafficGeometry.test.ts
npx pnpm --filter @the-simsis/web exec vitest run src/game/scene/foliage.test.ts
npx pnpm --filter @the-simsis/web exec vitest run src/game/loaders/pbrTextureLifetime.test.ts
npx pnpm --filter @the-simsis/web exec vitest run src/game/dev/renderStats.test.ts
npx pnpm --filter @the-simsis/web exec vitest run src/game/loaders/assetManifest.test.ts
node scripts/verify-assets.mjs
```

Expected results:

- The traffic suite proves one tier geometry set per call, six non-null merged batches with finite
  position/normal/UV attributes, per-car triangles under 1,000/1,600/2,200, the five-spoke Medium+
  chrome delta, the authored bounds, palette colors, and exact legacy progress/lane/wrap samples.
- The foliage suite proves 16 placements and 90 clusters (62 tree, 28 bush), 9 trunks, 27 branches,
  card widths `1.35 × scaleX`, heights `1.15 × max(scaleY, scaleZ)`, the 90/45/0 card counts, the
  0.70/0.85/1.0 core scales, four triangles per cross, and the authored ratios `1.064 ≤ 1.25` and
  `1.186 ≤ 1.75`.
- The lifetime suite proves shared 512 normal/roughness URLs survive 1K↔512 swaps and are evicted
  only when the last user releases them; TASK-017 adds the garden/foliage shared-data-map cases.
- The asset manifest suite proved exactly 68 unique paths at the TASK-017 cut (the fifteen
  provenance entries, shared roof/wood variant data maps, opaque garden reuse, resolution selector,
  and 2K files only for the six TASK-043 materials, never KTX2/4K). The current TASK-019 suite proves 75 unique paths.
- `verify-assets.mjs` printed 68 files and 16,253,850 bytes at the TASK-017 cut and prints **75 files
  and 16,524,878 bytes** after TASK-019, with every group cap and `All checks passed.` (The TASK-016
  cut printed 44 files and 14,261,218 bytes.)

Development evidence (2026-12-08) is under [`docs/reviews/TASK-016/`](../reviews/TASK-016/evidence.md):
the probe decodes all 24 new files with zero errors; each blocked map falls back locally without a
black frame; 20 Low↔Ultra swaps, ten probe enter/exit cycles, five canvas remounts, and one forced
context loss/restoration leave the scene-attached texture estimate stable; the production bundle
contains no `assetProbe`, `debugFps`, `__simsisVisualFidelity`, or `__simsisRenderStability` marker.

The performance method is the same as TASK-014: three 30 s production runs per tier on the reference
Intel iGPU at 1440 × 900 CSS and `deviceScaleFactor: 2`, medians compared against the fresh
TASK-014-baseline matrix. Do not substitute development-server FPS, screenshots, or a software
renderer for that evidence.

## TASK-017 prop-fidelity checks

The narrow commands added or extended by TASK-017:

```sh
npx pnpm --filter @the-simsis/web exec vitest run src/game/scene/propMaterials.test.ts
npx pnpm --filter @the-simsis/web exec vitest run src/game/scene/geometryUV.test.ts
npx pnpm --filter @the-simsis/web exec vitest run src/game/loaders/assetManifest.test.ts
npx pnpm --filter @the-simsis/web exec vitest run src/game/loaders/pbrTextureLifetime.test.ts
npx pnpm --filter @the-simsis/web exec vitest run src/game/dev/renderStats.test.ts
node scripts/verify-assets.mjs
python3 scripts/test_prepare_prop_fidelity_assets.py
```

Expected results:

- `propMaterials.test.ts` reproduces every §4.1 preset's asset, repeat/clamp, normalScale, roughness,
  metalness, environment intensity, flat-shading, and tint/emissive passthrough; it also proves the
  §2.3 coverage table has one row per element group and no preset id is unknown.
- `geometryUV.test.ts` proves dominant-axis projection, the 0.75-unit tile scale, idempotence,
  preservation of position/normal/index/bounds, the no-normal/no-position paths, and one shared
  geometry augmented once across three clones.
- The asset manifest suite proves 68 unique paths, the eight new entries, the shared roof/wood data
  maps, the 512-only masonry/metal/fabric/soil/sand groups, the garden reuse, and the ShareTextures
  provenance (asset pages, received hashes, no direct URLs).
- The lifetime suite proves the garden's two shared foliage URLs survive until the final foliage or
  garden user releases them, and that 20 retain/release cycles leave no drift.
- `renderStats.test.ts` reproduces the §4.9 arithmetic: 1,398,102 B per 512 texture, 4,194,306 B per
  512 set, 8,388,610 B per 1024-albedo set, 30,758,244 B expected Low, 39,146,852 B expected
  Medium+, and the 32/40/76 MiB caps.
- `verify-assets.mjs` printed exactly 68 files and 16,253,850 bytes at the TASK-017 cut; after
  TASK-019 it prints **75 files and 16,524,878 bytes**, every TASK-016/TASK-017/TASK-019 group cap,
  the net increase, and `All checks passed.` It also rejects any direct ShareTextures file URL and
  any missing provenance field.
- `test_prepare_prop_fidelity_assets.py` runs 24 standard-library `unittest` cases: a valid local
  conversion with socket creation disabled, pending selection, missing dates/notes, bad evidence,
  direct URL, missing maps, `.blend` members, path traversal, duplicate names, encryption, symlinks,
  truncated JPEG/WebP, cap failure, and cross-host redirect refusal. It never contacts a provider.

Manual evidence for TASK-017 lives under [`docs/reviews/TASK-017/`](../reviews/TASK-017/evidence.md):
matched before/after scene pairs and probe close-ups, the 24-file decode report (24/24, 48 total
WebPs), the per-subsystem blocked-map matrix, 20 Low↔Ultra swaps, 10 probe cycles, 5 remounts, one
forced context loss/restoration, the matched three-run benchmark matrix against the merged TASK-016
baseline, and the container cold start. Development FPS or screenshots are not a substitute for the
production benchmark.

## TASK-019 GLB foliage and prop checks

The narrow commands added or extended by TASK-019:

```sh
node --test scripts/test-prepare-glb-foliage-props.mjs
node scripts/verify-assets.mjs
npx pnpm --filter @the-simsis/web exec vitest run src/game/scene/foliage.test.ts \
  src/game/scene/glbModels.test.ts src/game/loaders/assetManifest.test.ts \
  src/game/dev/renderStats.test.ts
```

Expected/actual results (2026-12-09):

- The 15 `node:test` cases use synthetic GLBs and an injected fake fetch; no socket is opened by the
  offline conversion path. They prove the seven-literal URL allowlist, external cache, HTTPS/redirect
  rejection, SHA/size checks, atomic output, cache reuse with preserved `retrievedAt`, closed
  structure, recursive-URI rejection, extension allowlist, embedded-image MIME/1024² checks,
  OPAQUE/MASK-only, required pivots/animations, catalogue-stat drift, and per-file cap failures.
- `glbModels.test.ts` pins the nine-tree/seven-bush mapping, all final heights, the ground/centre
  transform, the forward target, the Medium/High/Ultra near counts, the 4,672 B matrix arithmetic,
  the 28/25/3 resource ceilings, the 3-texture/16 MiB bound, the no-mixer constant, the palette
  roles, and the receive-only shadow roles.
- `foliage.test.ts` preserves the 90-cluster/90-45-0 invariants and adds the near-GLB partition:
  no-ready keeps 9 trunks/27 branches/90 clusters; ready near placements are removed from main and
  shadow lists; non-near ready placements stay procedural; mid/far card selection survives.
- `assetManifest.test.ts` proves 75 unique paths, the seven exact same-origin model paths, agent-api
  provenance, attribution/null rules, CC0, hashes, extensions, and the shared legacy entries.
- `renderStats.test.ts` adds the TASK-019 three-texture/16 MiB and 4,672 B matrix arithmetic.
- `verify-assets.mjs` prints **75 files / 16,524,878 bytes**, both totals, the foliage 183,208 B and
  props 87,820 B caps, and `All checks passed.` (the TASK-019 run; the TASK-024 totals are in the
  section below). It reads the accepted selection, enforces the
  `68 + N` count, compares hashes to provenance, rejects rejected-but-present files, and applies
  strict extensionsUsed/URI/image/alpha validation only to TASK-019 entries.
- The full web suite is **25 files / 283 tests**; the workspace test task passes.

The visual-fit gate captured matched 1440×900 High before/candidate pairs, per-candidate crops, and a
390×844 mobile pair; all seven candidates were accepted. The blocked drill has nine cases (seven
cold, one mid-play Low→High cherry, one corrupt swing) with local procedural fallback and live
HUD/canvas. The lifecycle run covers 20 Low↔Ultra swaps, ten probe cycles, six adapter remounts across
two render-stability runs, and four forced context-loss restorations. The matched benchmark uses
three 30-second production runs per tier with `--require-hardware`; `--tier all` is not implemented
by the committed harness, so Low/Medium/High/Ultra are passed as four explicit `--tier` values. The
Low verdict uses the isolated pair because the all-tier Low samples were host-contaminated; every
excluded run is preserved under `docs/reviews/TASK-019/excluded-runs/`.

Manual matrix: desktop 1440×900 ES all tiers, desktop 1440×900 EN High, mobile 390×844 ES/EN High,
near/mid/far follow positions, and two-direction probe shadow captures. Screenshots prove layout,
composition, locale, and fallback; they are not FPS evidence.

## What is not automated

- No React component tests and no browser E2E suite inside `pnpm test`. HUD behavior, the action
  menu, the avatar/graphics panels, and speech bubble motion are verified manually and through the
  committed `check:browser` CDP probe. The pure action state machine and the action executor are unit
  and integration tested without a DOM.
- No Durable Object unit harness. Room admission, movement, chat, action rate limits, two-seat
  occupancy, disconnect cleanup, and close behavior are verified by the container smoke.
- No automated database/RLS test in `pnpm test`. The local migration container runs `verify.sql`,
  which now includes wallet defaults, trigger seed, backfill idempotency, own-row SELECT, refused
  wallet writes, anon denial and negative-balance checks, and the TASK-040 shop schema, grants,
  purchase, replay, refusal and equipment matrix. `scripts/verify-local-supabase.sh` repeats the HTTP
  matrix against the real local Supabase stack, including a refused wallet PATCH and the shop
  purchase flow. The first release verifies the hosted project.
- No automated performance benchmark in `pnpm test` or CI. The benchmark harness
  (`scripts/benchmark-fps.mjs`) is a local-only tool; it requires a Chromium binary and GPU access.
  Headless screenshots prove layout and composition, not GPU performance.
- No render-stability check in `pnpm test` or CI. `scripts/render-stability-check.mjs` is a local
  browser/CDP tool (`pnpm check:render`) and is not part of the quality gate; it requires a local
  Chromium and, for a performance verdict, hardware WebGL.
- No automated accessibility audit. Contrast, focus, live regions, and reduced motion are manual.
- No external-link check in CI. The docs validator never uses the network; external links are audited
  manually.
- No check of a hosted service: nothing is deployed yet. The checks of production run in each release and, against a local stack, in CI.

## What to add for a change

| Change                       | Minimum evidence                                                                                                                                                                            |
| ---------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| World rules or movement      | Update `world.test.ts` or `gameplay.test.ts`; run the shared suite.                                                                                                                         |
| Protocol or validation       | Update `validation` tests and the message schemas; run the game-server typecheck/build and smoke.                                                                                           |
| Room admission, chat, limits | Add or update the relevant server tests if a harness exists; otherwise run the protocol probe and record it.                                                                                |
| HUD data, fixtures, or copy  | Update `data.test.ts`; check both locales manually; run the web test and build.                                                                                                             |
| Avatar preset or palette     | Update `characters.test.ts`, `palette.test.ts`, and `data.test.ts`; check the selector and preview manually.                                                                                |
| Character runtime            | Update `characterAnimation.test.ts` / `characterTint.test.ts`; check the fallback, tint, and animation in a browser.                                                                        |
| Graphics tier                | Update `GraphicsConfig.test.ts`; check each tier, persistence, and reduced motion in a browser.                                                                                             |
| Adapter or renderer          | Update `GraphicsConfig.test.ts` and `rendererInfo.test.ts`; check the adapter buttons, detected renderer, and remount.                                                                      |
| Click-to-move                | Update `clickToMove.test.ts`; verify canvas click (a walk), double click (a jog), and WASD cancel in a browser.                                                                             |
| Context menu or fullscreen   | Update `sceneContextMenu.test.ts` and `useFullscreen.test.ts`; verify the native menu matrix, fullscreen enter/exit, `Esc`, keyboard activation, focus, and resize in a real browser.       |
| Pathfinding                  | Update `pathfinding.test.ts`; run the shared suite; verify path routing around colliders in a browser.                                                                                      |
| Interaction or seats         | Update `interactables.test.ts`, `actionStateMachine.test.ts`, `actionExecutor.test.ts`, `world.test.ts`, `useRoomStore.test.ts`, and the action schemas; run the smoke and `check:browser`. |
| Speech bubbles or talk       | Update `speechBubbles.test.ts` and `actionStateMachine.test.ts`; check fade, cap, talk-while-seated, and Wave blocking in `check:browser`.                                                  |
| Assets or loaders            | Update `assetManifest.test.ts`; run `node scripts/verify-assets.mjs` and the web build.                                                                                                     |
| Database or RLS              | Update `verify.sql` and `verify-local-supabase.sh`; reset the volume only when the migration needs a clean apply, then run the migration container and the live HTTP matrix.                |
| Rendering or performance     | Record a browser profile at the target viewports; run the web typecheck/build, the asset verifier, `contextLoss.test.ts`, and `pnpm check:render` for the affected build.                   |
| Documentation                | Run `npx pnpm docs:check` and `npx pnpm format:check`; verify every changed link.                                                                                                           |

Do not weaken a test, remove a test, or add `--passWithNoTests` to make a gate pass. If a test is
genuinely obsolete, explain why in the task record and replace its coverage.

## Evidence rules

- Report the exact command and the observed result, not a paraphrase.
- Date-stamp any count or performance number and state that the command is the source of truth.
- Put screenshots and machine-readable evidence under `docs/reviews/TASK-<id>/`; do not use generated
  build output as a documentation page.
- Do not claim a deployment, capacity, or GPU result that was not measured. A screenshot is not an FPS
  measurement.
- The Reviewer must be able to reproduce the claim from the linked file or command.

## Verification

This document is verified by running the commands it lists:

```sh
npx pnpm test
npx pnpm docs:check
npx pnpm check
```

If a suite or script is unavailable, record the exact blocker instead of claiming it passed.

## Related sources

- [`package.json`](../../package.json) — scripts, engines, and workspace tooling.
- [`turbo.json`](../../turbo.json) — task graph and caching.
- [`world.test.ts`](../../packages/game-config/src/world.test.ts),
  [`gameplay.test.ts`](../../packages/game-config/src/gameplay.test.ts),
  [`interactables.test.ts`](../../packages/game-config/src/interactables.test.ts),
  [`characters.test.ts`](../../packages/game-config/src/characters.test.ts), and
  [`palette.test.ts`](../../packages/game-config/src/palette.test.ts) — shared suites.
- [`index.test.ts`](../../packages/validation/src/index.test.ts) — validation suite.
- [`data.test.ts`](../../apps/web/src/ui/data.test.ts),
  [`assetManifest.test.ts`](../../apps/web/src/game/loaders/assetManifest.test.ts),
  [`clickToMove.test.ts`](../../apps/web/src/game/systems/clickToMove.test.ts),
  [`seatedObstacles.test.ts`](../../apps/web/src/game/systems/seatedObstacles.test.ts),
  [`actionStateMachine.test.ts`](../../apps/web/src/game/scene/actionStateMachine.test.ts),
  [`localActions.test.ts`](../../apps/web/src/game/interactions/localActions.test.ts),
  [`actionExecutor.test.ts`](../../apps/web/src/game/interactions/actionExecutor.test.ts),
  [`characterAnimation.test.ts`](../../apps/web/src/game/scene/characterAnimation.test.ts),
  [`speechBubbles.test.ts`](../../apps/web/src/state/speechBubbles.test.ts),
  [`useRoomStore.test.ts`](../../apps/web/src/state/useRoomStore.test.ts),
  [`characterTint.test.ts`](../../apps/web/src/game/scene/characterTint.test.ts),
  [`GraphicsConfig.test.ts`](../../apps/web/src/game/settings/GraphicsConfig.test.ts), and
  [`rendererInfo.test.ts`](../../apps/web/src/game/settings/rendererInfo.test.ts) — web suites.
- [`contextLoss.test.ts`](../../apps/web/src/game/settings/contextLoss.test.ts) — context lifecycle
  race, reveal, and cleanup suite.
- [`render-stability-check.mjs`](../../scripts/render-stability-check.mjs) — zero-dependency forced
  render-stability, lifecycle, screenshot, and counter harness.
- [TASK-014 evidence](../reviews/TASK-014/evidence.md) — matched soaks, forced tests, draw-call
  samples, performance table, and limitations.
- [`sceneContextMenu.test.ts`](../../apps/web/src/game/systems/sceneContextMenu.test.ts) and
  [`useFullscreen.test.ts`](../../apps/web/src/ui/hud/useFullscreen.test.ts) — context-menu predicate
  and fullscreen-store suites.
- [`benchmark-fps.mjs`](../../scripts/benchmark-fps.mjs) — zero-dependency FPS benchmark harness.
- [`browser-interaction-check.mjs`](../../scripts/browser-interaction-check.mjs) — committed
  desktop/mobile/two-tab CDP interaction probe.
- [`container-smoke.mjs`](../../scripts/container-smoke.mjs) and
  [`verify-assets.mjs`](../../scripts/verify-assets.mjs) — container and asset checks.
- [TASK-001 final verification](../reviews/TASK-001/final-verification.md) — host, container, smoke,
  protocol, migration, and visual evidence.
- [TASK-003 Phase 3.1 evidence](../reviews/TASK-003/phase-3.1-evidence.md),
  [character-selection evidence](../reviews/TASK-003/character-selection-evidence.md),
  [Phase 3.2 evidence](../reviews/TASK-003/phase-3.2-evidence.md),
  [Phase 3.4 evidence](../reviews/TASK-003/phase-3.4-evidence.md), and
  [Phase 3.5 evidence](../reviews/TASK-003/phase-3.5-evidence.md) — asset, character, graphics, and
  performance evidence.
- [TASK-015 fullscreen and context-menu spec](../specs/TASK-015-fullscreen-and-contextmenu.md) —
  focused suites and required desktop/mobile browser evidence.
- [TASK-015 evidence](../reviews/TASK-015/evidence.md) — actual focused/full-gate results, browser
  matrix, measurements, and limitations.
- [Development](development.md) — prerequisites and container commands.

## TASK-024 hybrid foliage commands (2026-12-10)

```sh
# Intake (cache reuse; no new model-byte GET when the SHA-256-verified cache entry exists)
node scripts/prepare-glb-foliage-props.mjs --set task024 \
  --cache /tmp/opencode/task023-glb-cache --confirm-cc0-review 2026-12-10 \
  --selection docs/reviews/TASK-024/source-selection.json \
  --provenance docs/reviews/TASK-024/asset-provenance.json

# Set gating, rule parity, and the hidden-set contract
node --test scripts/test-prepare-glb-foliage-props.mjs
node --test scripts/test-canopy-probe.mjs

# Inventory, bytes, group caps, retirement absence, and hidden-set assertions
node scripts/verify-assets.mjs

# Composite geometry, determinism, containment, mapping, guards, and budgets
npx pnpm --filter @the-simsis/web exec vitest run \
  src/game/scene/foliage.test.ts src/game/scene/glbModels.test.ts \
  src/game/scene/canopyComposite.test.ts src/game/loaders/assetManifest.test.ts \
  src/game/dev/renderStats.test.ts
```

`scripts/test-canopy-probe.mjs` is the **hidden-set contract**: it reads the shipped
`olive-tree.glb`, `fig-tree.glb`, `shrub-clump.glb`, and `cherry-tree-blossom.glb` and asserts the
probe's `canopy.materialNames` equal `['leaf']`, `['leaf']`, `['grass']`, and `['blossom']`, and that
the §4.4 envelope literals equal the probe's canopy bounds.

```sh
# Hidden-set batch invariant (zero batches for a hidden material, exactly one per
# geometry + material + role for a visible one) and the golden-angle coupling
npx pnpm --filter @the-simsis/web exec vitest run \
  src/game/scene/InstancedGLB.test.ts src/game/scene/canopyComposite.test.ts
```

Verifier totals for this task: **76 files / 16,750,970 bytes**, net **+226,092 B**, effective cap
**20,719,182 B**, absolute cap **24,718,396 B**, foliage group **409,300 B**, props group **87,820 B**.

### TASK-024 gate, drill, and lifecycle evidence (2026-12-10)

All of it is indexed in [`docs/reviews/TASK-024/evidence.md`](../reviews/TASK-024/evidence.md).

- **Raw probe evidence.** `docs/reviews/TASK-024/probe/raw-probe.json` holds the complete
  `probeCanopy` output plus the independent longest-edge facet parse for the six §2.3 files (four
  shipped GLBs, the retired paddock bytes from the branch-base git object, and the cached vineyard
  olive). It was produced by an out-of-repository script that imports the committed
  `scripts/canopy-probe.mjs`; re-running that probe reproduces the same classification, material
  names, triangle counts, bounds, and facet statistics.
- **Close-up visual-fit gate.** §4.9 framings from the running app and the out-of-repository
  judgement harness: ~2 m close-ups per placement, ~10 m crops per species, default zoom on four
  tiers, 390×844 mobile, two shadow directions on High and Ultra, a low-sun judgement frame,
  walk-under re-captures, and one DEV asset-probe close-up per model. The default-zoom, manual, and
  two-direction shadow sets were re-captured after the §13 item 6 walk-under remedy.
- **Blocked-asset drills.** `docs/reviews/TASK-024/blocked/report.json` records, per model (olive,
  fig, cherry, shrub), a mid-play tier crossing and a mid-play LOD crossing with the URL blocked,
  each followed by a restore sequence, plus one delayed-staged-materials run. An in-page classifier
  sampled every placement every 250 ms and recorded the state timeline; the report asserts
  whole-placement procedural fallback and zero trunkless or canopyless frames. Frames are beside the
  report.
- **Lifecycle.** `counters/lifecycle.json`, `counters/probe-cycles.json`, and
  `counters/transient.json` record twenty Low↔Ultra swaps, ten DEV probe enter/exit cycles, six
  canvas remounts through the adapter preference, one forced asset re-suspension, and one forced
  context loss/restoration, with settled counters against the caps, instance-matrix storage,
  canvas identity, and the same per-placement classifier.
- **Frozen counters and matched benchmarks.** `counters/snapshot-after-*.json` (fresh page per tier,
  `?debugFps=1`, clock 26.944444 s, 1440×900 CSS, DPR 1) and
  `benchmarks/{baseline,after}-intel-run{1,2,3}.json` (`--require-hardware --adapter integrated
--dpr 2`).
- **Container.** Cold start, `/health` on 8787 and 8788, web root on 5173, a room join,
  migration/RLS logs, `podman compose --profile test run --rm check`, and `smoke`.

## TASK-040 slice 40A shop data checks (2026-12-13)

```sh
pnpm --filter @the-simsis/game-config test      # shop.test.ts: seed/config drift, ids, prices, brand denylist, i18n
pnpm --filter @the-simsis/web test              # shopApi.test.ts: RPC arguments, receipt parsing, error mapping
pnpm local:up                                   # Supabase CLI stack (applies the migration) and Compose
./scripts/verify-local-supabase.sh              # schema contract and the purchase/replay/refusal/equipment matrix
podman compose run --rm migrate                 # shim path: applies the migration and runs supabase/local/verify.sql
pnpm local:down
```

- `shop.test.ts` reads the migration seed as text, so editing a price, id, slot or shop on only one
  side fails the test. It also fails when the SQL check lists or the cart limit differ from
  `SHOP_IDS`, `COSMETIC_SLOTS` and `MAX_CART_ITEMS`, and when a real brand name appears in the seed,
  ids or names.
- `verify-local-supabase.sh` covers AC-02 and AC-04 to AC-08 of
  [`TASK-040`](../specs/TASK-040-shopping-center.md#11-acceptance-criteria-testable). The concurrent
  idempotency check runs two background `curl` calls with one key and expects exactly one debit.
- The shim path cannot test concurrency (one session), so that case lives only in the shell script.
- Evidence and the exact output are in [`docs/reviews/TASK-040/40A.md`](../reviews/TASK-040/40A.md).

## TASK-041 realism and café checks (2026-12-14)

```sh
pnpm --filter @the-simsis/game-config test      # cafe.test.ts, mallPathing, mallSeating, worlds
pnpm --filter @the-simsis/web test              # cafeApi, mallGeometry, accessoryModels, surfaceMaps, mapPlan, heldDrinkMesh
```

| Suite                                                                        | Focus                                                                                                                                  |
| ---------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| `packages/game-config/src/cafe.test.ts`                                      | Drink list against the migration seed (ids and prices), and the i18n keys.                                                             |
| `packages/game-config/src/worlds/mallSeating.test.ts`, `mallPathing.test.ts` | Seats and paths on the mall floors, including the follower's route to the seats.                                                       |
| `apps/web/src/game/scene/mall/shopIdentity.test.ts`                          | Shop palettes, per-shop fit-outs (distinct, deterministic, inside the unit) and the tinted shop surfaces (shared materials untouched). |
| `packages/game-config/src/worlds/shopLayouts.test.ts`                        | Shop floor plans: inside the unit, no overlaps, entrance lane and clerk clear, distinct plans, colliders match, doorway reachable.     |
| `apps/web/src/game/scene/mall/mallGeometry.test.ts`                          | Procedural furniture, fixtures, plants and shops: fit their footprint at every detail level and gain detail on higher tiers.           |
| `apps/web/src/game/cosmetics/accessoryModels.test.ts`                        | Modelled accessories: envelopes against the body and a bounded geometry size.                                                          |
| `apps/web/src/game/cosmetics/applyCosmetics.test.ts`                         | Cloth detail and sheen by `materialQuality` (basic, standard, physical).                                                               |
| `apps/web/src/game/cosmetics/surfaceMaps.test.ts`, `heldDrinkMesh.test.ts`   | Procedural fabric maps; the held cup per drink.                                                                                        |
| `apps/web/src/shop/cafeApi.test.ts`                                          | RPC arguments, receipt parsing, error mapping.                                                                                         |
| `apps/web/src/ui/illustrations/mapPlan.test.ts`                              | The map plan corners, the "you" marker direction and clamping, and the zones listed per floor.                                         |

Not automated for TASK-041 as of this date: the per-tier frame rate, how the shopping center and the
cafés look on real GPUs, the held cup in hand, and the escalator ride. Those need a manual pass
(see the TASK-041 spec, AC-08). The `order_drink` SQL is covered by the `verify.sql` café block on the
migration container (`podman compose run --rm migrate`).

## TASK-055 needs checks (2026-12-15)

```sh
pnpm --filter @the-simsis/game-config test      # needs.test.ts, actions, cafe, mallSeating
pnpm --filter @the-simsis/game-server test      # rooms/needs.test.ts, needs/needsStore.test.ts
pnpm --filter @the-simsis/web test              # needsDisplay, heldItem, actionStateMachine
podman compose run --rm migrate                 # verify.sql TASK-055 block
```

| Suite                                                           | Focus                                                                           |
| --------------------------------------------------------------- | ------------------------------------------------------------------------------- |
| `packages/game-config/src/needs.test.ts`                        | Rates, clamping, split-interval determinism, sanitizing, status bands.          |
| `apps/game-server/src/rooms/needs.test.ts`                      | Owner-only snapshots, sit/sleep recovery, bed guard, consume once, checkpoints. |
| `apps/game-server/src/needs/needsStore.test.ts`                 | RPC calls, sanitizing loaded rows, error mapping, no key in errors.             |
| `apps/web/src/ui/hud/needsDisplay.test.ts`                      | Interpolation, no offline decay, rows and hints.                                |
| `apps/web/src/ui/hud/hudState.test.ts`                          | Unread count, wallet changes, connection notice, first visits.                  |
| `apps/web/src/ui/hud/hudKeys.test.ts`                           | Enter, Esc, `+` and `-`, and none of them while typing.                         |
| `apps/web/src/ui/home/ongoingActivities.test.ts`                | Which activity is in front.                                                     |
| `apps/web/src/ui/panels/MenuPanel.test.ts`                      | Every panel is in the menu, with its name in both languages.                    |
| `apps/web/src/game/systems/pinchZoom.test.ts`                   | Two fingers zoom and do not walk.                                               |
| `scripts/browser-interaction-check.mjs` (`checkHudAtRest`)      | In a browser: at most five things at rest, under 4 % and 10 % of the screen.    |
| `apps/web/src/game/world/heldItem.test.ts`                      | Hold, expiry, restore after reload, consume confirmation and errors.            |
| `scripts/test-prepare-needs-clips.mjs` (`node --test`)          | Needs-clip trim, reverse and mirror helpers.                                    |
| `scripts/test-prepare-mesh2motion-clips.mjs` (`node --test`)    | Mesh2Motion bone names, helper-offset rotation round trip, loop seam.           |
| `apps/web/src/game/scene/actionStateMachine.test.ts` (extended) | Sleep, eat and drink without a body clip.                                       |

Not automated: a two-browser check that a remote player sees the gestures but no values (spec TS-05).

## TASK-098 a night in bed

| Suite                                                  | Focus                                                                                                  |
| ------------------------------------------------------ | ------------------------------------------------------------------------------------------------------ |
| `packages/game-config/src/bedtime.test.ts`             | The plan at home and in the shop; getting up at any moment undoes what was done.                       |
| `apps/game-server/src/rooms/Beds.test.ts`              | Energy only while covered, one bed for one, who joins late, a lost connection, the way beside the bed. |
| `apps/web/src/game/world/bed.test.ts`                  | Follows the room, ends where it says, waits for a home that is not loaded.                             |
| `apps/web/src/game/scene/home/bed/bedTimeline.test.ts` | What is worn at each moment, the veil over it, no jump in place or heading.                            |
| `apps/web/src/game/scene/home/bed/bedContact.test.ts`  | Both shipped bodies in the pyjama against mattress, pillow and blanket, in both beds, on Low and High. |
| `apps/web/src/game/scene/bedding/BlanketCloth.test.ts` | The cloth stays near its shape and stops when nothing moves.                                           |

## TASK-070 eating and drinking

| Suite                                                   | Focus                                                                                        |
| ------------------------------------------------------- | -------------------------------------------------------------------------------------------- |
| `packages/game-config/src/meals.test.ts`                | Portions, durations, one trip to the mouth per portion for every item and place.             |
| `packages/game-config/src/worlds/mallSeating.test.ts`   | Dine only at chairs that face a café table, plate fully on the table.                        |
| `apps/web/src/game/scene/mealLayer.test.ts`             | Both shipped rigs: 90° elbow, upright cup, food edge on the lips, no jumps, bones restored.  |
| `apps/web/src/game/scene/actionStateMachine.test.ts`    | Lead-in: no settling or lowering while the dish is served.                                   |
| `apps/web/src/game/interactions/actionExecutor.test.ts` | Dine needs a held item; the receipt is sent only once seated.                                |
| `apps/web/src/net/roomClient.test.ts`                   | Order of dine, eat and stand; late joiner; room change mid-meal; cancelled serving.          |
| `apps/web/src/net/serverMessages.test.ts`               | What every other message of the room does: who comes and goes, teleports, chat, refusals.    |
| `apps/game-server/src/rooms/flood.test.ts`              | Floods of messages and names, sockets of one account, silent connections.                    |
| `apps/game-server/src/rooms/tokenBucket.test.ts`        | Bursts, refill, clocks that go backwards and attachments of an earlier build.                |
| `apps/game-server/src/rooms/needs.test.ts`              | Dine consumes nothing; the eat broadcast carries the item of the receipt; no table, no dine. |

Not automated: how the poses look. Use the character probe with `motion=eat` and `motion=dine`.

## Mall and plaza visual probes (TASK-042)

In dev only, `/?mallProbe=1&map=mall|mall1|street|house&zoom=24&cx=0&cz=0&view=iso|top` renders a static mall
floor without login or people. It uses the same `MallAtmosphere` and `GraphicsEffects` as gameplay,
so reflections, local lights, tone mapping, bloom and SSAO are visible in the capture. The ground-floor
reference render lines up with `map=mall&zoom=24&view=iso&cx=-0.6&cz=3.5`; overlay a screenshot on the
reference at 50% to check positions.

`/?plazaProbe=1&zoom=38` is the matching no-login, no-people plaza view. It renders the same ground,
landmarks, foliage, furniture, outer decoration, lighting and effects as gameplay. Neither probe is
part of `pnpm check` or a performance measurement. High and Low captures are checked for composition,
color retention, foliage and local fallbacks; screenshots alone never prove frame rate.

Focused checks for this pass:

```sh
npx pnpm --filter @the-simsis/web exec vitest run \
  src/game/scene/mall/mallMaterials.test.ts \
  src/game/scene/mall/mallGeometry.test.ts \
  src/game/scene/plazaDetailGeometry.test.ts \
  src/game/scene/propMaterials.test.ts
```

The material suite pins Low/Medium/Physical behavior, clearcoat and reflection values; the geometry
suites pin leaf cards, flower petals, planter bounds and fountain streams. A hardware Chromium capture
also checks that flower instance positions remain non-zero after the photographic material replaces
the fallback, covering the staged-batch regression fixed in `Nature.tsx`.

## TASK-058 reflection and water checks (2026-12-17)

```sh
npx pnpm --filter @the-simsis/web exec vitest run \
  src/game/scene/reflections/planarReflection.test.ts \
  src/game/scene/glassSurface.test.ts \
  src/game/scene/waterSurface.test.ts \
  src/game/scene/mall/mallMaterials.test.ts \
  src/game/scene/propMaterials.test.ts \
  src/game/settings/GraphicsConfig.test.ts \
  src/game/settings/adaptiveQuality.test.ts
```

| Suite                                  | Focus                                                                                                                                                                 |
| -------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `reflections/planarReflection.test.ts` | Mirror camera and oblique clip for the orthographic game camera, frustum fitted to the visible surface, skip off screen, target sizes, state restore, dispose, patch. |
| `glassSurface.test.ts`                 | Premultiplied Fresnel alpha for transparent glass, sky tint without an environment map, opaque panes, program keys.                                                   |
| `waterSurface.test.ts` (extended)      | Orthographic view direction, swell and impact foam gated by level, constant-depth pools.                                                                              |
| `mall/mallMaterials.test.ts`           | Dielectric glass per tier, the mall water reusing the fountain shader (Lambert on Low), shared clock.                                                                 |
| `settings/*.test.ts`                   | Reflection size, interval and floor flag for all four presets; the `reflection-off` rung on High and Ultra only; adaptive never raises a value.                       |

Not automated: how the reflections look on real GPUs (screenshots in
`docs/reviews/TASK-058/`) and the frame-rate cost (interleaved `scripts/benchmark-fps.mjs` runs,
same folder).

## TASK-059 garment, hair and secondary-motion checks (2026-12-17)

```sh
npx pnpm --filter @the-simsis/web exec vitest run src/game/wardrobe src/game/cloth src/game/cosmetics
npx pnpm --filter @the-simsis/game-config exec vitest run src/palette.test.ts
```

| Suite                                                                                                                | Focus                                                                                                                                                                                                                                                                                                                                    |
| -------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `wardrobe/secondaryMotion.test.ts`                                                                                   | Tier monotonicity, cloth off on Low only, adaptive never above the preset; springs lag and settle, are deterministic, frame-rate independent, keep lengths, respect colliders, survive a teleport, rest at 0 Hz.                                                                                                                         |
| `wardrobe/wardrobe.test.ts`                                                                                          | Hairstyle mapping and persistence, barber priority, garment selection per slot, Ultra denser than Low, card density per tier, springs on long hair and ponytail only, hat trim, dispose restores the scene, scheduler ranking and cap, runtime tier switch, bag pendulum. Uses a procedural skinned mannequin (`mannequin.testutil.ts`). |
| `wardrobe/motionScheduler.test.ts`                                                                                   | Over the budget of the cloth the farthest characters go first and never the player; they return when there is time. Curtains that move leave them less.                                                                                                                                                                                  |
| `cloth/xpbdSolver.test.ts`                                                                                           | Same input, same result; fall and stretch alike with other substeps and frame rates; pauses, teleports and invalid poses; nothing inside a leg; seats, floors and held points.                                                                                                                                                           |
| `cloth/clothBinding.test.ts`, `cloth/clothFile.test.ts`                                                              | The files of the game: one for each garment and body, whole weights, and a stale or broken one is refused.                                                                                                                                                                                                                               |
| `cloth/wornCloth.test.ts`                                                                                            | A shipped skirt on both bodies: swings, sleeps, wakes, sits, gets over invalid numbers, frees its buffers, keeps the skin whole.                                                                                                                                                                                                         |
| `cloth/clothSheet.test.ts`, `cloth/crouch.test.ts`, `scene/motion/stance.test.ts`, `scene/home/curtainCloth.test.ts` | A sheet hangs and falls; crouching goes to the bones without a jump, and lying down and getting up too; curtains sway and rest.                                                                                                                                                                                                          |
| `cosmetics/applyCosmetics.test.ts`                                                                                   | Wardrobe mode skips garment recolours and keeps the hair dye; bag pivot bone.                                                                                                                                                                                                                                                            |
| `palette.test.ts`, `ui/data.test.ts`                                                                                 | Ten hairstyle labels, eleven facial hair labels, nine eye colors and 63 selectable options.                                                                                                                                                                                                                                              |

Rendered checks use the DEV character probe and the capture script:

```sh
# dev server on any port, then:
node scripts/capture-character.mjs --url http://localhost:PORT/ --out OUT_DIR --plan plan.json
```

A plan entry is `{ "name", "query", "tier", "wait", "measure" }`; the query is appended to
`?characterProbe=1` (`model=remy|kate`, `cam=front|side|back|close|iso|wide|track`,
`motion=idle|walk|run|stopgo|turn|sit|gesture`, `hair=0..9`, `eye=0..8`, `equip=...`, `worn=...`, `gallery=...`, `count=N`). The script
writes one PNG per entry and `capture-results.json` with renderer info and the secondary-motion
counters, and prints `ALL DONE`. Plans used for the evidence are in `docs/reviews/TASK-059/json/`.

Not automated: how garments and hair look (screenshots in `docs/reviews/TASK-059/`) and the
frame-rate cost (interleaved `scripts/benchmark-fps.mjs` runs, same folder).

## TASK-062 MakeHuman character checks (2026-12-18)

```sh
pnpm --filter @the-simsis/web exec vitest run src/game/makehuman
node scripts/makehuman/build-catalog.mjs --check
node scripts/verify-assets.mjs
scripts/verify-local-supabase.sh
```

| Check                         | Focus                                                                                                                                                                                                                                                                                                                                      |
| ----------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `makehuman/makehuman.test.ts` | Reads the shipped GLBs: every catalogue file exists, every creator option and shop item dresses both bodies, one-piece items, vertex bits that hide skin, trousers cut at the boots, scale and rig, hair under a hat, waistband, and dressing and restoring a character. No material of an item can leave a hole in the canvas (TASK-085). |
| `build-catalog.mjs --check`   | The generated shop items, names, visuals and credits match `catalog.json`. The catalog parity test in `shop.test.ts` checks the SQL seed.                                                                                                                                                                                                  |
| `verify-assets.mjs`           | The MakeHuman pool stays within 68 MiB, every file is listed and credited.                                                                                                                                                                                                                                                                 |
| `verify-local-supabase.sh`    | Live HTTP checks for 402 catalogue rows, authenticated purchases, idempotency, ownership and access restrictions. The accessory checkout exercises the three new equipment slots.                                                                                                                                                          |
| `supabase/local/verify.sql`   | Local migration checks for buying and equipping a dress, snood, earrings and wristbands, and keeping unrelated equipment when taking an item off.                                                                                                                                                                                          |

Not automated: how each item looks. For TASK-062, every item was rendered on both bodies, front and back, with the
probe's `gallery` mode; a sample is in `docs/reviews/TASK-062/`.

## Vulnerability scan

`npx pnpm security:scan` runs two free scanners in containers, pinned by digest, without an account. It needs Podman or Docker and
network access. The CI job `Vulnerability scan` runs the same file.

| Scanner                   | Looks at                                                      | Fails with                                      |
| ------------------------- | ------------------------------------------------------------- | ----------------------------------------------- |
| OSV-Scanner (Google)      | Every package of `pnpm-lock.yaml`                             | Any known advisory, with or without a fix       |
| Semgrep Community Edition | Code, workflows, containers, SQL and secrets left in the code | Any finding of the rule sets, and an empty scan |

- Package names and versions go to the OSV database. The code stays in the computer, and the metrics of Semgrep are off.
- Documents, tests, shipped libraries and the skills of third parties are not scanned. The excluded rules have their reason in the
  script. A false positive gets a `nosemgrep` comment with the full name of the rule and a reason.
- The rules come from the Semgrep registry on each run, and advisories are published every day: a branch that did not change can
  start to fail. That is a finding to look at, not a broken job.
- It is not a proof that the code is safe. The free rules follow data inside one function only: in the test of TASK-081 they found an
  `eval` and five advisories of an old `lodash`, and missed an `exec` with text of the request.

`node --test scripts/security-scan.test.mjs` checks the hook that makes it mandatory, with a simulated scan.

## Pi workflow hook checks

`node --test scripts/pi-workflow-hooks.test.mjs` exercises registered hook handlers with a simulated
Pi context. It covers ordinary and protected operations, in the shell and through the GitHub MCP, headless refusal, approval,
the skills that a change calls for, a bounded verification reminder, and the post-compaction context message. CI runs it. Run it
on the host: the runtime container intentionally excludes `.agents`, and the root `pnpm test` does not run this check.
These tests do not establish a security sandbox or prove model-generated compaction summaries are
complete; the hook deliberately retains Pi's built-in summarizer.
