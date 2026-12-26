# TASK-083 — Photorealistic rendering enhancement

## 1. Title and task ID

- **Title:** TASK-083 — Photorealistic rendering enhancement
- **Task ID:** TASK-083
- **Spec path:** `docs/specs/TASK-083-photoreal-rendering.md`
- **Status:** implemented on branch `feature/task-083-photoreal-rendering`, not merged, not deployed.
- **Dependencies:** TASK-039 and TASK-058 (water, glass, reflections), TASK-043 and TASK-044 (photographic textures), TASK-050
  (ambient occlusion), TASK-075 (30 FPS cap).
- **Readiness:** no open decisions.

## 2. Context

The owner asked (2026-12-26) for an audit of the Three.js pipeline and for the improvements themselves, not recommendations: ten
techniques to evaluate, implement or improve, inside the existing quality presets, without slowing the game down.

## 3. Goal

Every map looks closer to a photograph on every preset, and no preset draws fewer frames than before.

## 4. Functional requirements

### 4.1 Audit

What was there on `34b101c`, and what this task does with it. Costs are GPU milliseconds per frame, measured with a timer query on the
machine of the [evidence](../reviews/TASK-083/evidence.md).

| Technique                | What existed                                                                                                                                                                                                                                                                           | Decision                                                                                                                                                                                                                                                            |
| ------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Noise and imperfections  | `buildingSurface.ts`: tint noise, grime and rain streaks in metres. Good, but nobody could see it on Medium and above because walls were burnt white. Foliage was smooth balls with a stretched photograph, like cabbages.                                                             | **Keep** the walls. **New** surface for foliage (`foliageSurface/`): hundreds of photographed leaves, each with its own lean, light and age.                                                                                                                        |
| PBR maps                 | Albedo, normal and roughness by tier for ground, walls, wood, roofs, cloth. No baked occlusion maps. The lawns of the garden beds were a drawing with visible pixels. Floors had a very glossy coat.                                                                                   | **Keep.** The lawns take the grass photograph that already ships; coats go from glossy to satin. No occlusion maps: the contact shadows below give that to every object, also the ones without UVs, and three files for each material would not fit the asset caps. |
| HDRI and IBL             | A 1K sky outdoors and a cube of soft boxes indoors. **Defect:** the photograph contains the real sun, 265,000 times brighter than white and 9° high. It was filtered as part of the sky, so walls facing it got five times more light than the ground, on top of the sun of the scene. | **Fix** (`skyLight.ts`): the sun is taken out of the photograph when it is decoded, and the sky is turned so that its glow is where the sun of the scene is.                                                                                                        |
| Directional shadows      | PCF with 5 turned samples: soft already. **Defect:** the sun stood behind the camera, so shadows fell behind the things that cast them and both visible walls of a building had the same light. Dashes along edges on the small maps.                                                  | **Fix** (`sunlight.ts`): the sun stands to the left. Same cost. The bias follows the size of a texel.                                                                                                                                                               |
| Contact shadows          | SSAO from the composer. **Defect:** its default bias ignores anything nearer than half a metre, so it could not be seen, and it needed the whole scene drawn again for the normals.                                                                                                    | **Replace** (`contactOcclusion.ts`): one small pass that works from the depth alone. Visible, without grain, and 2 to 19 ms cheaper. `N8AO`, already installed, looked as good and cost 4.5 ms more than before on Medium: rejected.                                |
| Subsurface scattering    | None.                                                                                                                                                                                                                                                                                  | **New** (`subsurface.ts`): light wraps past the edge of the shade, red in skin and yellow green in leaves. No texture nor pass. Not for cloth: from this camera only the lit side of awnings, parasols and curtains can be seen.                                    |
| Reflections and Fresnel  | One planar reflector for each map on High and Ultra, IBL, Fresnel glass and water (TASK-058).                                                                                                                                                                                          | **Keep.** It is good, and more reflectors would cost another scene render each.                                                                                                                                                                                     |
| Water                    | Waves, ripples, foam and Fresnel over a flat blue. No bottom, refraction nor caustics. **Defect:** the water of the top bowl flickered with the stone under it.                                                                                                                        | **New body** (`waterSurface.ts`) on Medium and above: the line of sight bends and reaches a tiled bottom, light makes a net on it, and depth gives the colour. All in one shader, opaque, without another render.                                                   |
| Volumetric fog and depth | Linear fog that started behind the whole picture, so it did nothing.                                                                                                                                                                                                                   | **Adjust:** a faint haze over the far side, outdoors. Ray-marched fog is **rejected**: the camera looks down at 20 m of a clear afternoon, so there is no depth for it to fill, and it needs a full-screen pass.                                                    |
| Bloom                    | Mipmap bloom. **Defect:** the threshold was under the brightness of a white wall, so walls glowed.                                                                                                                                                                                     | **Fix:** the threshold is over it, so only what shines by itself glows. No second render for a selection. It is worked out at half size, which pays for most of the edge smoothing.                                                                                 |
| ACES and colour          | Correct: linear half-float buffers, ACES once at the end, sRGB on output, data maps without colour space.                                                                                                                                                                              | **Keep.**                                                                                                                                                                                                                                                           |
| Edges (not on the list)  | Jagged on Medium and above: the canvas cannot smooth what the composer draws.                                                                                                                                                                                                          | **New:** SMAA after the effects, 0.8 to 2 ms. MSAA in the composer cost 2 to 7 ms and does not smooth the inside of textures with holes: rejected.                                                                                                                  |

### 4.2 What each preset gets

| Effect                  | Low             | Medium             | High                | Ultra                  |
| ----------------------- | --------------- | ------------------ | ------------------- | ---------------------- |
| Side sun, bias by texel | yes             | yes                | yes                 | yes                    |
| Sky without its sun     | no sky map      | yes                | yes                 | yes                    |
| Contact shadows         | no              | 6 reads, half size | 6 reads, half size  | 10 reads, half size    |
| Leaves on foliage, SSS  | flat colour, no | yes                | yes                 | yes                    |
| Photographic lawns      | flat colour     | yes                | yes                 | yes                    |
| Water with a bottom     | blue, as before | one net of light   | two nets that drift | + third layer of waves |
| Glow of what shines     | no              | 0.2                | 0.28                | 0.35                   |
| Smooth edges            | canvas          | SMAA               | SMAA                | SMAA                   |
| Haze outdoors           | no              | yes                | yes                 | yes                    |

## 5. Non-functional requirements

- **Zero cost.** No new dependency, service or asset file.
- **Performance.** On plaza, mall and house, for every preset, against the baseline of the same repeat: at most 5 % fewer FPS and 10 %
  more p95. Written before measuring.
- **Low** does the same work per frame as before.
- **Characters** stay stylized; the scattering in their skin is subtle.
- **WebGPU** (opt-in) has the same water and foliage as nodes, and keeps its own ambient occlusion.

## 6. Out of scope

Photoreal people, time of day and weather, new models, 4K textures, screen-space reflections, and the furniture of TASK-082.

## 7. Affected modules and files

| Path                                                                               | Change                                                       |
| ---------------------------------------------------------------------------------- | ------------------------------------------------------------ |
| `apps/web/src/game/scene/sunlight.ts`, `skyLight.ts`, `Lighting.tsx`               | One sun, a sky without it, haze, shadow bias                 |
| `apps/web/src/game/settings/contactOcclusion.ts`, `glow.ts`, `GraphicsEffects.tsx` | Contact shadows, SMAA, selective glow                        |
| `apps/web/src/game/settings/GraphicsConfig.ts`, `effectPresets.ts`                 | `smaa`; occlusion at half size on Ultra too; glow threshold  |
| `apps/web/src/game/scene/foliageSurface/`, `subsurface.ts`                         | Leaves and scattered light                                   |
| `apps/web/src/game/scene/waterSurface.ts`, `fountainSpray.ts`, `game/textures.ts`  | Clear water, caustics made from the waves, broken streams    |
| `apps/web/src/game/scene/mall/`                                                    | Lumpy crowns, lit leaf cards, lawns, satin floors            |
| `apps/web/src/game/webgpu/`                                                        | Water body and leaves as nodes                               |
| `apps/web/src/game/scene/glassSurface.ts`, `propMaterials.ts`                      | Windows that reflect the sky by day                          |
| `scripts/benchmark-fps.mjs`, `scripts/perf/gl-cost.js`                             | `--gpu-cost`: GPU and CPU time, draws, programs and textures |

## 8. Data and API contracts

None. The saved preference (`graphics`) and the adaptive ladder are the same.

## 9. Security considerations

None. Nothing new is received, sent or stored.

## 10. Free-tier and deployment impact

The web bundle grows by about 60 KB compressed, the tables of SMAA. The shopping centre and the street download 200 KB more, a small
set of the grass photograph that already ships.

## 11. Acceptance criteria (testable)

- [x] **AC-01 — One sun.** The sky keeps no radiance over 6, its glow and the sun agree, and only one visible side of a building is lit
      (`skyLight.test.ts`, `sunlight.test.ts`).
- [x] **AC-02 — Contact shadows.** One pass a frame at half size, no second render of the scene, and they follow the zoom
      (`contactOcclusion.test.ts`, and seen). Only what is over a white wall glows (`glow.test.ts`).
- [x] **AC-03 — Foliage.** One texture instead of three, one program for every size of leaf, and the maps of three.js are found
      (`leafSurface.test.ts`, `leafMat.test.ts`, and seen).
- [x] **AC-04 — Water.** Medium and above have a bottom and caustics, which add no light (`waterSurface.test.ts`, `textures.test.ts`).
- [x] **AC-05 — Low.** No post-processing, no environment map and none of the new shaders (`GraphicsConfig.test.ts`,
      `waterSurface.test.ts`, `fountainSpray.test.ts`; skin is identical to the pixel).
- [ ] **AC-06 — Speed.** The limits of section 5, on the four presets and three maps. Ten of twelve cells pass in every repeat; plaza Low
      and Medium have one repeat of eight outside ([evidence](../reviews/TASK-083/evidence.md#frame-rate)).

## 12. Test scenarios

### TS-01 — Without an account

1. Run the web in development and open `/?plazaProbe=1&zoom=110`. Expected: tiles and moving light under the water of the fountain.
2. Open `/?mallProbe=1&map=street`. Expected: shadows to the right, leaves on trees and hedges, one lit and one shaded side.
3. Set `state.graphics` to `low` in `the-simsis-preferences` and reload. Expected: flat foliage, blue water, hard shadows.

## 13. Open questions and assumptions

### Assumptions

- The art direction asks for a warm late afternoon with long shadows. The sun changes its side, not its hour.
- The brightness of the skin was darkened in TASK-062 to stand the double sun. It is warmer again, on every preset.
  The two darkest tones are also lifted, because with one sun the film curve hid their features.

### Risks and mitigations

| Risk                                             | Mitigation                                                                            |
| ------------------------------------------------ | ------------------------------------------------------------------------------------- |
| three.js changes the chunks that the patches use | The tests of the patches run on the shaders of the installed version                  |
| The leaf mat is drawn when the page starts       | Once for each visit, after the photograph has loaded; until then, flat colour         |
| WebGPU (opt-in) drifts from WebGL                | Water and leaves have nodes with tests, and were seen next to WebGL on plaza and mall |

## 14. Documentation impact

- **Documentation required:** yes
- **Game Codex:** `docs/game/art-bible.md`, `docs/game/world.md` — updated.
- **Engineering Manual:** `docs/technical/rendering-performance.md`, `docs/technical/assets-licensing.md`, `scripts/perf/README.md` —
  updated.
- **ADRs:** none — no stack, cost or security change.
- **Templates/governance:** none.
- **Root/project docs:** none — no new asset file; `THIRD_PARTY_NOTICES.md` already covers the photographs.
- **Historical records:** `docs/tasks/TASK-083.md`, `docs/reviews/TASK-083/evidence.md` — created.
- **Validation:** `npx pnpm docs:check`.
