# TASK-058 — Realistic Reflections and Advanced Water Materials

## Status

in-review

## Goal

Glass that reads as glass, subtle believable reflections on polished floors, and fountain water
that reflects the scene, scaled by the existing graphics presets and adaptive quality. Spec:
[TASK-058 spec](../specs/TASK-058-reflections-water-materials.md).

## Scope

- Reflection architecture decision (environment map, Fresnel, selective planar; SSR and refraction
  rejected).
- One planar reflector per map: lower fountain pool (High, Ultra), mall tile and parquet (Ultra).
- Dielectric glass with Fresnel-weighted alpha (mall) and Fresnel sky tint on Low (plaza windows).
- Fountain water shader extended; the mall pool reuses it.
- `GraphicsConfig` fields and a `reflection-off` adaptive rung.

## Out of scope

Screen-space reflections, refraction, reflections on vertical glass, held drinks, fluid simulation.

## Constraints

- No new dependency, no Canvas or composer change, no backend or deployment change.
- Per-tier bounds: average FPS ≤ 10 % lower, p95 ≤ 15 % higher than `main`.

## Dependencies

TASK-039 (fountain water), TASK-044 (mall floors), TASK-046 (adaptive quality), TASK-048 (mall
environment).

## Spec

- `docs/specs/TASK-058-reflections-water-materials.md`

## Documentation impact

- Required: yes
- Spec section: `docs/specs/TASK-058-reflections-water-materials.md` §14
- Docs updated/verified: `docs/technical/rendering-performance.md`, `docs/technical/testing.md`,
  this record, the spec.
- Evidence: [`docs/reviews/TASK-058/evidence.md`](../reviews/TASK-058/evidence.md).
- Reviewer result: see Review.

## Implementation

| Area       | Change                                                                                                                          |
| ---------- | ------------------------------------------------------------------------------------------------------------------------------- |
| Reflection | `scene/reflections/planarReflection.ts`, `usePlanarReflection.ts`: fitted mirrored camera, oblique clip, mip blur, mirror share |
| Glass      | `scene/glassSurface.ts`; café, residence, house, bus shelter, mall glass slot; `building.glass` preset metalness 0              |
| Water      | `waterSurface.ts`: orthographic Fresnel, swell, impact foam, constant depth; mall pool uses it                                  |
| Settings   | `planarReflectionSize`, `planarReflectionInterval`, `planarFloors`; adaptive `reflection-off`                                   |

Found while checking the running game: the physically weighted reflection was invisible from the
game camera (Fresnel about 4 % at 40°), proven with a debug build that painted the raw sample. A
small per-material mirror share fixed it.

## Review

Independent fresh-context review (2026-12-17): no code defects. It compiled every patched material
against three r187 in headless Chromium with no shader errors, re-ran the scene and settings tests
(311 passed) and recomputed the benchmark medians from the raw JSON (exact match). Docs fixed after
review: adaptive ladder table (new rung 2), dependency map, `?gfxLevel` note, "resizes" wording.
Noted, not changed: the mall Ultra floor effect is subtle for its cost (inside bounds); plaza panes
stay opaque by design; the `uPrActive` value in the lifecycle JSON is a cached uniform and does not
show the pass state (frame-buffer binds do); screenshots show the local test player name tag.

## Verification

- `npx pnpm check` passed locally (format, docs, lint, typecheck, tests: web 74 files / 694 tests,
  build); CI runs it again on the PR.
- Interleaved benchmarks, render statistics, lifecycle and context-loss checks, and screenshots of
  plaza, mall and mall upper floor on all four tiers: see the evidence file. All bounds pass.
- Not run: `scripts/render-stability-check.mjs` (needs a signed-in session), the discrete GPU, a
  phone.

## Open questions / blockers

- None.
