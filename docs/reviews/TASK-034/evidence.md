# TASK-034 evidence

All numbers are from headed hardware Chromium on the RTX 5070 laptop
(`ANGLE (NVIDIA GeForce RTX 5070 Laptop GPU/PCIe/SSE2, OpenGL 4.5.0)`), 1440×900, DPR 1, High tier,
cold HTTP cache, same flags on both sides. Three runs per side.

| File                                                                                     | Build              | Content                        |
| ---------------------------------------------------------------------------------------- | ------------------ | ------------------------------ |
| `baseline-recheck-run1.json`, `baseline-recheck-run2.json`, `baseline-recheck-run3.json` | `5ff8edb` (`main`) | before measurements            |
| `baseline-recheck-run1.log`, `baseline-recheck-run2.log`, `baseline-recheck-run3.log`    | `5ff8edb` (`main`) | before console logs            |
| `after-matched-run1.json`, `after-matched-run2.json`, `after-matched-run3.json`          | this branch        | after measurements             |
| `after-matched-run1.log`, `after-matched-run2.log`, `after-matched-run3.log`             | this branch        | after console logs             |
| `build-baseline.log`                                                                     | `5ff8edb`          | production build               |
| `build-after.log`                                                                        | this branch        | production build               |
| `procedural-texture-probe.json`                                                          | this branch        | per-surface procedural timings |
| `pnpm-check.log`                                                                         | this branch        | full gate output               |
| `benchmark-after.json`                                                                   | this branch        | steady 30 s benchmark          |
| `render-dev-after.json`, `render-check.log`                                              | this branch        | render-stability run and log   |

## Renderer and vsync

The harness is `scripts/measure-entry.mjs --headed --cold --require-hardware
--chrome-arg=--ozone-platform=x11`. The run before the fix needs the X11 ozone backend; without it
Chromium reports Intel or a null renderer. The panel paced at 165 Hz for every matched run in this
table (`p50 5.6 ms`); an earlier set of runs paced at 60 Hz (`p50 16.7 ms`) because of desktop
compositor state. Both distributions are in the harness logs but are not mixed in the table.

## Before/after

| Metric                   | Before (median of 3) | After (median of 3)    |
| ------------------------ | -------------------- | ---------------------- |
| Canvas mount             | 181 ms               | 179 ms                 |
| Last asset response      | 4.78 s               | 4.51 s                 |
| HUD / playable reveal    | 181 ms               | 5.69 s                 |
| Long tasks after HUD     | 7 tasks / 4.65 s     | 0 / 0 s                |
| Longest post-HUD stall   | 1.06 s               | 0 s                    |
| Sustained p50 frame time | 5.6 ms               | 5.6 ms                 |
| Sustained p95 frame time | 11.2 ms              | 11.2 ms                |
| Sustained average        | 142.7 fps            | 135.9 fps              |
| Transfer                 | 15.09 MB / 71 req    | 15.78 MB / 141 entries |
| Console errors           | 0                    | 0                      |

The 141 after entries are 71 unique URLs: the preload stream and the scene loader's cached read both
emit resource timing. The 0.69 MB extra is cache warm-up, not a second payload.

## Why warm and seeded runs look faster

These after numbers are first-visit cold-cache production runs: 1440×900, DPR 1, High tier, 165 Hz
panel, and a cold cache where the gate waits for the last of 71 assets (4.51 s) before compile
stabilization. The reviewer's seeded and warm runs measured time-to-playable at 2.7–3.1 s (3.4 s
warm) on the same machine. That is the same direction with a shorter wait because assets were already
in the HTTP cache, so the download phase disappeared and the HUD appeared earlier. Both sets show
zero post-HUD long tasks. The 5.55–5.90 s figure is the cold first-visit case, not a universal entry
time.

## Attribution (before)

- `onFirstUse` ≈3.1 s, of which ≈2.4 s is `WebGLProgram.getUniforms`/`setProgram` in the first
  render; `getContext` ≈0.50 s; `texSubImage2D` ≈0.52 s.
- Procedural surface textures: pavement 38 ms, plaster 11.1 ms, shingle 10.4 ms, stone 9.5 ms,
  water normal 8.0 ms, grass 0.8 ms (≈78 ms total).
- Slowest assets: `remy.glb` 2386 kB/1576 ms, `kate.glb` 3174 kB/1573 ms, HDRI 1183 kB/42 ms.

Textures are therefore not the bottleneck. The fix targets shader first use and keeps 1K variants.

## Honest result

Steady frame time is unchanged. The measurable gain is that 7–8 stalls totalling 4.65 s no longer
land on an interactive screen: they run while the loading screen reports real progress and the HUD
mounts only when the world is ready. Total shader cost is not reduced; it is moved off the playable
path. No draw-call, triangle, material or texture-quality reduction was made.

## Steady benchmark harness

`scripts/benchmark-fps.mjs --tier high --dpr 1 --headed --session <json>
--chrome-arg=--ozone-platform=x11` passed with the RTX 5070 renderer: 133.5 fps, p50 6.9 ms,
p95 10.4 ms, max 294 ms over the 30 s walk/chat/zoom scenario (`benchmark-after.json`). The p50/p95
sit in the same band as the matched entry runs and the pre-task records; the single max spike is
the known scenario warm-up capture, not a sustained regression.

## Render stability

`node scripts/render-stability-check.mjs --url http://127.0.0.1:5173/ --soak-minutes 0
--require-hardware --session <json>` passed **104/104** checks with 0 browser exceptions and 0 page
errors (`render-check.log`, `render-dev-after.json`). The `--session` flag seeds a valid account so
the check exercises the gated plaza instead of the login screen.

## Gate output

`pnpm check` exit 0: format, `docs:check` (143 docs, 1004 links, 0 warnings), lint, typecheck, tests
(web 41 files/421 tests, game-config 8/81, game-server 4/29, validation 1/21) and build. Exact output
is `pnpm-check.log`.
