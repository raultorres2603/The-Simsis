# 07 — Art Bible

> **Status:** living
> **Owner:** art
> **Last reviewed:** 2026-12-08
> **Source of truth:** `docs/art-direction.md`
> **Related spec:** `docs/specs/TASK-003-visual-upgrade.md`, `docs/specs/TASK-003-character-selection.md`, `docs/specs/TASK-004-documentation-system.md`, `docs/specs/TASK-005-performance-optimization.md`, `docs/specs/TASK-016-visual-fidelity.md`
> **Related code:** `apps/web/src/game/scene/Lighting.tsx`, `apps/web/src/game/scene/Ground.tsx`, `apps/web/src/game/scene/CharacterModel.tsx`, `apps/web/src/game/scene/TrafficCars.tsx`, `apps/web/src/game/scene/Foliage.tsx`, `apps/web/src/game/scene/Ground.tsx`, `apps/web/src/game/scene/Cafe.tsx`

> **Player question:** What does the game look and feel like, and what must not be copied?

> **In this build:** A hybrid isometric plaza: PBR grass and pavement detail, a 1K late-afternoon
> HDRI, warm directional sun with tiered shadows, procedural PBR-style buildings, an instanced
> flower/grass pass, and rigged Remy/Kate characters with palette tinting. TASK-016 adds procedural
> hatchbacks with shaped bodywork and rimmed wheels, instanced leaf-card foliage over palette cores,
> and prepared CC0 photographic maps for the road, plaza pavement, character-building walls, bark,
> and car paint. Low through Ultra change DPR, shadows, fog, effects, character detail, and foliage
> card density. TASK-003 Phases 3.2–3.5, TASK-005 performance optimization, and TASK-016 visual
> fidelity are implemented and approved by independent review (2026-12-05 and 2026-12-08).

## The visual pillars

| Pillar                  | What it means here                                                                                             |
| ----------------------- | -------------------------------------------------------------------------------------------------------------- |
| Isometric neighborhood  | A high three-quarter orthographic view of a compact plaza, not a roaming third-person camera.                  |
| Stylized realism        | Readable proportions, expressive faces, detailed clothes and props, warm light, and controlled saturation.     |
| Dense but tidy          | A fountain, café terrace, homes, cherry trees, flower beds, benches, lamps, and playground in a small space.   |
| Characters you can read | Characters are roughly 1.75 units tall against 4–10 unit buildings, so faces and silhouettes survive the zoom. |
| A quiet interface       | The 3D world carries the detail; the HUD is modern, dark, legible, and out of the way.                         |
| Warmth without clutter  | Late-afternoon sun, soft long shadows, cool sky bounce, and a limited accent palette.                          |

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
| Texture resolution    | Medium and above use 1024 albedo with 512 data maps; Low uses the 512 set. No 2K/4K asset, KTX2 transcoder, environment map, or post-processing effect is added.                                                                                                                                                                                                                    |

The leaf, bark, pavement, and car-paint palettes are the existing arrays and tints; the CCD
photographic maps supply structure, not a new color story. Trim, roofs, fountain stone, playground
sand, distant houses, and all character materials remain procedural or unchanged.

The canonical visual direction is [`docs/art-direction.md`](../art-direction.md). It owns the exact
palette values, typography, interface anatomy, and avoid list. This chapter explains how the
direction is applied; it does not replace those values.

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

- a soft sky background, fog from near `55` to a tier-dependent far distance, and a 1K late-afternoon
  HDRI (`kiara_7_late-afternoon_1k.hdr`) that provides ambient light and subtle reflections;
- environment intensity `0.6` on High/Ultra and `0.55` on Medium; Low disables the HDRI and keeps
  ambient `0.16` + hemisphere `0.32`. The `0.85` hemisphere fallback is only for an enabled HDRI that
  is loading or fails to load, not the Low-tier lighting;
- ambient `0.16`, a hemisphere fill at `0.32` (`#e8f6ff` / `#6f8f5c`), a warm sun at `2.25`
  (`#fff2d8`, position `[14, 22, 10]`), and a cool fill at `0.24` (`#bcdcff`);
- a tiered shadow map (`512`, `1024`, `2048`, or `2048`) with a fixed orthographic shadow frustum;
- a 1K grass PBR set tinted `#b4f0c4` with a `32 × 32` repeat, and procedural pavement
  albedo/normal/roughness maps at tier-scaled resolution;
- procedural plaster, stone, and shingle material sets on the café, residence, house, and playground;
- a water material with an animated normal map, instanced flower beds, 160 grass tufts, and an
  enhanced procedural cherry/shade tree canopy;
- three `bench.glb` benches with a procedural fallback.

Post-processing is tiered: Low has none; Medium adds subtle bloom, low SSAO (8 samples), and ACES tone
mapping; High adds medium bloom, medium SSAO (8), subtle vignette, and ACES; Ultra adds full bloom,
high SSAO (16), medium vignette, and ACES. Composer MSAA is removed on Medium/High/Ultra; the canvas
`antialias` covers the Low default framebuffer. The effects use static values, so there is no pulsing or animated exposure.

Only the 1K HDRI ships. High/Ultra keep the stronger environment intensity but do not request a 2K
file. The 2K variant remains a documented future asset, not a current feature.

> **Prototype note:** The scene is a hybrid: authored GLBs (characters and benches) sit inside a
> largely procedural environment. Do not describe it as a fully asset-based production scene. Also do
> not treat headless screenshots as proof of frame rate.

## Character readability

The player characters are rigged Remy and Kate GLBs fitted to about `1.75` world units. Their named
meshes preserve a readable silhouette: body/face, hair, top, bottom, and shoes. Skin keeps its face
texture; the other parts take palette colors, so a pale or dark skin tone and a light or dark outfit
remain distinguishable at the default orthographic zoom. Eyes and eyelashes keep their original
material and are not tinted.

Each preset has one native hair mesh. The Avatar panel therefore shows the localized hairstyle note
instead of style buttons; `hairStyle` remains a contract field but does not change the mesh. More
hairstyles and outfits are future content.

The five NPCs use the same runtime with fixed presets: Laura, Marta, and Sofía use Kate; Carlos and
Diego use Remy. Diego keeps his `0.82` scale. Name tags float above the player and remote guests;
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
