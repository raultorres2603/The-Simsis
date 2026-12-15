# TASK-051 — Benchmark Smoke in CI, Full RTX Baseline and Loading Metrics

## Status

In progress (part 1 of 3: CI benchmark smoke). DevOps-owned infrastructure with Principal Engineer review.

Part 1 (merged in #45): a Low-preset smoke on plaza and mall in CI (`bench-smoke` job). Follow-up
fix: the harness now waits up to 45 s for Chromium to start and reads its DevTools address across
stderr chunks; the first PR run after #45 failed plaza on a 10 s cold start. Part 2, the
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
- Launch-timeout fix: `scripts/benchmark-fps.mjs` header and the CI section of
  `docs/technical/rendering-performance.md` document `BENCH_CHROME_LAUNCH_TIMEOUT_MS`.
- Reviewer result: part 1 reviewed by the Principal Engineer (not independent).
