# TASK-046 — Adaptive Graphics Quality

## Status

Implemented on branch `feature/task-045-046-adaptive-graphics`. Not merged, not deployed. Spec:
[`docs/specs/TASK-046-adaptive-graphics-quality.md`](../specs/TASK-046-adaptive-graphics-quality.md).
Evidence: [`docs/reviews/TASK-046/evidence.md`](../reviews/TASK-046/evidence.md).

## Goal

Keep the game playable when the chosen preset is too heavy for the device, by lowering the costliest
effects one step at a time and restoring them when there is headroom, with the preset as the ceiling.

## Scope delivered

- Pure controller and ladder (`adaptiveQuality.ts`): rolling median window, hysteresis, hold times,
  cooldown, oscillation backoff, bounds, invalid-frame filtering.
- Ladder: DPR step, SSAO off, DPR 1, half shadow map, bloom off. Low has no rungs.
- Renderless `AdaptiveQualityMonitor` in the Canvas; level store and `useEffectiveGraphicsConfig()`
  used by the Canvas DPR, lighting, the composer, foliage and character LOD.
- Settings toggle (on by default, persisted, Spanish and English), URL diagnostics `?adaptive`,
  `?gfxLevel`, `?gfxOps`, and `window.__simsisAdaptiveQuality()`.
- 52 settings tests. Intel iGPU: plaza Ultra 12.9 → 40.3 FPS, mall High 17.3 → 38.4 FPS with adaptive
  quality on. RTX: no change, level stays 0.

## Decisions

- Order of rungs follows the measured A/B: SSAO and resolution are the big costs; bloom and shadow
  size are cheap and go last.
- A `lod-near` rung was measured, saved nothing and made trees look worse, so it was dropped.
- Textures, materials, HDRI, fog, vignette and character count are never adapted: they would need
  reloads or would change the art direction.
- No GPU-name detection; decisions use measured frame time only.

## Not verified here

Long sessions, 120 Hz displays, other GPUs. No independent fresh-context review.

## Documentation impact

- Required: yes
- Docs updated/verified: this record, the spec, `docs/reviews/TASK-046/evidence.md`,
  `docs/technical/rendering-performance.md`, `docs/technical/testing.md`.
- Reviewer result: self-review, not independent; checks listed in the evidence file.
