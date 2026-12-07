# TASK-005 — Performance Optimization Evidence

> **Task:** TASK-005 — Performance Optimization and Graphics Adapter Preference
> **Spec:** [`../../specs/TASK-005-performance-optimization.md`](../../specs/TASK-005-performance-optimization.md)
> **Branch:** `animations-characters`
> **Date:** 2026-12-05, measurement follow-up 2026-12-07
> **Implementer:** Implementer agent

## Summary

TASK-005 retunes the graphics tier table for real hardware, adds a graphics-adapter preference with
renderer detection, and introduces a zero-dependency Chromium/CDP benchmark harness. The tier table
changes reduce fill-rate and composer costs; the adapter preference lets the user request a specific
GPU class; the benchmark records measured results.

A 2026-12-07 follow-up fixed the harness (it crashed on Node 24's WebSocket API), executed the full
measurement matrix on the actual Intel Raptor Lake-S UHD iGPU and NVIDIA GeForce RTX 5070 Laptop GPU,
and corrected the documentation where it implied the targets were met. The harness now runs out of
the box with the `bench:fps` script.

**Bottom line, stated plainly:**

- **Intel Low at DPR 2 passes**: 60.0 fps, p95 21.1–21.5 ms, max 26.6–30.1 ms.
- **Intel Medium at DPR 2 meets the 30 fps average but misses the p95 target**: 31.0–31.6 fps
  (p50 31.4–32.0 ms), p95 40.3–41.2 ms (target ≤ 33.3), max 49.3–50.0 ms. AC-04 fails on p95 only.
  An idle Medium run has the same p95 (41.2 ms), so the tail is inherent to the tier, not caused by
  walking, chat, or zoom. The §4.10 fallback ladder is still required for the p95 target.
- **Intel High/Ultra at DPR 2 are 20.8–20.9 / 17.0 fps**, below 30; the evidence recommends Low or
  Medium on the integrated GPU.
- **NVIDIA High/Ultra at DPR 2 reach the 60 fps average, p50, and max targets**, but miss the p95
  target: High 60.0 fps, p50 16.6, p95 23.6–23.9, max 27.7–28.3; Ultra 60.0 fps, p50 16.6, p95
  23.4–24.3, max 26.7–31.5. The p95 budget of 20 ms is not met; the tail is about one dropped frame
  per ~20 in this headless PRIME setup. AC-07/08 fail on p95 only. The renderer string
  is the RTX 5070 Laptop, so this is a measured tail miss, not an adapter fallback.
- **The retune delivered large Intel gains** over the accepted baseline: Medium 14.6 → 31.0–31.6,
  High 8.9 → 20.8–20.9, Ultra 9.3 → 17.0 fps, with Low flat at ~60 and the RTX restored to 60.

**Measurement-integrity note.** The first matrix (retained as `*-loaded.json`) ran while a leftover
headless Chromium from a pre-fix failed run was still rendering the same scene; it depressed the
results (for example Intel Medium 20.6–22.6 instead of 31.0–31.6). That browser was killed, the
harness now kills Chromium with SIGKILL on every exit path, and the clean matrix below is the primary
evidence. The loaded runs are kept as a concurrency-stress reference and are not used for verdicts.

## Changes

### Tier retune (GraphicsConfig.ts)

| Parameter                | Low    | Medium  | High       | Ultra     |
| ------------------------ | ------ | ------- | ---------- | --------- |
| Shadow map               | 512    | 1024    | 2048       | 2048      |
| Shadow type              | `hard` | `pcf`   | `pcf`      | `pcf`     |
| DPR cap                  | 1.0    | 1.25    | 1.5        | 1.5       |
| Composer MSAA            | 4*     | 0       | 0          | 0         |
| SSAO                     | Off    | Low (8) | Medium (8) | High (16) |
| Anisotropy               | 1      | 2       | 4          | 8         |
| Character LOD (full/low) | 0 / 0  | 16 / 30 | 18 / 32    | 22 / 40   |
| Point lights             | 0      | 0       | 4          | 4         |
| Shadow point lights      | 0      | 0       | 0          | 0         |
| maxPointLights           | 0      | 0       | 4          | 4         |

\* Low `composerMultisampling: 4` is unused — Low mounts no composer.

Key changes from TASK-003:

- DPR caps 1.5/1.75/1.75 → 1.25/1.5/1.5
- Composer MSAA 4 → 0 on Medium/High/Ultra
- Ultra shadow 4096 → 2048, pcss → pcf
- Point-light shadow casters 2 → 0
- SSAO samples halved: medium 16→8, high 32→16
- Anisotropy 4/8/16 → 2/4/8
- Character LOD distances tightened

### Graphics adapter preference

- `GraphicsAdapterPreference = 'auto' | 'discrete' | 'integrated'`
- `getAdapterPowerPreference()`: auto/discrete → `high-performance`; integrated → `low-power`
- `isGraphicsAdapterPreference()` guard for persistence validation
- `useGameStore` gains `graphicsAdapter` (default `'auto'`) and `setGraphicsAdapter`
- Persisted in `the-simsis-preferences`, version stays `1`

### Renderer detection

- `rendererInfo.ts`: `parseRendererLabel(gl)` reads `WEBGL_debug_renderer_info`
- External store: `publishRendererLabel`, `subscribeRendererLabel`, `getRendererLabelSnapshot`
- `useRendererLabel()` hook via `useSyncExternalStore`
- `RendererInfoProbe` component inside Canvas reads the live context once per mount

### Canvas remount

- `GameCanvas` adds `key={scene-${graphicsAdapter}}` to `<Canvas>`
- Adapter change unmounts/remounts the WebGL context
- Room WebSocket, HUD, chat, tier, appearance, locale survive the remount

### Benchmark harness

- `scripts/benchmark-fps.mjs`: zero-dependency Node 24+ CDP benchmark
- Chromium discovery: `CHROMIUM_BIN` → `chromium` → `chromium-browser` → `google-chrome` →
  `google-chrome-stable` → Playwright cache (`~/.cache/ms-playwright/chromium-*/chrome-linux64/chrome`)
- 30 s walk/chat/zoom scenario after 3 s warmup
- Records FPS, p50/p95/max, actual renderer, adapter, tier, canvas backing
- `npx pnpm bench:fps` command added to root `package.json`

#### Harness fixes from the 2026-12-07 follow-up

The original harness had never been executed. Running it exposed five defects, now fixed:

1. **Node 24 WebSocket API (`scripts/benchmark-fps.mjs:196`).** The script created the global Node
   24 `WebSocket` but used the `ws` package emitter API (`ws.on(...)`). Node's implementation uses
   the DOM API. The client now uses `addEventListener('message' | 'close' | 'error')`, reads
   `event.data`, and parses text payloads without assuming a `Buffer` (`handleMessage`). The
   connect path uses `addEventListener('open' | 'error')` with `{ once: true }`.
2. **Browser endpoint vs. page target (`scripts/benchmark-fps.mjs:248`).** Chromium's stderr
   advertises the browser-level DevTools endpoint, which does not expose `Page`/`Runtime`.
   `resolvePageDebuggerUrl()` now reads `http://<host>/json/list` and connects to the page target's
   `webSocketDebuggerUrl`.
3. **Playwright Chromium discovery (`scripts/benchmark-fps.mjs:165`).** The host's browser lives at
   `~/.cache/ms-playwright/chromium-1255/chrome-linux64/chrome`; the discovery list now includes
   `chrome-linux64/chrome` and `chrome-headless-shell-linux64/chrome-headless-shell`. `CHROMIUM_BIN`
   still overrides everything.
4. **Deterministic tier/adapter seeding (`scripts/benchmark-fps.mjs:469`).** Writing localStorage on
   the already-loaded page was racy: the target could still be on `about:blank`, then the app
   persisted its defaults and the run silently measured Medium/Auto instead of the requested tier.
   The harness now installs a document-start script with `Page.addScriptToEvaluateOnNewDocument`,
   calls `Page.navigate`, validates the persisted `graphics`/`graphicsAdapter` and fails with exit
   code 7 on a mismatch (`scripts/benchmark-fps.mjs:545`), and re-reads the canvas backing after
   warmup so the recorded size is the one used during sampling (`scripts/benchmark-fps.mjs:597`).
5. **Chromium process cleanup (`scripts/benchmark-fps.mjs:40`).** An error path before the per-scenario
   kill left a headless Chromium rendering the scene, which skewed later runs. The harness now
   registers an `exit`/`SIGINT`/`SIGTERM` cleanup that SIGKILLs the active browser, and every normal
   path uses the same `killActiveChrome()`.

## Measurement environment

- **Host:** Linux (Bazzite), Chromium 159.0.8154.6 from the Playwright cache
  (`/home/raultorraco/.cache/ms-playwright/chromium-1255/chrome-linux64/chrome`).
- **Intel iGPU:** `ANGLE (Intel, Mesa Intel(R) Graphics (RPL-S), OpenGL ES 3.2)`.
- **NVIDIA dGPU:** `ANGLE (NVIDIA Corporation, NVIDIA GeForce RTX 5070 Laptop GPU/PCIe/SSE2,
OpenGL ES 3.2)`, driver 620.73.04, reached with
  `__NV_PRIME_RENDER_OFFLOAD=1 __GLX_VENDOR_LIBRARY_NAME=nvidia`.
- **Viewport:** 1440 × 900 CSS. `--dpr 1` and `--dpr 2` map to `deviceScaleFactor` 1 and 2; the
  canvas backing is `min(devicePixelRatio, tier dprCap)` × CSS size.
- **Scenario:** 3 s warmup then 30 s of walk (KeyW), chat (local demo path), and zoom, unless
  `--idle`.
- **Flags:** `--headless=new --window-size=1440,900 --hide-scrollbars --use-angle=gl --enable-gpu
--ignore-gpu-blocklist --disable-background-timer-throttling --disable-renderer-backgrounding
--disable-backgrounding-occluded-windows --disable-dev-shm-usage --remote-debugging-port=0`.
- **Hardware check:** every run used `--require-hardware`; all rows report `hardware: true` and
  `consoleErrors: []`.
- **Offline caveat:** the app was served from a static snapshot of `apps/web/dist` on
  `http://127.0.0.1:4173/`. The Worker origin allowlist only permits `http://localhost:5173` /
  `http://127.0.0.1:5173`, so the Durable Object room is unreachable on 4173. The chat step exercises
  the local demo path and no server traffic is asserted. Scene, fill-rate, effects, and camera
  measurements are unaffected.
- **Clean run window:** 2026-12-07 16:19–16:36 UTC (17:19–17:36 CET). The loaded runs were
  15:52–16:06 UTC.
- **Background load:** a separate headless Chromium (SwiftShader, `about:blank`) was idle on the host.
  The leftover rendering Chromium that skewed the first matrix was killed before the clean runs; see
  the appendix.

## Measured results — Intel Raptor Lake-S UHD (clean)

Raw JSON: [`bench-intel.json`](bench-intel.json), [`bench-intel-idle.json`](bench-intel-idle.json),
[`bench-intel-confirm2.json`](bench-intel-confirm2.json).

Renderer for every row: `ANGLE (Intel, Mesa Intel(R) Graphics (RPL-S), OpenGL ES 3.2)`.

### Walk/chat/zoom

| Tier   | DPR | Canvas    | Avg FPS | p50 ms | p95 ms | Max ms | Frames |
| ------ | --- | --------- | ------- | ------ | ------ | ------ | ------ |
| Low    | 1   | 1440×900  | 60.0    | 16.7   | 21.4   | 24.2   | 1801   |
| Low    | 2   | 1440×900  | 60.0    | 16.6   | 21.1   | 26.6   | 1801   |
| Medium | 1   | 1440×900  | 42.1    | 23.6   | 32.6   | 39.4   | 1264   |
| Medium | 2   | 1800×1125 | 31.6    | 31.4   | 40.3   | 49.3   | 949    |
| High   | 1   | 1440×900  | 37.8    | 26.2   | 35.0   | 44.1   | 1133   |
| High   | 2   | 2160×1350 | 20.9    | 47.9   | 57.2   | 64.6   | 626    |
| Ultra  | 1   | 1440×900  | 32.9    | 30.2   | 39.1   | 48.9   | 986    |
| Ultra  | 2   | 2160×1350 | 17.0    | 58.6   | 69.2   | 77.8   | 510    |

### Idle (no walk/chat/zoom)

| Tier   | DPR | Canvas    | Avg FPS | p50 ms | p95 ms | Max ms | Frames |
| ------ | --- | --------- | ------- | ------ | ------ | ------ | ------ |
| Medium | 2   | 1800×1125 | 31.7    | 31.5   | 41.2   | 52.8   | 952    |
| Ultra  | 2   | 2160×1350 | 17.2    | 58.0   | 68.2   | 82.1   | 515    |

### Confirmation runs (second clean pass, DPR 2)

| Tier   | Avg FPS | p50 ms | p95 ms | Max ms | Frames |
| ------ | ------- | ------ | ------ | ------ | ------ |
| Medium | 31.0    | 32.0   | 41.2   | 50.0   | 929    |
| Low    | 60.0    | 16.6   | 21.5   | 30.1   | 1801   |
| High   | 20.8    | 47.6   | 57.4   | 68.4   | 625    |
| Ultra  | 17.0    | 58.7   | 68.8   | 77.4   | 510    |

The Medium runs (31.6 and 31.0) differ by 1.9 %; Low (60.0/60.0), High (20.9/20.8), and Ultra
(17.0/17.0) are stable. The lower average is used for the verdict.

The idle Medium p95 (41.2 ms) matches the active Medium p95 (40.3–41.2 ms), so the Medium tail is not
caused by the walk/chat/zoom actions. It is the tier's frame-time jitter at 1800 × 1125 with SSAO and
bloom.

## Measured results — NVIDIA GeForce RTX 5070 Laptop (clean)

Raw JSON: [`bench-nvidia.json`](bench-nvidia.json),
[`bench-nvidia-confirm2.json`](bench-nvidia-confirm2.json).

Renderer for every row: `ANGLE (NVIDIA Corporation, NVIDIA GeForce RTX 5070 Laptop GPU/PCIe/SSE2,
OpenGL ES 3.2)`.

### Walk/chat/zoom

| Tier   | DPR | Canvas    | Avg FPS | p50 ms | p95 ms | Max ms | Frames |
| ------ | --- | --------- | ------- | ------ | ------ | ------ | ------ |
| Low    | 1   | 1440×900  | 60.0    | 16.7   | 20.4   | 25.7   | 1801   |
| Low    | 2   | 1440×900  | 60.0    | 16.6   | 21.1   | 29.7   | 1801   |
| Medium | 1   | 1440×900  | 60.0    | 16.6   | 23.8   | 26.7   | 1800   |
| Medium | 2   | 1800×1125 | 60.0    | 16.6   | 23.5   | 27.6   | 1800   |
| High   | 1   | 1440×900  | 59.9    | 16.6   | 24.0   | 29.7   | 1799   |
| High   | 2   | 2160×1350 | 60.0    | 16.6   | 23.6   | 28.3   | 1801   |
| Ultra  | 1   | 1440×900  | 60.0    | 16.6   | 24.0   | 28.6   | 1800   |
| Ultra  | 2   | 2160×1350 | 60.0    | 16.6   | 23.4   | 26.7   | 1800   |

### Confirmation runs (second clean pass, DPR 2)

| Tier  | Avg FPS | p50 ms | p95 ms | Max ms | Frames |
| ----- | ------- | ------ | ------ | ------ | ------ |
| High  | 60.0    | 16.6   | 23.9   | 27.7   | 1801   |
| Ultra | 60.0    | 16.6   | 24.3   | 31.5   | 1801   |

High (60.0/60.0) and Ultra (60.0/60.0) are stable. The lower average is 60.0 for both.

### The p95 tail

Every NVIDIA tier is vsync-capped at 60.0 fps with p50 16.6 ms, and max stays under 32 ms. The p95
tails are 20.4–24.3 ms across all tiers, including Low. That is roughly one dropped frame per ~20,
not a throughput problem: the average, p50, and max meet the 60-class targets, but the p95 ≤ 20 ms
budget does not. The tail is plausibly PRIME compositing (the dGPU renders and the iGPU composites),
GC, or the chat/zoom DOM work; the runs do not isolate which. The RTX is not falling back to Intel.

## Comparison with the accepted TASK-005 baseline

The accepted baseline in §2.1 of the spec was sampled with a short idle rAF window. The values below
are **not** an identical comparison; they show direction and magnitude. The current tree also includes
TASK-009 and TASK-011 character/interaction work that did not exist at the TASK-005 baseline commit.

| Hardware | Tier   | Accepted baseline (short idle, old caps) | Measured 2026-12-07 (30 s scenario, new caps) | Direction |
| -------- | ------ | ---------------------------------------- | --------------------------------------------- | --------- |
| Intel    | Low    | 60.2                                     | 60.0                                          | flat      |
| Intel    | Medium | 14.6                                     | 31.0–31.6                                     | +112–116% |
| Intel    | High   | 8.9                                      | 20.8–20.9                                     | +134–135% |
| Intel    | Ultra  | 9.3                                      | 17.0                                          | +83%      |
| RTX      | High   | 60.1–60.2                                | 60.0                                          | flat      |
| RTX      | Ultra  | 60.1–60.2                                | 60.0                                          | flat      |

The retune materially improved Intel Medium/High/Ultra and restored the RTX to 60 fps. The remaining
misses are the p95 tails: Intel Medium's p95 (40.3–41.2 ms vs 33.3) and the RTX p95 (23.4–24.3 ms vs
20). Do not describe those targets as met.

## Appendix — loaded-run reference (not used for verdicts)

The first matrix ran while a leftover headless Chromium (from the pre-fix `Page.enable` failure) was
still rendering the app. It competed for the GPU and depressed every row. These values are retained
only to show the sensitivity to background GPU load; the clean matrix above is the evidence.

| GPU   | Tier   | DPR | Avg FPS | p50 ms | p95 ms | Max ms |
| ----- | ------ | --- | ------- | ------ | ------ | ------ |
| Intel | Low    | 2   | 58.4    | 16.7   | 23.2   | 51.3   |
| Intel | Medium | 2   | 22.6    | 43.9   | 54.2   | 67.7   |
| Intel | High   | 2   | 15.0    | 63.4   | 88.3   | 214.7  |
| Intel | Ultra  | 2   | 11.3    | 86.0   | 117.1  | 255.0  |
| RTX   | Low    | 2   | 60.0    | 16.6   | 22.0   | 37.2   |
| RTX   | Medium | 2   | 54.6    | 19.3   | 24.6   | 33.2   |
| RTX   | High   | 2   | 54.2    | 19.2   | 22.7   | 33.0   |
| RTX   | Ultra  | 2   | 49.6    | 21.1   | 26.2   | 33.6   |

Raw loaded JSON: [`bench-intel-loaded.json`](bench-intel-loaded.json),
[`bench-intel-idle-loaded.json`](bench-intel-idle-loaded.json),
[`bench-intel-confirm-loaded.json`](bench-intel-confirm-loaded.json),
[`bench-nvidia-loaded.json`](bench-nvidia-loaded.json),
[`bench-nvidia-confirm-loaded.json`](bench-nvidia-confirm-loaded.json).

## Test results

Historical TASK-005 implementation checks (2026-12-05, unchanged):

| Check                                         | Result                                         |
| --------------------------------------------- | ---------------------------------------------- |
| `npx pnpm --filter @the-simsis/web test`      | 63 tests passed (7 files)                      |
| `npx pnpm --filter @the-simsis/web typecheck` | Exit 0                                         |
| `npx pnpm --filter @the-simsis/web build`     | Exit 0; 1,698.24 kB / 474.56 kB gzip           |
| `npx pnpm lint`                               | Exit 0                                         |
| `npx pnpm docs:check`                         | Exit 0 (64 docs, 505 internal links)           |
| `npx pnpm format:check`                       | Exit 0 (pre-existing TASK-007/008 spec issues) |

2026-12-07 follow-up checks:

| Check                                      | Result                                                           |
| ------------------------------------------ | ---------------------------------------------------------------- |
| `node --check scripts/benchmark-fps.mjs`   | Exit 0                                                           |
| 24 clean benchmark scenarios + 1 smoke run | All exit 0; `hardware: true`; 0 console errors                   |
| `corepack pnpm docs:check`                 | OK (76 docs, 605 internal links, 8 external skipped, 0 warnings) |
| `corepack pnpm format:check`               | Exit 0; all matched files use Prettier style                     |
| `corepack pnpm run bench:fps ...`          | Works; `script` wrapper passes args to the harness               |

`npx pnpm` itself hangs in this environment at the npx layer (it tries to install `pnpm@12.26.0` from
the registry). The repository's pnpm is available through corepack as `corepack pnpm`, which is the
functional equivalent used for the commands above. The benchmark script itself is unchanged by that
and runs directly with `node scripts/benchmark-fps.mjs`.

## Known limitations

- **p95 targets are not met.** Intel Medium p95 40.3–41.2 ms (target ≤ 33.3) and RTX High/Ultra p95
  23.4–24.3 ms (target ≤ 20). Averages, p50, and max meet their thresholds. The §4.10 ladder (start
  with SSAO off) is the recommended next change for Medium; the RTX tail needs a separate look at
  PRIME compositing, GC, or the chat/zoom DOM work.
- **Medium average has thin headroom.** 31.0–31.6 fps against a 30 fps floor; a noisy host can cross
  below 30. The p95 failure already triggers the fallback ladder.
- **Ablation matrix not run.** AC-03 requires temporary application edits and rebuilds; outside this
  follow-up's file scope. The measured matrix alone shows the retune direction but does not isolate
  composer MSAA, SSAO, bloom, shadow, and character deltas.
- **Pre-change baseline not run.** AC-02 asks for a harness run on the starting tree; only the current
  post-retune snapshot was available. The accepted baseline is quoted for direction, not as a
  same-harness before/after.
- **Screenshots not captured.** AC-23 remains BLOCKED.
- **Offline on port 4173.** The app runs without the Durable Object room; chat/room server traffic is
  not measured.
- **Background GPU load is material.** The loaded-run appendix shows a ~30 % drop when another
  Chromium renders the same scene concurrently. The harness now kills its browser on every exit path;
  close other GPU clients before measuring.
- **`format:check` had a transient parallel-change failure.** An early run failed on
  `packages/game-config/src/world.ts`, which another agent had modified; that file was formatted later
  in the same session and the final `format:check` exits 0. Every file changed by this follow-up
  passed `prettier --check` throughout.

## Acceptance criteria status

| AC  | Criterion                           | Status          | Notes                                                                          |
| --- | ----------------------------------- | --------------- | ------------------------------------------------------------------------------ |
| 01  | Benchmark harness                   | Passed          | Fixed and executed; 24 clean scenarios + smoke; `--require-hardware`           |
| 02  | Baseline confirmation               | BLOCKED         | Post-retune matrix measured; same-harness pre-change run not possible          |
| 03  | Ablation matrix                     | BLOCKED         | Requires application edits and rebuilds; out of this follow-up's scope         |
| 04  | Intel Medium target                 | Failed (p95)    | Avg 31.0–31.6 pass; p95 40.3–41.2 > 33.3; max 49.3–50.0 pass                   |
| 05  | Intel Low target                    | Passed          | 60.0 fps; p95 21.1–21.5; max 26.6–30.1                                         |
| 06  | Intel High/Ultra honesty            | Passed (honest) | High 20.8–20.9, Ultra 17.0; recommend Low/Medium on the iGPU                   |
| 07  | RTX High target                     | Failed (p95)    | Avg 60.0, p50 16.6, max 27.7–28.3 pass; p95 23.6–23.9 > 20; NVIDIA             |
| 08  | RTX Ultra target                    | Failed (p95)    | Avg 60.0, p50 16.6, max 26.7–31.5 pass; p95 23.4–24.3 > 20; NVIDIA             |
| 09  | Frame spikes                        | Passed for Low  | Low max 26.6/30.1 ≤ 66.7; Medium/RTX max also within budget                    |
| 10  | Fixed caps                          | Passed          | DPR caps 1.0/1.25/1.5/1.5 in code and tests                                    |
| 11  | Preference mapping                  | Passed          | Unit tests cover auto/discrete/integrated mapping                              |
| 12  | Preference persistence              | Passed          | `graphicsAdapter` in partialize and merge                                      |
| 13  | Renderer detection                  | Passed          | Unit tests cover parser and external store                                     |
| 14  | Adapter UI and copy                 | Passed          | Settings panel has adapter group, detected line, note                          |
| 15  | Context remount and room continuity | Implemented     | Canvas key changes on adapter; room stays mounted                              |
| 16  | Default-tier honesty                | Passed          | `detectGraphicsSetting()` unchanged                                            |
| 17  | Adapter limitation                  | Passed          | Code comments and docs state it is a hint                                      |
| 18  | Protocol and server invariants      | Passed          | No server/API/protocol changes                                                 |
| 19  | Store and world contract            | Passed          | Only `graphicsAdapter` added; world unchanged                                  |
| 20  | i18n purity                         | Passed          | All new keys in es/en; no hardcoded prose                                      |
| 21  | No per-frame React state            | Passed          | Probe runs once per mount; no useFrame store writes                            |
| 22  | Accessibility                       | Passed          | aria-pressed, visible focus, 44px targets, live region                         |
| 23  | Visual integrity                    | BLOCKED         | Screenshots not captured                                                       |
| 24  | Quality gates                       | Partial         | docs:check and format:check pass; lint/typecheck/test/build/check not run here |
| 25  | Assets and containers               | Not run         | Container commands not executed in this follow-up                              |
| 26  | Production bundle                   | Passed          | Benchmark script not imported by app                                           |
| 27  | Documentation                       | Passed          | Evidence and affected docs updated; docs:check passes                          |
| 28  | Evidence honesty                    | Passed          | Clean and loaded runs, renderer strings, and misses are reported               |

## Files changed

### New files

- `apps/web/src/game/settings/rendererInfo.ts` — renderer detection and external store
- `apps/web/src/game/settings/rendererInfo.test.ts` — parser and store tests (11 tests)
- `scripts/benchmark-fps.mjs` — zero-dependency CDP benchmark harness
- `docs/reviews/TASK-005/evidence.md` — this file
- `docs/reviews/TASK-005/bench-intel.json` — clean Intel matrix
- `docs/reviews/TASK-005/bench-intel-idle.json` — clean Intel idle Medium/Ultra
- `docs/reviews/TASK-005/bench-intel-confirm2.json` — clean Intel second DPR 2 pass
- `docs/reviews/TASK-005/bench-nvidia.json` — clean NVIDIA matrix
- `docs/reviews/TASK-005/bench-nvidia-confirm2.json` — clean NVIDIA second DPR 2 pass
- `docs/reviews/TASK-005/bench-*-loaded.json` — loaded-run stress reference (contaminated)

### Modified files

- `apps/web/src/game/settings/GraphicsConfig.ts` — tier retune, adapter types, mapping, guard
- `apps/web/src/game/settings/GraphicsEffects.tsx` — `composerMultisampling`, SSAO samples
- `apps/web/src/game/settings/GraphicsConfig.test.ts` — updated expected values, adapter tests
- `apps/web/src/game/GameCanvas.tsx` — adapter mapping, Canvas key, RendererInfoProbe
- `apps/web/src/state/useGameStore.ts` — `graphicsAdapter`, `setGraphicsAdapter`, persist, merge
- `apps/web/src/ui/panels/SettingsPanel.tsx` — adapter group, detected renderer, note
- `apps/web/src/styles/panels.css` — `.settings-hint--renderer` overflow-wrap
- `packages/game-config/src/i18n.ts` — adapter keys in es/en
- `package.json` — `bench:fps` script
- `README.md` — adapter preference mention
- `docs/technical/rendering-performance.md` — tier table, adapter, benchmark, measured matrix
- `docs/technical/development.md` — benchmark harness documentation
- `docs/technical/testing.md` — renderer info tests, benchmark command
- `docs/game/README.md` — adapter preference, TASK-005 status
- `docs/game/hud.md` — adapter block, detected renderer
- `docs/game/systems.md` — LOD distances, adapter behavior
- `docs/game/controls.md` — adapter choice
- `docs/game/art-bible.md` — tier effects, TASK-005 status
- `docs/game/roadmap.md` — TASK-005 entry and measured result

## Commands executed

Historical implementation (2026-12-05):

```sh
npx pnpm --filter @the-simsis/web exec vitest run src/game/settings/
# 25 tests passed (2 files)

npx pnpm --filter @the-simsis/web test
# 63 tests passed (7 files)

npx pnpm --filter @the-simsis/web typecheck
# Exit 0

npx pnpm --filter @the-simsis/web build
# Exit 0; dist/assets/index-*.js 1,698.24 kB / 474.56 kB gzip

npx pnpm lint
# Exit 0

npx pnpm docs:check
# Exit 0; 64 docs, 505 internal links, 8 external links skipped, 0 warnings

npx pnpm format:check
# Exit 0 (after formatting my files; pre-existing TASK-007/008 issues remain)
```

Measurement follow-up (2026-12-07), using `corepack pnpm` because `npx pnpm` hangs at the npx layer:

```sh
node --check scripts/benchmark-fps.mjs
# Exit 0

# Clean Intel full matrix
env -u __NV_PRIME_RENDER_OFFLOAD -u __GLX_VENDOR_LIBRARY_NAME DRI_PRIME=0 \
  corepack pnpm run bench:fps --url http://127.0.0.1:4173/ --require-hardware \
  --tier low --tier medium --tier high --tier ultra --dpr 1 --dpr 2 --adapter integrated \
  --out docs/reviews/TASK-005/bench-intel.json

# Clean Intel idle
env -u __NV_PRIME_RENDER_OFFLOAD -u __GLX_VENDOR_LIBRARY_NAME DRI_PRIME=0 \
  corepack pnpm run bench:fps --url http://127.0.0.1:4173/ --require-hardware --idle \
  --tier medium --tier ultra --dpr 2 --adapter integrated \
  --out docs/reviews/TASK-005/bench-intel-idle.json

# Clean Intel second DPR 2 pass
env -u __NV_PRIME_RENDER_OFFLOAD -u __GLX_VENDOR_LIBRARY_NAME DRI_PRIME=0 \
  corepack pnpm run bench:fps --url http://127.0.0.1:4173/ --require-hardware \
  --tier medium --tier low --tier high --tier ultra --dpr 2 --adapter integrated \
  --out docs/reviews/TASK-005/bench-intel-confirm2.json

# Clean NVIDIA full matrix
__NV_PRIME_RENDER_OFFLOAD=1 __GLX_VENDOR_LIBRARY_NAME=nvidia \
  corepack pnpm run bench:fps --url http://127.0.0.1:4173/ --require-hardware \
  --tier low --tier medium --tier high --tier ultra --dpr 1 --dpr 2 --adapter discrete \
  --out docs/reviews/TASK-005/bench-nvidia.json

# Clean NVIDIA second DPR 2 pass
__NV_PRIME_RENDER_OFFLOAD=1 __GLX_VENDOR_LIBRARY_NAME=nvidia \
  corepack pnpm run bench:fps --url http://127.0.0.1:4173/ --require-hardware \
  --tier high --tier ultra --dpr 2 --adapter discrete \
  --out docs/reviews/TASK-005/bench-nvidia-confirm2.json

# All clean scenarios: exit 0; hardware: true; 0 console errors.
```

## Deviations from spec

- **Benchmark matrix executed on the current tree, not the pre-change tree.** AC-02's literal
  starting-tree run was not possible without rebuilding application code.
- **Ablation matrix not performed.** AC-03 requires temporary application edits; out of scope.
- **Screenshots not captured.** AC-23 remains BLOCKED.
- **p95 targets not met.** AC-04 fails on p95; AC-07/08 fail on p95. Averages, p50, and max meet the
  targets. The §4.10 Medium ladder is the recommended follow-up; the RTX tail needs a separate
  investigation.
- **Intel High/Ultra design.** The retune improved them (High 8.9 → 20.9, Ultra 9.3 → 17.0) but they
  remain below 30 fps at DPR 2; the evidence recommends Low/Medium on the integrated GPU.
- **`npx pnpm` is unusable in this host environment.** It tries to install `pnpm@12.26.0` and hangs;
  `corepack pnpm` is the same pnpm 12.26.0 and works. The harness script itself is unaffected.

## Status

`READY_FOR_REVIEW` with measured results that meet several TASK-005 targets and miss the p95 tails.
The harness is fixed and reproducible; Intel Low passes; Intel Medium meets the 30 fps average but
not p95; Intel High/Ultra are below 30; the RTX reaches 60 fps average/p50/max but misses p95.
Screenshots (AC-23), the ablation matrix (AC-03), and the pre-change baseline (AC-02) remain BLOCKED.
Applying the §4.10 Medium fallback ladder and re-measuring is the recommended next step; no
application code was changed in this follow-up.
