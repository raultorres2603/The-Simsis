# TASK-045 — Graphics Audit and Reproducible Baseline

## 1. Title and task ID

- **Title:** TASK-045 — Graphics Audit and Reproducible Baseline
- **Task ID:** TASK-045
- **Spec path:** `docs/specs/TASK-045-graphics-audit-baseline.md`
- **Status:** implemented on branch `feature/task-045-046-adaptive-graphics`, not merged, not deployed.
- **Dependencies:** TASK-005 (benchmark harness), TASK-043 and TASK-044 (current plaza and mall).

## 2. Context

The graphics initiative starts with an audit of the plaza and the shopping center and a baseline
that later changes can be measured against. The audit found that every sessionless production
benchmark since TASK-005 measured the login backdrop: `.scene-layer--blurred .scene-canvas` applies
`filter: blur(14px)` and a 1.04 scale (`apps/web/src/styles/entry.css`), the login card composites on
top, and the scenario's walk and chat steps do nothing without a session. The blur is a full-screen
filter, so those numbers include a cost players never pay in the game. The mall had never been
benchmarked, and the per-effect ablation from TASK-005 AC-03 was recorded as blocked and never run.

## 3. Goal

1. A benchmark that measures what a player sees: either map, no login blur, any preset, repeatable,
   with screenshots, renderer counters and page probes.
2. A matched baseline for both maps and all four presets on the reference Intel iGPU.
3. The cost of each effect, measured one at a time in production builds.

## 4. Requirements

1. `scripts/benchmark-fps.mjs` (built by DevOps, reviewed here) gains `--map plaza|mall`, `--no-blur`,
   `--prefs '<json>'`, `--screenshot <png>`, `--repeat <n>`, `--counters`, `--tier all`,
   `--probe '<expr>'` and `--sample-seconds <n>`. Defaults keep the old behaviour, so historical runs
   stay reproducible.
2. Per-effect A/B uses `?gfxOps=` (TASK-046) on a production build, one op per run, High preset.
3. Renderer counters (draw calls, triangles, textures) come from a dev build with `?debugFps=1`,
   because production builds do not expose them.
4. Raw JSON for every run is kept under `docs/reviews/TASK-045/` with a summary in
   `docs/reviews/TASK-045/evidence.md`, and the old blurred numbers are labelled as such in
   `docs/technical/rendering-performance.md`.

## 5. Verification

- Every benchmark run exits 0 with a hardware renderer and no console errors.
- Matched pairs of the main build and the branch build with adaptive quality off agree within
  run-to-run noise (TASK-046 must not regress fixed presets).

## 6. Limits

- One machine (Intel RPL-S iGPU, 2880 × 1800 panel, DPR 2). The RTX 5070 laptop GPU was not measured
  in this task.
- The scenario has no session, so no other players join and the room is offline.
- Plaza runs show periodic 0.8–1.6 s stalls (also on main), so plaza p95 and max values are noisy;
  medians and repeated runs are used for decisions.
- Memory growth across plaza ↔ mall travel needs a session and is left to TASK-048.

## 14. Documentation impact

- **Documentation required:** yes
- **Reason:** new benchmark flags, a corrected interpretation of every earlier benchmark, a new
  baseline and measured effect costs.
- **Game Codex:** none — gameplay unchanged
- **Engineering Manual:** `docs/technical/rendering-performance.md`, `docs/technical/testing.md` — update
- **ADRs:** none — no stack, cost or security-model change
- **Templates/governance:** none
