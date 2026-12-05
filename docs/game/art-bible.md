# 07 — Art Bible

> **Status:** living
> **Owner:** art
> **Last reviewed:** 2026-12-05
> **Source of truth:** `docs/art-direction.md`
> **Related spec:** `docs/specs/TASK-003-visual-upgrade.md`, `docs/specs/TASK-004-documentation-system.md`
> **Related code:** `apps/web/src/styles/base.css`, `apps/web/src/game/scene/Lighting.tsx`

> **Player question:** What does the game look and feel like, and what must not be copied?

> **In this build:** A procedural isometric plaza under a warm late-afternoon light, with a quiet
> dark-glass HUD. The CC0 asset pipeline from TASK-003 Phase 3.1 exists and is exercised by a
> dev-only probe. The normal plaza is still procedural; the richer PBR/HDRI scene is not shipped.

## The visual pillars

| Pillar                  | What it means here                                                                                           |
| ----------------------- | ------------------------------------------------------------------------------------------------------------ |
| Isometric neighborhood  | A high three-quarter orthographic view of a compact plaza, not a roaming third-person camera.                |
| Stylized realism        | Readable proportions, expressive faces, detailed clothes and props, warm light, and controlled saturation.   |
| Dense but tidy          | A fountain, café terrace, homes, cherry trees, flower beds, benches, lamps, and playground in a small space. |
| Characters you can read | Characters are roughly 2 units tall against 4–10 unit buildings, so faces and silhouettes survive the zoom.  |
| A quiet interface       | The 3D world carries the detail; the HUD is modern, dark, legible, and out of the way.                       |
| Warmth without clutter  | Late-afternoon sun, soft long shadows, cool sky bounce, and a limited accent palette.                        |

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

The normal plaza uses:

- a soft sky background and matching fog that fades only the procedural distant edge;
- ambient, hemisphere, and two directional lights;
- a warm key light with a 2048 × 2048 shadow map and a cool fill light;
- canvas-generated grass and pavement textures with standard materials;
- simple animated water, emissive windows and lamps, and flat-shaded roofs.

There is no environment map, no PBR texture set, no SSAO, no bloom, and no post-processing in the
normal scene. The dev probe can load the Phase 3.1 grass PBR set and the 1K late-afternoon HDRI, but
that probe is not the plaza. The Phase 3.2 scene rebuild would bring those materials and lighting into
the neighborhood, but TASK-003 is paused after Phase 3.1 by user instruction and must not start
without explicit approval.

> **Prototype note:** The scene’s warmth comes from lighting and palette choices, not from a
> completed PBR pipeline. Do not use the probe screenshot as evidence that the plaza itself has been
> upgraded.

## Character readability

The procedural avatar is assembled from simple forms with a skin tone, hair shape and color, top,
bottom, and shoe colors. It is intentionally readable at the default orthographic zoom rather than
detailed at close range. The five NPCs use the same model with fixed appearances; Diego is scaled to
0.82. Name tags float above the characters and emoji bubbles mark three of the neighbors.

The approved character target is a rigged humanoid with a more expressive silhouette and idle, walk,
and run clips. TASK-003 is paused after Phase 3.1 by user instruction. Remy (male) and Kate (female)
Mixamo source characters and 70 animation clips are present under `assets-src/mixamo/` and have been reviewed, but
they are not integrated. The approved direction is both characters as selectable player presets with
detailed color customization and a live 3D preview; a validated appearance/protocol extension is
required before implementation. The current Quaternius mannequin is a pipeline probe, not the player
character.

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

| Phase                        | Scope                                                  | Status                  |
| ---------------------------- | ------------------------------------------------------ | ----------------------- |
| Phase 3.1 — Asset pipeline   | CC0 assets, loaders, manifest, attribution, dev probe  | Approved                |
| Phase 3.2 — Scene rebuild    | PBR ground/buildings/props, HDRI lighting, flower beds | Not implemented; paused |
| Phase 3.3 — Character system | Rigged humanoid, animation, tinting, LOD, fallback     | Not implemented; paused |
| Phase 3.4 — Post-processing  | Effects, graphics settings UI, persistence             | Not implemented; paused |
| Phase 3.5 — Performance      | Profiling, LOD tuning, texture memory, frame budgets   | Not implemented; paused |

Phase 3.1 is approved for the pipeline, not for the final look. TASK-003 is **paused after Phase 3.1
by user instruction**; the realization of the art direction is not complete.

> **Future season:** TASK-003 is paused after Phase 3.1 by user instruction. The stylized-realism
> target, HDR environment lighting, post-processing, and graphics settings are not implemented, and Phases 3.2–3.5 must not
> start without explicit approval. The current build must not be described as having completed the
> visual upgrade.

## Related sources

- [Canonical art direction](../art-direction.md) — exact palette, type, interface, and avoid list.
- [Art reference image](../reference/plaza-style.webp) — the target mood; not a source of assets.
- [`base.css`](../../apps/web/src/styles/base.css) — palette tokens, fonts, and HUD surfaces.
- [`Lighting.tsx`](../../apps/web/src/game/scene/Lighting.tsx),
  [`Ground.tsx`](../../apps/web/src/game/scene/Ground.tsx), and
  [`Nature.tsx`](../../apps/web/src/game/scene/Nature.tsx) — current procedural look.
- [`assetManifest.ts`](../../apps/web/src/game/loaders/assetManifest.ts) — the Phase 3.1 asset
  inventory.
- [TASK-003 visual upgrade spec](../specs/TASK-003-visual-upgrade.md) and
  [Phase 3.1 review](../reviews/TASK-003/phase-3.1-review.md) — paused scope and current boundary.
