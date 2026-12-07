# TASK-012: Close the measured p95 frame-time gap (Medium ladder + RTX tail)

## Status

specified — READY for implementation (sequenced after TASK-011)

## Goal

TASK-005's 2026-12-07 measured matrix showed the tier retune delivered large average gains but three
acceptance criteria still fail on the **p95 tail**:

| Case (1440×900, 30 s scenario) | Measured                                          | Target        | Verdict           |
| ------------------------------ | ------------------------------------------------- | ------------- | ----------------- |
| Intel Medium DPR 2             | p95 40.3–41.2 ms (avg 31.0–31.6)                  | p95 ≤ 33.3 ms | AC-04 FAIL (tail) |
| NVIDIA High DPR 2              | p95 23.6–23.9 ms (avg 60.0, p50 16.6, max ≤ 29.7) | p95 ≤ 20 ms   | AC-07 FAIL (tail) |
| NVIDIA Ultra DPR 2             | p95 23.4–24.3 ms (avg 60.0, p50 16.6, max ≤ 31.5) | p95 ≤ 20 ms   | AC-08 FAIL (tail) |

Make these criteria genuinely pass, or replace them with defensible, measured targets — without
breaking the TASK-005 visual floor.

## Scope

- Apply the TASK-005 §4.10 Medium fallback ladder in order and re-measure: `ssao: 'off'` →
  `dprCap: 1.0` → `bloom: 'off'` → `shadowMapSize: 512` → report `BLOCKED` with real numbers.
- Diagnose the NVIDIA p95 tail (23–24 ms at every tier including Low, on a vsync-capped 60 fps
  display) before touching visuals: separate GPU cost from PRIME compositing, GC, DOM/HUD work and
  measurement noise.
- Decide, with evidence, whether the `p95 ≤ 20 ms` target is achievable under PRIME offload, or must
  be restated (e.g. a p95 band plus a hitch budget) — and record that decision in the docs.
- Re-run the mandatory ablations the TASK-005 spec deferred (composer on/off, MSAA, SSAO, bloom,
  DPR 1.0/1.25/1.5, shadows off/1024/2048, character LOD vs capsule) to justify the final table.
- Update `GraphicsConfig.ts`, its tests, the tier tables in `docs/technical/rendering-performance.md`
  and `docs/specs` references where stale, plus new evidence JSON under `docs/reviews/TASK-012/`.

## Out of scope

- Lowering High/Ultra visuals below the TASK-005 §4.1 floor to chase Intel 30 fps (explicitly
  forbidden by §4.10 point 5).
- Renderer rewrites, new post-processing effects, new assets, or dependency changes.
- Player-vs-player collision and interaction motion (TASK-011 owns those).
- Production deployment.

## Constraints

- Measurement protocol: production build, 1440×900, 30 s walk/chat/zoom, **two runs per row and the
  lower average decides**, a third run when the two differ by more than 15 %.
- No other Chromium/GPU work may run during measurement (the TASK-005 stress-run appendix showed
  concurrent headless rendering depresses results ~30 %).
- `--require-hardware` must confirm the real ANGLE renderer string for every recorded row.
- Zero cost, no new dependencies, server authority untouched, i18n for any user-facing copy (e.g. a
  tier label or warning) with Spanish default.
- Sequenced **after** TASK-011 lands, so animation/collision work is not being measured mid-flight.

## Dependencies

- TASK-005 (tier table, adapter preference, working harness — `d5f5ed7`).
- TASK-010/TASK-011 (remote avatars and overlays add per-frame work that must be part of the measured
  scene).

## Spec

`docs/specs/TASK-012-p95-frame-time.md` — READY (913 lines, 15 FRs, acceptance criteria with numeric thresholds, diagnostic ablations, vsync-aware p95 rule).

## Documentation impact

- Required: yes (spec §14 complete)
- Spec section: `docs/specs/TASK-012-p95-frame-time.md` §14
- Docs updated/verified: pending
- Evidence: pending (`npx pnpm docs:check` + measured JSON in `docs/reviews/TASK-012/`)
- Reviewer result: pending

## Implementation

Pending.

## Review

Pending.

## Verification

Pending. Measured rows must include renderer strings, run count, and the exact command lines.

## Open questions / blockers

- Is `p95 ≤ 20 ms` meaningful under PRIME offload at vsync 60? If not, what replaces it (p95 band +
  hitch budget + max frame time)?
- Does Medium need the full ladder or only `ssao: 'off'`? The idle-vs-active p95 equality suggests a
  structural cost, not a scenario cost — the ablation must say which.
- Should the default tier on Intel iGPU change from Medium to Low if Medium cannot hold p95 ≤ 33.3 ms
  after the ladder? That is a visual-direction decision for the user.
