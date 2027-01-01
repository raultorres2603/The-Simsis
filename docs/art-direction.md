# Art Direction

The reference image is [docs/reference/plaza-style.webp](./reference/plaza-style.webp). It is an
art-direction target, not a source of protected assets. Do not copy characters, logos, buildings, or
unique compositions from The Sims, Electronic Arts, or any other game.

## The look

- Isometric 3D neighborhood seen from a high three-quarter angle.
- Photoreal environments, stylized people: environments, props, clothes and accessories aim for
  photographic materials, lighting and reflections (TASK-043, the project owner's direction) and
  follow the realism ladder below. Characters keep readable proportions and expressive faces on
  rigged models; photoreal skin is out of scope because no CC0 photoreal rigged humans exist.
  More grounded than Brawl Stars, less childish than a toy game.
- Warm late-afternoon sun, soft long shadows, cool sky bounce, controlled saturation.
- Dense but tidy environment: central fountain, café terrace, apartment building, small homes,
  cherry trees, flower beds, benches, lamps, playground, sidewalks, distant houses.
- Characters are roughly 2 units tall against 4–10 unit buildings. Faces must remain readable at
  the default orthographic zoom.
- The 3D world carries the detail. The interface stays modern, quiet, and legible.

## Realism by graphics tier

The game simulates real life, so environments, furniture, clothes and accessories aim at how the real
thing looks, as far as the player's tier can afford (TASK-041, approved by the project owner's request
for a more realistic shopping center and clothes).

- **Low** stays stylized: flat-lit surfaces, clean silhouettes, 512 textures, no texture maps on procedural surfaces.
- **Medium** adds material detail: grain, weave, tile, rounded forms, plants, 1K textures.
- **High and Ultra** are physically based and photographic: clearcoat, fabric sheen, trim and
  stitching, reflective glass, 2K textures (2048 albedo, 1024 normal and roughness). Ultra adds
  16x anisotropic filtering, denser detail and stronger post-processing.
- Texture size is chosen by the quality preset through `GraphicsConfig.textureScale`
  (0.5 / 1 / 2 / 2 resolves to the 512 / 1K / 2K / 2K set, and procedural canvas textures draw at
  twice their pixel size at 2). Materials without a 2K file fall back to their largest shipped set.
  No 4K asset, KTX2 transcoder or other texture format ships.
- A lower tier is always a clean reduction of the higher one, never a different object.
- Characters keep the stylized faces and skin; photoreal people stay out of scope until the owner asks for them.
- Textures are generated in code or come from licensed sources; no real brand names or logos.

## Palette

| Role             | Value                                                                               |
| ---------------- | ----------------------------------------------------------------------------------- |
| Sky / cool light | `#cfe6f3`                                                                           |
| Grass            | `#8cb873`                                                                           |
| Pavement         | `#d8c5aa`                                                                           |
| Warm cream       | `#f1e2cc`                                                                           |
| Coral accent     | `#d95f56`                                                                           |
| Gold             | `#f0c75e`                                                                           |
| Water            | `#66c4e6` (base; shaded shallow `#8fd9ea` to deep `#1f7aa4` in the fountain shader) |
| HUD navy         | `#20293c`                                                                           |
| Violet           | `#9b7bd4`                                                                           |
| Sage             | `#7a9e7e`                                                                           |

## Interface

- Dark translucent glass panels over the 3D scene, with 1px light borders and soft depth.
- Large radii (18–24px), pill buttons, chunky but restrained shadows.
- Fredoka for display, names, and buttons; Nunito for body copy and labels.
- Spanish is the default game language; every player-facing string goes through
  `@the-simsis/game-config` i18n and English must remain available.
- HUD anatomy (TASK-106): at rest only the money top-left, the menu top-right, needs and chat bottom-left and the gesture
  bottom-right, as icons on a soft ground. On phones the menu is bottom-right. What is going on shows in one capsule,
  bottom-centre. No cards inside cards, and gold is the one accent; coral is for what is critical.
- At rest the HUD takes under 4 % of a 1440 × 900 screen and under 10 % of a 390 × 844 one.
- Icons read over light and dark scenes: 4.5:1 for text, 3:1 for icons. Nothing important hides because the mouse is still.
- Panels open as a modal sheet over the scene without hiding the fact that the world is alive.

## Avoid

- Photoreal-skin or horror-adjacent characters (environments may be photoreal).
- Neon cyberpunk, flat minimalism, glassmorphism without contrast, or generic SaaS card grids.
- Unlicensed textures, logos, fonts, models, or copied UI from another game.
- HUD text smaller than 12px at a 1280px viewport, or low-contrast white-on-light panels.
