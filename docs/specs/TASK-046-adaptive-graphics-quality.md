# TASK-046 — Adaptive Graphics Quality

## 1. Title and task ID

- **Title:** TASK-046 — Adaptive Graphics Quality
- **Task ID:** TASK-046
- **Spec path:** `docs/specs/TASK-046-adaptive-graphics-quality.md`
- **Status:** implemented on branch `feature/task-045-046-adaptive-graphics`, not merged, not deployed.
- **Dependencies:** TASK-045 (audit and reproducible baseline), TASK-005 (graphics tiers).

## 2. Context

The graphics preset is chosen once and never changes, whatever the frame rate. On the reference Intel
iGPU at DPR 2, Medium, High and Ultra run far below their goals (see TASK-045), so a player who picks a
high preset, or whose browser auto-detects one, gets a slideshow. The graphics initiative asks for
adaptive quality that treats the preset as a ceiling.

## 3. Goal

While the game runs, step down the cheapest-to-lose rendering costs one at a time when frames stay
slow, and restore them when frames stay fast, without ever going above the chosen preset, without
reacting to single spikes and without per-frame React state.

## 4. Requirements

1. **Preset is the ceiling.** Level 0 is the preset itself. Every level only lowers values.
2. **Ladder** (ordered by visual loss per millisecond saved), skipping rungs that change nothing for a
   preset: `dpr-step` (DPR cap −0.25, minimum 1), `ssao-off`, `dpr-1`, `shadow-half` (minimum 512),
   `bloom-off`. Low → no rungs (the controller stays idle), Medium → 4 (its DPR cap 1.25 makes
   `dpr-step` and `dpr-1` the same rung), High and Ultra → 5.
   A `lod-near` rung (foliage and character LOD distances ×0.75) was prototyped and measured: at the
   deepest level it saved no frame time on either map (plaza 37.2/36.8 FPS vs 37.4/36.8, mall
   34.9/35.4 vs 35.0/35.1) and visibly coarsened trees, so it is kept only as an A/B diagnostic op.
3. **Never adapted:** textures, materials, anisotropy, HDRI, fog, shadow type, character count,
   tone mapping, vignette and LOD distances. These would need reloads or would change the visual identity.
4. **Controller** (`AdaptiveQualityController`, pure TypeScript):
   - Rolling window of up to 90 frame deltas, also usable once it spans 1.5 s with at least 12 frames;
     the decision uses the window median.
   - Slow means median above 1.15 × budget; fast means median at or below 1.05 × budget for 60 FPS
     goals (vsync cannot show headroom) or 0.8 × budget for 30 FPS goals. The gap is the hysteresis band.
   - One step down after 2 s of slow frames; one step up after 6 s of fast frames.
   - At least 3 s between any two changes; the window and timers restart after each change.
   - A drop within 15 s of a recovery doubles the hold for that recovery (cap 60 s) to stop oscillation.
   - Frames that are not finite, ≤ 0 ms or > 1000 ms are ignored.
   - Goals: Low 60, Medium 30, High 60, Ultra 60 FPS. No GPU-name or vendor detection.
5. **Runtime:** `AdaptiveQualityMonitor` is a renderless child of the Canvas. It samples in `useFrame`
   at priority 0, so it never takes over rendering. It writes a small external store
   (`useEffectiveGraphicsConfig.ts`) only when the level changes. It resets to level 0 when the preset,
   the toggle or the map changes, clears its window when the tab is hidden, and removes its listeners
   on unmount.
6. **Consumers** read `useEffectiveGraphicsConfig()` for the adapted knobs only: the Canvas DPR cap,
   the sun shadow-map size, the composer (SSAO, bloom), and (for the A/B-only `lod-near` op) foliage LOD
   distances (not when a probe pins a tier) and character LOD thresholds. Every other consumer keeps the preset.
7. **User control:** Settings → Adaptive quality (On by default, persisted in `the-simsis-preferences`
   as `adaptiveQuality`, validated on load). Spanish and English strings.
8. **Diagnostics (all builds, read-only):**
   - `?adaptive=0|1` forces the controller off or on for one page load.
   - `?gfxLevel=N` pins a ladder level and disables the controller.
   - `?gfxOps=a,b` applies exactly these ops for per-effect A/B captures. It also accepts the A/B-only
     ops `lod-near`, `vignette-off`, `hdri-off` and `post-off`, which are never part of the ladder.
   - `window.__simsisAdaptiveQuality()` returns `{active, preset, level, ladder, forcedOps,
forcedLevel, medianMs, budgetMs}`.

## 5. Verification

- `apps/web/src/game/settings/adaptiveQuality.test.ts`: ladders per preset, bounds on the deepest
  rung, capsule-only stays capsule-only, cached frozen configs, forced ops, sustained degrade, one
  rung per cooldown, spikes and short bursts ignored, recovery, hysteresis band, oscillation backoff,
  min and max bounds, invalid readings, slow-device reaction time, reset, URL parsing.
- Matched production benchmarks with `?adaptive=0` must match the main build (no regression).
- Adaptive-on runs for Medium, High and Ultra on the Intel iGPU, plus captures of the deepest rung.
- `npx pnpm check`.

## 6. Limits

- The ladder cannot rescue a scene that is slow at its deepest rung; texture and geometry costs are
  follow-up work (TASK-047 to TASK-051).
- A 60 Hz display caps measured FPS at 60, so a 60 FPS goal recovers at "at the budget", not below it.
- Level resets on map travel, so each map re-measures from the preset (about 3.5 s per rung).

## 14. Documentation impact

- **Documentation required:** yes
- **Reason:** new runtime behaviour, a new persisted preference, a Settings control and new
  diagnostic URL parameters.
- **Game Codex:** none — gameplay unchanged
- **Engineering Manual:** `docs/technical/rendering-performance.md` (adaptive quality section,
  dependency map), `docs/technical/testing.md` — update
- **ADRs:** none — no stack, cost or security-model change
- **Templates/governance:** none
