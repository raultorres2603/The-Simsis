# TASK-058 — Realistic Reflections and Advanced Water Materials

## 1. Title and task ID

- **Title:** TASK-058 — Realistic Reflections and Advanced Water Materials
- **Task ID:** TASK-058
- **Spec path:** `docs/specs/TASK-058-reflections-water-materials.md`
- **Status:** implemented on branch `feature/reflections-water-materials`, not merged, not deployed.
- **Dependencies:** TASK-039 (fountain water shader), TASK-044 (photographic mall floors), TASK-046
  (adaptive quality), TASK-048 (shared mall environment target).

## 2. Context

What existed before this task:

| Surface                   | Before                                                                                                                                                                                    |
| ------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Environment               | Plaza: 1K HDRI on Medium and up. Mall: one 256 px procedural soft-box cube on Medium and up. Low: none.                                                                                   |
| Mall glass (`glass` slot) | Transparent, opacity 0.12. three.js multiplies the whole colour, reflection included, by the opacity, so the environment reflection was cut to about 12 % and glass read as a faint tint. |
| Plaza windows             | Opaque `building.glass` preset with metalness 0.55: a grey half-mirror, not glass. Low had no reflection term at all.                                                                     |
| Mall floors               | Marble concourse and oak parquet with clearcoat on High and Ultra, reflecting only the soft-box cube.                                                                                     |
| Fountain water            | TASK-039 shader: scrolling normals, ripples, depth tint, sparkle, foam, HDRI reflection. No scene reflection.                                                                             |
| Mall water (`water` slot) | A flat transparent physical material without animation.                                                                                                                                   |

## 3. Goal

Glass that reads as glass, subtle believable reflections on polished floors, and fountain water that
reflects the scene around it, each scaled by the existing graphics presets and adaptive quality,
within the existing per-tier frame-time limits.

## 4. Reflection architecture (decision)

| Technique                      | Cost                                           | Verdict                                                                                                                                                                                |
| ------------------------------ | ---------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Environment map (IBL)          | Free per pixel; already loaded                 | **Base for every reflective surface** on Medium and up.                                                                                                                                |
| Fresnel approximation          | A few ALU ops                                  | **Low tier** for glass and water (no environment map there), and the Fresnel-weighted alpha of transparent glass on every tier.                                                        |
| Planar reflection              | One extra scene render into a small target     | **Selective**: one reflector per map at most, on horizontal surfaces only. Its camera frustum is fitted to the reflecting surface, so a small pool renders only the objects around it. |
| Screen-space reflections (SSR) | Full-screen ray march; needs a new dependency  | **Rejected**: not in `postprocessing` 6 or drei; a new package needs approval; it also misses everything off screen, which an isometric view mostly is.                                |
| Refraction (scene colour copy) | A second full scene render (transmission pass) | **Rejected**: the isometric camera looks down at the pools, so depth tint already carries the "seeing into water" cue at a fraction of the cost.                                       |

Planar reflection details (`scene/reflections/planarReflection.ts`):

- The game camera is orthographic. The reflection camera is the main camera mirrored across the
  plane (a proper rotation, so face winding is unchanged), with a general oblique near plane
  (Lengyel) so nothing below the plane leaks into the reflection, for orthographic and perspective
  cameras alike. No global clipping planes, so no second shader variant per material.
- The reflection frustum is the intersection of the reflecting surface's bounds and the visible
  region. A surface that is off screen renders nothing.
- The target is linear half-float with mipmaps; the shader samples a mip level chosen by roughness,
  so rough marble gets a blurred reflection and still water a sharp one.
- The target is cleared to alpha 0: where the reflection shows no geometry (open sky) the shader
  keeps the environment-map radiance.
- The shader injection mixes the planar sample into three.js's indirect specular `radiance` (and
  clearcoat radiance) before `lights_fragment_end`, so three's own Fresnel and roughness response
  apply. The program is compiled with the planar path whenever the preset supports it; adaptive
  quality only flips a uniform, so it never recompiles a shader.
- A per-material **mirror share** (`mirror`, default 0) then blends a fraction of the reflection
  into the final lit colour. The game camera looks down at about 40°, where water and floor Fresnel
  is only about 4 %, so the physical term alone was not visible in the screenshots over the bright
  water body. Values: lower fountain pool 0.35, mall tile 0.12, mall parquet 0.06. It is a uniform,
  so tuning never recompiles.
- The pass runs in the existing R3F loop at `useFrame` priority −1 (before the base render and the
  composer), never owns the frame, skips the shadow-map update (it reuses this frame's), and hides
  the reflecting materials while it renders.

## 5. Tier table

| Effect       | Low                          | Medium                               | High                                                                    | Ultra                                  |
| ------------ | ---------------------------- | ------------------------------------ | ----------------------------------------------------------------------- | -------------------------------------- |
| Glass        | Fresnel sky tint             | Environment + Fresnel-weighted alpha | Physical material, same technique                                       | Same as High (highest supported)       |
| Flooring     | Flat Lambert (unchanged)     | Environment, tuned roughness         | Environment + clearcoat                                                 | + planar reflection, roughness blurred |
| Water        | Fresnel sky tint (unchanged) | Environment reflections              | + planar reflection on the lower fountain pool, 256 px, every 2nd frame | 512 px, every frame                    |
| Water detail | 1 normal layer               | 2 layers + ripples                   | + sun sparkle, rim foam                                                 | + 3rd fine layer, sharper sparkle      |

`GraphicsConfig` gains `planarReflectionSize` (0 = off), `planarReflectionInterval` (frames) and
`planarFloors`. Adaptive quality gains the `reflection-off` op as the second ladder rung (after
`dpr-step`): it sets the size to 0, which stops the pass and zeroes the planar uniform. It only lowers
values, so it never exceeds the preset.

Glass details (`scene/glassSurface.ts`):

- Transparent glass (mall shop fronts and rails) outputs premultiplied colour with
  `alpha = a + F × (1 − a)`, where `F` is Schlick Fresnel with F0 0.04. The body colour is weighted
  by the opacity, the specular term is not, so the reflection survives the low opacity and glass
  stays clear when seen straight on.
- Opaque window panes (plaza café, residence, house, bus shelter) keep their tint and gain a dielectric
  setup (metalness 0, low roughness). Without an environment map (Low), a Fresnel-weighted sky tint
  stands in for the reflection, so Low windows are not flat.
- The program key is `glass:<t|o>:<env|sky>`; one program per combination.

## 6. Requirements

1. Glass: dielectric (metalness 0), Fresnel-weighted alpha so the reflection is not cut by opacity,
   still transparent at normal incidence; plaza windows lose the half-mirror metalness.
2. Floors: only the mall marble and oak parquet are reflective; textures, grain and tint unchanged.
3. Water: the TASK-039 shader is extended, not replaced; the mall water reuses it.
4. Every effect reads the preset or the effective config; preset changes rebuild the affected
   materials; adaptive changes never recompile.
5. Resources: one render target per active reflector, disposed on unmount, preset change or
   `reflection-off`; no per-frame allocation; nothing renders for an unmounted map.
6. No new dependency, no Canvas or composer change, no backend change.

## 7. Verification

- Unit tests: tier fields for all four presets, the adaptive ladder per preset with the new rung,
  reflection-off at every level, mirror camera and oblique clip maths for orthographic cameras,
  surface-fitted frustum (including off screen), shader patch strings, water configuration per level,
  glass patch per level, reflector disposal.
- `npx pnpm check`.
- Screenshots of the plaza, mall ground floor and mall upper floor on all four presets, same camera.
- Interleaved baseline versus after benchmark (`browser-fps-benchmarks`), limits: average FPS drop
  ≤ 10 %, p95 frame-time increase ≤ 15 % per tier.

## 8. Limits

- Vertical glass uses the environment map only: a planar target per window would break the
  one-reflector-per-map budget.
- The mall water sits above the floor plane, so it does not sample the floor reflector.
- Held drinks are a few pixels on screen; their materials are unchanged.

## 14. Documentation impact

- **Documentation required:** yes
- **Reason:** new rendering technique, new graphics config fields and a new adaptive rung.
- **Game Codex:** none — gameplay unchanged
- **Engineering Manual:** `docs/technical/rendering-performance.md` (TASK-058 section, tier table,
  adaptive ladder), `docs/technical/testing.md` — update
- **ADRs:** none — no stack, cost or security-model change
- **Templates/governance:** none
