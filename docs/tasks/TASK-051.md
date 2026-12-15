# TASK-051 — Benchmark Smoke in CI, Full RTX Baseline and Loading Metrics

## Status

In progress (part 1 of 3: CI benchmark smoke). DevOps-owned infrastructure with Principal Engineer review.

Part 1 (this change): a Low-preset smoke on plaza and mall in CI (`bench-smoke` job). Part 2, the
four-preset RTX baseline, and part 3, loading metrics, are not started.

## Goal

- A short Low-preset benchmark smoke in CI (software renderer, regression detection only, no FPS
  claims).
- The full four-preset RTX baseline for both maps (TASK-045 measured Ultra only).
- Loading metrics: time to first frame, time to textures ready per preset, bytes per map.

## Documentation impact

- Required: yes
- Docs updated/verified: `docs/technical/rendering-performance.md` (new "CI benchmark smoke"
  section). `docs/technical/testing.md` is not changed in part 1; the owner listed it for the
  RTX and loading parts.
- Reviewer result: pending.
