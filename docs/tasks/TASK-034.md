# TASK-034 — Measured Entry Performance, Real Preload and Loading Screen

## Status

in progress — implementation, matched measurement and the map-generic preload are complete on
`feature/task-034-preload-auth-gate`; PR and merge remain with Lead.

## Goal

Measure the real entry cost before changing anything, fix the dominant cause, and give the player a
truthful loading screen instead of a playable-looking plaza that stalls.

## Measured cause (before any fix)

Three headed cold runs on the RTX 5070 laptop (`--ozone-platform=x11`, 1440×900, DPR 1, High tier):

| Signal                                | Before                                               |
| ------------------------------------- | ---------------------------------------------------- |
| Asset payload                         | 71 requests, 15.09 MB                                |
| Last asset response                   | 4.70–4.90 s                                          |
| Long tasks after the HUD mounts       | 7–8 tasks, 4.65–4.85 s total, longest 1.06–1.17 s    |
| Sustained frame time                  | p50 5.6 ms, p95 11.2 ms (≈132–145 fps, 165 Hz panel) |
| Procedural surface textures (all six) | ≈78 ms total                                         |

CPU profile of the first 8 s: `onFirstUse` (shader first-use/link validation) ≈3.1 s, including
≈2.4 s in `WebGLProgram.getUniforms`/`setProgram` during the first render; `getContext` ≈0.50 s;
`texSubImage2D` ≈0.52 s. The slowest files were `remy.glb` 2386 kB/1576 ms and `kate.glb`
3174 kB/1573 ms; the HDRI was 1183 kB/42 ms.

**Conclusion:** textures and procedural generation are not the bottleneck. Shader program first use
and the repeated stalls it causes during early gameplay dominate. The fix must move that work before
the player can interact, not reduce image quality.

## Scope

- Descriptor-driven, map-generic boot preload with real byte progress.
- A loading screen that paints early, shows real progress, is keyboard-inert, localized and
  reduced-motion safe; it reveals after 250 ms so a warm cache does not flash.
- Async shader compilation (`compileAsync` loop) before the plaza is declared ready.
- `checkShaderErrors = false` only in production builds.
- Keep the default 1K texture variants; do not over-fetch higher tiers.
- Matched before/after runs, evidence, docs and tests.

## Out of scope

- Geometry, draw-call, triangle or material reduction; no visual quality change.
- Streaming a second map’s assets at runtime (the hook exists, streaming is not built).
- Schema, wallet, RLS or migration changes.

## Map-generic preload

`apps/web/src/game/loaders/mapPreload.ts` owns the worker pool, byte progress and the progress
channel. A map contributes only a `MapDescriptor`:

- `apps/web/src/game/maps/plazaMap.ts` is the first descriptor (texture sets from the PBR manifest,
  GLTFs, HDRI, procedural surface kinds).
- `apps/web/src/game/maps/registry.ts` maps `plaza` to that descriptor and resolves `?map=<id>`.
- `apps/web/src/boot/preloadWorld.ts` is a thin boot adapter and contains no Plaza path or name.
- `BootScreen` receives the descriptor’s `labelKey`; the session gate never reads the descriptor.
- `preloadMapGroup` is the per-group entry point a future streaming caller can use.
- `apps/web/src/game/loaders/mapPreload.test.ts` proves a synthetic `harbour` descriptor preloads
  through the same runner with monotonic progress, group-only loading and a failed-asset path.
- `apps/web/src/game/maps/registry.test.ts` proves `?map=toString`, `constructor`, `__proto__` and
  `hasOwnProperty` fall back to the default descriptor without throwing; only own registry keys
  are accepted.

How to add a map is documented in `docs/technical/rendering-performance.md` under “Adding a map to
preload”.

## Fix implemented

- `preloadBootMap` streams the descriptor’s exact URLs into the HTTP cache with six concurrent
  workers and real `content-length` byte progress.
- `SceneCompiler` runs `WebGLRenderer.compileAsync` until the program count is stable (8 s budget)
  and advances `sceneRatio` only at real checkpoints.
- `bootProgress` reserves 70 % for assets and 30 % for scene compilation.
- `BootScreen` is a fixed overlay with `role="progressbar"`/`aria-valuenow`, no focusable element,
  and no layout shift.
- The plaza HUD mounts only when the world is ready, so no 1 s stall lands on an interactive screen.

## Matched after/before

Three cold, headed, hardware runs per side, same viewport, position and High settings. Raw JSON and
logs are in this directory. The before build is `5ff8edb`; the after build is this branch.

| Metric                         | Before (3 runs)        | After (3 runs)         |
| ------------------------------ | ---------------------- | ---------------------- |
| Canvas mount                   | 176–183 ms             | 172–180 ms             |
| HUD / playable reveal          | 176–183 ms (stalling)  | 5.55–5.90 s (ready)    |
| Last asset response            | 4.70–4.90 s            | 4.46–4.80 s            |
| Long tasks after HUD           | 7–8 / 4.65–4.85 s      | 0 / 0 s                |
| Longest post-HUD stall         | 1.06–1.17 s            | 0 s                    |
| Sustained p50 / p95 frame time | 5.6 / 11.2 ms          | 5.6 / 11.2 ms          |
| Sustained average              | 132–145 fps            | 134–139 fps            |
| Unique network payload         | 15.09 MB / 71 requests | 15.78 MB / 141 entries |
| Console errors                 | 0                      | 0                      |

The after run reports 141 resource-timing entries because the preload fetch and the scene loader’s
cached read both appear; the transferred bytes are 15.78 MB because the two GLB character files are
fetched once and then read from cache. The entry is +0.69 MB versus the baseline’s single pass,
which is the cost of warming the cache before gameplay.

**Honest gain:** steady-state frame time is unchanged (identical p50/p95); the gain is that all
7–8 heavy stalls (4.65–4.85 s total) now happen behind a real progress screen instead of over a
playable HUD. The player waits about 5.5–5.9 s for a ready plaza rather than receiving an
interactive but repeatedly frozen one at 0.18 s.

**Not fixed:** total shader compile/first-use cost is still ≈3 s; the loading screen hides it, it is
not eliminated. No draw-call, triangle, texture or material reduction was attempted. The average fps
difference (132–145 vs 134–139) is within desktop-compositor noise; it is not a claimed speedup.

## Acceptance

- Before/after table from matched runs: above.
- Honest gain and what was not fixed: above.
- No perf-test or visual-check regression: `render-stability-check` passed 104/104 with 0 browser
  exceptions and the existing benchmark harness reported 133.5 fps / p50 6.9 ms / p95 10.4 ms on
  High. Both harnesses gained a `--session` seed so they exercise the gated plaza.
- Map-generic preload, second-map test and docs section: included.
- `pnpm check` and `pnpm docs:check`: see `docs/reviews/TASK-034/evidence.md`.

## Documentation impact

- Updated: `docs/technical/rendering-performance.md` (map registry and preload), this record.
- Evidence: `docs/reviews/TASK-034/`.
