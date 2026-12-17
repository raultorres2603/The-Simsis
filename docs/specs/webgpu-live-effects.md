# WebGPU live effects: post-processing, water and planar reflections

## 1. Title and status

- **Title:** Port post-processing, water and planar reflections to the opt-in WebGPU renderer
- **Spec path:** `docs/specs/webgpu-live-effects.md`
- **Status:** implemented on branch `feature/webgpu-live-effects`, stacked on
  `feature/webgpu-follow-up` (draft PR #56). Not merged, not deployed.
- **Dependencies:** [WebGPU character pilot](webgpu-follow-up.md), TASK-039 (fountain water),
  TASK-050 (SSAO scale), TASK-058 (planar reflections and mall water).

## 2. Context

The live-map check on PR #56 showed that Three.js's `WebGPURenderer` ignores
`onBeforeCompile` shader patches. The water shader and the planar reflection sample were dropped
without a warning, and the `postprocessing` composer could not initialize. See
[Rendering and performance](../technical/rendering-performance.md#live-map-verification).

## 3. Goal

On an opt-in WebGPU renderer, the plaza and both mall floors render the same post-processing,
water and planar reflections as WebGL, on every preset. WebGL stays the default and keeps its
current behavior and cost.

## 4. Design

- **Opt-in:** `?renderer=webgpu` creates a `WebGPURenderer` for the live game. The default and
  every other value keep `WebGLRenderer`. The WebGPU modules are loaded only on that path.
- **Materials:** water and planar-reflection materials keep their GLSL patches. They also record
  plain descriptors (level, pool and uniform holders). The WebGPU renderer wraps its classic-to-node
  material conversion and builds equivalent TSL nodes from those descriptors. The uniforms are
  read by reference, so one per-frame write still drives both back ends.
- **Planar reflection:** the same `PlanarReflector` renders on both back ends. Its oblique clip
  uses the renderer's depth range (`[-1, 1]` on WebGL, `[0, 1]` on WebGPU). On WebGPU, the sample is
  mixed into the indirect specular radiance before the lighting model's `indirectSpecular` step,
  and the mirror share is mixed into the outgoing light, as in the GLSL patch.
- **Water normals:** the ripple normal is bent in the surface's UV-derived tangent frame, as the
  GLSL `tbn` does. The fountain discs lie in their local XY plane, but the mall pool is a box top
  facing local +Y, so the local axes are not a valid frame there.
- **Node-driven marker:** Three.js re-uploads per-object uniforms and re-checks texture bindings
  on every render only for materials it treats as node-driven, judged on the scene's material.
  Each patched material therefore carries its water or reflection node as a property. Without it,
  static water kept its first time value, and a resized reflection target (which destroys its GPU
  texture) left draws bound to the destroyed texture. The reflection node also reads the current
  target on every access.
- **Post-processing:** a `RenderPipeline` with a scene pass, `bloom`, GTAO ambient occlusion,
  a vignette matching the `postprocessing` formula, and the renderer's ACES output transform.
  It reads the same per-tier and adaptive settings. Low mounts no pipeline.
- **WebGL-only calls:** the anisotropy lookup, context-loss guard, renderer label and shader warmup
  targets get back-end-neutral paths.

## 5. Acceptance

1. With no parameter, the WebGL path produces the same program variants and passes the existing
   unit tests, `pnpm check` and a matched WebGL FPS benchmark (plaza High, mall Ultra) within the
   repository's limits.
2. With `?renderer=webgpu` on native WebGPU, the plaza and both mall floors show their geometry on
   Low, High and Ultra with zero uncaptured GPU errors.
3. On High and Ultra, captures show animated fountain and mall water with ripples, sparkle and
   foam, and the fountain's lower pool and the mall floors show the planar reflection.
4. On Medium and above, bloom, vignette, ambient occlusion and ACES tone mapping are active. A
   pixel comparison against the WebGL capture of the same view is recorded.
5. Unit tests cover the descriptor wiring, the depth-range-aware oblique clip and the effect
   settings.

## 6. Out of scope

Glass, building, fabric, hair and character tint shader patches; context-loss recovery on WebGPU
beyond a device-lost notice; a production renderer switch.

## 14. Documentation impact

Update [Rendering and performance](../technical/rendering-performance.md) with the opt-in flag,
the port, verified results and remaining gaps. Run `pnpm docs:check` and `pnpm check`.
