# TASK-047 — Runtime KTX2 and Meshopt Pilot: Evidence

Self-review by the Principal Engineer. **Not independent.**

## Setup

- Build: production `vite build` of branch `feature/task-047-runtime-loaders` (based on `dfa8e1d`,
  the TASK-047 pipeline branch) with the runtime wiring, served by `vite preview` on one port. Both
  phases use the same build; `?ktx2=0` loads the source files and `?ktx2=1` the optimized ones.
  When this was measured the pilot was opt-in; it is now on by default and `?ktx2=0` turns it off.
- GPU: Intel integrated, `ANGLE (Intel, Mesa Intel(R) Graphics (RPL-S), OpenGL ES 3.2)`, headless
  Chromium, adapter `integrated`, DPR 2, `--no-blur`, adaptive quality off, 20 s samples.
- Matrix: plaza, tiers Low/Medium/High/Ultra, 3 repeats, phases interleaved in one session (odd
  rounds off first, even rounds on first). 24 of 24 runs exited 0.
- Limits declared before the run, per repeat versus the paired off run: FPS no worse than −5%, p95
  frame time no worse than +10%.

## FPS and frame time

| Tier   | Off FPS (r1/r2/r3) | On FPS (r1/r2/r3)  | Median off → on    | p95 ms median off → on | Verdict |
| ------ | ------------------ | ------------------ | ------------------ | ---------------------- | ------- |
| Low    | 57.7 / 60.0 / 60.0 | 58.9 / 60.0 / 60.0 | 60.0 → 60.0 (0%)   | 18.8 → 18.9            | pass    |
| Medium | 22.6 / 24.7 / 25.2 | 27.6 / 27.0 / 27.4 | 24.7 → 27.4 (+11%) | 45.4 → 40.7            | pass    |
| High   | 14.7 / 14.6 / 14.6 | 16.8 / 16.9 / 16.7 | 14.6 → 16.8 (+15%) | 69.2 → 63.3            | pass    |
| Ultra  | 12.1 / 12.4 / 12.0 | 14.5 / 13.8 / 13.8 | 12.1 → 13.8 (+14%) | 82.5 → 74.5            | pass    |

Every repeat is within the limits; on Medium to Ultra every repeat is faster with the pilot. Low is
capped at 60 FPS by vsync. Raw files: `json/bench-<off|on>-integrated-plaza-<tier>-r<n>.json`.
The absolute FPS is lower than in TASK-050 because this branch does not include TASK-049 or
TASK-050; only the off/on difference on the same build is evidence here.

## GPU texture formats (measured with a WebGL upload probe)

The iGPU exposes BPTC, S3TC (+sRGB), ASTC, ETC and ETC1. With the pilot, the KTX2 grass is
transcoded to `SRGB_ALPHA_BPTC` (albedo) and `RGBA_BPTC` (normal, roughness), 1 byte per pixel.
The source files upload as `SRGB8_ALPHA8` and `RGBA8`, 4 bytes per pixel. For the High grass set
(albedo 2048, normal and roughness 1024, with mipmaps) that is about 33.5 MB before and 8.4 MB after
(computed from the measured formats and sizes, about −75%). Both modes hold the same procedural
canvas textures; the pilot adds none.

## Download size (plaza, High grass set and the five pilot props)

| Item                | Off            | On                                   |
| ------------------- | -------------- | ------------------------------------ |
| Grass textures      | 4,202,666 B    | 3,455,059 B                          |
| Basis transcoder    | —              | 262,621 B (JS 15,169 + WASM 247,452) |
| Pilot props (5 GLB) | about 109.7 KB | about 43 KB                          |
| Total               | —              | about −12%                           |

UASTC normal maps are larger than their WebP sources (for example `normal_1024` 594,202 →
1,274,449 B); ETC1S albedo and roughness are smaller. The meshopt decoder is inline in
three-stdlib and needs no download; Draco stays off.

## Visual check

`grass-zoom.png`: left off, right on, same camera. Orientation, tiling and props match. The KTX2
grass is slightly smoother (ETC1S loses some fine detail). The whole right frame, including the
paving outside the pilot, is slightly darker, so the brightness difference comes from the scene
state at capture time, not from the textures.

## Not verified

- Discrete GPUs, mobile GPUs, and browsers without BPTC/S3TC/ASTC/ETC (they fall back to an
  uncompressed transcode).
- The mall floors and other assets: the runtime pilot covers only plaza grass and five props.
- A WebP fallback if a KTX2 file fails to load is not implemented; a failed load fails like any
  other missing texture.
