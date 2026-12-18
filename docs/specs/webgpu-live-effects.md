# WebGPU live effects: effects, surface looks and the WebGL fallback

## 1. Title and status

- **Title:** Port post-processing, water, planar reflections and the glass, building and hair
  looks to the opt-in WebGPU renderer, and fall back to WebGL when WebGPU fails
- **Spec path:** `docs/specs/webgpu-live-effects.md`
- **Status:** implemented on branch `feature/webgpu-live-effects` (PR #57). PR #57 also contains
  the character pilot from the closed PR #56. Not merged, not deployed.
- **Dependencies:** [WebGPU character pilot](webgpu-follow-up.md), TASK-039 (fountain water),
  TASK-050 (SSAO scale), TASK-058 (planar reflections and mall water).

## 2. Context

The live-map check on PR #56 showed that Three.js's `WebGPURenderer` ignores
`onBeforeCompile` shader patches. The water shader and the planar reflection sample were dropped
without a warning, and the `postprocessing` composer could not initialize. See
[Rendering and performance](../technical/rendering-performance.md#live-map-verification).

## 3. Goal

On an opt-in WebGPU renderer, the plaza and both mall floors render the same post-processing,
water, planar reflections, glass, building and hair looks as WebGL, on every preset. When WebGPU
is missing or its device is lost, the live map switches to WebGL instead of failing. WebGL stays
the default and keeps its current behavior and cost.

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
- **Post-processing:** a `RenderPipeline` with a scene pass, bloom, GTAO ambient occlusion,
  a vignette matching the `postprocessing` formula, and the renderer's ACES output transform.
  It reads the same per-tier and adaptive settings. Low mounts no pipeline.
  - `MipmapBloomNode` ports the `postprocessing` mipmap blur and screen blend. Three.js's own
    bloom spreads light differently and made bright panes lighter.
  - GTAO reads normals from the scene pass. Surfaces that do not write depth (glass) do not write
    normals either (`occluderNormals.ts`), so GTAO never mixes a pane with the depth behind it.
  - GTAO runs at no more than half resolution and 8 samples (`gtaoQuality`). Its contact shadows
    are faintly visible. The WebGL SSAO is not visible at its current settings. This is the one
    intended visual difference.
- **Low output:** without a composer, WebGL tone-maps and encodes each surface before fog and
  blending. `WebGPURenderer` blends linear colours in an extra target first. On Low,
  `displayOutput.ts` draws to the canvas directly with the WebGL order. The mode stays on between
  frames, so the shader warm-up compiles the pipelines that the frame uses.
- **Reflection orientation:** WebGPU render targets start at the top, so the planar sample flips V.
- **WebGL-only calls:** the anisotropy lookup, context-loss guard, renderer label and shader warmup
  targets get back-end-neutral paths.
- **Glass, building and hair:** these GLSL patches also record descriptors and get TSL ports
  (`webgpu/surfaceNodePatches.ts`): the glass body, kept specular and sky tint; the building
  surface's tiled maps, tint, grime and rain streaks by level; and the native hair dye with its
  texture cutout. Fabric and character tint use plain material properties (sheen, colours, map
  removal) that the node conversion already handles, so they need no port.
- **Shared node builds:** three r187 caches a node build by its render-object key. That key
  combines the material's `customProgramCacheKey` with which material properties are set, so
  materials with the same key share one build. The static ports
  therefore read each colour, texture and uniform from the material being drawn
  (`webgpu/drawnMaterial.ts`), never from the material that built first. Water and planar
  reflections hold per-object targets and uniforms, so they build per object.
- **Fallback to WebGL:** `?renderer=webgpu` still ends on a working renderer when WebGPU fails
  (`liveRendererFactory.ts`, `settings/rendererBackend.ts`):
  - Before it touches the canvas, the factory checks `navigator.gpu` and an adapter. When either
    is missing, or the WebGPU chunk fails to load, WebGL starts on the same canvas and the canvas
    is marked `data-renderer="webgl-fallback"`.
  - When the start fails after the canvas holds a WebGPU context, or the device is lost later,
    the failure is recorded with a remount. `GameCanvas` changes the canvas key, and the new
    canvas uses WebGL until the page reloads. A warning names the reason.
  - Before the remount, integer vertex arrays that three's WebGPU back end widened to 32 bits on
    shared models (for example cached character `skinIndex`) get their original type back. WebGL
    would otherwise read them as integer attributes, and every skinned draw would fail.
  - `dispose()` unconfigures the canvas context before three destroys the device. In Firefox,
    destroying a device whose canvas is still configured stops animation frames for the whole
    page, so the replacement canvas never drew.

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
6. Glass, building and hair render with their custom shading on WebGPU, and a pixel comparison
   against WebGL is recorded.
7. With WebGPU unavailable, and after a simulated device loss, the live map keeps rendering on
   WebGL with no failing draws. Unit tests cover the factory paths, the fallback store, the canvas
   release and the vertex-array restore. The same holds in Chromium after a real GPU process crash,
   at desktop size and in phone emulation.
8. A matched benchmark of WebGPU against WebGL on one build (plaza Low, High and Ultra, mall High
   and Ultra) stays within a 10% FPS drop and a 15% p95 rise for every pair.

## 6. Out of scope

A production renderer switch (WebGL stays the default); returning to WebGPU after a fallback
without a page reload; recovery from repeated GPU crashes, which
Chromium answers by blocking 3D for the page on both renderers.

## 14. Documentation impact

Update [Rendering and performance](../technical/rendering-performance.md) with the opt-in flag,
the ports, the WebGL fallback, verified results and remaining gaps, and record the evidence in
`docs/reviews/webgpu-live-effects/evidence.md`. Run `pnpm docs:check` and `pnpm check`.
