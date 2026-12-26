# 07 — Art Bible

> **Status:** living
> **Owner:** art
> **Last reviewed:** 2026-12-14
> **Source of truth:** `docs/art-direction.md`
> **Related spec:** `docs/specs/TASK-003-visual-upgrade.md`, `docs/specs/TASK-003-character-selection.md`, `docs/specs/TASK-004-documentation-system.md`, `docs/specs/TASK-005-performance-optimization.md`, `docs/specs/TASK-016-visual-fidelity.md`, `docs/specs/TASK-017-prop-fidelity.md`, `docs/specs/TASK-019-glb-foliage-props.md`, `docs/specs/TASK-041-life-sim-realism.md`
> **Related code:** `apps/web/src/game/scene/Lighting.tsx`, `apps/web/src/game/scene/Ground.tsx`, `apps/web/src/game/scene/CharacterModel.tsx`, `apps/web/src/game/scene/TrafficCars.tsx`, `apps/web/src/game/scene/Foliage.tsx`, `apps/web/src/game/scene/glbModels.ts`, `apps/web/src/game/scene/GLBFoliage.tsx`, `apps/web/src/game/scene/GLBProps.tsx`, `apps/web/src/game/scene/InstancedGLB.tsx`, `apps/web/src/game/loaders/StagedGLB.tsx`, `apps/web/src/game/scene/Cafe.tsx`, `apps/web/src/game/scene/Residence.tsx`, `apps/web/src/game/scene/House.tsx`, `apps/web/src/game/scene/Fountain.tsx`, `apps/web/src/game/scene/Playground.tsx`, `apps/web/src/game/scene/StreetFurniture.tsx`, `apps/web/src/game/scene/propMaterials.ts`, `apps/web/src/game/scene/NeighborhoodDecor.tsx`, `apps/web/src/game/scene/plazaDetailGeometry.ts`, `apps/web/src/game/scene/mall/MallAtmosphere.tsx`

> **Player question:** What does the game look and feel like, and what must not be copied?

> **In this build:** A hybrid isometric plaza: PBR grass and pavement detail, a 1K late-afternoon
> HDRI, warm directional sun with tiered shadows, photographic buildings and props, realistic
> near-LOD GLB trees/bushes and selected park furniture, an instanced flower/grass pass, and rigged
> Remy/Kate characters with palette tinting. TASK-016 adds procedural hatchbacks with shaped
> bodywork and rimmed wheels, instanced leaf-card foliage over palette cores, and prepared CC0
> photographic maps for the road, plaza pavement, character-building walls, bark, and car paint.
> TASK-017 adds photographic roof, wood, mineral masonry, brushed metal, fabric, soil, sand, and
> opaque leaf surfaces across every remaining visible non-character prop, with materials-only distant
> houses and UV-correct benches. TASK-019 adds seven validated CC0 GLBs from 3DAssets.dev: two hero
> trees (blossoming cherry and broadleaf), a shrub clump, and four City Park props, used at
> Medium/High/Ultra near with staged procedural fallbacks and a Low procedural-only contract. Low
> through Ultra change DPR, shadows, fog, effects, character detail, and foliage density. TASK-003
> Phases 3.2–3.5, TASK-005 performance optimization, TASK-016 visual fidelity, TASK-017 prop
> fidelity, and TASK-019 GLB foliage/props are implemented; TASK-003, TASK-005, TASK-016, and
> TASK-017 are approved by independent review (2026-12-05 and 2026-12-08), while TASK-019 awaits
> review.

## The visual pillars

| Pillar                  | What it means here                                                                                              |
| ----------------------- | --------------------------------------------------------------------------------------------------------------- |
| Isometric neighborhood  | A high three-quarter orthographic view of a compact plaza, not a roaming third-person camera.                   |
| Photoreal environments  | Photographic materials, light and reflections, stylized readable characters, warm light, controlled saturation. |
| Dense but tidy          | A fountain, café terrace, homes, cherry trees, flower beds, benches, lamps, and playground in a small space.    |
| Characters you can read | Characters are roughly 1.75 units tall against 4–10 unit buildings, so faces and silhouettes survive the zoom.  |
| A quiet interface       | The 3D world carries the detail; the HUD is modern, dark, legible, and out of the way.                          |
| Warmth without clutter  | Late-afternoon sun, soft long shadows, cool sky bounce, and a limited accent palette.                           |

## Photoreal environments by tier (TASK-043)

The project owner asked for a photorealistic game, so environments now target photographic
materials and the texture size follows the quality preset. Characters stay stylized rigged models.

| Tier   | Texture set                                | Procedural canvases | Anisotropy |
| ------ | ------------------------------------------ | ------------------- | ---------- |
| Low    | 512 albedo and data maps                   | no maps (flat-lit)  | 1x         |
| Medium | 1024 albedo with 512 data maps             | base size (512 px)  | 2x         |
| High   | 2048 albedo with 1024 normal and roughness | twice the size      | 4x         |
| Ultra  | 2048 albedo with 1024 normal and roughness | twice the size      | 16x        |

The 2K pack covers the six Poly Haven materials that are visible everywhere: asphalt, plaza
pavement, facade, building stucco, bark and grass. The ShareTextures-sourced materials (roof, wood,
masonry, metal, fabric, soil) are manual-intake only, so they stay at their shipped size and fall
back automatically. Sources, recipe and hashes are in
[`THIRD_PARTY_NOTICES.md`](../../THIRD_PARTY_NOTICES.md) and
`docs/reviews/TASK-043/asset-provenance.json`.

## Applying TASK-016 inside the existing direction

TASK-016 raises surface and silhouette fidelity without changing the approved aesthetic. The
canonical [`docs/art-direction.md`](../art-direction.md) remains the visual authority and is not
edited; photoreal characters remain explicitly out of scope.

| Element               | How it applies the direction                                                                                                                                                                                                                                                                                                                                                        |
| --------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Procedural cars       | A generic compact hatchback built from an extruded side profile: readable hood, cabin, roof, bumpers, grille slats, mirrors, lights, and rimmed wheels. No manufacturer logo, plate, or replica design; the four palette cars (blue, coral, gold, sage) stay decorative at street distance.                                                                                         |
| Leaf-card foliage     | The existing canopy volumes are preserved with a two-quad vertical cross per cluster sampling a six-leaf CC0 atlas, rotated deterministically per cluster. The alpha cut keeps leaf edges crisp at the isometric distance instead of replacing the trees with a flat billboard or a denser glTF.                                                                                    |
| Opaque cores          | Palette-colored icosahedron cores sit inside the cards so the canopy never reads as a see-through shell and the far LOD stays a cheap, readable mass. Core scales step 0.70 / 0.85 / 1.0 with the near/mid/far bands.                                                                                                                                                               |
| Tier shadow treatment | Low keeps the cheap opaque canopy shadow. Medium casts it from a 20-face shadow proxy, keeping the same simplified read with one quarter of the shadow triangles. High/Ultra swap to alpha-matched leaf-card shadows so leaf gaps transmit light without double-darkening the canopy.                                                                                               |
| Photographic surfaces | Road, plaza pavement, café/residence/house walls, bark, and car paint use prepared CC0 maps. Albedo is normalized to a stated grayscale range and multiplied by the existing palette tint, so the surfaces gain photographic structure while the warm, controlled-saturation palette stays in charge. Normal and roughness maps stay linear; normal scales stay modest (0.18–0.90). |
| Texture resolution    | Low uses the 512 set, Medium the 1024 albedo with 512 data maps, and (TASK-043) High and Ultra the 2K set. No 4K asset, KTX2 transcoder, environment map, or post-processing effect is added by TASK-016.                                                                                                                                                                           |

The leaf, bark, pavement, and car-paint palettes are the existing arrays and tints; the CC0
photographic maps supply structure, not a new color story. Characters and HUD remain excluded and
unchanged.

## Applying TASK-017 inside the existing direction

TASK-017 extends the same photographic logic to every remaining visible non-character surface. It
keeps the approved stylized realism: authored geometry, warm light, readable proportions, and the
existing palette tints stay authoritative. It does not add models, silhouettes, subdivision, or a
photoreal character/city pivot.

| Element                 | How it applies the direction                                                                                                                                                                                                                                                                                                                                                |
| ----------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Roofs                   | The café, house/porch, and distant roofs keep their authored cones and flat-shaded silhouette and gain clay roof courses with modest normal scale. The palette browns (`#57443d`, `#6d4c45`, `#745650`) stay in charge.                                                                                                                                                     |
| Wood                    | Benches, doors, shutters, fences, pergola, menu/sign backing, chairs, and the playground timber/planks use fine wood grain. Painted trim lowers the normal scale so cream/coral frames read as painted wood; raw wood keeps more grain.                                                                                                                                     |
| Mineral masonry         | Foundations, fountain tiers, chimneys, steps, pots, and the painted plaza marker use a matte mineral plaster. The fountain keeps its light/dark stone tints; ceramic place settings use a lower roughness and normal scale so cups/plates read as glazed.                                                                                                                   |
| Metal                   | Lamps, rails, drainpipes, HVAC, supports, fasteners, handles, chrome, playground frames, and tires use brushed iron with per-role metalness (0.05 rubber-like to 0.70 chrome). The dark palette stays dark; the normal map is deliberately restrained.                                                                                                                      |
| Fabric                  | The nine awning stripes, their valances, and the two umbrella canopies use woven linen with the exact alternating cream/coral palette.                                                                                                                                                                                                                                      |
| Soil and sand           | Flower-bed soil uses a dark brown earth grain; the playground sand uses a warm sand grain, and the café pastry reuses it with a very low normal scale.                                                                                                                                                                                                                      |
| Opaque leaf surface     | Medium and above cover shapes with the leaf mat of TASK-083 instead. The 90 canopy cores, decorative shrub/planter clusters, 112 flowers, and 160 grass tufts use a single opaque leaf-surface albedo derived from the shipped Leaf Set 001, with the existing per-instance palette and the shared foliage normal/roughness maps. No alpha sort or new shrub card is added. |
| Glass, lenses, and trim | Windows, doors, and car glazing reuse the clean TASK-016 car-paint crop as opaque glass; lamp/headlight/taillight lenses use the same crop with the current emissive values. Trims, bolts, and handles keep their current colors.                                                                                                                                           |
| Coverage discipline     | Distant houses are materials-only; no downloaded prop model is used; the existing handle/log/stone geometry stays. Animated water remains the one intentionally procedural surface path. Characters, HUD, HDRI lighting, and the café DOM lettering are documented exclusions.                                                                                              |

The canonical visual direction is [`docs/art-direction.md`](../art-direction.md). It owns the exact
palette values, typography, interface anatomy, and avoid list. This chapter explains how the
direction is applied; it does not replace those values.

## Applying TASK-019 inside the existing direction

TASK-019 raises the near-LOD silhouette fidelity with seven curated CC0 GLBs while keeping the
canonical stylized-realism direction. It preserves the authored plaza, warm late-afternoon light, 1K
HDRI, ACES pipeline, palette tinting, readable proportions, and the photoreal-character prohibition.
[`docs/art-direction.md`](../art-direction.md) remains the visual authority and is not edited.

| Element              | How it applies the direction                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| -------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Hero cherry          | The blossoming cherry GLB is used only for `cherry-west` and `south-center`, fitted to a 3.6185-unit base height before the authored scale. Its timber takes the `#7b5a43` bark role, blossom uses `PINK_CANOPIES[0] #f2a9bd` with `PINK_CANOPIES[1] #f7c2cf` reserved for the secondary role, and the concrete pit takes `#d8c5aa`. The result keeps the cherry identity and pink silhouette at mid/far through the existing procedural cards.                                                                                                                                                                                                                               |
| Hero broadleaf       | The other seven trees render the textured `oak` trunk of the olive model (fitted to 3.3825) or the fig model (fitted to 2.80), both sunk 0.09 world units so the base lands on the grass plane. The GLB canopy mesh is hidden at render and replaced by a four-shell procedural leaf-card composite built from the shipped LeafSet001 alpha WebP; the outer shell uses `GREEN_CANOPIES[1] #7fb36f` and the inner shells and opaque cores use `GREEN_CANOPIES[0] #6fa564`. Textured trunk materials keep their source colour and map. The olive kerb ring is hidden at render under the section 13 item 6 walk-under remedy. It never becomes a recolored cherry or a conifer. |
| Shrub clump          | The shrub GLB fits a 0.915-unit base height. Its flat `grass` canopy mesh is hidden at render and replaced by the same four-shell leaf-card composite over the visible ground disc (four clusters, 48/64/80 cards per tier). Six green placements use `GREEN_CANOPIES[1] #7fb36f` outside and `#6fa564` inside; `bush-2` uses the pink pair `#f7c2cf` / `#f2a9bd`; both variants share the woody ground-disc material.                                                                                                                                                                                                                                                        |
| Park props           | The lamps fit to 3.93 high with the lens at `#ffe5ae` and emissive `#ffc76a` at 1.6; the swing and seesaw keep their authored parent/rotation and the existing seat sine; the circular beds fit the 2.48-unit footprint. Source PBR factors are preserved except the specified lens role, so the pack reads as park furniture rather than a toy set.                                                                                                                                                                                                                                                                                                                          |
| Staging and fallback | Each subsystem keeps its exact procedural subtree during loading and after an error. The old near procedural trunk/branch/core/card instances are removed only after the GLB is ready, preventing double geometry and double shadows. Low stays procedural-only with zero model requests.                                                                                                                                                                                                                                                                                                                                                                                     |
| Instancing and tone  | Static models share source geometry/materials through instanced batches; the swing/seesaw clone one hierarchy each. The unique GLB textures are now six: two 512² cherry WebPs, one 256² bed WebP, two 512² olive WebPs (bark and kerb stone), and one 512² fig bark WebP, inside the 4,194,306-byte increment and the 183,151,318-byte steady bound. The composite adds no texture: its cards and cores reuse the staged foliage and garden materials. Every material stays `MeshStandardMaterial` with `toneMapped: true`; no custom shader, HDRI, exposure, or post-processing change is introduced.                                                                       |
| Shadows              | The two new trunk GLBs are all-`OPAQUE`, so they cast normal solid trunk shadows and the GLB MASK path stays implemented-but-unexercised. The composite leaf cards are the cutout path: they cast through the shared `cardDepthMaterial` (`alphaTest 0.45`, `DoubleSide`, `RGBADepthPacking`) and the composite cores receive but do not cast, so nothing double-darkens. Cherry pits and lamp lenses receive but do not cast.                                                                                                                                                                                                                                                |

The new models are same-origin derivatives only; the provider CDN is an intake-time URL, not a
runtime dependency. `docs/reviews/TASK-019/evidence.md` records the intake, matched visual pairs,
counter caps, lifecycle, blocked-model drills, and the frame-time limitations.

## Applying TASK-041 inside the existing direction

The game is a simulator of real life, so places and objects aim at what the real thing looks like, as
far as the player's graphics tier can afford. The plaza look above does not change. The shopping
center and the clothes follow a ladder:

| Tier        | Look                                                                                         |
| ----------- | -------------------------------------------------------------------------------------------- |
| Low         | Stylized and cheap: flat-lit surfaces, simple silhouettes, no maps. Still readable and fair. |
| Medium      | Grained wood, woven cloth and tile detail, rounded forms, flowers and plants.                |
| High, Ultra | Physically based: clearcoat floors, sheen on fabric, leather and felt, trim and stitching.   |

Rules for new work: model real-world proportions (the characters are about 1.75 m, so seats, counters and bags are
sized against them), invent every name and logo, make the Low tier a clean reduction of the High tier and never a different
object, and generate textures in code so no asset needs a licence. See the
[TASK-041 spec](../specs/TASK-041-life-sim-realism.md) and
[Rendering and Performance](../technical/rendering-performance.md#shopping-center-realism-by-tier-task-041).

TASK-042 pushed the mall further toward the reference render: cream travertine floors with taupe
inlay and brass hairlines, black-framed glass pavilions, dark lit shop fascias, chrome and water
material slots, and big shade trees. Same ladder: Low keeps every object with fewer parts and flat
materials. A later reference-match pass rebuilt the ground floor to the owner's render: dark lit fascias with
large lettering (shop names are proper-noun signage, not translated), walk-in themed window shops,
emissive `neon` and `neonPink` material slots for accent strips, a red-roofed burger restaurant and a
14 m gate arch. The realism follow-up adds subtle stone/wood relief, brighter clear-coated floors,
soft-box reflections, layered alpha-cut foliage and a shared lighting path between gameplay and the
no-login probe. People are never part of the set; they are online players. See the
[TASK-042 spec](../specs/TASK-042-mall-atrium-redesign.md).

TASK-044 gave the mall photographic floors: CC0 Poly Haven marble on the concourse and oak planks in
the café and shop units, loaded at 1K on Medium and 2K on High and Ultra over the procedural look
(Low keeps flat procedural floors). Albedo keeps the photographed colour. The first floor also became
denser with lounges, trees, beds, rugs, lamps and a market kiosk block. See the
[TASK-044 spec](../specs/TASK-044-mall-density-photoreal-floors.md).

TASK-069 gave each ground-floor shop its own character on the same ladder: one colour story (back wall paint,
trim, shelf frames, upholstery, four garment colours and a lit accent), one floor treatment (rubber, resin,
concrete, the original oak or a black and white chequer), its own lighting and its own floor plan. The
accent also lights the header line and the door frame seen from the concourse. Low keeps every piece and
every colour with flat materials; floors are flat colour at every tier because the mall's grain and mineral
maps are drawn for box UVs. Colours live in `shopPalette.ts`; no logo, real brand or file asset is added. See the
[TASK-069 spec](../specs/TASK-069-shop-identities.md).

La Plaza receives the same surface-and-decoration pass without changing its walkable layout: brighter
reflective pavement, octagonal timber flower beds with tiered petalled flowers, curved fountain
streams, and a bus shelter, bicycles, bins, flower boxes and benches outside the play bounds. The four
central beds keep their original colliders and no static people are added.

## Palette summary

The palette is organized by role rather than by hue name:

| Role             | How it is used                                                            |
| ---------------- | ------------------------------------------------------------------------- |
| Sky / cool light | Background, fog, and the cool bounce that keeps shadows from going muddy. |
| Grass            | The broad outdoor ground plane.                                           |
| Pavement         | The plaza circle, rings, paths, and hard surfaces.                        |
| Warm cream       | Building faces, awnings, and warm neutral surfaces.                       |
| Coral accent     | Awning stripes, playground equipment, and small accents.                  |
| Gold             | Warm metal, lights, and reward-like details.                              |
| Water            | Fountain surfaces, droplets, and cool reflective accents.                 |
| HUD navy         | The dark translucent base of the interface.                               |
| Violet           | A secondary accent in illustrations and fixture cards.                    |
| Sage             | Vegetation, badges, and a calm secondary state.                           |

The exact values are in the canonical art direction and are implemented as CSS custom properties in
[`base.css`](../../apps/web/src/styles/base.css). The HUD also defines a deeper coral control token
so accent buttons meet the contrast target; that token is a contrast correction, not a new palette.

## Typography

| Use                     | Typeface         | Notes                                                      |
| ----------------------- | ---------------- | ---------------------------------------------------------- |
| Display, names, buttons | Fredoka Variable | Friendly but not childish; used at large sizes for titles. |
| Body, labels, meta      | Nunito Variable  | Neutral, highly legible at small sizes.                    |
| System fallbacks        | System UI stack  | Used when the bundled fonts are unavailable.               |

Both fonts are bundled from `@fontsource-variable`; the HUD does not fetch remote fonts. Body and
meta text must stay at 12 px or larger at a 1280 px viewport, and contrast must meet WCAG 2.2 AA.

## Light, materials, and atmosphere today

The normal plaza now uses:

- a warm late-afternoon sun from the left of the picture (TASK-083): one visible side of every building
  is lit, the other is in cool shade, and shadows fall to the right on the ground, where they can be seen;
- a 1K late-afternoon sky (`kiara_7_late-afternoon_1k.hdr`), without the sun of the photograph, for the
  light of the shade and the reflections on Medium and above. Low has no sky map;
- a faint haze over the far side of the plaza and the street on Medium and above;
- a soft dark line where things touch the ground or each other on Medium and above;
- a tiered shadow map (`512`, `1024`, `2048`, or `2048`) with a fixed orthographic shadow frustum;
- a 1K grass PBR set tinted `#b4f0c4` with a canonical `32 × 32` repeat; pavement, curbs, borders,
  sidewalks, lane paint, and the plaza marker use the photographic pavement and masonry sets with
  geometry-generated UVs where physical tiling matters;
- photographic roof, wood, mineral masonry, brushed metal, linen, soil, sand, and opaque leaf presets
  on the café, residence, house, fountain, playground, street furniture, distant houses, cars, and
  vegetation; every one of them keeps its previous color and a local procedural/flat fallback;
- clear water over pale tiles on Medium and above, bluer where it is deeper, with a moving net of
  light on the bottom; plain blue water on Low;
- hedges, shrubs, crowns and cherry blossom covered in leaves or petals, each with its own light, on
  Medium and above; smooth, flat-coloured shapes on Low;
- merged curved fountain streams from Medium up, timber flower beds with tiered petalled flowers,
  120/220/320/420 grass tufts, and garden-textured tree/shrub cores;
- three `bench.glb` benches with deterministic box-projected UVs and wood, plus a procedural fallback
  with wood and metal.

Post-processing is tiered: Low has none; the others have contact shadows, a glow around what shines by itself (lamps, signs,
sparkles; never a white wall), a vignette from High up, ACES tone mapping and smooth edges. The values are in
[Rendering and Performance](../technical/rendering-performance.md#effects-pipeline). Nothing pulses and the exposure is fixed.

Only the 1K HDRI ships. High/Ultra keep the stronger environment intensity but do not request a 2K
file. The 2K variant remains a documented future asset, not a current feature.

> **Prototype note:** The scene is a hybrid: authored GLBs (characters and benches) sit inside an
> authored-geometry environment whose visible surfaces are now photographic. The water is
> the only intentionally procedural surface path. Do not describe the world as a fully asset-based
> production scene, and do not treat headless screenshots as proof of frame rate.

## Character readability

The player characters are a rigged MakeHuman man and woman (TASK-062) fitted to about `1.75` world units. Skin keeps
its face texture and takes the skin-tone tint, so a pale or dark skin tone stays readable at the
default orthographic zoom. Eyelashes are not tinted; the iris color is a player choice.

Since TASK-062 hair, clothes, shoes, hats, glasses and jewelry are MakeHuman meshes with their own
photographic textures, chosen by hand from the community library. Plain items take the warm palette
colors of the creator; patterned ones keep their own. No real brand, film or superhero design is
included, and the basic outfit and underwear keep every character dressed. Bodies have natural
proportions, yet the characters are not meant to become photorealistic humans: lighting, scale and
the orthographic view stay stylized.

The five NPCs use the same runtime with fixed presets: Laura, Marta, and Sofía are women; Carlos and
Diego are men. Diego keeps his `0.82` scale. Name tags float above the player and remote guests;
emoji bubbles mark three neighbors. At distance, non-local characters switch to a palette-colored
capsule silhouette and eventually hide; the local player always keeps full detail.

The procedural `AvatarModel` remains the fallback if a character asset fails to load, so a missing
GLB degrades to a readable character rather than a gap.

## HUD tone

- Dark translucent glass with a 1 px light border and restrained shadow.
- Large 18–24 px radii and pill buttons; chunky shapes without looking like a toy.
- Fredoka for display text and names; Nunito for body and labels.
- One modal sheet at a time over a still-live scene.
- Illustrations are original inline SVG or CSS, not traced from the reference.
- Fixture panels look plausibly finished but are marked as prototype content where it matters.

## What must not be copied

- Characters, logos, buildings, unique compositions, interface layouts, or assets from The Sims,
  Electronic Arts, or any other game.
- Asset rips, leaked content, unlicensed textures, models, fonts, or music.
- Photoreal or horror-adjacent characters; neon cyberpunk; flat minimalism; glassmorphism without
  contrast; generic SaaS card grids.
- HUD text below 12 px at 1280 px or low-contrast white-on-light panels.
- Remote images, badges, or fonts that would make the interface depend on a third-party request.

The reference image at [`docs/reference/plaza-style.webp`](../reference/plaza-style.webp) is an
art-direction target, not a source. It may be used to discuss mood, density, lighting, and camera
angle. It must not be cropped into the game, traced, or used as a texture.

> **DECISION:** Copying protected assets or changing the approved visual direction requires explicit
> user approval. The canonical direction stays at [`docs/art-direction.md`](../art-direction.md).

## TASK-003 status

| Phase                        | Scope                                                  | Status                |
| ---------------------------- | ------------------------------------------------------ | --------------------- |
| Phase 3.1 — Asset pipeline   | CC0 assets, loaders, manifest, attribution, dev probe  | Approved              |
| Phase 3.2 — Scene rebuild    | PBR ground/buildings/props, HDRI lighting, flower beds | Implemented; approved |
| Phase 3.3 — Character system | Remy/Kate runtime, animation, tinting, LOD, fallback   | Implemented; approved |
| Phase 3.4 — Post-processing  | Effects, graphics settings UI, persistence             | Implemented; approved |
| Phase 3.5 — Performance      | Profiling, LOD tuning, count cap, dev FPS counter      | Implemented; approved |

Phase 3.1 is approved. Phases 3.2–3.5 and the character-selection extension are implemented on branch
`animations-characters` and approved by independent review. TASK-005 retunes the tier table for real
hardware, adds a graphics-adapter preference, and provides a zero-dependency benchmark harness.

> **Future season:** More character presets, hairstyles, outfits, faces, accessories, emotes, and NPC
> schedules are not approved for the current character scope. Further art-direction changes need
> explicit approval.

## Related sources

- [Canonical art direction](../art-direction.md) — exact palette, type, interface, and avoid list.
- [Art reference image](../reference/plaza-style.webp) — the target mood; not a source of assets.
- [`base.css`](../../apps/web/src/styles/base.css) — palette tokens, fonts, and HUD surfaces.
- [`Lighting.tsx`](../../apps/web/src/game/scene/Lighting.tsx),
  [`Ground.tsx`](../../apps/web/src/game/scene/Ground.tsx), and
  [`Nature.tsx`](../../apps/web/src/game/scene/Nature.tsx) — current lighting, materials, and
  vegetation.
- [`CharacterModel.tsx`](../../apps/web/src/game/scene/CharacterModel.tsx) and
  [`characterTint.ts`](../../apps/web/src/game/scene/characterTint.ts) — rigged characters and palette
  tinting.
- [`GraphicsConfig.ts`](../../apps/web/src/game/settings/GraphicsConfig.ts) — tier values.
- [`assetManifest.ts`](../../apps/web/src/game/loaders/assetManifest.ts) — the shipped asset
  inventory.
- [TASK-003 visual upgrade spec](../specs/TASK-003-visual-upgrade.md) and
  [TASK-003 character-selection spec](../specs/TASK-003-character-selection.md) — phase scope.
- [Phase 3.1 review](../reviews/TASK-003/phase-3.1-review.md) — approved pipeline boundary.
- [Rendering and performance](../technical/rendering-performance.md) — current renderer and evidence.
