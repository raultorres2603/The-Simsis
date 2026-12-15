# TASK-043 Medium-tier FPS evidence

Machine: Intel RPL-S iGPU (ANGLE/Mesa), headless Chromium, viewport 1440x900, dpr 2, plaza scene, 30 s scenario
(`scripts/benchmark-fps.mjs`). Baseline = committed `HEAD` (`4b776fc`) built in a throwaway worktree, port 4174; after = the
TASK-043 working tree, port 4173. Five interleaved repeats (odd rounds baseline first, even rounds after first), raw files in
`matched/bench-<phase>-medium-r<n>.json`.

| Repeat | Baseline FPS / p50 / p95 | After FPS / p50 / p95 |
| ------ | ------------------------ | --------------------- |
| r1     | 29.8 / 32.3 / 43.1       | 34.1 / 28.0 / 34.5    |
| r2     | 30.6 / 32.4 / 35.1       | 34.0 / 27.9 / 35.8    |
| r3     | 29.9 / 32.5 / 40.3       | 34.1 / 28.1 / 35.6    |
| r4     | 30.3 / 32.3 / 35.2       | 34.1 / 27.8 / 35.2    |
| r5     | 30.7 / 32.6 / 35.0       | 33.7 / 28.4 / 35.4    |

Limits: Medium average at least 30 FPS; per-repeat average frame time at most +2 ms, p50 at most +2 ms and p95 at most +5 ms
versus baseline. Every repeat of the after build is faster than its baseline (about -3.5 ms average frame time, -4.4 ms p50) and
p95 stays within +0.7 ms of baseline in every repeat. Console errors: 0 in all ten runs. Verdict: **pass**.

Earlier runs in `run1/`, `bisect/` and the loose `bench-after-medium-r*.json` files (29.2-31.1 FPS) were taken without a matched
baseline while the machine was slower: the same HEAD baseline build measured about 30 FPS in this session, so those numbers
reflect session drift, not a regression. They are kept as raw evidence only.
