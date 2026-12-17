# WebGPU live effects evidence

Spec: [WebGPU live effects](../../specs/webgpu-live-effects.md). Engineering notes:
[Rendering and performance](../../technical/rendering-performance.md#webgpu-live-effects-port).

## Native WebGPU live-map runs

Headless Firefox Nightly 164.0a1 ran the opt-in renderer (`?renderer=webgpu`) against the local
signed-in stack at 1440 × 900, DPR 1, with adaptive quality off. Each run selected one Vulkan
driver: Intel RPL-S or NVIDIA GeForce RTX 5070 Laptop GPU. Temporary diagnostics in the local
web container (not part of the change) confirmed the signed-in room, the requested map and preset,
the visible HUD, the native backend and nonzero draws before each capture.

| GPU    | Views                                           | Native backend | Uncaptured GPU errors | Other browser errors |
| ------ | ----------------------------------------------- | -------------- | --------------------: | -------------------- |
| Intel  | Plaza, mall ground, mall upper × Low/High/Ultra | 9 of 9         |                     0 | None                 |
| NVIDIA | Plaza, mall ground, mall upper × Low/High/Ultra | 9 of 9         |                     0 | None                 |

Every run also logged React's synchronous-root-unmount warning. The WebGL control runs log the
same warning. Raw results: [Intel](json/webgpu-firefox-intel.json),
[NVIDIA](json/webgpu-firefox-nvidia.json).

## Visual comparison

Intel WebGPU captures were compared with WebGL captures of the same views.

| View                    | RMSE (0–1) |    PSNR |
| ----------------------- | ---------: | ------: |
| Plaza High              |      0.050 | 26.0 dB |
| Plaza Ultra             |      0.055 | 25.2 dB |
| Mall ground floor High  |      0.031 | 30.1 dB |
| Mall ground floor Ultra |      0.041 | 27.7 dB |
| Mall upper floor Ultra  |      0.041 | 27.7 dB |

Before the water tangent-frame fix, the mall pool rendered dark slate on WebGPU and the mall
ground floor measured 0.040 (High) and 0.058 (Ultra). After the fix, the pool matches the WebGL
colour and sun sparkle.

## Water animation

Two captures of the same page 1.5 s apart measured how much each water crop changed (RMSE, 0–1).
Before the node-driven marker fix, the WebGPU mall pool changed by 0.00003, so the water was
frozen; the WebGL pool changed by 0.019.

| Crop (High, Intel)   | WebGL | WebGPU after fix |
| -------------------- | ----: | ---------------: |
| Mall pool            | 0.019 |            0.018 |
| Plaza upper fountain | 0.045 |            0.045 |
| Plaza lower pool     | 0.037 |            0.034 |

- [Plaza High, WebGL left, WebGPU right](screenshots/plaza-high-webgl-vs-webgpu.jpg)
- [Mall ground floor Ultra, WebGL left, WebGPU right](screenshots/mall-ultra-webgl-vs-webgpu.jpg)
- [Mall pool crop at High, WebGL left, WebGPU right](screenshots/mall-pool-webgl-vs-webgpu.png)

## Matched WebGL benchmark

The default WebGL path was measured against the committed base of this branch.

- **Baseline:** `7ced2c6` (`feature/webgpu-follow-up`), built in a detached worktree and served by
  `vite preview` on port 5197 with `--strictPort`.
- **After:** the working tree of `feature/webgpu-live-effects`, served on port 5196.
- **Routing:** the local API and game server accept only `localhost:5173` and `127.0.0.1:5173`.
  A loopback proxy on port 5173 sent `localhost` to the after build and `127.0.0.1` to the
  baseline. The local web container was stopped for the run and restarted afterwards.
- **Harness:** `scripts/benchmark-fps.mjs`, Chromium 159.0.8154.6, ANGLE on Intel RPL-S
  (Mesa), 1440 × 900, DPR 1, `--idle --no-blur --require-hardware`, the same signed-in test
  account, adaptive quality off, 10 s warmup and 10 s sample.
- **Matrix:** plaza High, plaza Ultra and mall ground floor Ultra, three interleaved rounds, with
  the order reversed in round 2. 18 runs, 18 result files.
- **Checks per run:** exit code 0, hardware renderer, requested tier and map, adaptive quality off,
  blur removed, the online status and needs panel present, and no browser error other than the
  React warning. All 18 runs passed.
- **Limits per matched pair:** at most a 10% average-FPS drop and at most a 15% p95 rise.
- **Machine:** no builds, browsers or other benchmark jobs ran during the matrix. A desktop Steam
  client was open and idle.

| View        | Average FPS |      p50 ms |      p95 ms | Pairs within limits |
| ----------- | ----------: | ----------: | ----------: | ------------------: |
| Plaza High  | 48.6 → 49.3 | 20.6 → 20.4 | 23.8 → 23.5 |              3 of 3 |
| Plaza Ultra | 32.4 → 31.9 | 31.0 → 31.3 | 34.4 → 34.8 |              3 of 3 |
| Mall Ultra  | 30.9 → 30.9 | 32.2 → 32.3 | 37.5 → 36.9 |              3 of 3 |

Values are medians of the three rounds, recomputed from the raw JSON. The largest pair changes
were −1.8% FPS (plaza Ultra, round 1) and +2.9% p95 (plaza Ultra, round 2). Verdict: **pass** on
all three views. These figures come from production preview builds and are not comparable with
the earlier development-server baseline in the engineering notes.

Raw results: [json/](json/), named `bench-<phase>-integrated-<map>-<tier>-r<n>.json`.

## Not measured

- No matched WebGPU FPS comparison. WebGL stays the default renderer.
- The mall upper floor and Low/Medium presets were not part of the WebGL benchmark matrix.
- The NVIDIA GPU was used for WebGPU correctness only, not for the WebGL benchmark.
