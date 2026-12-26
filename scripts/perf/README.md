# Performance and memory helpers

Probes, benchmark wrappers and analysis helpers from past rendering, memory and travel
investigations. They were moved here from a private agent folder. They are not part of the game,
and `pnpm check` does not run them. Lint and formatting pass on this folder.

The reusable FPS benchmark is `scripts/benchmark-fps.mjs` at the top of `scripts/`. Use the
[`browser-fps-benchmarks`](../../.agents/repo-skills/browser-fps-benchmarks/SKILL.md) skill for
before/after runs.

## Before you run anything

- Start the app first (`npx pnpm dev`, or `npx pnpm local:up` when the scripts need accounts).
- Most scripts drive headless Chromium through the DevTools protocol. Point `CHROMIUM_BIN` at a
  Chromium binary. The default is under `$HOME/.cache/ms-playwright`.
- Timing knobs are environment variables read by each script, such as `WAIT_MS` and `TRIPS`.
  Read the top of a script for its own names.
- Several scripts write output to `/tmp` (for example `/tmp/simsis-ev/`). Heap probes write full
  snapshots there only when `SAVE_RAW` is set.

## Files

- **Heap and leak probes:** `heap-probe.mjs`, `heap-probe-build.mjs`, `heap-retainers.mjs`,
  `leak-probe.mjs` to `leak-probe5.mjs`, `merge-probe.mjs`, `merge-cost.mjs`.
- **Stall and call profiles:** `stall-profile.mjs`, `stall-profile2.mjs`, `calls-probe.mjs`,
  `keys-probe.mjs`, `ext-probe.mjs`, `breakdown.mjs`.
- **Travel and movement:** `travel-probe.mjs`, `travel-e2e.mjs`, `geo-track.mjs`. `geo-track.mjs`
  imports `geometry-tracker.mjs` from this folder.
- **Texture and screenshot:** `tex-formats.mjs`, `shot.mjs`.
- **White pixels and holes in the canvas:** `white-pixels.mjs` counts them on the neighbours of the plaza, without an account and
  on the development server, and compares variants of a material on the same frame.
- **Benchmark wrappers:** `matched.sh`, `round2.sh` to `round4.sh`, `t47-bench.sh`,
  `t49-*.sh`, `t50-bench.sh`. They call `scripts/benchmark-fps.mjs`. Each one has a hardcoded
  `REPO` path at the top, so edit that line before running them from another checkout.
- **Cost of a frame:** `gl-cost.js` runs inside the page, injected by `benchmark-fps.mjs --gpu-cost`: GPU and CPU time, draw
  calls, triangles, programs, textures and memory, also in production builds.
- **Analysis:** `bench-analyze.py` (Python 3) summarises benchmark output.

File names hint at the investigation each one came from. The code in each file is the reference
for its inputs and outputs.
