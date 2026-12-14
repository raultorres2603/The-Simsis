# TASK-042 matched FPS benchmark plan

- **Baseline:** commit `4b776fc0a138e2f943cb28bd15f8b53c4452e1ae` plus the saved pre-follow-up TASK-042 diff; production preview on port 4174; bundle `index-DxI8Lrlq.js`.
- **After:** the same commit plus the complete current working-tree diff; production preview on port 4173; bundle `index-UK3tUim6.js`.
- **Matrix:** Low, Medium, High, Ultra; three repeats per phase, interleaved baseline/after with alternating order; 24 runs total.
- **Viewport:** 1440 × 900 CSS pixels, deviceScaleFactor 2, integrated adapter preference, `--require-hardware`.
- **Scenario:** the committed harness warmup followed by its 30-second walk/chat/zoom scenario; local authenticated session, preview room offline.
- **Limits:** Medium average FPS ≥ 30 in every after repeat; per-repeat average frame-time delta ≤ +2.0 ms, p50 delta ≤ +2.0 ms, and p95 delta ≤ +5.0 ms. A tier passes only when every repeat meets all limits.
- **Host:** the same Intel RPL-S UHD renderer for every run. An interactive desktop and the local account stack remain running, so host contention is recorded as a limitation rather than hidden.
- **Raw files:** `bench-<phase>-<tier>-r<n>.json`; no filename may overwrite another phase, tier, or repeat.
- **Verdict:** medians are computed from the raw JSON only after all 24 files exist; every repeat is checked against the limits above.
