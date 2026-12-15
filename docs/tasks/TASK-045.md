# TASK-045 — Graphics Audit and Reproducible Baseline

## Status

Implemented on branch `feature/task-045-046-adaptive-graphics`. Not merged, not deployed. Spec:
[`docs/specs/TASK-045-graphics-audit-baseline.md`](../specs/TASK-045-graphics-audit-baseline.md).
Evidence: [`docs/reviews/TASK-045/evidence.md`](../reviews/TASK-045/evidence.md).

## Goal

Measure the plaza and the shopping center at every graphics preset in a way anyone can repeat, so the
rest of the graphics initiative is judged against real numbers.

## Scope delivered

- Benchmark harness flags (built by DevOps, chosen and reviewed here): `--map`, `--no-blur`, `--prefs`,
  `--screenshot`, `--repeat`, `--counters`, `--tier all`, `--probe`, `--sample-seconds`, `--help`.
- Audit finding: all earlier sessionless runs measured the game behind the login screen's 14 px blur.
  Plaza Low on main goes from 50 to 59.9 FPS once the blur is removed.
- Matched main-vs-branch tables for both maps and all four presets on the Intel iGPU, Ultra on the
  RTX 5070, renderer counters for every preset, 10 screenshots.

## Decisions

- Old benchmark tables stay in the docs but are labelled as blurred-backdrop numbers.
- Raw JSON is committed next to the evidence so every table can be re-checked.

## Not verified here

Texture memory in bytes, heap growth, loading time, RTX Low to High, other hardware. No independent
fresh-context review (the initiative allows only two agents).

## Documentation impact

- Required: yes
- Docs updated/verified: this record, the spec, `docs/reviews/TASK-045/evidence.md`,
  `docs/technical/rendering-performance.md`, `docs/technical/testing.md`.
- Reviewer result: self-review, not independent.
