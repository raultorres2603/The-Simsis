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

After the glass, building and hair ports and the WebGL fallback, the same matrix ran again on
both GPUs: 18 of 18 runs reached the room on the native backend with zero uncaptured GPU errors.
The only browser error was the same React warning. Raw results:
[Intel](json/webgpu-ports-firefox-intel.json), [NVIDIA](json/webgpu-ports-firefox-nvidia.json).

## Visual comparison

Intel WebGPU captures were compared with WebGL captures of the same views, with the glass,
building and hair ports in place.

| View                    | RMSE (0–1) |    PSNR | Before the surface ports |
| ----------------------- | ---------: | ------: | -----------------------: |
| Plaza High              |      0.044 | 27.2 dB |                    0.050 |
| Plaza Ultra             |      0.050 | 26.1 dB |                    0.055 |
| Mall ground floor High  |      0.029 | 30.6 dB |                    0.031 |
| Mall ground floor Ultra |      0.041 | 27.8 dB |                    0.041 |
| Mall upper floor Ultra  |      0.042 | 27.5 dB |                    0.041 |

The plaza building shows the clearest change: the roof tiles match WebGL again, and the window
frames match closely. The WebGPU window panes are still clearly lighter than on WebGL. The mall
upper floor changed within capture noise (other players and animation timing differ between
captures).

- [Plaza building: WebGL, WebGPU before and after the ports](screenshots/plaza-building-ports.jpg)
- [Mall glass storefront: WebGL, WebGPU before and after](screenshots/mall-glass-ports.jpg)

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

## WebGL fallback

Headless Firefox Nightly ran `?renderer=webgpu` in three failure cases, with the same signed-in
checks as above. After each switch, a probe counted the draws per render target over six
animation frames (`diag` in the raw JSON).

| Case                                        | GPU    | Views                  | Result after the switch                                                  |
| ------------------------------------------- | ------ | ---------------------- | ------------------------------------------------------------------------ |
| WebGPU turned off (`dom.webgpu.enabled`)    | Intel  | Plaza High, mall Ultra | WebGL on the same canvas, `data-renderer="webgl-fallback"`, room and HUD |
| Simulated device loss after the start       | Intel  | Plaza High, mall Ultra | New canvas on WebGL 2, room and HUD kept, 0 failing draws, 34 and 20 fps |
| Simulated device loss after the start       | NVIDIA | Plaza High, mall Ultra | New canvas on WebGL 2, room and HUD kept, 0 failing draws, 29 and 17 fps |
| GPU adapter change, then device loss 8 s on | Intel  | Plaza High             | New canvas on WebGL 2, room and HUD kept, 0 failing draws, 31 fps        |

- The fps values are the animation frames the page ran per second during the probe.
- The adapter-change case checks that a second WebGPU renderer, made after the first one was
  disposed, still gives the models their original vertex arrays back on a loss.
- In the raw JSON, `after.draw` is the last report of the WebGPU renderer, not a WebGL value.
  The `diag` block holds the WebGL draw counts.
- With WebGPU off, the plaza High capture measured RMSE 0.015 against a plain WebGL capture.
  After a device loss, it measured RMSE 0.035. The differences are other players' positions and
  a label. These RMSE values come from local captures that are not in this folder.
- Errors besides the React warning: three's `WebGPU Device Lost` report for the simulated loss
  and the warning that names the switch. In the adapter-change case, the second renderer was
  still compiling, so three also logged 43 failed pipeline compiles and two validation errors
  for that lost device. The WebGL map after it drew without errors.
- Before the two fixes in this change, a device loss left only the sky visible: Firefox stopped
  animation frames after the still-configured WebGPU device was destroyed, and skinned meshes
  failed every WebGL draw on their widened `skinIndex` arrays.

Raw results: [no WebGPU](json/fallback-no-webgpu-intel.json),
[device loss on Intel](json/fallback-device-loss-intel.json),
[device loss on NVIDIA](json/fallback-device-loss-nvidia.json),
[adapter change, then device loss](json/fallback-adapter-change-then-loss-intel.json).
[Plaza High, plain WebGL left, WebGL after a device loss right](screenshots/plaza-high-after-device-loss.jpg).

Unit tests cover the factory paths (`liveRendererFactory.test.ts`), the fallback store
(`rendererBackend.test.ts`), the canvas release and the vertex-array restore
(`createLiveRenderer.test.ts`).

## Matched WebGL benchmark

The default WebGL path was measured against the committed base of this branch.

- **Baseline:** `b7dad46` (`feature/webgpu-live-effects` before the surface ports and the
  fallback), built in a detached worktree and served by `vite preview` on port 5197 with
  `--strictPort`. Both builds used the local container's public `VITE_*` settings.
- **After:** the working tree with the ports and the fallback, served on port 5196.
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
| Plaza High  | 48.3 → 48.9 | 20.7 → 20.4 | 23.8 → 23.9 |              3 of 3 |
| Plaza Ultra | 31.8 → 31.7 | 31.5 → 31.6 | 35.5 → 35.6 |              3 of 3 |
| Mall Ultra  | 30.8 → 30.8 | 32.5 → 32.7 | 37.0 → 37.1 |              3 of 3 |

Values are medians of the three rounds, recomputed from the raw JSON. The largest pair changes
were −0.6% FPS and +2.1% p95 (both plaza High, round 3). Verdict: **pass** on all three views.

A first attempt at this matrix was discarded: its builds lacked the public sign-in settings, so
every run measured the login backdrop instead of the room. The online-status probe caught it.

The earlier benchmark of the live effects port (baseline `7ced2c6`, worst pair −1.8% FPS and
+2.9% p95) also passed; its raw files are in the git history of this folder. These figures come
from production preview builds and are not comparable with the earlier development-server
baseline in the engineering notes.

Raw results: [json/](json/), named `bench-<phase>-integrated-<map>-<tier>-r<n>.json`.

## Container smoke and assets

- `podman compose --profile test run --rm smoke`: passed (room join, movement, emotes, sit and
  stand, seat occupancy, rate limits).
- `node scripts/verify-assets.mjs`: all checks passed.

## Not measured

- No matched WebGPU FPS comparison. WebGL stays the default renderer.
- The fallback was not checked in Chromium, on a phone, or with a real (not simulated) device loss.
- The mall upper floor and Low/Medium presets were not part of the WebGL benchmark matrix.
- The Low-preset glass, the first building level and hair were not compared pixel by pixel.
- The NVIDIA GPU was used for WebGPU correctness only, not for the WebGL benchmark.
