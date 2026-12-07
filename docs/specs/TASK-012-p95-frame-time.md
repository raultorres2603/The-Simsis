# TASK-012 — Close the Measured p95 Frame-Time Gap

## 1. Title and task ID

- **Title:** TASK-012 — Close the Measured p95 Frame-Time Gap
- **Task ID:** TASK-012
- **Spec path:** `docs/specs/TASK-012-p95-frame-time.md`
- **Status:** READY for implementation, with the TASK-011 approval start gate in §4.1
- **Inspected state:** 2026-12-07, branch `animations-characters`, commit `918f4d1` with
  TASK-011 work still uncommitted. Inspected the TASK-005 spec and task record, all five clean
  benchmark JSON files, the loaded-run caveat, `scripts/benchmark-fps.mjs`, `GraphicsConfig.ts`,
  `GraphicsConfig.test.ts`, `GraphicsEffects.tsx`, `GameCanvas.tsx`, `Lighting.tsx`, `Characters.tsx`,
  `useGameStore.ts`, the rendering/development/testing references, the Game Codex, the art
  direction, the canonical architecture handbook, and the documentation governance/template files.
- **Dependencies:** TASK-005's tier table and working harness; TASK-010/TASK-011 scene behavior.
  Implementation must not start until TASK-011 is approved and its final diff is in the measured
  tree. `docs/tasks/TASK-012.md` is Orchestrator-owned and must not be edited by the Implementer.
- **Readiness:** No blocking product, architecture, cost, or security decision remains. The RTX
  strict-versus-revised decision is an evidence-selected rule in §4.5, not an Implementer preference.
  A default-tier change after a complete Medium-ladder failure is explicitly not approved and must
  return to the user. Hardware unavailability blocks the affected measured criterion; it never
  permits a guessed or software-rendered pass.
- **Acceptance criteria:** 18 testable criteria in §11.

## 2. Context

TASK-005 materially improved average throughput but left three measured tail failures. The clean
2026-12-07 runs, not the contaminated `*-loaded.json` stress runs, establish this task's starting
point:

| Hardware / tier, 1440 × 900 CSS, DPR 2 | Average FPS | p50          | p95          | Max          | Existing verdict              |
| -------------------------------------- | ----------- | ------------ | ------------ | ------------ | ----------------------------- |
| Intel RPL-S UHD, Low                   | 60.0        | 16.6 ms      | 21.1–21.5 ms | 26.6–30.1 ms | Pass                          |
| Intel RPL-S UHD, Medium                | 31.0–31.6   | 31.4–32.0 ms | 40.3–41.2 ms | 49.3–50.0 ms | Average passes; p95 > 33.3 ms |
| Intel RPL-S UHD, High                  | 20.8–20.9   | 47.6–47.9 ms | 57.2–57.4 ms | 64.6–68.4 ms | Below 30 fps; report honestly |
| Intel RPL-S UHD, Ultra                 | 17.0        | 58.6–58.7 ms | 68.8–69.2 ms | 77.4–77.8 ms | Below 30 fps; report honestly |
| NVIDIA RTX 5070 Laptop, High           | 60.0        | 16.6 ms      | 23.6–23.9 ms | 27.7–28.3 ms | Only p95 > 20 ms fails        |
| NVIDIA RTX 5070 Laptop, Ultra          | 60.0        | 16.6 ms      | 23.4–24.3 ms | 26.7–31.5 ms | Only p95 > 20 ms fails        |

Intel Medium idle p95 is 41.2 ms, matching its active 40.3–41.2 ms tail. The Medium tail is
therefore structural rather than specific to walking, chat, or zoom. On the RTX, every tier reaches
60.0 fps average with p50 16.6 ms and max at most 31.5 ms, but even Low has a 20.4–21.1 ms p95.
That cross-tier pattern requires diagnosis before any visual change.

The executable starting configuration is Medium `ssao: 'low'`, `dprCap: 1.25`, `bloom: 'subtle'`,
`shadowMapSize: 1024`, and `composerMultisampling: 0`. High/Ultra use DPR 1.5 and their TASK-005
visual floor. `detectGraphicsSetting()` currently maps `navigator.hardwareConcurrency <= 4` to Low
and every other browser to Medium; it does not inspect the renderer string.

The existing harness now launches hardware Chromium successfully, supports repeated `--tier` and
`--dpr` arguments, `--adapter`, `--require-hardware`, `--idle`, `--out`, `CHROMIUM_BIN`,
`CHROME_FLAGS`, and PRIME environment labels. It measures 30 seconds after a 3-second warmup and
stores summary percentiles. It does not yet store raw intervals, hitch counts, per-action metrics,
or diagnostic CPU/GC/DOM data. Those additions are needed for a defensible tail decision and an
automated regression check.

Concurrent rendering depressed earlier measurements by roughly 30%. All verdict runs therefore
require an isolated GPU window. The loaded JSON files remain concurrency evidence only.

## 3. Goal

Close the Intel Medium p95 gap by executing the approved cumulative fallback ladder, and resolve the
RTX tail by either proving the original ≤20 ms p95 contract or applying the pre-defined
vsync-aware contract in this spec after a documented diagnosis. Deliver the deferred ablation
matrix, preserve High/Ultra visuals, keep the RTX at 60-class throughput, and leave machine-readable
baselines plus a local regression checker so future changes cannot silently weaken the result. This
is not a renderer redesign, a visual downgrade, a new game feature, or a hosted CI/deployment task.

## 4. Functional requirements

### 4.1 Start gate, baseline, and measurement isolation

- **FR-01 — TASK-011 start gate.** Record the TASK-011 approval link and the exact measured commit
  SHA in `docs/reviews/TASK-012/evidence.md` before changing renderer configuration. The working
  tree used for baseline and final measurements must contain the approved TASK-011 animation,
  interaction, and collision code. Do not measure while another agent is editing or running GPU
  work. If TASK-011 is not approved, implementation remains pending rather than rebasing or
  modifying TASK-011 locally.
- **FR-02 — Fresh baseline.** On that tree, before any permanent tier edit, measure Intel
  Low/Medium/High/Ultra and NVIDIA High/Ultra at DPR 2 using the verdict protocol in §4.2. Compare
  Intel Medium and RTX High/Ultra with the clean TASK-005 values above. Explain any average-FPS
  difference greater than 20% using the scenario, renderer, Chrome version, thermal state, or host
  load. TASK-005 values are historical context, not a substitute for this run.
- **FR-03 — Valid and isolated evidence.** Every verdict row must use `--require-hardware`, the
  actual ANGLE renderer string, no console errors, and no other rendering Chromium or known GPU
  workload. Close leftover benchmark browsers through the harness cleanup or normal process
  management; never kill a user's interactive browser indiscriminately. Record the isolation check
  and any non-rendering background browser in the evidence. A contaminated run is discarded and
  repeated, never averaged into a verdict.

### 4.2 Canonical verdict protocol and commands

- **FR-04 — Production-only sampling.** Build and serve the production application; do not use the
  Vite dev server, dev overlays, or a development bundle for performance claims.

  ```sh
  npx pnpm --filter @the-simsis/web build
  npx pnpm --filter @the-simsis/web exec vite preview --host 127.0.0.1 --port 4173
  ```

  The preview runs offline because port 4173 is outside the Worker origin allowlist. The chat step
  exercises the existing local/demo DOM path. Do not describe these runs as multiplayer load tests.

- **FR-05 — Two runs and conservative verdicts.** Each pass/fail row uses the 30-second
  walk/chat/zoom scenario at 1440 × 900 CSS and `deviceScaleFactor: 2`, after the existing 3-second
  warmup. Run separate fresh-browser invocations twice. Use the lower average FPS and the higher
  p50, p95, and max values across the runs. Every run must independently satisfy a hitch-count or
  max-frame ceiling. If `(highestAverage - lowestAverage) / lowestAverage > 0.15`, run a third fresh
  invocation and apply the same conservative rule to all three. Report every run; never select the
  best run.
- **FR-06 — Exact adapter commands.** Use explicit tier flags (`--tier all` is not supported by the
  executable parser). The following loops produce the final evidence; replace `final` with
  `baseline` for FR-02 and with the active ladder label for §4.3:

  ```sh
  for run in 1 2; do
    env -u __NV_PRIME_RENDER_OFFLOAD -u __GLX_VENDOR_LIBRARY_NAME DRI_PRIME=0 \
      npx pnpm bench:fps --url http://127.0.0.1:4173/ --require-hardware \
      --tier low --tier medium --tier high --tier ultra --dpr 2 --adapter integrated \
      --diagnostics --out "docs/reviews/TASK-012/bench-final-intel-run${run}.json"
  done

  for run in 1 2; do
    __NV_PRIME_RENDER_OFFLOAD=1 __GLX_VENDOR_LIBRARY_NAME=nvidia \
      npx pnpm bench:fps --url http://127.0.0.1:4173/ --require-hardware \
      --tier high --tier ultra --dpr 2 --adapter discrete \
      --diagnostics --out "docs/reviews/TASK-012/bench-final-nvidia-run${run}.json"
  done
  ```

  Intel rows must contain `Intel` and `RPL-S`; NVIDIA rows must contain `NVIDIA` and `RTX 5070`.
  A mismatch invalidates that row. PRIME variables are local benchmark invocations only, not
  application configuration or required player settings.

### 4.3 Intel Medium cumulative fallback ladder

- **FR-07 — Exact step order.** Evaluate S0 from the fresh baseline. If it misses average ≥30 fps,
  p95 ≤33.3 ms, or max ≤66.7 ms, apply exactly one next cumulative step, rebuild, and run the full
  two-run protocol. Stop at the first passing step. Do not reorder steps, combine future steps
  early, or tune another Medium field.

| Step               | `ssao`  | `dprCap` | `bloom`    | `shadowMapSize` | Required action                              |
| ------------------ | ------- | -------- | ---------- | --------------- | -------------------------------------------- |
| S0 `00-start`      | `'low'` | 1.25     | `'subtle'` | 1024            | Baseline; proceed only on failure            |
| S1 `01-ssao-off`   | `'off'` | 1.25     | `'subtle'` | 1024            | Measure; stop if passing                     |
| S2 `02-dpr-1`      | `'off'` | 1.0      | `'subtle'` | 1024            | Measure; stop if passing                     |
| S3 `03-bloom-off`  | `'off'` | 1.0      | `'off'`    | 1024            | Keep composer/ACES; measure; stop if passing |
| S4 `04-shadow-512` | `'off'` | 1.0      | `'off'`    | 512             | Last permitted fallback; measure             |

For each executed step, use the Intel command in FR-06 with only `--tier medium` and output names
`bench-medium-<step-label>-run1.json` and `bench-medium-<step-label>-run2.json`; add `run3` when
FR-05 requires it. Later, unexecuted steps are marked “not reached,” not guessed.

- **FR-08 — Final-step synchronization.** The first passing step is the final Medium configuration.
  Record that exact step set in `apps/web/src/game/settings/GraphicsConfig.ts`, the independent
  `EXPECTED.medium` table and any focused assertions in `GraphicsConfig.test.ts`, the tier/effects
  tables in `docs/technical/rendering-performance.md`, the Game Codex paths in §14, and the TASK-012
  evidence. Low, High, and Ultra values remain byte-for-byte equivalent in meaning to their starting
  configuration. Medium retains HDRI, PCF directional shadows, ACES tone mapping, and every field
  not named by the ladder.
- **FR-09 — Exhaustion and default-tier boundary.** If S4 still misses any Medium threshold, stop
  and report `BLOCKED` with all S0–S4 numbers. Do not invent a pass, lower High/Ultra, or change the
  default tier. `detectGraphicsSetting()` and `useGameStore.ts` remain unchanged in TASK-012. The
  Specifier's recommendation for a follow-up after exhaustion is Low for identified integrated GPUs,
  but that is a **user-visible default change requiring explicit user approval** and a separately
  specified detection/persistence rule. It is not an Implementer choice and must not be implemented
  through an unapproved renderer-string heuristic.

### 4.4 Mandatory deferred ablation matrix

- **FR-10 — Complete matrix before finalizing.** Run every applicable row below on the Intel RPL-S
  iGPU after FR-02 and before choosing the final Medium step. These are diagnostic temporary
  variants, not alternative acceptance targets. Each cell uses a production build, DPR 2 unless the
  row varies the tier cap, the 12-second scaled walk/chat/zoom scenario, `--diagnostics`, one fresh
  browser, and the same warmup/isolation rules. Record average FPS, p50/p95/max, hitches, canvas
  backing, and deltas against that family's baseline variant. A short ablation never proves a final
  30-second acceptance row.

| ID                        | Required tier(s)       | Baseline and comparison variants                                                   | Exact output stems                                                                                                                                                                                                   |
| ------------------------- | ---------------------- | ---------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| AB-01 Composer            | Medium at DPR cap 1.25 | Current composer on vs `postProcessing: false`                                     | `ablation-composer-on.json`, `ablation-composer-off.json`                                                                                                                                                            |
| AB-02 Composer MSAA       | High at DPR cap 1.5    | `composerMultisampling: 4` vs `0`                                                  | `ablation-msaa-4.json`, `ablation-msaa-0.json`                                                                                                                                                                       |
| AB-03 SSAO                | Medium at DPR cap 1.25 | `'low'` vs `'off'`; composer stays on                                              | `ablation-ssao-low.json`, `ablation-ssao-off.json`                                                                                                                                                                   |
| AB-04 Bloom               | Medium at DPR cap 1.25 | `'subtle'` vs `'off'`; SSAO stays low                                              | `ablation-bloom-subtle.json`, `ablation-bloom-off.json`                                                                                                                                                              |
| AB-05 DPR                 | Medium                 | Caps 1.0, 1.25, 1.5; all other values current                                      | `ablation-dpr-1-0.json`, `ablation-dpr-1-25.json`, `ablation-dpr-1-5.json`                                                                                                                                           |
| AB-06 Directional shadows | Medium and High        | Directional `castShadow: false`, map 1024, map 2048; keep each tier's other values | `ablation-shadows-medium-off.json`, `ablation-shadows-medium-1024.json`, `ablation-shadows-medium-2048.json`, `ablation-shadows-high-off.json`, `ablation-shadows-high-1024.json`, `ablation-shadows-high-2048.json` |
| AB-07 Point-light shadows | Ultra                  | `shadowCastingPointLights: 2` vs `0`                                               | `ablation-point-shadows-2.json`, `ablation-point-shadows-0.json`                                                                                                                                                     |
| AB-08 Ultra shadow map    | Ultra                  | Map 4096 vs 2048; point-light shadows remain 0                                     | `ablation-ultra-shadow-4096.json`, `ablation-ultra-shadow-2048.json`                                                                                                                                                 |
| AB-09 Characters          | Medium and High        | Tier full/capsule thresholds vs capsule-only `[0, 0]`; cap unchanged               | `ablation-characters-medium-full.json`, `ablation-characters-medium-capsule.json`, `ablation-characters-high-full.json`, `ablation-characters-high-capsule.json`                                                     |

Write each listed filename directly under `docs/reviews/TASK-012/`. For example:

```sh
env -u __NV_PRIME_RENDER_OFFLOAD -u __GLX_VENDOR_LIBRARY_NAME DRI_PRIME=0 \
  npx pnpm bench:fps --url http://127.0.0.1:4173/ --require-hardware \
  --tier medium --dpr 2 --adapter integrated --duration 12 --diagnostics \
  --out docs/reviews/TASK-012/ablation-ssao-off.json
```

- **FR-11 — Ablation validity and cleanup.** Measure each family baseline adjacent to its variants.
  If a repeated family baseline differs by more than 15% in average FPS, mark that family
  inconclusive and rerun it under clean conditions rather than claiming a delta. Revert every
  temporary ablation edit before the final diff, including temporary High/Ultra values and the
  directional `castShadow: false` edit in `Lighting.tsx`. The final `git diff` may contain only the
  passing Medium configuration and the permanent harness/docs/checker changes. Evidence must
  include the complete matrix and state which measured deltas justify, but do not reorder, the
  ladder.

### 4.5 RTX diagnosis and pre-authorized acceptance branch

- **FR-12 — Diagnose before permanent configuration changes.** Complete the following evidence
  table in `docs/reviews/TASK-012/evidence.md` before selecting an RTX contract or making any
  permanent tier/default change. Temporary §4.4 ablations are allowed. Every cause needs numeric
  evidence and one conclusion: `contributing`, `not indicated`, or `inconclusive`; an inconclusive entry must name the check performed. “Not measured” is not acceptable.

| Cause                                 | Required isolation and evidence                                                                                                                                                                                                                                                                  |
| ------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| PRIME/compositor overhead             | Compare Intel Low idle, RTX Low idle, and RTX High/Ultra idle at the same viewport. Record p50/p95/max, `>20`, `>25`, and `>33.3` ms counts, and composite-related trace events when exposed. A tier-independent idle tail supports compositor/cadence overhead rather than scene throughput.    |
| JS/GC spikes                          | Use `--diagnostics --trace`; report ScriptDuration/TaskDuration deltas, JS heap start/end/delta, GC event count/total/max, and the phase/timestamps of frames >25 ms. Do not infer GC solely from a heap sawtooth.                                                                               |
| HUD/DOM work                          | Compare active versus idle and the walk/chat/zoom `phaseMetrics`; report LayoutDuration, RecalcStyleDuration, layout/update events, and whether >25 ms frames cluster in chat or zoom. No HUD rewrite is authorized by a correlation alone.                                                      |
| Shader compile / first texture upload | Compare a cold active run with a `--prewarm-actions` active run and inspect first-action hitches plus compile/upload trace events when exposed. Asset loading remains outside steady-state acceptance; do not hide a repeatable in-scene stall as “warmup.”                                      |
| VSync/tearing cadence                 | Record the p50-derived refresh estimate and interval histogram (`≤17`, `>17–20`, `>20–25`, `>25–33.3`, `>33.3` ms). A diagnostic run with `--chrome-arg=--disable-gpu-vsync` may distinguish cadence from GPU saturation but is never acceptance evidence.                                       |
| Sampling method                       | Compare existing `performance.now()` callback intervals with diagnostic rAF-timestamp intervals from the same frames. Keep the existing summary fields and verdict metric unchanged; report both rather than switching metrics to obtain a pass. Exclude all `--trace` runs from final verdicts. |

Use these diagnostic commands in addition to the clean final runs:

```sh
env -u __NV_PRIME_RENDER_OFFLOAD -u __GLX_VENDOR_LIBRARY_NAME DRI_PRIME=0 \
  npx pnpm bench:fps --url http://127.0.0.1:4173/ --require-hardware --idle \
  --tier low --dpr 2 --adapter integrated --diagnostics --trace \
  --out docs/reviews/TASK-012/bench-diagnosis-intel-low-idle.json

__NV_PRIME_RENDER_OFFLOAD=1 __GLX_VENDOR_LIBRARY_NAME=nvidia \
  npx pnpm bench:fps --url http://127.0.0.1:4173/ --require-hardware --idle \
  --tier low --tier high --tier ultra --dpr 2 --adapter discrete --diagnostics --trace \
  --out docs/reviews/TASK-012/bench-diagnosis-nvidia-idle.json

__NV_PRIME_RENDER_OFFLOAD=1 __GLX_VENDOR_LIBRARY_NAME=nvidia \
  npx pnpm bench:fps --url http://127.0.0.1:4173/ --require-hardware \
  --tier high --tier ultra --dpr 2 --adapter discrete --diagnostics --trace \
  --out docs/reviews/TASK-012/bench-diagnosis-nvidia-active.json

__NV_PRIME_RENDER_OFFLOAD=1 __GLX_VENDOR_LIBRARY_NAME=nvidia \
  npx pnpm bench:fps --url http://127.0.0.1:4173/ --require-hardware \
  --tier high --tier ultra --dpr 2 --adapter discrete --diagnostics --trace --prewarm-actions \
  --out docs/reviews/TASK-012/bench-diagnosis-nvidia-prewarmed.json
```

- **FR-13 — Option A: retain the strict RTX target only with proof.** If the diagnosis identifies a
  harness/sampling/warmup defect and the corrected harness, with no High/Ultra production visual or
  runtime change, produces two clean non-trace confirmation runs at average ≥58 fps, p50 ≤17 ms,
  p95 ≤20 ms, and max ≤33.3 ms for both High and Ultra, select **RTX-STRICT**. Name the harness
  correction and link its diff and raw JSON. If reaching ≤20 ms instead requires a production
  JS/HUD/renderer change outside the approved measurement scope, stop for a spec amendment; do not
  improvise that optimization or call Option B a strict pass.
- **FR-14 — Option B: revised vsync-aware target.** If FR-13 is not proven after the complete
  diagnosis, select **RTX-VSYNC-60**. This branch is already authorized by the TASK-012 goal and
  requires no Implementer product decision. For both High and Ultra at DPR 2, every final run must
  satisfy:
  - average ≥58 fps and p50 ≤17 ms using the conservative two/three-run rule;
  - worst p95 ≤25.0 ms;
  - at most **36 intervals >25.0 ms per 30-second run** (2% of the nominal 1,800 frames);
  - max ≤33.3 ms in every run, equivalently zero intervals >33.3 ms at the recorded 0.1 ms precision.

  The evidence must explain that a 20 ms ceiling leaves only about 3.3 ms above one 60 Hz refresh
  and can reject sub-refresh PRIME/compositor jitter even when throughput is capped at 60 fps. The
  25 ms p95 band permits that bounded jitter, while the >25 ms hitch budget prevents the percentile
  from hiding a broader tail and the 33.3 ms ceiling rejects a full additional-refresh stall. No
  further relaxation is permitted. If RTX-VSYNC-60 fails, report `BLOCKED`; do not lower visuals or
  choose a larger band.

### 4.6 Visual floor, final matrix, and aliasing gate

- **FR-15 — High/Ultra floor and RTX regression protection.** Do not change any High/Ultra config
  value, SSAO preset, bloom preset, HDRI path/intensity, light, asset, DPR cap, shadow setting,
  character LOD, or cap to chase Intel 30 fps or an RTX percentile. Measure Intel High/Ultra and
  report their actual values without imposing a new 30 fps pass requirement. RTX High/Ultra must
  remain average ≥58 fps under either RTX branch. Capture final 1440 × 900 Medium, High, and Ultra
  screenshots and manually confirm readable characters, intact High/Ultra effects, no missing
  assets, and no console errors. Medium may lose only the effects explicitly removed by its passing
  ladder step.
- **FR-16 — TASK-005 step-7 aliasing check.** Attempt Medium `composerMultisampling: 2` only when
  (a) the final MSAA-0 configuration has lower-run average ≥33.0 fps and worst p95 ≤30.0 ms, and
  (b) the visual review records objectionable composer aliasing. If either condition is false, keep
  0 and record why 2 was not attempted. If attempted, capture before/after screenshots and repeat
  the complete Medium protocol; retain 2 only if average ≥30, p95 ≤33.3, and max ≤66.7 still pass
  and the visual improvement is recorded. Otherwise revert to 0. High/Ultra remain 0. A retained 2
  is part of the final config/test/docs synchronization in FR-08.

### 4.7 Harness diagnostics without changing the verdict metric

- **FR-17 — Backward-compatible harness extension.** Modify only `scripts/benchmark-fps.mjs` for the
  benchmark implementation. Existing flags and the existing `performance.now()`-based
  `avgFps`/`p50Ms`/`p95Ms`/`maxMs` fields keep their meaning. Add:
  - `--duration <seconds>`: finite 10–120 inclusive, default 30; divide the active scenario into
    equal walk/chat/zoom thirds and place the second wheel event halfway through the zoom third;
  - `--diagnostics`: raw callback and rAF-timestamp intervals, per-phase summaries, long-task data,
    and CDP `Performance.getMetrics` deltas as specified in §8.2;
  - `--trace`: opt-in numeric trace summaries for GC/DOM/composite events; never commit raw traces
    or use these runs for verdicts;
  - `--prewarm-actions`: one 9-second rehearsal (3 seconds per action phase) after normal warmup and
    before sampling, for first-use diagnosis only;
  - summary counts `framesOver20Ms`, `framesOver25Ms`, `framesOver33_3Ms`, `framesOver50Ms`, and
    `framesOver66_7Ms` on every run, computed with strict `>` comparisons from unrounded callback
    intervals.

  The 30-second default action timing, percentile calculation, output rounding, renderer detection,
  hardware rejection, and cleanup behavior must remain unchanged. Validate `--url` as local HTTP on
  `127.0.0.1`, `localhost`, or `::1`; reject other destinations before launching Chromium.
  Trace/diagnostic collection stays in the standalone Node script and injected sampler; no benchmark
  identifier enters the production bundle.

### 4.8 Committed regression checker and baselines

- **FR-18 — Local, CI-able regression command.** Create zero-dependency
  `scripts/check-benchmark-regression.mjs` and synthetic Node tests in
  `scripts/check-benchmark-regression.test.mjs`. Add root `test:benchmark` and include it in the
  existing `check` script without adding a package or changing `pnpm-lock.yaml`. The checker reads
  JSON only, performs no network or browser launch, validates all required metadata and finite
  numeric fields, groups actual runs by baseline row, applies FR-05's two/third-run rule, and exits
  0 only when every required row passes. Exit 1 for a measured/schema/threshold failure and 2 for
  CLI/file/JSON usage errors, with the failing row and metric in the output.

  ```sh
  node scripts/check-benchmark-regression.mjs \
    --baseline docs/reviews/TASK-012/performance-baselines.json \
    --actual docs/reviews/TASK-012/bench-final-intel-run1.json \
    --actual docs/reviews/TASK-012/bench-final-intel-run2.json \
    --actual docs/reviews/TASK-012/bench-final-nvidia-run1.json \
    --actual docs/reviews/TASK-012/bench-final-nvidia-run2.json
  npx pnpm test:benchmark
  ```

- **FR-19 — Recorded baselines and fixed tolerances.** Create
  `docs/reviews/TASK-012/performance-baselines.json` from the accepted final runs for Intel Low,
  Intel Medium, and RTX High/Ultra. Store the selected RTX contract, source run paths, actual
  renderer pattern, tier, DPR, scenario, canvas, and baseline avg/p50/p95/max/hitches. For each future
  actual set, require both the absolute contract and these regression bands against the recorded
  conservative baseline:
  - lower-run average ≥ baseline average × 0.95 (maximum 5% drop);
  - worst p50 ≤ baseline p50 + 1.0 ms;
  - worst p95 ≤ baseline p95 + 2.0 ms;
  - worst max ≤ baseline max + 5.0 ms;
  - each run's `framesOver25Ms` ≤ baseline's highest per-run count + 6.

  The absolute RTX-VSYNC-60 ceiling of 36 >25 ms intervals still applies when that contract is
  selected. Baseline edits require measured replacement JSON and review evidence; they must not be
  used to weaken an absolute target or hide a regression.

- **FR-20 — Reviewer verification without another GPU session.** Link every baseline value to raw
  JSON and every table row to its exact command. Generate and verify checksums from the repository
  root so the Reviewer can validate artifact integrity without rerunning Chromium:

  ```sh
  sha256sum docs/reviews/TASK-012/*.json > docs/reviews/TASK-012/checksums.sha256
  sha256sum -c docs/reviews/TASK-012/checksums.sha256
  ```

  The Reviewer runs the regression checker, its synthetic tests, the checksum check, unit/quality
  gates, and diff inspection. A reviewer rerun of the GPU matrix is optional, not a substitute for
  missing raw evidence.

### 4.9 Evidence and closeout

- **FR-21 — Complete evidence record.** `docs/reviews/TASK-012/evidence.md` must contain the measured
  commit/TASK-011 gate, environment/isolation, fresh baseline, all 25 ablation JSON links and deltas,
  every executed ladder step, the six-cause RTX table and selected branch rationale, final
  Intel/NVIDIA matrices, aliasing decision, exact commands, console-error counts, known limitations,
  and checksums. Distinguish diagnostic 12-second, trace, idle, prewarmed, and off-vsync runs from
  clean 30-second verdict runs.
- **FR-22 — Honest terminal states.** Approval requires every applicable AC in §11. Hardware
  unavailability, an inconclusive required measurement, S4 failure, RTX-VSYNC-60 failure, or a
  needed out-of-scope production optimization is `BLOCKED`, not a deviation silently marked passed.
  A conditional default-tier approval request returns to the Orchestrator with the S0–S4 evidence;
  it does not hold up the completed diagnostic artifacts or authorize an unapproved code change.

## 5. Non-functional requirements

- **FF-01 — Zero cost and no dependencies.** Use Node 24 built-ins, existing Chromium/CDP, and the
  current local Intel/NVIDIA hardware. No package, paid runner, hosted profiler, card-required
  trial, provider, deployment, or lockfile change is permitted.
- **FF-02 — Performance contracts.** Intel Low: average ≥30 fps (goal 60), p95 ≤33.3 ms, max ≤66.7
  ms. Intel Medium: average ≥30, p95 ≤33.3, max ≤66.7 after the earliest passing ladder step. RTX
  High/Ultra: the numeric RTX-STRICT or RTX-VSYNC-60 contract selected through §4.5. DPR 1 rows are
  optional diagnostics and cannot waive DPR 2.
- **FF-03 — Repeatability.** Fixed viewport, production build, action timeline, warmup, percentile
  method, renderer checks, isolated GPU window, and conservative two/three-run aggregation are
  mandatory. Do not compare loaded and clean runs as equivalent.
- **FF-04 — Rendering invariants.** Fixed DPR caps only; no adaptive resolution, frame governor,
  per-frame React/Zustand world state, new socket message, or changed 10 Hz/chat cadence. The
  existing minimap sample remains the only frame-adjacent store write.
- **FF-05 — Visual integrity.** High/Ultra TASK-005 values are a floor. Medium keeps HDRI,
  directional shadows, and ACES; only ladder-named values and the conditional MSAA-2 check may
  change. No asset or canonical art-direction edit.
- **FF-06 — Accuracy and provenance.** Every performance claim identifies hardware renderer, adapter,
  tier, viewport/DPR, canvas, Chrome version/flags, scenario, duration, run count, p50/p95/max, and
  hitch counts. Trace/off-vsync/short/idle results are labeled diagnostic. No unmeasured GPU claim.
- **FF-07 — Reliability and resource safety.** Browser cleanup must continue on success and every
  error path. Diagnostic observers, CDP domains, and tracing must stop before browser disposal.
  Invalid duration/URL/JSON input fails clearly rather than producing a partially labeled pass.
- **FF-08 — Accessibility and i18n.** Existing HUD behavior, reduced motion, Spanish default, and
  English completeness remain unchanged. This task requires no new player-facing copy. Any later
  approved default-tier label/warning must use `MessageKey`-checked `@the-simsis/game-config` keys
  in both locales; hardware names and numeric measurements are data, not prose.
- **FF-09 — Security and authority.** This is client rendering and local measurement only. Server
  authority, protocol v1, validation, RLS, user-owned tables, positions, economy, inventory,
  ownership, rewards, and admission are untouched. No secret, full environment dump, remote
  telemetry, or raw browser profile may enter evidence.
- **FF-10 — Maintainability and reviewability.** Keep the tier table frozen and tests independent;
  keep benchmark code outside app imports; use one regression implementation rather than duplicating
  thresholds in app code. Docs link to executable config and raw evidence instead of creating a new
  runtime source of truth.

## 6. Out of scope

- Renderer, WebGL/WebGPU, React Three Fiber, post-processing-library, or scene-architecture rewrites.
- New effects, anti-aliasing systems, adaptive DPR, dynamic resolution, frame-time governors, new
  assets, decimated models, texture compression, geometry batching, or asset-budget changes.
- High/Ultra visual reductions, including lower DPR, removed/reduced SSAO/bloom/HDRI/shadows, or
  reduced character detail/caps, for any performance target.
- Changes to TASK-011 interaction, animation, pathfinding, seated-motion, or collision code beyond
  reading it and measuring the approved final tree. A diagnosis that requires such a fix escalates.
- A `detectGraphicsSetting()` or integrated-GPU default change without explicit user approval after
  ladder exhaustion; no renderer-string auto-tier switch.
- HUD/DOM optimization, GC refactoring, shader pipeline changes, or other production runtime work
  unless a separate amended spec approves it. Harness corrections are the only RTX-target fix
  pre-authorized by FR-13.
- Server/API/Durable Object/protocol/validation/network/store/database/RLS/auth changes and any
  multiplayer load-test claim.
- Dependencies, deployment, CDN/R2, CI GPU runners, paid services, provider configuration, or
  production credentials.
- Editing `docs/tasks/TASK-012.md`, rewriting TASK-005 historical records, changing canonical docs,
  or claiming TASK-005's previously blocked pre-change baseline/screenshot criteria are retroactively
  satisfied.

## 7. Affected modules and files

### New files

| Path                                                                                                | Purpose                                                                                       |
| --------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------- |
| `scripts/check-benchmark-regression.mjs`                                                            | Zero-dependency schema/metadata, absolute-contract, run-aggregation, and tolerance checker.   |
| `scripts/check-benchmark-regression.test.mjs`                                                       | Synthetic pass/fail, tolerance, third-run, renderer, malformed-input, and hitch-budget tests. |
| `docs/specs/TASK-012-p95-frame-time.md`                                                             | This approved scope and measurement contract.                                                 |
| `docs/reviews/TASK-012/evidence.md`                                                                 | Baseline, ablation, diagnosis, ladder, final, visual, command, and limitation evidence.       |
| `docs/reviews/TASK-012/performance-baselines.json`                                                  | Accepted Intel Low/Medium and RTX High/Ultra baselines and selected contracts.                |
| `docs/reviews/TASK-012/checksums.sha256`                                                            | Integrity hashes for committed TASK-012 JSON artifacts.                                       |
| `docs/reviews/TASK-012/bench-baseline-intel-run1.json` and `bench-baseline-intel-run2.json`         | Fresh pre-edit Intel matrix; add `run3` only if FR-05 triggers it.                            |
| `docs/reviews/TASK-012/bench-baseline-nvidia-run1.json` and `bench-baseline-nvidia-run2.json`       | Fresh pre-edit RTX High/Ultra matrix; add `run3` only if required.                            |
| `docs/reviews/TASK-012/bench-final-intel-run1.json` and `bench-final-intel-run2.json`               | Final Intel matrix; add `run3` only if required.                                              |
| `docs/reviews/TASK-012/bench-final-nvidia-run1.json` and `bench-final-nvidia-run2.json`             | Final RTX matrix; add `run3` only if required.                                                |
| `docs/reviews/TASK-012/bench-medium-00-start-run1.json` through the executed step/run names in §4.3 | Raw Medium ladder evidence; unreached steps are not fabricated.                               |
| `docs/reviews/TASK-012/bench-diagnosis-intel-low-idle.json`                                         | Intel Low idle cadence control.                                                               |
| `docs/reviews/TASK-012/bench-diagnosis-nvidia-idle.json`                                            | RTX Low/High/Ultra idle and trace diagnosis.                                                  |
| `docs/reviews/TASK-012/bench-diagnosis-nvidia-active.json`                                          | RTX active phase/DOM/GC diagnosis.                                                            |
| `docs/reviews/TASK-012/bench-diagnosis-nvidia-prewarmed.json`                                       | RTX first-use comparison.                                                                     |
| `docs/reviews/TASK-012/ablation-*.json`                                                             | Exactly the 25 filenames enumerated in §4.4; no unlisted ablation is required.                |
| `docs/reviews/TASK-012/tier-medium-final.png`                                                       | Final Medium visual evidence, including the applied fallback.                                 |
| `docs/reviews/TASK-012/tier-high-final.png`                                                         | Proof for visual inspection that High retains its floor.                                      |
| `docs/reviews/TASK-012/tier-ultra-final.png`                                                        | Proof for visual inspection that Ultra retains its floor.                                     |
| `docs/reviews/TASK-012/tier-medium-msaa-2.png`                                                      | Conditional comparison only when FR-16 attempts MSAA 2.                                       |

### Modified files

| Path                                                | Change                                                                                                                                                    |
| --------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `apps/web/src/game/settings/GraphicsConfig.ts`      | Apply only the earliest passing cumulative Medium step and, conditionally, MSAA 2. Temporary ablations here must be reverted before final diff.           |
| `apps/web/src/game/settings/GraphicsConfig.test.ts` | Synchronize the independent expected Medium values and focused DPR/MSAA assertions; keep Low/High/Ultra expectations unchanged.                           |
| `scripts/benchmark-fps.mjs`                         | Add duration/diagnostic/trace/prewarm options, hitch counts, phase/raw summaries, and numeric trace aggregation while preserving existing verdict fields. |
| `package.json`                                      | Add `test:benchmark` and insert it into `check`; no dependency or package-manager change.                                                                 |
| `docs/technical/rendering-performance.md`           | Final tier/effect table, measured matrix, RTX contract/rationale, ablation summary, and regression links.                                                 |
| `docs/technical/development.md`                     | New diagnostic/duration and regression commands, clean-run isolation, and local-only PRIME boundary.                                                      |
| `docs/technical/testing.md`                         | Synthetic checker tests, local GPU regression workflow, test counts, and reviewer verification rules.                                                     |
| `docs/game/README.md`                               | Final measured graphics status and TASK-012 evidence link.                                                                                                |
| `docs/game/systems.md`                              | Final Medium values/recommendation and explicit unchanged default unless separately approved.                                                             |
| `docs/game/art-bible.md`                            | Final Medium visual trade-off and unchanged High/Ultra floor.                                                                                             |
| `docs/game/roadmap.md`                              | TASK-012 result, selected RTX rule, limitations, and evidence link after approval.                                                                        |
| `README.md`                                         | Concise final measured-performance status and pointer to rendering/benchmark documentation.                                                               |

### Measurement-only temporary edits, required to be absent from final diff

| Path / area                                      | Reason                                                                                              |
| ------------------------------------------------ | --------------------------------------------------------------------------------------------------- |
| `apps/web/src/game/scene/Lighting.tsx`           | AB-06 may temporarily set directional `castShadow: false`; restore exactly.                         |
| `apps/web/src/game/settings/GraphicsEffects.tsx` | May be inspected or temporarily instrumented for composer ablations; no final change is authorized. |
| High/Ultra objects in `GraphicsConfig.ts`        | AB-02/06/07/08/09 temporary variants; restore every starting value.                                 |

### Explicitly untouched

| Path / area                                                                                             | Reason                                                                                                                              |
| ------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| `apps/web/src/game/GameCanvas.tsx`                                                                      | Existing DPR/canvas/adapter wiring already consumes config; no runtime change is needed.                                            |
| `apps/web/src/state/useGameStore.ts`, especially `detectGraphicsSetting()`                              | Default-tier change is not approved; benchmark persistence already works.                                                           |
| `apps/web/src/game/interactions/**`, `scene/Character*.tsx`, `systems/**`, `transitions.ts`             | TASK-011 interaction/animation/collision ownership; measure only. `Characters.tsx` capsule ablation uses config, not a source edit. |
| `apps/web/src/net/**`, `apps/web/src/state/useRoomStore.ts`                                             | No networking or room-state change.                                                                                                 |
| `apps/game-server/**`, `apps/api/**`, `packages/game-types/**`, `packages/validation/**`                | Server authority and protocol v1 unchanged.                                                                                         |
| `packages/game-config/src/world.ts`, `gameplay.ts`, `actions.ts`, `interactables.ts`, `pathfinding.ts`  | World, movement, actions, and collision contracts unchanged.                                                                        |
| `apps/web/public/assets/**`, `THIRD_PARTY_NOTICES.md`                                                   | No new/changed asset or license.                                                                                                    |
| `supabase/**`, `compose.yaml`, `Containerfile`, `.env*` files, deployment workflows                     | No database, secret, container, or deployment change.                                                                               |
| `pnpm-lock.yaml`                                                                                        | No dependency change.                                                                                                               |
| `packages/game-config/src/i18n.ts`                                                                      | No new user-facing copy in the approved scope.                                                                                      |
| `docs/LIFE_SIMULATOR_AI_ARCHITECTURE.md`, `docs/art-direction.md`, `docs/reference/**`                  | Canonical/reference sources; link only.                                                                                             |
| `docs/tasks/TASK-012.md`                                                                                | Orchestrator-owned task record.                                                                                                     |
| `docs/tasks/TASK-005.md`, `docs/specs/TASK-005-performance-optimization.md`, `docs/reviews/TASK-005/**` | Historical evidence; do not rewrite. Current docs and TASK-012 supersede stale current claims by link.                              |
| `docs/templates/**`, `AGENTS.md`, `.opencode/agents/**`                                                 | No governance or role change.                                                                                                       |

## 8. Data and API contracts

### 8.1 Graphics configuration contract

`GraphicsConfig` and its unions remain unchanged in shape. Only Medium's existing `ssao`, `dprCap`,
`bloom`, `shadowMapSize`, and conditionally `composerMultisampling` values may differ from the
starting table, exactly as §4.3/§4.6 permit. `postProcessing` remains `true` even when SSAO and
bloom are off so `GraphicsEffects` retains ACES. `getGraphicsConfig`, frozen objects/tuples,
persistence key/version, and adapter mappings are unchanged.

### 8.2 Benchmark JSON additions

Existing result fields remain required and retain their current meanings and 0.1 ms/FPS output
rounding. Add the following contract; additional diagnostic fields are optional only where marked:

| Field                                                                                        | Contract                                                                                                                                                                               |
| -------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `requestedDurationSeconds`                                                                   | Validated CLI duration, default 30.                                                                                                                                                    |
| `framesOver20Ms`, `framesOver25Ms`, `framesOver33_3Ms`, `framesOver50Ms`, `framesOver66_7Ms` | Non-negative integer strict-threshold counts from unrounded `performance.now()` callback intervals.                                                                                    |
| `phaseMetrics.walk`, `.chat`, `.zoom`                                                        | For active runs, each contains frame count, duration, average FPS, p50/p95/max, and the five hitch counts. Idle runs instead expose `phaseMetrics.idle`.                               |
| `diagnostics`                                                                                | Present with `--diagnostics`; contains raw and CPU/DOM data below.                                                                                                                     |
| `diagnostics.callbackFrameTimesMs`                                                           | Raw intervals used for the existing summary verdict fields.                                                                                                                            |
| `diagnostics.rafTimestampFrameTimesMs`                                                       | Same-frame intervals computed from the rAF callback timestamp; diagnostic only.                                                                                                        |
| `diagnostics.rafSummary`                                                                     | Average/p50/p95/max computed from the rAF-timestamp array, clearly not the acceptance metric.                                                                                          |
| `diagnostics.intervalHistogram`                                                              | Counts for `≤17`, `>17–20`, `>20–25`, `>25–33.3`, and `>33.3` ms.                                                                                                                      |
| `diagnostics.longTasks`                                                                      | Count, total duration, max duration, and phase/timestamp offsets; no user-entered text or arguments.                                                                                   |
| `diagnostics.performanceDelta`                                                               | Script, task, layout, and style-recalculation durations in ms plus JS heap start/end/delta bytes from CDP metrics.                                                                     |
| `diagnostics.trace`                                                                          | Optional with `--trace`: per-event-type count/total/max for GC, layout/style, paint/composite, and compile/upload events when exposed. Numeric summaries only; no raw event arguments. |
| `prewarmActions`                                                                             | Boolean indicating whether the 9-second rehearsal ran.                                                                                                                                 |

The existing sorted-array percentile implementation remains the compatibility definition: ascending
samples, index `floor(n × q)` for q = 0.50/0.95, and max at `n - 1`. Average FPS is 1000 divided by
the mean frame interval in milliseconds. Regression and acceptance decisions use the recorded
callback-based fields, not `rafSummary`.

### 8.3 Regression baseline and matching contract

`performance-baselines.json` has `schemaVersion: 1`, `selectedRtxContract`, `sourceEvidence`, and a
`rows` array. Each row contains a stable ID (`intel-low-dpr2`, `intel-medium-dpr2`,
`nvidia-high-dpr2`, or `nvidia-ultra-dpr2`), required renderer substring list, adapter, tier, DPR 2,
CSS `[1440, 900]`, expected canvas, active scenario, absolute contract name/thresholds, conservative
baseline metrics, highest per-run hitch count, and source run paths.

The checker flattens a result object or array from each repeated `--actual`, rejects duplicate rows
within one file, and matches only exact tier/DPR/adapter/scenario plus renderer/hardware metadata.
It requires at least two runs per baseline row and a third when FR-05 triggers. It uses the
conservative aggregate and fixed tolerances in FR-19. Unknown schema versions, missing rows,
software rendering, console errors, non-finite numbers, wrong canvas/viewport, idle/diagnostic
scenarios, or trace/prewarm verdict inputs fail closed.

### 8.4 No runtime data, protocol, or database change

There is no new browser/server API, WebSocket message, HTTP endpoint, persistence field, migration,
RLS policy, telemetry payload, or user-owned table. `PROTOCOL_VERSION` remains 1. Benchmark JSON and
baselines are local documentation artifacts, not runtime imports. Existing HTTP/CDN asset delivery
and compact room messages are unchanged.

## 9. Security considerations

- **Server authority unchanged.** No client measurement or graphics value becomes authoritative for
  positions, economy, inventory, ownership, rewards, identity, or room admission. All client input
  validation and RLS requirements remain as implemented; this task adds no user-owned table or
  server input.
- **Local-only browser target.** The harness is for `http://127.0.0.1:4173/` or an explicitly local
  equivalent. Do not point its CDP actions, preference seeding, or optional sandbox flags at an
  untrusted remote page. Fresh temporary profiles and existing cleanup remain mandatory.
- **Environment and secrets.** PRIME/`DRI_PRIME` values are non-secret local process settings only.
  Record only the existing safe allowlisted labels (and `DRI_PRIME=0` when used), never
  `process.env`, credentials, `.env`/`.dev.vars`, browser cookies, or machine-specific app config.
- **Evidence minimization.** Renderer strings are already approved local review data. Raw frame
  arrays and numeric trace summaries contain no chat text, room payload, profile, URL query, or trace
  arguments. Do not commit Chrome profiles, heap snapshots, raw traces, DevTools recordings, or
  absolute personal paths.
- **Checker input validation.** Treat baseline/actual JSON as untrusted local input: schema/version,
  types, finite ranges, known IDs/contracts, array sizes, and metadata must be validated without
  `eval`, dynamic code execution, network access, or writes. A malformed or mismatched artifact
  fails closed.
- **Supply chain and cost.** No dependency, registry, paid runner, or external service is added.

## 10. Free-tier and deployment impact

| Area                                 | Task use                                                                                 | Free-tier / deployment impact                            | Guardrail                                                                          |
| ------------------------------------ | ---------------------------------------------------------------------------------------- | -------------------------------------------------------- | ---------------------------------------------------------------------------------- |
| Cloudflare Pages/static web          | No deployment; only the existing local production preview                                | None; no provider quota is implicated                    | Keep scripts/diagnostics outside the app bundle; no workflow or config deployment. |
| Cloudflare Workers / Durable Objects | None                                                                                     | None                                                     | Do not touch `apps/api`, `apps/game-server`, or Wrangler config.                   |
| Supabase                             | None                                                                                     | None                                                     | No migration, RLS, auth, key, or hosted database use.                              |
| GitHub repository                    | Spec, scripts/tests, Markdown, JSON, checksums, and three or four compressed screenshots | Small repository-only increase; no LFS/service required  | Do not commit raw traces, profiles, `dist`, or loaded/contaminated verdicts.       |
| Existing local CI quality job        | Synthetic Node checker tests through root `check`                                        | Uses existing runner only; no GPU benchmark in hosted CI | Do not add a GPU runner or require Chromium/hardware for `test:benchmark`.         |
| Local benchmark hardware             | Existing Intel iGPU, RTX laptop GPU, Chromium, and Node 24                               | €0 and no card; electricity/hardware already available   | Serial isolated runs; no cloud profiling or paid tooling.                          |
| CDN/R2/external hosting              | None                                                                                     | None                                                     | No new asset, endpoint, provider, or deployment.                                   |

No provider limit needs to be assumed or verified for this task because no provider operation or
deployment is introduced. Any later deployment must separately re-check current free-tier terms.

## 11. Acceptance criteria (testable)

- [ ] **AC-01 — Approved-tree baseline and isolation.** Evidence names the approved TASK-011 commit,
      measured SHA, isolation check, actual renderer, and fresh two-run Intel/RTX DPR 2 baselines; differences greater than 20% are explained and contaminated runs are excluded. Proven by FR-02/FR-06
      commands with `baseline` output names and inspection of `evidence.md`.
- [ ] **AC-02 — Harness diagnostic compatibility.** `node --check scripts/benchmark-fps.mjs` exits 0;
      default 30-second output preserves existing fields/metric semantics and adds the five hitch
      counts; `--duration 12 --diagnostics` emits valid raw/per-phase data; `--trace` emits numeric
      summaries only; `--prewarm-actions` rehearses 9 seconds. Invalid duration and non-local URL
      inputs exit non-zero.
- [ ] **AC-03 — Complete ablation deliverable.** All 25 exact §4.4 JSON files exist with hardware
      Intel metadata, 12-second active scenario, required variants, and evidence deltas; every
      temporary edit is reverted. Proven by `test -s` on each enumerated file, inspection of its harness-produced
      metadata, and final `git diff -- apps/web/src/game` showing no ablation-only values.
- [ ] **AC-04 — RTX cause separation before config.** The evidence table has numeric entries and a
      supported conclusion for all six FR-12 causes, links the four diagnosis commands/artifacts,
      and is completed before the permanent tier/default diff. Trace/off-vsync results are not used
      as verdict rows.
- [ ] **AC-05 — Medium ladder fidelity.** Evidence shows S0 and each required cumulative step in the
      exact S1→S4 order, stopping at the first pass; config, independent test table, current docs,
      and evidence agree on the final values. If S4 fails, status is `BLOCKED` and no default change
      is present. Proven by the step-specific FR-06 commands and
      `npx pnpm --filter @the-simsis/web exec vitest run src/game/settings/GraphicsConfig.test.ts`.
- [ ] **AC-06 — Intel Medium final target.** At 1440 × 900 DPR 2 on Intel RPL-S, the final Medium
      conservative result is average ≥30.0 fps, p95 ≤33.3 ms, and max ≤66.7 ms, with every run
      hardware-valid and console-error-free. Proven by the final Intel commands in FR-06 and the
      regression command in FR-18.
- [ ] **AC-07 — Intel Low and High/Ultra honesty.** Low passes average ≥30, p95 ≤33.3, max ≤66.7;
      High/Ultra are measured and reported without lowering their floor or inventing a 30 fps pass.
      Proven by the same final Intel JSON and regression checker for Low, plus evidence table review
      for High/Ultra.
- [ ] **AC-08 — RTX branch proof and target.** Evidence explicitly selects RTX-STRICT only through
      FR-13, otherwise RTX-VSYNC-60 through FR-14. High and Ultra meet the selected numeric rule:
      strict p95 ≤20, or revised p95 ≤25 with ≤36 intervals >25 ms per run; both require average
      ≥58, p50 ≤17, max ≤33.3 and the actual RTX 5070 renderer. Proven by final NVIDIA JSON and
      the FR-18 regression command.
- [ ] **AC-09 — Visual floor.** High/Ultra have no final production diff and retain every TASK-005
      visual value; final Medium/High/Ultra 1440 × 900 screenshots exist and manual inspection
      records readable characters, intact High/Ultra effects, no missing assets, and no console
      errors. Proven by `git diff -- apps/web/src/game/settings/GraphicsEffects.tsx` and the
      High/Ultra config diff being empty, and `test -s` on the three required PNGs.
- [ ] **AC-10 — Conditional aliasing gate.** Evidence records either (a) why MSAA 2 was not eligible
      using average ≥33.0/p95 ≤30.0 plus visual need, or (b) its before/after screenshots and full
      two-run result. A retained 2 passes Medium thresholds and is synchronized; otherwise config
      remains 0. High/Ultra remain 0.
- [ ] **AC-11 — Run aggregation.** Every verdict row has two reported runs, the lower average and
      worst tail are used, and any average spread >15% has a third run included. The checker rejects
      a missing required third run and best-run cherry-picking. Covered by synthetic tests and the
      final raw JSON.
- [ ] **AC-12 — Regression protection.** The baseline JSON contains the five required rows, source
      paths, absolute contracts, metrics, and hitches; the checker applies all FR-19 tolerance bands
      and absolute limits and exits 0 for the accepted final artifacts. Synthetic tests demonstrate
      failure for a >5% FPS drop, >2 ms p95 regression, >5 ms max regression, >6 hitch regression,
      wrong renderer/canvas, console error, and revised-RTX hitch overflow.
- [ ] **AC-13 — Artifact integrity and lightweight review.** The FR-20 `sha256sum -c` command exits
      0, every baseline number maps to a source JSON,
      and the Reviewer can execute the FR-18 checker and `npx pnpm test:benchmark` without a GPU.
- [ ] **AC-14 — Default and runtime invariants.** `detectGraphicsSetting()` remains Low only at
      `hardwareConcurrency <= 4`, otherwise Medium; no renderer-string auto-tier, adaptive DPR,
      per-frame React state, new copy, or TASK-011 source change appears. A full-ladder failure has
      an approval request only, not an implementation.
- [ ] **AC-15 — Server, assets, and dependency invariants.** `git diff --name-only` contains no
      server/API/protocol/validation/net/room-store/world/action/pathfinding/Supabase/container/
      asset/i18n/lockfile change. `node scripts/verify-assets.mjs` exits 0 with the pre-TASK-012
      inventory, and production-bundle searches find no benchmark/regression identifiers.
- [ ] **AC-16 — Automated gates.** `npx pnpm format:check`, `npx pnpm docs:check`,
      `npx pnpm lint`, `npx pnpm typecheck`, `npx pnpm test`, `npx pnpm test:benchmark`,
      `npx pnpm build`, and `npx pnpm check` all exit 0. The exact outputs are recorded; none is
      replaced by a performance claim.
- [ ] **AC-17 — Documentation and ownership.** Every §14 path is updated or verified unchanged as
      stated, links/metadata are valid, `docs/tasks/TASK-012.md` and all TASK-005 historical files
      are untouched by the Implementer, and `npx pnpm docs:check` exits 0.
- [ ] **AC-18 — Evidence completeness and terminal honesty.** FR-21's baseline, 25 ablations, ladder,
      six-cause diagnosis, branch rationale, final matrices, aliasing decision, commands, checksums,
      and limitations are all present and labeled by scenario. Any unavailable required hardware or
      unmet final contract is reported `BLOCKED`; no loaded, software, trace, short, idle,
      prewarmed, or off-vsync run is represented as a clean verdict.

## 12. Test scenarios

### TS-01 — Fresh clean baseline

1. Confirm TASK-011 approval, record the SHA, close other GPU workloads, build and serve production
   with FR-04.
2. Execute FR-06 twice per adapter with `baseline` output names and `--diagnostics`.
3. Expected: Intel Low/Medium/High/Ultra and RTX High/Ultra each have two hardware-valid active
   DPR 2 rows, correct canvas sizes, no console errors, and conservative aggregates. Any >20%
   historical difference has an environment explanation; a contaminated run is repeated.

### TS-02 — All deferred ablations and revert

1. For each §4.4 variant, make only its temporary edit, rebuild, and run the shown 12-second Intel
   command with the exact output filename.
2. Record family deltas and rerun a family whose repeated baseline varies >15%.
3. Restore all temporary values and rebuild.
4. Expected: 25 raw files and a complete delta table exist; no High/Ultra, shadow-off, or other
   ablation edit remains in final `git diff`.

### TS-03 — RTX diagnosis and branch selection

1. Run the four FR-12 diagnosis commands and one explicitly diagnostic off-vsync comparison if
   needed for cadence interpretation.
2. Populate all six cause rows using raw phase intervals, rAF comparison, CPU metrics, and trace
   summaries; run cold versus prewarmed for first-use behavior.
3. Run clean non-trace High/Ultra confirmations.
4. Expected: select RTX-STRICT only if p95 ≤20 is proven under FR-13; otherwise apply exactly
   RTX-VSYNC-60. No High/Ultra visual change occurs. If neither contract passes, stop `BLOCKED`.

### TS-04 — Medium ladder, early pass

1. Starting at S0, execute the Medium-only two-run command. On failure, apply exactly S1 and repeat;
   continue only as needed.
2. At the first step with lower average ≥30, worst p95 ≤33.3, and every max ≤66.7, stop.
3. Expected: later steps are marked not reached; final config/test/docs equal that cumulative step;
   no unrelated Medium field changed.

### TS-05 — Medium ladder exhaustion and default boundary

1. If all steps are required, execute and report S0–S4 without skipping or reordering.
2. If S4 still fails, inspect `useGameStore.ts` and the final diff.
3. Expected: status is `BLOCKED`, evidence recommends user consideration of Low for identified
   integrated GPUs, but `detectGraphicsSetting()` and every user-visible default remain unchanged.
   No larger p95 band or further visual cut is invented.

### TS-06 — Final Intel and RTX matrices

1. Rebuild from the clean final tree and execute both FR-06 loops.
2. Run the FR-18 regression checker.
3. Expected: AC-06/07/08 numeric rules pass under the selected RTX contract; all raw rows have the
   correct renderer, scenario, DPR, canvas, duration, and zero console errors.

### TS-07 — Third-run and contaminated-run handling

1. Use synthetic checker fixtures with averages 60 and 50 fps (20% relative to the lower run) and
   only two runs; expected: exit 1 requesting a third.
2. Add a third run; expected: all three are aggregated conservatively, not averaged away.
3. Compare with TASK-005 loaded JSON; expected: loaded files remain historical stress context and
   are never accepted by the baseline matcher as final TASK-012 evidence.

### TS-08 — Regression checker negative cases

1. Run `npx pnpm test:benchmark`.
2. Expected: synthetic pass fixtures exit 0; >5% FPS drop, +>2 ms p95, +>5 ms max, +>6 hitches,
   strict-threshold failure, >36 revised-RTX hitches, wrong GPU/canvas, software renderer, console
   error, malformed JSON, and missing row each fail with the row/metric identified.
3. Edit no real evidence for this test; all failures use temporary synthetic fixtures.

### TS-09 — Visual floor and optional MSAA 2

1. Capture and inspect final Medium/High/Ultra at 1440 × 900 and compare High/Ultra config with the
   starting tree.
2. Evaluate FR-16's numeric and visual eligibility. If eligible and aliasing is objectionable, test
   MSAA 2 with the complete Medium protocol and screenshots.
3. Expected: High/Ultra are unchanged and distinct; Medium retains HDRI/directional shadows/ACES;
   MSAA 2 remains only when visually useful and numerically passing. Screenshots are not cited as
   FPS evidence.

### TS-10 — Sampling and warmup diagnostics

1. Compare callback and rAF-timestamp summaries from the same `--diagnostics` run.
2. Compare cold and `--prewarm-actions` active runs; inspect whether hitches move from first use to
   steady state. Compare idle/active `phaseMetrics` for chat/zoom clustering.
3. Expected: existing verdict fields do not change definition; diagnostic differences are reported
   numerically; prewarmed and trace runs are excluded from final pass/fail aggregation.

### TS-11 — Invariants and bundle

1. Inspect `git diff --name-only` against §7 and confirm all temporary ablations are gone.
2. Run `node scripts/verify-assets.mjs`, build production, and search `apps/web/dist` for
   `check-benchmark-regression`, `benchmark-fps`, `__simsis_bench`, and diagnostic trace labels.
3. Expected: asset inventory is unchanged, benchmark identifiers have zero production-bundle
   matches, no per-frame store write or runtime network change was added.

### TS-12 — Documentation, integrity, and full gate

1. Generate checksums with FR-20, run the regression checker, `npx pnpm test:benchmark`, and
   `sha256sum -c docs/reviews/TASK-012/checksums.sha256`.
2. Verify every §14 document and confirm TASK-012 task record/TASK-005 history were not edited by
   the Implementer.
3. Run every AC-16 command.
4. Expected: all exit 0; documentation states the actual final config, measured numbers, selected
   RTX rule, and any remaining limitation without contradicting raw JSON.

## 13. Open questions and assumptions

### Open questions

None blocking at specification time. The TASK-012 goal expressly permits a measured replacement for
the RTX p95 target, so FR-14 supplies that replacement rather than deferring a product decision.
TASK-011 approval is a sequencing dependency, not an unresolved requirement.

A conditional question arises only after S4 failure: whether the user approves changing identified
integrated-GPU defaults to Low. The recommended default is Low in that case, but the detection and
migration behavior needs explicit approval and a follow-up spec. TASK-012 must stop rather than
answer that question in code.

### Assumptions

- The same Intel RPL-S UHD and NVIDIA RTX 5070 Laptop hardware, Chromium CDP path, and PRIME offload
  route are available after TASK-011 approval. If the renderer differs, results are labeled with the
  actual hardware and cannot satisfy a reference-hardware row.
- The reference display cadence is approximately 60 Hz, established by p50 near 16.6/16.7 ms. The
  diagnosis records the observed cadence rather than assuming a universal 60 Hz browser environment.
- The existing local/demo chat on preview port 4173 exercises comparable HUD/DOM work but not room
  traffic; no multiplayer performance conclusion is drawn.
- Raw JSON and screenshots can be committed within normal Git storage; no large raw traces are
  needed.
- A final Medium pass may occur at any ladder step. The final default remains Medium unless the
  separate user-approved conditional change is specified later.

### Risks and mitigations

| Risk ID | Risk                                                                               | Mitigation                                                                                                                                                      |
| ------- | ---------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| FF-11   | Concurrent GPU work or thermal drift creates a false pass/fail.                    | Enforce FR-01–FR-06 isolation, two/three-run conservative aggregation, family-baseline repeat rule, and loaded-run exclusion.                                   |
| FF-12   | The revised RTX rule hides real throughput loss.                                   | Require average ≥58, p50 ≤17, p95 ≤25, ≤36 >25 ms intervals per run, max ≤33.3, Intel/RTX Low controls, and fixed regression tolerances; no further relaxation. |
| FF-13   | Diagnostic instrumentation changes the measured tail.                              | Preserve existing summary fields, separate rAF diagnostics, exclude trace/prewarm/off-vsync runs from verdicts, and confirm on clean non-trace runs.            |
| FF-14   | Temporary High/Ultra ablations leak into production.                               | Exact file allowlist, final diff inspection, independent config tests, High/Ultra visual screenshots, and AC-03/09.                                             |
| FF-15   | Medium exhausts S4 or its final average has thin headroom.                         | Report `BLOCKED` honestly; request explicit user approval for the recommended Low integrated default rather than weakening visuals/targets.                     |
| FF-16   | Regression baselines are edited to conceal a later slowdown.                       | Require replacement raw JSON/review evidence, checksums, fixed code-side tolerance bands, and independent Reviewer diff inspection.                             |
| FF-17   | New diagnostic JSON/trace data exposes local information or bloats the repository. | Safe environment allowlist, numeric summaries only, no raw traces/profiles/chat/URLs, schema validation, and compressed screenshots only.                       |

## 14. Documentation impact

- **Documentation required:** yes
- **Reason:** TASK-012 changes the executable Medium tier, establishes diagnostic and regression
  commands, records new measured performance contracts, and may replace the current RTX p95 target
  with the specified vsync-aware rule. Current Game Codex and Engineering Manual claims must agree
  with final code and raw evidence.
- **Game Codex:**
  - `docs/game/README.md` — update the Graphics/performance status and link TASK-012 evidence.
  - `docs/game/systems.md` — update the final Medium configuration, recommended measured tier, and
    unchanged default-tier behavior; add the TASK-012 spec to related sources.
  - `docs/game/art-bible.md` — update the Medium SSAO/Bloom/DPR/shadow/MSAA description actually
    selected and state that High/Ultra remain at the approved visual floor.
  - `docs/game/roadmap.md` — update after review with TASK-012 status, selected RTX contract,
    measured limitations, and evidence link.
  - `docs/game/hud.md` — verify-unchanged; no HUD, settings control, warning, or copy changes are
    approved.
  - `docs/game/controls.md` — verify-unchanged; benchmark-only controls do not change player input.
  - `docs/game/content-voice.md` — verify-unchanged; no new player-facing copy or i18n keys.
- **Engineering Manual:**
  - `docs/technical/rendering-performance.md` — update the authoritative current tier/effects table,
    fresh/final matrices, ablation summary, six-cause RTX diagnosis, selected acceptance rule,
    aliasing result, baseline/checker links, and supported-hardware limitations. Replace the stale
    `--tier all` example with executable repeated tier flags.
  - `docs/technical/development.md` — update harness flags, production preview/isolation protocol,
    diagnostic-versus-verdict rules, local-only PRIME commands, regression command, and checksum
    workflow.
  - `docs/technical/testing.md` — update test layers/counts, `test:benchmark`, local hardware
    regression checker, synthetic negative tests, and lightweight Reviewer verification; retain the
    statement that hosted CI does not run GPU benchmarks.
  - `docs/technical/architecture.md` — verify-unchanged; no architecture, protocol, trust, or module
    boundary changes.
  - `docs/technical/assets-licensing.md` — verify-unchanged; no asset, license, or budget changes.
  - `docs/technical/deployment.md` — verify-unchanged; no provider or deployment work.
- **ADRs:** `docs/adr/ADR-0001-zero-cost-stack.md`, `docs/adr/ADR-0002-durable-objects-over-colyseus.md`,
  `docs/adr/ADR-0003-local-postgres-auth-shim.md`, and `docs/adr/ADR-0004-debian-slim-workerd.md` —
  verify-unchanged; no new ADR. The tier adjustment and hardware-specific vsync calibration are
  reversible rendering/measurement decisions owned by `GraphicsConfig.ts` and
  `docs/technical/rendering-performance.md`, not stack, provider, cost, security, persistence,
  deployment, multiplayer, or visual-direction decisions.
- **Templates/governance:** `docs/templates/spec.md`, `docs/templates/task.md`,
  `docs/templates/adr.md`, `docs/technical/documentation.md`, `docs/README.md`, `AGENTS.md`, and
  `.opencode/agents/orchestrator.md`, `.opencode/agents/specifier.md`,
  `.opencode/agents/implementer.md`, `.opencode/agents/reviewer.md` — verify-unchanged; this task
  follows the existing spec/review/documentation process and adds no governance rule.
- **Root/project docs:** `README.md` — update the concise measured graphics status and link the
  existing rendering/development references. `THIRD_PARTY_NOTICES.md` — verify-unchanged; no new
  dependency or asset. `package.json` is a code/config change listed in §7, not a documentation
  source. `docs/LIFE_SIMULATOR_AI_ARCHITECTURE.md` and `docs/art-direction.md` remain canonical and
  unchanged.
- **Historical records:**
  - `docs/tasks/TASK-012.md` — Orchestrator updates status, 18 acceptance criteria, documentation
    impact, selected branch, evidence, blockers, and review result; the Implementer must not edit it.
  - `docs/specs/TASK-012-p95-frame-time.md` — this spec; Specifier creates it and the Orchestrator
    owns approval/closeout status updates.
  - `docs/reviews/TASK-012/evidence.md` — Implementer creates the full FR-21 record.
  - `docs/reviews/TASK-012/performance-baselines.json` and
    `docs/reviews/TASK-012/checksums.sha256` — Implementer creates the accepted baselines and
    integrity record; future baseline changes need new measured review evidence.
  - `docs/reviews/TASK-012/bench-baseline-intel-run1.json`,
    `docs/reviews/TASK-012/bench-baseline-intel-run2.json`,
    `docs/reviews/TASK-012/bench-baseline-nvidia-run1.json`,
    `docs/reviews/TASK-012/bench-baseline-nvidia-run2.json`,
    `docs/reviews/TASK-012/bench-final-intel-run1.json`,
    `docs/reviews/TASK-012/bench-final-intel-run2.json`,
    `docs/reviews/TASK-012/bench-final-nvidia-run1.json`, and
    `docs/reviews/TASK-012/bench-final-nvidia-run2.json` — required raw matrices, with the exact
    conditional `run3` counterpart only when FR-05 triggers.
  - `docs/reviews/TASK-012/bench-diagnosis-intel-low-idle.json`,
    `docs/reviews/TASK-012/bench-diagnosis-nvidia-idle.json`,
    `docs/reviews/TASK-012/bench-diagnosis-nvidia-active.json`, and
    `docs/reviews/TASK-012/bench-diagnosis-nvidia-prewarmed.json` — required diagnosis artifacts.
  - `docs/reviews/TASK-012/ablation-composer-on.json` through the 25 exact filenames enumerated in
    §4.4 — required ablation artifacts; the table is the exhaustive naming contract.
  - `docs/reviews/TASK-012/tier-medium-final.png`,
    `docs/reviews/TASK-012/tier-high-final.png`, and
    `docs/reviews/TASK-012/tier-ultra-final.png` — required visual evidence;
    `docs/reviews/TASK-012/tier-medium-msaa-2.png` is conditional on FR-16.
  - `docs/tasks/TASK-005.md`, `docs/specs/TASK-005-performance-optimization.md`, and
    `docs/reviews/TASK-005/evidence.md` plus its JSON — verify-unchanged historical records. Link
    their measured misses as TASK-012 context; do not retroactively rewrite their AC status or raw
    values.
- **Validation:** `npx pnpm docs:check`; `npx pnpm format:check`; `npx pnpm lint`;
  `npx pnpm typecheck`; `npx pnpm test`; `npx pnpm test:benchmark`; `npx pnpm build`;
  `npx pnpm check`; `node scripts/verify-assets.mjs`; the FR-06 baseline/final benchmark commands;
  the FR-12 diagnosis commands; the FR-18 regression command; and the FR-20 `sha256sum -c` command.
  Manual checks: isolated GPU window, final
  Medium/High/Ultra visual floor at 1440 × 900, no console errors, conditional Medium aliasing
  review, and independent evidence/config/diff consistency. Container cold-start/smoke is not a
  TASK-012 acceptance requirement because no container, server, protocol, asset, or runtime service
  changes; report it only if the Orchestrator separately requires a whole-branch release check.
