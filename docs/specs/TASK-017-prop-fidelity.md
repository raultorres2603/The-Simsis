# TASK-017 — Prop Fidelity: Photographic Materials for Every Visible Non-Character Surface

## 1. Title and task ID

- **Title:** TASK-017 — Prop Fidelity: Photographic Materials for Every Visible Non-Character Surface
- **Task ID:** TASK-017
- **Spec path:** `docs/specs/TASK-017-prop-fidelity.md`
- **Status:** READY for implementation
- **Inspected state:** 2026-12-08, branch `feature/visual-fidelity` at `6c966d8`, treated as the
  future post-TASK-016 `main`. Inspected the canonical handbook and art direction, documentation
  governance, TASK-016 task/specification/review evidence, every scene component listed in §2.3,
  the PBR/GLB loaders and their tests, the development probes, the asset manifest and verifier,
  the TASK-016 preparation utility, the notices, and the maintained game/technical documents. The
  actual command `node scripts/verify-assets.mjs | tail -n 15` passed on this checkout with **44
  files / 14,261,218 bytes**, every existing group cap, and `All checks passed.` The bench GLB JSON
  was inspected directly: one mesh, one `Wood` material, position/normal attributes, and **no UV
  attribute**.
- **Provider research:** On 2026-12-08, page reads only — no asset files — covered
  `https://www.sharetextures.com/`, `/textures`, `/textures/wood`, `/textures/plaster`,
  `/textures/metal`, `/textures/fabric`, `/textures/roof`, `/models`, the individual allowlist pages
  in §4.3, `https://www.sharetextures.com/p/terms`, and `https://www.sharetextures.com/p/license`.
  The terms page says `Last updated: 10.04.2025`; ToS §1 dedicates downloadable assets under CC0
  1.0 and permits modification/distribution, while §§2–4 prohibit automated/bulk downloading,
  scraping, API use, hotlinking, direct-download redistribution, and embedded download flows. The
  license page says no registration or payment is needed and assets are available up to 4K, but its
  “custom CC0” summary also carries access/redistribution restrictions. This specification complies
  with the stricter combined reading: named pages are visited manually, only transformed derivatives
  ship, raw sources and direct file URLs are never redistributed, and no tool contacts ShareTextures.
  Category pages returned JavaScript placeholders to plain page reads; individual pages exposed their
  titles, CC0 links, authors, and map previews. Download-button behavior, selector contents, exact
  received filenames, and no-login availability remain mandatory live-browser intake checks, not
  assumptions.
- **Dependencies:** TASK-016 / PR #4 must merge into `main` before `feature/prop-fidelity` is cut.
  The branch-cut verifier must still report exactly 44 files and 14,261,218 bytes. If the merged
  baseline differs, the Orchestrator must amend this specification rather than letting the
  Implementer silently rebase the byte or performance budgets.
- **Readiness:** No blocking product, architecture, cost, security, visual-direction, or provider
  decisions remain. Distant houses are materials-only, downloaded prop models are rejected, the
  source/fallback mapping is closed, and browser unavailability follows the same deterministic
  fallback as a login/paywall. The only schedule dependency is the TASK-016 merge. Live intake can
  select only the named primary or fallback for each group; it cannot invent another substitution.
- **Acceptance criteria:** 25 testable criteria in §11.

## 2. Context

### 2.1 Request and locked interpretation

The user first asked for more detailed furniture and house textures, then expanded the requirement
to “all we can see must be with realistic textures in game, not just a few things.” The target is
therefore the complete visible non-character world, not another small hero-material selection.
TASK-016 already upgraded roads, plaza paving, primary facades, bark, leaf cards, and car paint;
TASK-017 finishes the remaining flat or procedural surfaces and reuses those existing maps where
that avoids redundant downloads.

This remains **stylized realism**, not photorealism. Existing geometry, placements, palette tints,
warm lighting, readable proportions, and characters stay authoritative. Photographic maps supply
wood grain, roof courses, mineral relief, brushed metal, woven cloth, soil, sand, and leaf structure.
No character, HUD, gameplay, collider, network, or server work is included.

### 2.2 Executable baseline after TASK-016

- `assetManifest.ts` registers seven photographic texture sources and 44 unique shipped files.
  `verify-assets.mjs` enforces a 16,329,788-byte total cap, a 4 MiB increase over the pre-TASK-016
  12,135,484-byte baseline, group caps, signatures, dimensions, provenance, notices, and filesystem
  coverage. Its current output is 44 files / 14,261,218 bytes; the 24 TASK-016 derivatives occupy
  2,125,734 bytes.
- `usePBRMaterial.ts` shares textures by URL, marks albedo sRGB and data maps linear, clamps
  anisotropy to the device, and refcounts every URL through `pbrTextureLifetime.ts`. A URL's repeat
  and wrapping are global to every material using it. `ParkedPBRMaterial.tsx` preloads and uploads a
  selected variant before swapping it in, retains the previous material during a tier change, and
  keeps a local procedural/flat fallback on failure.
- `GraphicsConfig.ts` selects 512 at `textureScale=0.5` and 1K above it, with anisotropy 1/2/4/8.
  The tier table, DPR, effects, shadows, and environment settings must not be edited.
- `AssetProbe.tsx` decodes every WebP and shows actual car/foliage/material samples.
  `FpsCounter.tsx` and `renderStats.ts` expose development-only calls, triangles, selected variants,
  texture counts, and RGBA8-equivalent bytes including 4/3 mip overhead. Production excludes these
  diagnostics.
- The TASK-016 frozen after-numbers are the comparison baseline:

| Tier   | Calls | Triangles | Scene-attached RGBA8+mip estimate |
| ------ | ----: | --------: | --------------------------------: |
| Low    |   942 |   177,654 |                        116.67 MiB |
| Medium | 1,631 | 1,021,453 |                        142.67 MiB |
| High   | 1,632 | 1,022,433 |                        142.67 MiB |
| Ultra  | 1,632 | 1,022,469 |                        142.67 MiB |

The matched TASK-016 Medium benchmark is 37.3 average FPS with average/p50/p95 frame times
26.8/26.6/30.9 ms in the final evidence table (average frame is derived as 1000/37.3, rounded).
Existing High/Ultra absolute FPS misses remain limitations, not something this task claims to fix.

### 2.3 Complete visible-element inventory and treatment

The inventory comes from the actual scene files, not from the older prose descriptions. “Existing
photo” means a TASK-016 map is retained. “Garden” is the single new opaque leaf-surface derivative
in §4.6. Every row is covered by a material preset or by the explicitly textured animated-water
path; no row may be silently dropped during implementation.

| Visible element and code owner                                                                          | Current material / geometry                                                        | On-screen presence  | Required treatment                                                                                                                                                   |
| ------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------- | ------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Grass, hero pavement, outer asphalt (`Ground`, `DistantScene`)                                          | Existing photographic grass/pavement/road; procedural fallback                     | Very high           | Preserve TASK-016 maps, UV scales, tints, and resolution selection                                                                                                   |
| Plaza curb rings, path borders, outer sidewalks, central ring marker (`Ground`)                         | Flat `meshStandardMaterial` rings/planes                                           | High                | Existing `pavement` for curbs/borders/sidewalks; `masonry` for the small painted marker; geometry UVs for long strips, no repeat override                            |
| Outer-road lane markings (`DistantScene`)                                                               | Flat cream planes                                                                  | Medium              | `masonry`, existing cream tint, low normal scale; no geometry change                                                                                                 |
| Twelve distant houses (`DistantScene`)                                                                  | Flat wall boxes, flat pyramid roofs, glass panes, flat stoops                      | High at the horizon | Existing `facade` with each house tint; new `roof`; existing `carPaint` glass preset; `masonry` stoops. **Materials only; no silhouette rebuild**                    |
| Café main wall, roof, foundations, chimney, steps (`Cafe`)                                              | Existing facade photo; procedural shingle/stone                                    | Very high           | Keep facade; `roof` on hip roof; `masonry` on foundation/chimney/steps                                                                                               |
| Café trim, corner boards, eaves, window frames/sills, front door, sign backing (`Cafe`)                 | Procedural plaster or flat wood-color boxes/RoundedBox                             | High                | `wood` painted-trim or raw-wood preset with current colors; `carPaint` on glass; `metal` on handle and lamp hardware                                                 |
| Café awning, support, hanging lights (`Cafe`)                                                           | Alternating flat cream/coral boxes and torus                                       | High                | `fabric` on all nine canopy stripes and valances with existing alternating tints; `metal` support; textured emissive lenses with `carPaint`                          |
| Café terrace tables, six chairs, two umbrellas (`StreetFurniture`)                                      | Flat ceramic/wood/metal cylinders, boxes, cone canopies                            | High                | `masonry`/glazed ceramic tabletops and place settings; `wood` chair seats/backs; `metal` legs/poles; `fabric` umbrella canopies/trim; `sand` micro-texture on pastry |
| Menu board (`StreetFurniture`)                                                                          | Flat dark panels and light strips                                                  | Medium              | `wood` panels with current dark tint; glazed `masonry` strips; no text or transform change                                                                           |
| Residence base, roof deck, stairs, balcony slabs (`Residence`)                                          | Procedural stone or flat slabs                                                     | Very high           | `masonry`, current stone/balcony colors                                                                                                                              |
| Residence trim, pergola, door/window frames, side accents (`Residence`)                                 | Procedural plaster or flat wood/metal colors                                       | High                | `wood` painted trim/pergola/door; `carPaint` glass; `metal` entrance canopy supports and dark side accent                                                            |
| Residence rails, drainpipes, HVAC, vents, handles (`Residence`)                                         | Flat metallic colors                                                               | Medium              | `metal` with structural/fastener/chrome variants; preserve geometry and no extra lights                                                                              |
| House foundation, porch, chimney (`House`)                                                              | Procedural stone                                                                   | Very high           | `masonry`, existing tints                                                                                                                                            |
| House main/porch roofs (`House`)                                                                        | Procedural shingle, flat shaded                                                    | Very high           | `roof`, existing tints and flat-shaded silhouette                                                                                                                    |
| House trim, columns, fence, shutters, doors, flower boxes, mailbox (`House`)                            | Procedural plaster or flat colors                                                  | High                | `wood` painted trim/shutters/doors/fence/boxes; `metal` mailbox, handle, and wall-lamp hardware; `carPaint` glass and lamp lens                                      |
| Fountain basin, rings, tiers, stem, finial (`Fountain`)                                                 | Two procedural `stone` materials                                                   | Very high           | `masonry` with existing light/dark stone tints                                                                                                                       |
| Fountain water, jet, droplets, ripple rings (`Fountain`)                                                | Animated procedural water normal on main water; plain transparent ripple materials | High                | Keep the existing animated normal/water motion and palette; put that same normal map on ripple materials without changing opacity animation or adding React state    |
| Playground sand circle (`Playground`)                                                                   | Procedural plaster labeled sand                                                    | High                | Scripted-primary `sand` from Poly Haven Playground Sand, existing sand tint                                                                                          |
| Playground timber border and 18 top boards/bolts (`Playground`)                                         | Flat wood and metal colors                                                         | Medium              | `wood` on timber/top boards; `metal` bolts                                                                                                                           |
| Swing set, ropes, seats, seesaw, handles/grips (`Playground`)                                           | Flat painted metal, wood, and rubber colors                                        | High                | `metal` frames/ropes/fasteners with per-role metalness; `wood` seesaw plank/footrests; `metal` with metalness 0.05 on rubber-like seats/grips                        |
| Three GLB benches and procedural fallback (`StreetFurniture`)                                           | `bench.glb`, one `Wood` material, **no UVs**; procedural wood/metal fallback       | High                | Generate deterministic UVs once, then `wood` on the GLB; procedural fallback receives `wood` and `metal`; no model replacement or transform change                   |
| Four street lamps (`StreetFurniture`)                                                                   | Flat dark metal and emissive lenses                                                | High                | `metal` bases/poles/cages/caps/finials; `carPaint` textured emissive lenses; existing point-light budget unchanged                                                   |
| Four flower beds and building planters (`StreetFurniture`, `Cafe`, `Residence`, `House`)                | Flat masonry pots/rims and soil                                                    | Medium              | `masonry` pots/rims; `soil` exposed earth                                                                                                                            |
| Decorative shrubs, planter leaves, window-box flowers (`StreetFurniture`, `Cafe`, `Residence`, `House`) | Flat icosahedron/sphere clusters                                                   | Medium              | `garden` opaque leaf-surface albedo plus shared foliage normal/roughness, current per-cluster palette                                                                |
| Nine trees/seven bushes (`Nature`, `Foliage`)                                                           | Existing bark/leaf photos; opaque palette cores                                    | High                | Keep bark/cards/LOD/shadows; apply `garden` to opaque cores so far LOD is also textured                                                                              |
| 112 instanced flowers and 160 grass tufts (`Nature`, `StreetFurniture`)                                 | Flat instanced stem/head/center/cone materials                                     | Medium              | `garden` with existing per-instance flower/grass colors; retain three flower draws and one grass draw                                                                |
| Four procedural cars (`TrafficCars`)                                                                    | Existing photo paint; flat glazing, tires/dark trim, chrome, lights                | Medium              | Keep paint; `carPaint` glass/lights; `metal` tires/dark trim/chrome; exactly the existing six instanced batches                                                      |
| Café sign lettering and other drei `Html` content                                                       | DOM `CAFÉ` and cup symbol over a flat sign                                         | Low but readable    | `wood` sign backing; typography, placement, and the permitted CAFÉ/emoji copy exception unchanged                                                                    |
| Lighting/HDRI (`Lighting`)                                                                              | Existing 1K CC0 environment                                                        | Whole scene         | Unchanged; no new environment map or effect                                                                                                                          |
| Characters and HUD (`Characters`, `ui/**`)                                                              | Existing character GLB/materials and DOM UI                                        | Foreground          | Explicitly excluded by the task; no character or HUD material/copy change                                                                                            |

### 2.4 Fixed construction decisions

1. **Seven PBR groups plus one garden albedo are sufficient.** Roof and wood receive 1K/512
   variants; masonry, metal, fabric, soil, and sand are 512-only; garden adds one opaque 512 albedo
   and shares TASK-016 foliage data maps. Existing facade, pavement, bark, car paint, grass, and
   foliage are reused instead of downloading duplicate sets.
2. **No downloaded prop model is authorized.** The existing handles are only a few pixels at the
   normal orthographic zoom, so the inspected ShareTextures door-handle model cannot produce a
   meaningful visible benefit relative to its GLB/textures, UV/fitting work, triangles, and draw
   calls. The existing handle geometry receives `metal`. The same reasoning rejects log/stone models.
3. **Distant houses are materials-only.** Their silhouettes already read at horizon scale. Any new
   silhouette geometry would risk the no-added-triangle rule without improving the requested surface
   fidelity.
4. **Small vegetation stays procedural in shape but not in surface.** A single opaque leaf-surface
   albedo avoids alpha-card overdraw and new shrub meshes while removing flat-color cores and petals.
5. **Fallback selection is mechanical.** A ShareTextures gate failure selects only the mapped Poly
   Haven fallback for that group. Sand is scripted-primary because its exact playground use is a
   better semantic match than the reviewed ShareTextures ground pages.

## 3. Goal

Make every visible non-character surface in the plaza and distant neighborhood read as a deliberate,
textured material at the existing isometric zoom, while retaining geometry, placements, palette,
lighting, animation, collision, and runtime contracts. Ship 24 new optimized WebP derivatives from
six manually downloaded ShareTextures groups, one scripted Poly Haven sand group, and one derivative
of the existing foliage atlas, with named fallbacks for every ShareTextures group. The result is not
a model library expansion, a photoreal character/city pivot, a new renderer, or an unbounded texture
download pass.

## 4. Functional requirements

### 4.1 Canonical material and UV rules

Create a typed scene helper, `propMaterials.ts`, containing the canonical presets below and the
coverage mapping for §2.3. Every consumer uses a preset rather than choosing ad-hoc texture
transforms. `color` remains per element and must be the current color from the scene code; no new
palette source is introduced. `roughness` is a multiplier on the sampled map and defaults to 1.
`envMapIntensity` defaults to the listed value; emissive colors/intensities remain the current values.

| Asset/preset                                   | Grayscale albedo and canonical UV transform                        | Normal / roughness / metalness                                                                                          | Use and tint rules                                                                                                                 |
| ---------------------------------------------- | ------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| `roof`                                         | Range 0.55–0.95; repeat `[2,2]`, RepeatWrapping                    | normalScale 0.65; roughness 1; metalness 0; env 0.30; flatShading true                                                  | Café `#57443d`, House `#6d4c45`, distant `#745650`; preserve roof rotation/scale                                                   |
| `wood` raw                                     | Range 0.45–0.90; repeat `[1,1]`, RepeatWrapping                    | normalScale 0.35; roughness 1; metalness 0; env 0.30                                                                    | Benches, doors, raw trim, menu/sign backing, chairs, seesaw plank/footrests; existing tints                                        |
| `wood` painted trim                            | Same URLs and repeat                                               | normalScale 0.22; roughness 1; metalness 0; env 0.30                                                                    | Painted frames, columns, fences, shutters, pergola; existing cream/coral/brown tints                                               |
| `wood` playground                              | Same URLs and repeat                                               | normalScale 0.55; roughness 1; metalness 0; env 0.25                                                                    | Sand-border timber and top boards, existing brown tints                                                                            |
| `masonry` mineral                              | Range 0.65–1.0; repeat `[2,2]`, RepeatWrapping                     | normalScale 0.55; roughness 1; metalness 0; env 0.40                                                                    | Foundations, fountain stone, chimneys, steps, pots; existing light/dark stone tints                                                |
| `masonry` glazed/painted                       | Same URLs and repeat                                               | normalScale 0.25 (lane paint 0.12); roughness 0.35 for ceramic, otherwise 1; metalness 0; env 0.35                      | Cups, saucers, plates, menu strips, marker/lane paint; current colors                                                              |
| `metal` structural                             | Range 0.55–0.95; repeat `[1,1]`, RepeatWrapping                    | normalScale 0.25; roughness 1; metalness 0.35; env 0.55                                                                 | Lamps, table/chair legs, rails, drainpipes, HVAC, supports; existing tints                                                         |
| `metal` playground/rubber                      | Same URLs and repeat                                               | normalScale 0.25; roughness 1; metalness 0.12 for frames, 0.05 for rubber-like seats/grips; env 0.45                    | Preserve coral/gold/red/dark playground and tire colors                                                                            |
| `metal` fasteners/handles/chrome               | Same URLs and repeat                                               | normalScale 0.20; roughness 0.50 for chrome, otherwise 1; metalness 0.45 fasteners, 0.55 handles, 0.70 chrome; env 0.60 | Bolts, knobs, mailbox, car rims/chrome; existing tints                                                                             |
| `fabric`                                       | Range 0.60–1.0; repeat `[3,3]`, RepeatWrapping                     | normalScale 0.35; roughness 1; metalness 0; env 0.25                                                                    | Awning/umbrella fabric with exact current cream/coral alternating tints                                                            |
| `soil`                                         | Range 0.35–0.80; repeat `[2,2]`, RepeatWrapping                    | normalScale 0.75; roughness 1; metalness 0; env 0.20                                                                    | Flower-bed soil, current `#5f4634` and planter-earth tints                                                                         |
| `sand`                                         | Range 0.65–1.0; repeat `[2,2]`, RepeatWrapping                     | normalScale 0.65 (pastry 0.20); roughness 1; metalness 0; env 0.20                                                      | Playground `#ecd9ad`; pastry `#d9a45f`                                                                                             |
| `garden`                                       | Existing normalized leaf luma; repeat `[1,1]`, ClampToEdgeWrapping | normalScale 0.35; roughness 1; metalness 0; env 0.20                                                                    | Opaque shrub/canopy cores, flower stems/heads/centers, grass tufts; existing per-instance palettes; alphaTest 0, transparent false |
| existing `facade`                              | Existing range/map; repeat `[2,2]`                                 | normalScale 0.45; roughness 1; metalness 0                                                                              | Existing three hero walls plus all twelve distant wall boxes with their current colors                                             |
| existing `pavement`                            | Existing range/map; repeat `[1,1]`                                 | normalScale 0.55; roughness 1; metalness 0.02                                                                           | Curbs, path borders, outer sidewalks; current beige/gray tints                                                                     |
| existing `carPaint` glass/lens                 | Existing clean crop; repeat `[1,1]`, ClampToEdgeWrapping           | normalScale 0.03; roughness 0.25 for glass and 0.75 for emissive lenses; metalness/emissive current                     | All window/door/car glazing and lamp/headlight/taillight lenses; no transmission or transparent sorting added                      |
| existing `bark` / `foliage` / `grass` / `road` | Existing transforms                                                | Existing values                                                                                                         | TASK-016 behavior is unchanged                                                                                                     |

Additional rules:

1. No consumer may override the repeat or wrapping associated with a shared URL. Tints, normal
   scale, roughness multiplier, metalness, env intensity, emissive values, and per-instance colors
   may differ without cloning a texture. Long sidewalks use geometry-generated UVs like the existing
   road, not a second repeat. A test must detect any preset that disagrees with its asset's canonical
   repeat/clamp setting.
2. Existing primitive UVs are reused where present. For geometry that needs physical tile sizing,
   generate UVs once from local dimensions and memoize/dispose that geometry with the current owner.
   Do not add a frame-loop UV or texture traversal.
3. `bench.glb` has no UVs. Add a pure `ensureBoxUVs(geometry, tileSize=0.75)` helper that chooses the
   dominant axis from each vertex normal, projects local positions into two axes, and writes UVs in
   tile units. It runs only when `uv` is absent, is idempotent when shared by three clones, preserves
   position/normal/index data and bounds, and creates no per-instance geometry copy. The GLB cache
   retains ownership of the augmented shared geometry. The bench gets `wood` raw with metalness 0;
   no fictitious metal split is inferred from its single material.
4. Roofs keep their existing cone/box geometry, flat-shaded silhouette, orientation, and scale.
   Glass remains opaque as in the baseline. Water keeps the existing shared 256 normal texture,
   offsets, transparency, opacity, and `useFrame` motion; ripple materials gain that same normal map
   with normalScale 0.10 and no additional texture.
5. No height, AO, metallic, opacity, specular, or displacement source map is committed or wired into
   a second loader path. Only albedo, OpenGL +Y normal, and roughness enter the PBR variants. AO and
   height may be inspected for source understanding but are not used as substitutes for roughness.
6. Extend `UsePBRMaterialOptions` only with `roughness` (default 1), `emissive`,
   `emissiveIntensity` (default 1), and `flatShading` (default false). Existing callers and defaults
   must remain behaviorally unchanged. Do not add a second material loader.

### 4.2 Geometry, instancing, and draw-call rules by group

1. This task replaces materials and UVs only; it does not add geometry. Full-scene triangle deltas
   must be exactly zero at every tier against the matched post-TASK-016 snapshot. No optional model,
   bevel, subdivision, silhouette, shrub card, or distant-house detail mesh may be added.
2. `TrafficCars` retains exactly six instanced draws (paint, glazing, dark, chrome, headlights,
   taillights), the existing geometry set, per-instance paint colors, motion, and shadow flags.
   Material changes must not instantiate per-car materials or meshes.
3. `Foliage` retains its trunk/branch/core/card draws, the Medium shadow proxy, LOD counts,
   hysteresis, placements, and per-instance colors. Only core material content changes. Flower
   instances retain stem/head/center draws; grass tufts retain one draw.
4. Benches retain their three GLB instances and existing procedural fallback. Lamps, café furniture,
   playground parts, planters, houses, fountain parts, and distant houses retain their current mesh
   counts and placements. `ParkedPBRMaterial` remains renderless and therefore adds no draw.
5. Distant houses are not rebuilt or re-instanced for its own sake. Their existing five meshes per
   house may be shared-material consumers, but no geometry or transform is changed. Across the full
   scene, after-calls must be less than or equal to before-calls on every tier; any batching
   improvement is incidental, not required.
6. There is no downloaded GLB, mesh decoder, new animation, collider, light, particle, material
   clone per frame, or React state write in `useFrame`.

### 4.3 Closed primary source allowlist

Only the following sources are authorized. All ShareTextures entries link to **asset pages**, never
direct files. “Maps shown” records the page-read evidence, not a promise about the downloaded ZIP.
The site generally advertises up to 4K, but the operator selects the **1K** set only; Fabric 175's
previews explicitly show 1K. Every listed ShareTextures page displayed a CC0 link to the terms on
2026-12-08. Required runtime maps are always basecolor/diffuse, normal, and roughness; height/AO are
optional intake-only maps. If a page's actual download lacks a required map, §4.4 applies.

| Group     | Exact primary asset page and credited author                                                                                             | Maps shown on the page / resolution evidence                                                                            | Intended reuse                                                                               |
| --------- | ---------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------- |
| `roof`    | **Roof 10**, processing M.Tolga Arslan; photography Ozgen Karagol Arslan — `https://www.sharetextures.com/textures/roof/roof-10`         | AO, basecolor, height, mask, metallic, normal, roughness; CC0 link; clean Spanish clay; site offers up to 4K, choose 1K | Café/House/porch/twelve distant roofs                                                        |
| `wood`    | **Anigre 1**, processing M.Tolga Arslan; photography Ozgen Karagol Arslan — `https://www.sharetextures.com/textures/wood/anigre-1`       | Basecolor, normal, roughness, height, AO; CC0/seamless tags and page states 4K, choose 1K                               | Furniture, doors, trim, shutters, playground timber, menu/sign backing                       |
| `masonry` | **Plaster 51**, processing M.Tolga Arslan — `https://www.sharetextures.com/textures/plaster/plaster-51`                                  | Height, basecolor, roughness, normal; CC0 link; off-white matte mineral surface; choose 1K                              | Foundations, fountain, planters, ceramic/painted mineral details                             |
| `metal`   | **Iron 1**, processing M.Tolga Arslan — `https://www.sharetextures.com/textures/metal/iron-1`                                            | Basecolor, height, metallic, normal, roughness; CC0 link; matte brushed iron; choose 1K                                 | Lamps, rails, furniture frames, playground, HVAC, hardware, car trim/chrome                  |
| `fabric`  | **Fabric 175**, processing M.Tolga Arslan; photography Ozgen Karagol Arslan — `https://www.sharetextures.com/textures/fabric/fabric-175` | AO, basecolor, height, normal, roughness; map previews explicitly marked 1K and page says up to 4K                      | Awning and umbrella linen with palette tints                                                 |
| `soil`    | **Ground 18**, processing M.Tolga Arslan — `https://www.sharetextures.com/textures/ground/ground-18`                                     | AO, height, basecolor, normal, roughness; CC0 link; seamless brown soil; choose 1K                                      | Flower-bed and planter soil                                                                  |
| `sand`    | **Playground Sand**, eye-candy.xyz — `https://polyhaven.com/a/playground_sand`                                                           | AO, diffuse, displacement, OpenGL normal, roughness; 1K JPG URLs in §4.4; CC0                                           | Playground sand and tiny pastry surface                                                      |
| `garden`  | **Leaf Set 001**, ambientCG — `https://ambientcg.com/a/LeafSet001`                                                                       | Existing TASK-016 512 color/alpha, NormalGL, roughness files already shipped                                            | Opaque leaf surface for decorative shrubs, canopy cores, flowers, and grass; no new download |

The reviewed Concrete 20/27 and Ground Dirt 3 pages are **not** allowlisted: their previews showed
specular rather than a confirmed roughness map. They must not be substituted or have specular
reinterpreted as roughness. The inspected Door Handle 1 page is not allowlisted because §2.4 rejects
models on visible-benefit grounds.

### 4.4 Closed scripted-provider fallback mapping

A ShareTextures source that fails any intake gate falls back as a whole group to the corresponding
Poly Haven source below. The operator records the original asset-page URL and machine-readable
reason; the group never mixes ShareTextures and fallback maps. The scripted fetcher may access only
`dl.polyhaven.org` for this task (and `ambientcg.com` only if regenerating the existing Leaf Set 001,
which is not required). It must never contact `sharetextures.com`.

| Group                            | Approved fallback source page                                                                                             | Exact 1K diffuse / OpenGL-normal / roughness URLs                                                                                                                                                                                                                                                                                |
| -------------------------------- | ------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `roof`                           | **Roof Tiles**, Stephan Seeliger — `https://polyhaven.com/a/roof_tiles`                                                   | `https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/roof_tiles/roof_tiles_diff_1k.jpg`<br>`https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/roof_tiles/roof_tiles_nor_gl_1k.jpg`<br>`https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/roof_tiles/roof_tiles_rough_1k.jpg`                                     |
| `wood`                           | **Wooden Planks**, Charlotte Baglioni (photography), Dario Barresi (processing) — `https://polyhaven.com/a/wooden_planks` | `https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/wooden_planks/wooden_planks_diff_1k.jpg`<br>`https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/wooden_planks/wooden_planks_nor_gl_1k.jpg`<br>`https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/wooden_planks/wooden_planks_rough_1k.jpg`                   |
| `masonry`                        | **Stone Tile Wall**, Charlotte Baglioni — `https://polyhaven.com/a/stone_tile_wall`                                       | `https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/stone_tile_wall/stone_tile_wall_diff_1k.jpg`<br>`https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/stone_tile_wall/stone_tile_wall_nor_gl_1k.jpg`<br>`https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/stone_tile_wall/stone_tile_wall_rough_1k.jpg`       |
| `metal`                          | **Blue Metal Plate**, Rob Tuytel — `https://polyhaven.com/a/blue_metal_plate`                                             | `https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/blue_metal_plate/blue_metal_plate_diff_1k.jpg`<br>`https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/blue_metal_plate/blue_metal_plate_nor_gl_1k.jpg`<br>`https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/blue_metal_plate/blue_metal_plate_rough_1k.jpg` |
| `fabric`                         | **Rough Linen**, Rico Cilliers (processing), colormass (photography) — `https://polyhaven.com/a/rough_linen`              | `https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/rough_linen/rough_linen_diff_1k.jpg`<br>`https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/rough_linen/rough_linen_nor_gl_1k.jpg`<br>`https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/rough_linen/rough_linen_rough_1k.jpg`                               |
| `soil`                           | **Dirt**, Charlotte Baglioni — `https://polyhaven.com/a/dirt`                                                             | `https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/dirt/dirt_diff_1k.jpg`<br>`https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/dirt/dirt_nor_gl_1k.jpg`<br>`https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/dirt/dirt_rough_1k.jpg`                                                                         |
| `sand` (primary, not a fallback) | **Playground Sand**, eye-candy.xyz — `https://polyhaven.com/a/playground_sand`                                            | `https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/playground_sand/playground_sand_diff_1k.jpg`<br>`https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/playground_sand/playground_sand_nor_gl_1k.jpg`<br>`https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/playground_sand/playground_sand_rough_1k.jpg`       |

For the `metal` fallback only, crop all three maps to `(320,256,704,640)` before resizing, exactly
as TASK-016's clean car-paint region, to avoid panel seams. Other fallbacks use the whole image.
Provider licenses and asset pages must be rechecked immediately before scripted download. If a
scripted source is unavailable, is no longer CC0, or lacks its three named maps, implementation stops
for Orchestrator review; no fourth provider or unlisted substitute is allowed.

### 4.5 Mandatory manual ShareTextures intake procedure

The operator, not an agent script, performs ShareTextures contact through a real interactive browser.
No browser automation, download manager, copied direct-file URL, API call, console fetch, Patreon,
Google Drive, account, or hotlink is part of this procedure. The local cache is outside the
repository and container context; the canonical example is `/tmp/opencode/task017-assets`.

1. **Establish the source decision record.** Create `source-selection.json` in the cache with one
   entry per group: `group`, `selectedProvider`, `assetPage`, `status` (`pending`, `selected`,
   `fallback`), `fallbackReason`, `retrievedAt`, `cc0ReviewedAt`, `termsReviewedAt`,
   `downloaderNote`, and `receivedFiles: []`. Do not put a person's name, email, browser profile,
   cookie, or direct file URL in it.
2. **Perform one live UI verification before other ShareTextures downloads.** Manually open the
   Anigre 1 page, then the current ToS and license pages. Confirm the visible title, CC0 indication,
   a working ordinary site download control, a 1K option, the expected basecolor/normal/roughness
   maps, and that no registration/payment/Patreon/Google Drive is required. If no interactive browser
   is connected, record `browser-unavailable` and select every §4.4 fallback without attempting a
   script against ShareTextures. If the test page is login-gated/paywalled, record the reason and
   apply the same all-ShareTextures fallback policy.
3. **Download each selected ShareTextures group manually, one at a time.** Open its exact §4.3 page,
   recheck its CC0 indication and the current terms, choose the ordinary 1K download, and save only
   into `sharetextures/<group>/` under the cache. Do not select “easy download,” early access,
   Patreon, a cloud mirror, a 2K/4K pack, or an asset from a similar-assets list. Record the actual
   UTC download date, page URL, selected resolution, map list, and a downloader note such as
   `Manual interactive browser download from the asset page; no login, Patreon, API, or direct-link
redistribution.` Never backdate or call a cache copy a new retrieval.
4. **Inventory what was actually received.** For every file record basename, byte count, and SHA-256
   in `receivedFiles`; also record ZIP member names when applicable. Keep the originals unchanged.
   Do not open/run `.blend`, `.usdc`, `.mtlx`, `.tres`, executables, HTML, SVG, scripts, shortcuts,
   or linked content. If the download is a ZIP, the offline utility — not the operator's archiver —
   reads only allowed image members into memory; nothing is executed or extracted as a project.
5. **Apply stop/fallback conditions immediately.** A group falls back when its page is unavailable,
   CC0 is absent or changed, login/payment/Patreon/Drive is required, the 1K option or one required
   map is missing, the normal convention cannot be established, the archive is encrypted/corrupt or
   contains an unexpected member, or the file fails structural validation. A terms change that
   removes modification/distribution permission stops all ShareTextures intake and selects every
   fallback. Record the reason and remove that group from the ShareTextures conversion set. No
   alternate ShareTextures page is chosen.
6. **Fetch sand and any selected fallbacks through the separate scripted fetcher.** It reads only
   the literal §4.4 URLs, writes into `scripted/<group>/`, verifies HTTPS/host/content length, and
   records actual retrieval dates and hashes in the source decision record. It cannot contact
   ShareTextures or follow redirects to another host. Poly Haven's license and the asset page must be
   reviewed on the actual download date.
7. **Freeze selection before conversion.** Every group must be marked either `selected` with a
   complete provenance record or `fallback` with a reason and complete scripted record. The offline
   converter must fail on a pending/ambiguous group, a ShareTextures direct URL, missing retrieval
   date, missing downloader note, or a hash mismatch. The sanitized selection/provenance reports are
   later copied to `docs/reviews/TASK-017/`; raw files remain outside Git.

### 4.6 Offline conversion and exact derivative plan

Add two opt-in host utilities with separate trust responsibilities:

- `scripts/fetch-prop-fidelity-scripted.py` performs only §4.4 scripted downloads into a
  caller-selected `--source-dir`; it never converts assets and never contacts ShareTextures.
- `scripts/prepare-prop-fidelity-assets.py` has a required `--source-dir` manual-drop contract and
  **no network access at all**. It reads only the local source selection and files, plus the shipped
  foliage albedo for `garden`. It never imports or invokes a network client, installs packages, or
  reads arbitrary paths outside the declared source dirs/repository source. Python 3/Pillow remains
  a preparation-only host tool; neither utility is needed to build/run the committed outputs.

Canonical conversion command after intake:

```sh
python3 scripts/prepare-prop-fidelity-assets.py \
  --source-dir /tmp/opencode/task017-assets \
  --output apps/web/public/assets/textures \
  --provenance docs/reviews/TASK-017/asset-provenance.json \
  --confirm-cc0-review YYYY-MM-DD
```

`YYYY-MM-DD` is the actual review date, not a skipped check. The utility prints group/file/total
bytes and fails closed on caps or missing evidence. General recipe: verify before conversion;
Lanczos resize; WebP quality 88 albedo, 95 normal, 90 roughness, method 6; strip EXIF/ICC/text; write
SHA-256, dimensions, and bytes. Palette-controlled albedo uses Rec.709 luma and maps the 5th–95th
percentile to §4.1's range with equal R/G/B. Data maps stay linear and normals stay OpenGL +Y. If a
source is explicitly DirectX-normal-only, invert the green channel once and record it; an unknown or
visibly inverted convention triggers fallback rather than an artistic guess.

Roof and wood each have a 1K variant with 1024 albedo plus shared 512 normal/roughness, and a 512
variant with 512 albedo plus those same data files. Masonry/metal/fabric/soil/sand are 512-only and
use existing 2K→1K→512 selection fallback for every tier. Garden has one new opaque 512 albedo and
references the existing foliage normal/roughness URLs with identical clamp/repeat settings.

| Group (file count) | Exact committed files under `apps/web/public/assets/textures/`                                                                             | Transformation and hard cap                                                                                                                                                                                                                                  |
| ------------------ | ------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `roof` (4)         | `roof/clay_roof_albedo_1024.webp`, `roof/clay_roof_albedo_512.webp`, `roof/clay_roof_normal_512.webp`, `roof/clay_roof_roughness_512.webp` | §4.3 primary or §4.4 fallback; grayscale 0.55–0.95; **917,504 B**                                                                                                                                                                                            |
| `wood` (4)         | `wood/fine_wood_albedo_1024.webp`, `wood/fine_wood_albedo_512.webp`, `wood/fine_wood_normal_512.webp`, `wood/fine_wood_roughness_512.webp` | Primary/fallback; grayscale 0.45–0.90; **917,504 B**                                                                                                                                                                                                         |
| `masonry` (3)      | `masonry/mineral_plaster_albedo_512.webp`, `masonry/mineral_plaster_normal_512.webp`, `masonry/mineral_plaster_roughness_512.webp`         | Primary/fallback; grayscale 0.65–1.0; **524,288 B**                                                                                                                                                                                                          |
| `metal` (3)        | `metal/brushed_metal_albedo_512.webp`, `metal/brushed_metal_normal_512.webp`, `metal/brushed_metal_roughness_512.webp`                     | Primary/fallback; fallback-only clean crop; grayscale 0.55–0.95; **393,216 B**                                                                                                                                                                               |
| `fabric` (3)       | `fabric/linen_albedo_512.webp`, `fabric/linen_normal_512.webp`, `fabric/linen_roughness_512.webp`                                          | Primary/fallback; grayscale 0.60–1.0; **393,216 B**                                                                                                                                                                                                          |
| `soil` (3)         | `soil/brown_soil_albedo_512.webp`, `soil/brown_soil_normal_512.webp`, `soil/brown_soil_roughness_512.webp`                                 | Primary/fallback; grayscale 0.35–0.80; **393,216 B**                                                                                                                                                                                                         |
| `sand` (3)         | `sand/playground_sand_albedo_512.webp`, `sand/playground_sand_normal_512.webp`, `sand/playground_sand_roughness_512.webp`                  | Scripted primary; grayscale 0.65–1.0; **393,216 B**                                                                                                                                                                                                          |
| `garden` (1)       | `garden/leaf_surface_albedo_512.webp`                                                                                                      | From shipped `foliage/leaf_cluster_albedo_alpha_512.webp`: fill every transparent/semitransparent pixel by deterministic nearest originally opaque RGB until opaque, preserve the existing normalized luma, set alpha 255; no second download; **262,144 B** |
| **Total (24)**     | **44 baseline + 24 = 68 shipped asset files**                                                                                              | **4,194,304 B net maximum**                                                                                                                                                                                                                                  |

Garden's output is RGB/opaque, not an alpha card. Its manifest variant reuses
`foliage/leaf_cluster_normal_512.webp` and `foliage/leaf_cluster_roughness_512.webp`; those two files
remain attributed to the existing foliage group and are counted only once in inventory and memory.

### 4.7 Input validation and archive safety contract

Both preparation utilities and the offline converter treat all downloaded content as untrusted:

1. Accept only JPEG, PNG, WebP, or ZIP input expected by the selected source record. Verify RIFF/WebP
   chunk bounds, JPEG structure/truncation, PNG signature/decode, dimensions, and a full Pillow
   decode. Reject HTML/XML/SVG mislabeled as images, animated images, unexpected color modes that
   cannot be converted deterministically, and dimensions below 1024 for primary/fallback sets.
2. A ZIP must pass `is_zipfile`, have no encryption, absolute paths, drive letters, `..`, backslash
   traversal, symlinks, nested archives, duplicate case-insensitive names, or more than 16 members.
   Only the named basecolor/diffuse, normal, roughness and optional height/AO image members are read
   into memory. **Every other member is unexpected and fails the group**, including `.blend`, USD,
   MaterialX, `.tres`, scripts, previews, or documentation. Each image member is limited to 64 MiB
   compressed and 256 MiB total uncompressed per archive; reject implausible expansion ratios and
   image pixel bombs before full decode. Nothing is executed or extracted to a project directory.
3. Source paths must be ordinary files beneath the declared cache, with symlinks rejected. Raw files
   never enter `apps/web/public`, `assets-src`, Git, evidence, or the container context. Outputs are
   written only to the exact §4.6 paths and must decode again successfully.
4. The offline converter must pass a no-network test that disables socket creation. The scripted
   fetcher rejects non-HTTPS URLs, nonlisted hosts, cross-host redirects, content over 64 MiB per
   file, and partial/hash-mismatched writes; writes are atomic within the cache.
5. Any structural failure selects the mapped fallback for a ShareTextures group or stops an already
   scripted group. A malformed fallback is never “fixed” by picking a different asset.

### 4.8 Applying and staging every material subsystem

1. Register `roof`, `wood`, `masonry`, `metal`, `fabric`, `soil`, `sand`, and `garden` in
   `ASSET_ENTRIES`, `ALL_ASSET_ENTRIES`, and `ASSET_MANIFEST.textures`. Use the exact §4.6 paths and
   canonical repeat/clamp values. Existing resolution selection and anisotropy are reused; albedo is
   sRGB and normal/roughness linear on every consumer.
2. Every new or newly mapped photographic subsystem uses `ParkedPBRMaterial`: roofs, wood/trim,
   masonry/fountain/ceramics, metal, fabric, soil, sand, garden, distant-house materials, ground
   borders, traffic non-paint batches, and carPaint-based glass/lenses. The existing procedural or
   flat material for that exact subsystem stays attached during initial staging and target-tier
   staging. Readiness occurs only after the selected URLs preload and `gl.initTexture` completes.
3. On tier change, the previous material remains visible until the target material reports ready;
   only then is the old loader unmounted and its per-URL users released. A failed target keeps the
   previous material and reports only its local error. Reset identity includes asset ID, semantic
   preset, and selected resolution. No visible material may initiate an unpreloaded `useTexture`
   request, and no blanket scene Suspense is added.
4. Fallbacks are subsystem-local: shingle/flat roof for roof; current wood/tint for wood; procedural
   stone/flat mineral for masonry; current flat metal for metal; flat stripe colors for fabric;
   current soil color for soil; procedural plaster-sand for sand; palette cores/flowers for garden;
   current flat glazing/lenses for carPaint-derived treatments. A failure never removes a whole
   building, all vegetation, all cars, `PlazaScene`, HUD, or room connection.
5. Memoize material and geometry ownership. Dispose owned materials/geometries on unmount, retain
   shared URL counts through the existing lifetime registry, and never call whole-asset retirement
   during an ordinary tier swap. The garden data URLs have additional users and must survive until
   the last foliage or garden consumer releases them.

### 4.9 Manifest provenance, verifier, and hard budgets

1. Extend `AssetAttribution` with optional fields:
   - `provider`: `'ShareTextures' | 'Poly Haven' | 'ambientCG'`;
   - `intakeMethod`: `'manual-browser' | 'scripted-download' | 'repository-derived'`;
   - `downloaderNote`: a sanitized explanation required for every ShareTextures entry;
   - `receivedFiles`: sanitized source basenames, bytes, and SHA-256 values required for every
     ShareTextures entry (ZIP member details may be nested but contain no local paths);
   - `fallbackFrom`: optional original ShareTextures asset-page URL and a separate
     `fallbackReason`, required when a fallback was used.
2. For ShareTextures entries, `sourceUrl` is the exact §4.3 page, `retrievedAt` is the real UTC
   download date, license is `CC0 1.0` with the canonical deed, and `downloadUrls` is **forbidden**.
   For scripted entries, exact §4.4 `downloadUrls` and actual retrieval dates are mandatory. Garden
   uses `repository-derived`, retains the original Leaf Set 001 source/download provenance and
   2026-12-08 retrieval, and records the shipped derivative as its input. Modifications always
   include source crop (if any), grayscale range, normal handling, resizing, alpha handling, and
   WebP encoding.
3. Extend `verify-assets.mjs` without weakening existing checks:
   - `MAX_TOTAL_BYTES = 20_524_092`, `BASELINE_BYTES = 14_261_218`, and
     `MAX_NET_INCREASE_BYTES = 4_194_304`; per-file cap remains 5 MiB;
   - require exactly **68 unique files**, with every §4.6 and pre-existing path present exactly once
     on disk and no unlisted file;
   - preserve TASK-016 group caps and add the eight §4.6 caps; report each group and net increase;
   - inspect/hash each unique path once even though garden shares two foliage paths; do not
     double-count cross-entry shared URLs in file count, bytes, or group totals;
   - require provenance for all photographic entries and enforce the provider-specific rules above,
     including received-file hashes, manual dates/notes, fallback reasons, and exact allowlist pages;
   - reject any ShareTextures `downloadUrls` value or direct asset-file URL in the manifest, notices,
     or provenance. Asset-page/ToS/license URLs are allowed; raw `images.sharetextures.com` or other
     direct-file hosts are not;
   - continue signature/dimension/power-of-two/alpha checks, require opaque RGB for the garden file,
     reject raw JPG/PNG/ZIP public sources and all new model files, and retain raw-source ignore and
     extension checks.
4. Byte arithmetic is strict:

   - Approved absolute cap: `16,329,788 + 4,194,304 = 20,524,092 B`.
   - Post-TASK-016 baseline plus this task's net envelope:
     `14,261,218 + 4,194,304 = 18,455,522 B`.
   - Therefore the effective total after this task is at most **18,455,522 B**, which leaves
     `20,524,092 − 18,455,522 = 2,068,570 B` unused under the approved absolute cap.
   - The eight group caps sum to exactly **4,194,304 B**; no group may borrow another's cap.

5. Expected texture-memory arithmetic uses `ceil(width × height × 4 bytes × 4/3)` per texture and
   de-duplicates shared URLs:

   - one 512 RGBA8+mip texture = **1,398,102 B** (1.333333969 MiB);
   - one 1024 RGBA8+mip texture = **5,592,406 B** (5.333333969 MiB);
   - one three-map 512 set = **4,194,306 B** (4.000001907 MiB);
   - one 1024-albedo + two 512-data set = **8,388,610 B** (8.000001907 MiB);
   - Low: seven 512 sets + one garden albedo =
     `7 × 4,194,306 + 1,398,102 = 30,758,244 B = 29.333347 MiB`;
   - Medium/High/Ultra: two full roof/wood sets + five 512 sets + one garden albedo =
     `2 × 8,388,610 + 5 × 4,194,306 + 1,398,102 = 39,146,852 B = 37.333347 MiB`;
   - expected full-scene totals after TASK-017 are approximately **146.00 MiB Low** and
     **180.00 MiB Medium+** after adding these nets to the rounded TASK-016 values.

6. Hard texture caps are **32 MiB net on Low**, **40 MiB net on Medium/High/Ultra**, and **76 MiB
   net transient during a tier swap**. The transient ceiling exceeds twice the expected Medium+
   payload (`2 × 39,146,852 = 78,293,704 B = 74.666695 MiB` is not the cap; the cap is
   `76 × 1,048,576 = 79,691,776 B`) and includes the ceiling arithmetic conservatively even though
   shared data maps should reduce actual duplication. These are RGBA8-equivalent estimates, not
   claims about physical driver VRAM.

### 4.10 Development probe and evidence instrumentation

1. Extend `?assetProbe=1` with production-preset material swatches for all seven PBR groups and
   garden, one UV-correct actual bench, a decorative garden shrub, and the updated actual car/tree.
   Use `propMaterials.ts` and the production bench UV helper, not a second set of material values or
   a duplicate shrub implementation. The initial camera `[4.4,3.1,5.6]`, target `[0,0.9,0]`, and
   existing views remain unless a new named `props` view is added for the swatches.
2. Decode every one of the 24 new files and report that TASK-017 subset separately from the 48
   total WebPs now shipped across TASK-016+TASK-017. Report all loader errors, selected variants,
   unique dimensions, calls/triangles, and separate full-scene versus decode-all RGBA8 estimates.
   The existing development snapshot automatically enumerates the new manifest keys; do not add a
   second production global.
3. Extend `?debugFps=1` evidence only if needed to identify the coverage preset associated with a
   material sample. Texture traversal remains on demand after load/tier change, never per frame.
4. Keep every addition behind `import.meta.env.DEV`. No new query parameter, player label, setting,
   production diagnostic, or i18n string is introduced.

## 5. Non-functional requirements

- **Zero cost and no new dependencies.** No npm package or lockfile change, paid asset/account,
  Patreon flow, card-required tool, KTX2/transcoder, Draco/meshopt decoder, Git LFS, CDN service, or
  deployment service. Python/Pillow is an existing opt-in host tool only; committed outputs build
  without it.
- **No runtime third-party network.** Every new image is same-origin WebP under
  `apps/web/public/assets/`; no texture/model travels through WebSockets. The operator's browser is
  the only ShareTextures contact. The offline converter has no network capability.
- **Frame-time budget.** On the same Intel Raptor Lake-S UHD (or a documented equivalent integrated
  GPU), Chromium, 1440×900 CSS, deviceScaleFactor 2, adapter `integrated`, and no competing browser,
  run three 30-second production baseline and three after runs per tier against the merged TASK-016
  commit. Medium median average FPS is at least 30; increases in average frame time and p50 are at
  most 1.0 ms each and p95 at most 2.0 ms. Every other tier has average-frame-time and p50
  regressions at most 1.5 ms. No new console error is allowed; existing High/Ultra misses remain
  visible in the report.
- **Texture-memory budget.** Net estimated growth is at most 32 MiB Low, 40 MiB Medium/High/Ultra,
  and 76 MiB transient. It must return to steady values after 20 Low↔Ultra swaps. Raw texture-object
  drift is reported separately from scene-attached estimates and compared with the same baseline
  lifecycle behavior.
- **Rendering budget.** Net full-scene draw calls do not increase at any tier and net triangles are
  exactly zero. Cars remain six calls; existing foliage/flower/grass instancing and the Medium proxy
  remain intact. DPR and every `GraphicsConfig` value remain unchanged.
- **Reliability.** Missing/corrupt assets affect only their local subsystem and show the old
  procedural/flat material. Repeated tier changes, probe entry/exit, remounts, blocked requests, and
  WebGL restoration cannot accumulate materials/textures or expose scene-wide blanking.
- **Determinism.** Source selection, crops, luma conversion, UV generation, garden fill, output
  paths/hashes, material presets, and benchmarks are reproducible. No random per-frame selection or
  traffic/water/swing behavior change is allowed.
- **Compatibility.** Strict TypeScript, existing Three/R3F loaders, WebP only for new images, and no
  browser-only import into Workers/shared packages. Preparation and verification work in paths with
  spaces. No 2K/4K output, KTX2, new environment map, or post-processing change.
- **Visual accuracy.** Keep the existing color per element, controlled normal strength, warm light,
  proportions, and stylized silhouettes. No gritty rust/crack substitution, logo, identifying text,
  personal data, or reference-game pixels may be introduced.
- **Accessibility and i18n.** No player-facing controls or copy are added and no i18n key changes.
  Existing Spanish default, English completeness, reduced-motion behavior, and HUD accessibility are
  unchanged. Development-only English diagnostics are not player copy.
- **Security and authority.** No client input, endpoint, admission, position, economy, inventory,
  ownership, reward, database, migration, or RLS contract changes. `PROTOCOL_VERSION` remains 1 and
  server authority is untouched.
- **Maintainability and reviewability.** Pure UV/preset/selection logic has narrow unit tests. The
  reviewer receives exact source-selection evidence, commands/results, renderer strings, matched
  screenshots, counts, hashes, and limitations. Screenshots are never presented as FPS proof.

## 6. Out of scope

- Photoreal/replacement characters, character materials, animations, appearance contracts, or skin
  texture changes.
- Downloaded door handles, logs, stones, buildings, vehicles, vegetation, or any other new GLB/model;
  model conversion, decimation, Draco/meshopt, and new decoder work.
- Distant-house geometry rebuilds, furniture/placement changes, new foliage cards, subdivisions,
  colliders, interiors, driving, gameplay, or new interactables.
- Automated/scripted/bulk ShareTextures access, API use, hotlinking, direct-download redistribution,
  Patreon/Google-Drive flows, accounts, other providers, and redistribution of raw sources.
- 2K/4K committed images, KTX2/Basis, environment maps, post-processing changes, new graphics
  settings, and canonical art-direction edits.
- HTTP routes, WebSocket messages, Durable Objects, Supabase migrations/RLS, game stores, controls,
  HUD copy/layout, and i18n dictionaries.
- `GameCanvas.tsx`, `AssetErrorBoundary.tsx`, and `GraphicsConfig.ts` redesign or retuning.
- Deployment workflows, hosted asset migration, R2, Git LFS, provider configuration, and any
  production deployment.
- Editing `docs/LIFE_SIMULATOR_AI_ARCHITECTURE.md`, `docs/art-direction.md`, `docs/reference/**`, or
  older historical specifications/reviews. Further geometry fidelity or source substitution requires
  another approved task.

## 7. Affected modules and files

### New files

| Path                                               | Purpose                                                                                 |
| -------------------------------------------------- | --------------------------------------------------------------------------------------- |
| `apps/web/src/game/scene/propMaterials.ts`         | Canonical material presets, coverage mapping, and shared transform contracts            |
| `apps/web/src/game/scene/propMaterials.test.ts`    | Coverage, repeat/clamp, tint/material option, and no-conflict tests                     |
| `apps/web/src/game/scene/geometryUV.ts`            | Pure deterministic UV generation, including idempotent missing-bench-UV support         |
| `apps/web/src/game/scene/geometryUV.test.ts`       | Dominant-axis, tile-scale, idempotence, attribute/bounds preservation tests             |
| `scripts/fetch-prop-fidelity-scripted.py`          | Exact §4.4-only scripted intake into the external cache                                 |
| `scripts/prepare-prop-fidelity-assets.py`          | Offline-only validation, conversion, caps, and provenance                               |
| `scripts/test_prepare_prop_fidelity_assets.py`     | Python-standard-library negative/no-network/conversion tests                            |
| 24 WebP files listed in §4.6                       | Same-origin optimized roof, wood, masonry, metal, fabric, soil, sand, and garden maps   |
| `docs/adr/ADR-0005-sharetextures-manual-intake.md` | Durable provider-access/provenance decision and fallback policy                         |
| `docs/reviews/TASK-017/evidence.md`                | Commands, measurements, manual checks, limitations, and deviations                      |
| `docs/reviews/TASK-017/asset-provenance.json`      | Selected sources, dates, received-file hashes, transformations, derivative hashes/bytes |
| `docs/reviews/TASK-017/source-selection.json`      | Sanitized primary/fallback decisions and stop-condition reasons                         |
| `docs/reviews/TASK-017/review.md`                  | Independent review result (Reviewer)                                                    |

### Modified files

| Path                                                   | Change                                                                                 |
| ------------------------------------------------------ | -------------------------------------------------------------------------------------- |
| `apps/web/src/game/scene/Ground.tsx`                   | Texture remaining curb/border/marker surfaces with local fallbacks                     |
| `apps/web/src/game/scene/DistantScene.tsx`             | Materials-only distant houses, sidewalks, and lane paint                               |
| `apps/web/src/game/scene/Cafe.tsx`                     | Roof/foundation/trim/door/glass/awning/sign/planter material treatment                 |
| `apps/web/src/game/scene/Residence.tsx`                | Foundation/roof-deck/trim/rails/HVAC/doors/glass/pergola/planter treatment             |
| `apps/web/src/game/scene/House.tsx`                    | Roof/foundation/trim/shutters/doors/fence/mailbox/glass/planter treatment              |
| `apps/web/src/game/scene/Fountain.tsx`                 | Photographic masonry; shared water normal on ripple materials                          |
| `apps/web/src/game/scene/Playground.tsx`               | Sand/timber/frame/seat/seesaw material treatment                                       |
| `apps/web/src/game/scene/StreetFurniture.tsx`          | Bench UV/materials, lamps, flower beds, café furniture, menu board                     |
| `apps/web/src/game/scene/Nature.tsx`                   | Garden material for instanced flowers and grass tufts                                  |
| `apps/web/src/game/scene/Foliage.tsx`                  | Garden material on opaque canopy cores without LOD/shadow changes                      |
| `apps/web/src/game/scene/TrafficCars.tsx`              | Photographic glazing/dark trim/chrome/lights within six batches                        |
| `apps/web/src/game/loaders/usePBRMaterial.ts`          | Default-preserving roughness/emissive/flatShading options only                         |
| `apps/web/src/game/loaders/assetManifest.ts`           | Eight new entries, variants, provider/intake provenance, unique 68-file inventory      |
| `apps/web/src/game/loaders/assetManifest.test.ts`      | 68-file, variant, provider, fallback, and shared-garden-path tests                     |
| `apps/web/src/game/loaders/pbrTextureLifetime.test.ts` | Additional cross-entry foliage/garden shared-URL lifecycle cases                       |
| `apps/web/src/game/dev/AssetProbe.tsx`                 | Production-preset swatches, UV bench/garden samples, 24-file subset decode/report      |
| `scripts/verify-assets.mjs`                            | Raised absolute cap, 68 files, eight new group caps, cross-entry dedup, provider rules |
| `THIRD_PARTY_NOTICES.md`                               | Selected source/license/page/date/intake/modification/file/hash inventory              |
| `docs/adr/README.md`                                   | Index ADR-0005                                                                         |
| Documentation and historical evidence in §14           | Current behavior, budgets, test guidance, provenance, and task/review evidence         |

### Explicitly untouched

| Path / area                                                                                             | Reason                                                                                                            |
| ------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| `apps/web/src/game/GameCanvas.tsx` and `loaders/AssetErrorBoundary.tsx`                                 | Existing top-level rendering and local boundary design are consumed unchanged                                     |
| `apps/web/src/game/loaders/ParkedPBRMaterial.tsx`                                                       | Existing staging API is sufficient; no second loader                                                              |
| `apps/web/src/game/settings/GraphicsConfig.ts`                                                          | Existing tier values are consumed, not retuned                                                                    |
| `apps/web/src/game/textures.ts`                                                                         | Procedural materials remain local fallbacks and animated water source                                             |
| `apps/web/src/game/scene/trafficGeometry.ts`                                                            | Geometry, UV-bearing batches, motion, and triangle counts are already sufficient                                  |
| `apps/web/src/game/scene/PlazaScene.tsx`                                                                | Scene composition and placements do not change                                                                    |
| `apps/web/src/game/dev/FpsCounter.tsx`, `dev/renderStats.ts`                                            | Existing snapshot/counter contracts automatically include new manifest entries                                    |
| `apps/web/src/game/loaders/useAssetGLTF.ts`, `GLTFModel.tsx`                                            | Existing GLB pipeline is used only for the current bench; no new model                                            |
| `apps/api/**`, `apps/game-server/**`, `packages/game-types/**`, `packages/validation/**`, `supabase/**` | Pure client visuals; server, protocol, validation, and RLS unchanged                                              |
| `packages/game-config/**` and colliders                                                                 | Placement/gameplay geometry does not change                                                                       |
| `package.json`, workspace manifests, `pnpm-lock.yaml`, `compose.yaml`, Containerfiles                   | No dependency, script-gate, deployment, or container-architecture change                                          |
| `docs/tasks/TASK-017.md`                                                                                | Orchestrator-owned task record; the Implementer supplies evidence but does not rewrite scope/status independently |
| `docs/art-direction.md`, `docs/LIFE_SIMULATOR_AI_ARCHITECTURE.md`, `docs/reference/**`                  | Canonical visual/architecture sources are explicitly preserved                                                    |

## 8. Data and API contracts

### Runtime and network contracts

There are no HTTP, WebSocket, database, migration, RLS, persisted-player-data, or gameplay changes.
Room admission, positions, movement, economy, inventory, ownership, rewards, colliders, and
`PROTOCOL_VERSION=1` remain unchanged. Traffic and water remain decorative client animation. No
asset is sent through a socket, and runtime fetches are same-origin only.

### Asset-manifest contract

- `TextureResolution` and fallback behavior stay `'512' | '1k' | '2k'` with 2K→1K→512 selection; no
  2K file ships. Roof/wood share 512 data maps across variants. Five other PBR groups resolve to 512.
- `ASSET_MANIFEST.textures` gains `roof`, `wood`, `masonry`, `metal`, `fabric`, `soil`, `sand`, and
  `garden`. `getAssetFilePaths` may return a shared path for multiple entries;
  `getAllAssetPaths()` de-duplicates globally and returns exactly 68 paths.
- `AssetAttribution` adds the optional provider/intake fields in §4.9. They are mandatory as
  specified for new entries and do not change legacy character/model contracts. ShareTextures uses
  asset-page provenance and no direct `downloadUrls`; scripted providers retain exact direct URLs.
- `PBRTextureVariant` retains `albedo`, `normal`, and `roughness`. Garden's data paths point to the
  existing foliage files and use identical clamp/repeat configuration. Verifier inspection and byte
  accounting are per unique path, not per referencing entry.
- `UsePBRMaterialOptions` adds only `roughness`, `emissive`, `emissiveIntensity`, and `flatShading`
  with default-preserving behavior. Existing material ownership and per-URL lifetime remain in force.
- The only new public URLs are the 24 `/assets/textures/...` paths in §4.6. No new model or
  animation entry exists.

### Scene and evidence contracts

`propMaterials.ts` is the canonical preset/coverage source for §2.3. `ensureBoxUVs` is deterministic,
idempotent, and called only for missing UVs. `TrafficCars`, `Foliage`, and flower/grass instance
contracts remain unchanged. `ParkedPBRMaterial` continues to own staged loading; no scene store or
second UI state system is introduced.

Development snapshots retain `window.__simsisVisualFidelity.getSnapshot()` only in DEV plus
`?debugFps=1`; `selectedResolutions` includes every new key. Probe stats add a TASK-017 decode subset
without confusing it with full-scene memory. Evidence belongs under `docs/reviews/TASK-017/` and is
historical, not runtime configuration.

## 9. Security considerations

- ShareTextures contact is manual browser interaction by the operator only. No utility, runtime
  component, CI job, or container contacts that host. No credential, login cookie, browser profile,
  direct file URL, or personal downloader identity is recorded.
- The license is recorded precisely as CC0 1.0 under ToS §1 together with the platform's additional
  access restrictions. Only transformed derivatives ship; raw source packs and direct-file links are
  never redistributed. CC0 does not authorize trademarks, personal data, or implied endorsement.
- Validate ZIP membership, paths, encryption, expansion, and every JPEG/PNG/WebP before conversion.
  Reject unexpected archive members and do not execute `.blend` or any other downloaded content.
  Strip metadata and record SHA-256 for every received file and shipped derivative.
- No SVG/HTML/script/external image reference, executable model content, Draco/meshopt decoder, new
  glTF, or arbitrary source path is accepted. The offline converter must pass a socket-disabled test.
- Raw sources stay outside Git/container context. Public outputs are fixed relative paths, decoded
  again after write, and constrained by the 5 MiB per-file and exact group/total caps.
- No new user input, secret, user-owned table, or authorization path exists. Existing input
  validation, server authority, and RLS remain unchanged.
- Development probes and renderer/memory diagnostics remain excluded from production.

## 10. Free-tier and deployment impact

| Area                   | Task use                                                            | Free-tier / deployment impact                                            | Guardrail                                                                               |
| ---------------------- | ------------------------------------------------------------------- | ------------------------------------------------------------------------ | --------------------------------------------------------------------------------------- |
| Static assets          | 24 WebP files, at most 4,194,304 net bytes                          | Existing same-origin static bundle; no new service/quota assumption      | Effective total ≤18,455,522 B; absolute cap 20,524,092 B; per-file 5 MiB                |
| Runtime network        | Selected 512/1K image variants only                                 | Larger initial/tier HTTP working set; no API/WebSocket increase          | Same-origin preload; release old variants; no third-party runtime request               |
| GPU/CPU                | 22 new steady texture objects, no new geometry                      | Memory/fill cost without triangle growth                                 | 32/40 MiB steady net caps, 76 MiB transient; matched benchmarks and zero triangle delta |
| Tooling                | Python/Pillow one-off manual+scripted intake and offline conversion | No build/CI/hosted-runner dependency or npm install                      | Separate scripted fetcher and no-network converter; outputs build without Python        |
| ShareTextures          | Six manual asset-page downloads maximum                             | No subscription, card, API, hotlink, or runtime provider dependency      | Named pages only, ordinary 1K UI download, stop/fallback rules, no raw redistribution   |
| Poly Haven / ambientCG | Sand/fallback scripted URLs; existing foliage derivative            | Existing free CC0 intake pattern; no account required                    | Exact URLs and CC0 recheck; no alternate host/redirect                                  |
| Cloudflare/Supabase    | No change                                                           | No deployment, Worker, Durable Object, database, storage, or auth impact | No provider configuration or deployment files modified                                  |
| Licensing              | CC0 derivatives plus platform-access compliance                     | No attribution fee or paid marketplace                                   | Page/date/intake provenance, notices, hashes, verifier, ADR-0005 mandatory              |

## 11. Acceptance criteria (testable)

- [ ] **AC-01 — Closed source selection is reproducible.** `source-selection.json` and
      `asset-provenance.json` identify exactly one selected §4.3 primary or §4.4 fallback per group,
      with no other provider/asset. Every fallback records its original ShareTextures page and a
      specific reason. No pending or mixed-source group is accepted.
- [ ] **AC-02 — Manual provider license and ToS compliance are proven.** Every ShareTextures entry
      has the exact asset-page URL, CC0 1.0/deed, actual `retrievedAt`, terms/license review dates,
      a sanitized manual downloader note, and received basenames/bytes/SHA-256. No ShareTextures
      `downloadUrls`, direct-file link, raw source, Patreon/Drive flow, or runtime third-party request
      appears. The notices state both CC0 modification/distribution permission and the platform's
      manual-access/no-hotlink restrictions.
- [ ] **AC-03 — Intake fails closed and offline conversion has no network.** Python tests prove that
      socket-disabled conversion succeeds on valid local fixtures and that login/paywall/missing CC0,
      missing maps, bad hashes, path traversal, encryption, duplicate names, symlinks, unexpected ZIP
      members (including `.blend`), truncated JPEG/WebP, and cross-host scripted redirects fail or
      select the specified fallback. The converter never contacts ShareTextures or any other host.
- [ ] **AC-04 — Derivatives follow the exact recipe.** All 24 §4.6 files are power-of-two WebP with
      512/1024 dimensions matching filenames, stripped metadata, Lanczos resizing, q88/95/90 method
      6, correct grayscale ranges, linear OpenGL +Y normals and roughness, the fallback-only metal
      crop, and opaque garden RGB. Roof/wood variants share data maps; garden reuses foliage data
      maps and has no alpha channel requirement.
- [ ] **AC-05 — Hero-house and residence coverage is complete.** Café, Residence, and House retain
      their photographic walls and receive §4.1 treatment on every roof, foundation, chimney, trim,
      door, shutter, window frame/sill, porch, balcony, pergola, fence, mailbox, sign backing, HVAC,
      rail, drainpipe, and handle listed in §2.3. Matched screenshots show roof courses, wood grain,
      mineral relief, and brushed hardware with original tints; blocking each group's map restores
      only that subsystem's old material.
- [ ] **AC-06 — Café terrace and street-furniture coverage is complete.** Three benches, four lamps,
      four flower beds, two tables/six chairs/two umbrellas, menu board, place settings, and café
      planters receive the specified wood/metal/masonry/fabric/soil/garden treatments. Awning and
      umbrella stripes keep their alternating palette; cups/plates/pastry and emissive lenses are not
      left as unclassified flat primitives; geometry and placements are unchanged.
- [ ] **AC-07 — Fountain and playground coverage is complete.** Every fountain stone tier uses
      masonry with existing light/dark tints; water, jet, droplets, and ripples retain animated
      water behavior and all use the shared normal. Sand, timber border, swing frames/ropes/seats,
      seesaw plank/handles/grips, and bolts receive their specified materials. Blocking masonry,
      sand, wood, or metal leaves only the matching local fallback and does not stop animation.
- [ ] **AC-08 — Distant neighborhood, remaining ground, and traffic coverage is complete.** All
      twelve distant houses have facade/roof/glass/stoop materials; all outer sidewalks and lane
      markings and all plaza borders/markers are treated. Every car retains photographic paint and
      gains textured glazing, tires/dark trim, chrome, headlights, and taillights within six draws.
      No distant-house geometry or traffic motion changes.
- [ ] **AC-09 — Vegetation coverage is complete.** Existing bark and alpha leaf cards remain intact;
      all 90 opaque canopy cores, every decorative shrub/planter cluster, 112 flowers, and 160 grass
      tufts use garden with current palette colors and shared foliage data maps. No black/transparent
      garden patch, new alpha sort, or LOD/shadow regression appears; a blocked garden albedo restores
      the old palette material only.
- [ ] **AC-10 — No visible non-character primitive is omitted.** A unit-checked coverage map accounts
      for every §2.3 row and a manual desktop inspection finds no untreated flat material on world
      geometry, including micro-props and distant content. The only intentionally procedural surface
      is the already textured animated water path; characters, HUD, HDRI, and permitted sign lettering
      are the documented exclusions, not silent omissions.
- [ ] **AC-11 — Material parameters and shared URLs are conflict-free.** Tests prove every §4.1
      preset's tint source, repeat/clamp, normalScale, roughness multiplier, metalness, env intensity,
      and emissive behavior. No two consumers assign conflicting repeat/wrapping to one URL; long
      surfaces use geometry UVs; no texture is cloned merely to vary repeat. Albedo is sRGB, data
      maps linear, and anisotropy 1/2/4/8 is device-capped.
- [ ] **AC-12 — Bench UV generation is correct and non-destructive.** Tests and the probe show that
      the no-UV GLB receives deterministic 0.75-unit box-projected UVs once, shared clones are
      idempotent, position/normal/index/bounds data is preserved, and wood grain is visible without
      stretched seams or new geometry. The original GLB bytes, bench transforms, colliders, and three
      instances are unchanged; the procedural fallback has its own wood/metal treatment.
- [ ] **AC-13 — Every subsystem uses staged local fallback.** Initial load and tier swaps keep the
      old material until the selected maps are preloaded/uploaded. Blocking one map at a time for
      roof, wood, masonry, metal, fabric, soil, sand, garden, and carPaint-derived glass affects only
      that subsystem, shows its previous procedural/flat fallback, and leaves `PlazaScene`, HUD,
      characters, and room connection mounted with no black/magenta frame.
- [ ] **AC-14 — Resolution selection is correct on all tiers.** Tests prove Low selects 512 for every
      group, Medium+ selects 1K for roof/wood and 512 elsewhere, and 2K→1K→512 fallback still works.
      Shared roof/wood data URLs survive swaps, garden resolves 512, and no 2K/4K/KTX2 asset or second
      loader is present.
- [ ] **AC-15 — The committed bundle meets exact file and byte budgets.** `node
scripts/verify-assets.mjs` proves exactly 68 unique shipped files, at most 4,194,304 net new
      bytes and 18,455,522 total bytes (therefore ≤20,524,092 absolute), every §4.6 and TASK-016 group
      cap, and every file below 5 MiB. Cross-entry garden paths are counted once; no raw source,
      unlisted file, or new model ships.
- [ ] **AC-16 — Texture payload respects derived steady/transient budgets.** Dimension calculations
      reproduce the §4.9 arithmetic (30,758,244 B expected Low and 39,146,852 B expected Medium+)
      and development snapshots prove at most 32 MiB net Low, 40 MiB net Medium/High/Ultra, and 76
      MiB transient. Counts settle after 20 tier changes and are labeled RGBA8-equivalent estimates.
- [ ] **AC-17 — Draw calls do not increase and triangles do not change.** Matched frozen snapshots
      against merged TASK-016 show after≤before calls on every tier, exactly zero net triangles, six
      car calls, unchanged foliage/flower/grass batch structure and Medium proxy, and no new model,
      mesh, or distant-house silhouette.
- [ ] **AC-18 — Matched frame-time regression is bounded.** Three-run merged-TASK-016 baseline versus
      after medians on the same integrated GPU satisfy Medium average FPS≥30, average-frame delta≤1.0
      ms, p50 delta≤1.0 ms, p95 delta≤2.0 ms, and other-tier average/p50 deltas≤1.5 ms. Raw JSON,
      renderer/canvas strings, traffic phase, and pre-existing High/Ultra limitations are included;
      no console error occurs.
- [ ] **AC-19 — Resource ownership survives lifecycle and failure tests.** Automated and browser
      checks demonstrate shared geometry/material ownership, correct per-URL retain/release including
      garden's shared data maps, no new per-frame React state or texture traversal, and stable
      estimates after 20 tier changes, 10 probe enter/exit cycles, five canvas remounts, and one
      forced context loss/restoration. Raw object drift is compared honestly with baseline.
- [ ] **AC-20 — Probe coverage is comprehensive and production-safe.** `?assetProbe=1` decodes all
      24 new files with zero errors, distinguishes them from the 48 total WebPs, displays the actual
      UV bench/garden/car/tree and production-preset swatches, and reports memory/counts. Production
      bundle searches find no `assetProbe`, `debugFps`, `__simsisVisualFidelity`, probe preset data,
      or new diagnostic global.
- [ ] **AC-21 — Visual evidence proves the full request at real framing.** Named High, 1440×900,
      DPR1, reset-camera, zoom-1.0, frozen-phase before/after pairs cover architecture, café/street
      furniture, fountain/playground, vegetation, distant houses/ground, and car details. Probe
      close-ups show the prescribed surface detail without halos/seams, and a 390×844 mobile after
      pass remains readable with the original palette and no character change.
- [ ] **AC-22 — Verifier and provenance negative tests are effective.** Removing a required page,
      retrieval date, manual note, received hash, license, fallback reason, or notice; adding a
      ShareTextures direct URL; double-counting a shared garden path; adding an unlisted/raw file;
      or exceeding any group/net/absolute cap fails verification. Manifest, notices,
      `source-selection.json`, and `asset-provenance.json` agree.
- [ ] **AC-23 — Automated coverage and full quality gates pass.** New preset/UV/manifest/lifetime and
      Python intake tests pass, `node scripts/verify-assets.mjs` passes,
      `npx pnpm --filter @the-simsis/web test` passes, and `npx pnpm check` exits 0 with formatting,
      docs, lint, typecheck, all tests, and build. No dependency or lint/test rule is added or weakened.
- [ ] **AC-24 — Container and manual play checks pass.** Cold-start with `podman compose up --build
-d`; verify healthy services, web root, API/game-server health, and guest room join. Run
      `podman compose --profile test run --rm check` and `podman compose --profile test run --rm smoke`.
      A container-served manual pass records desktop 1440×900 and mobile 390×844 visuals, all tiers,
      ES/EN smoke, chat/movement, no console error, and teardown with `podman compose down`.
- [ ] **AC-25 — Documentation and evidence are complete.** Every required §14 path is updated in the
      same change; ADR-0005 and its index record the provider policy; canonical art direction and
      handbook are untouched; task/review records link raw screenshots, selection/provenance,
      verifier output, and benchmark JSON; and `npx pnpm docs:check` plus `npx pnpm format:check`
      pass. The Reviewer can reproduce every acceptance claim from named files.

### 11.1 Amendment 1 — AC-18 measured-limitation (Orchestrator, 2026-12-09)

This amendment supersedes the original AC-18 regression bounds and the corresponding §5
frame-time-budget numbers, based on evidence on `docs/reviews/TASK-017/` and explicit user
direction: after the user-approved targeted-optimization round (see `evidence.md`, "AC-18
optimization round") ruled out every coverage-preserving lever — data-map sampling measured ~0.2 ms,
material clones neutral, all-512 neutral, distant albedo-only neutral; the only >1 ms recovery
required removing TASK-016 surfaces, which is forbidden — the remaining regression is inherent to
the per-pixel textured coverage §2.3 mandates. Measured production medians on the reference Intel
iGPU (3 runs/tier, back-to-back baselines): Medium Δavg +2.04–2.10 ms / Δp50 +2.0–2.1 / Δp95
+2.3–4.3; High Δavg +4.0–4.4 / Δp50 +3.8–4.3; Ultra Δavg +2.1–4.3 / Δp50 +2.8–3.8; Low 0.0 in the
clean matrix (a second Low run was host-load contaminated and is excluded). Absolute results:
Medium 35.1 FPS ≥ 30; High/Ultra pre-existing sub-30 absolute values unchanged in kind; draw calls
equal; triangle delta exactly 0; no new console errors.

**Revised AC-18:** (a) Medium average FPS ≥ 30 absolute on the reference iGPU; (b) recorded
documented regression maxima at reference hardware: Δavg ≤ +4.5 ms and Δp50 ≤ +4.5 ms on every
tier, Δp95 ≤ +4.5 ms on Medium; values beyond these maxima in any future measurement against this
baseline are a defect, not an accepted cost; (c) raw JSON, renderer/canvas strings, traffic phase,
excluded-run disclosures, and pre-existing High/Ultra limitations remain mandatory evidence;
(d) no new console error. The optimization history, A/B numbers, and reverted experiments remain
part of the permanent evidence record.

## 12. Test scenarios

### TS-01 — Coverage, material-preset, UV, and geometry invariants

1. Run `npx pnpm --filter @the-simsis/web exec vitest run src/game/scene/propMaterials.test.ts
src/game/scene/geometryUV.test.ts src/game/loaders/assetManifest.test.ts
src/game/loaders/pbrTextureLifetime.test.ts`.
2. Expected: every §2.3 row has a preset; canonical repeat/clamp and material values match §4.1;
   68 unique paths and provider rules hold; missing bench UVs are generated idempotently without
   attribute/bounds changes; shared garden URLs release only after the final user; existing traffic
   and foliage suites still pass without geometry changes.

### TS-02 — Manual intake, archive security, and no-network conversion

1. Run `python3 scripts/test_prepare_prop_fidelity_assets.py` against synthetic local fixtures, then
   perform the actual §4.5 live UI verification and source selection.
2. Exercise valid direct images and ZIPs plus every negative in AC-03. Run the scripted fetcher only
   for sand/fallbacks and the offline converter with sockets disabled in the test harness.
3. Expected: valid records produce deterministic WebPs/provenance; every stop condition follows the
   named fallback or stops a scripted group; no ShareTextures request, direct URL, unexpected member,
   raw repository file, or network call from the converter occurs.

### TS-03 — Asset decode, material swatches, and visual probe

1. Start the development stack and open `http://localhost:5173/?assetProbe=1` on High.
2. Wait for all resources, inspect the UV bench, garden shrub, car/tree, and seven PBR+garden
   swatches from the initial and named props views, and save `probe-stats.json` plus screenshots.
3. Expected: 24/24 TASK-017 files decoded, 48 total WebPs distinguished correctly, zero loader or
   console errors, correct variants/dimensions, and visible §4.1 materials using production presets.

### TS-04 — Tier switching and per-subsystem blocked maps

1. Load normally, switch Low→Medium→High→Ultra→Low 20 times, and record settled counters after each.
2. Block each new map in turn, including garden albedo, shared foliage data used by garden, carPaint
   glass maps, and a mid-play 1K roof or wood request.
3. Expected: only the targeted subsystem falls back; the old 512 material survives a failed 1K swap;
   shared URLs are not prematurely evicted; HUD/room/canvas stay live; no black frame, magenta
   placeholder, or accumulating target occurs.

### TS-05 — Provenance and exact byte-budget gate

1. Run the offline preparation utility only when regenerating, then `node scripts/verify-assets.mjs`.
2. Compare its output independently with the public filesystem, manifest, notices, source selection,
   and provenance. Apply each negative mutation from AC-22 to a disposable copy.
3. Expected: 68 files, every group cap, net≤4,194,304 B, total≤18,455,522 B and≤20,524,092 B,
   unique shared-path accounting, valid hashes/dimensions, and every negative mutation rejected.

### TS-06 — Matched TASK-016 baseline/after renderer measurements

1. On the merged TASK-016 commit, run three production 30-second benchmarks per tier at 1440×900,
   deviceScaleFactor 2, integrated adapter, with the same scene state and frozen traffic phase; save
   `baseline-intel-run1..3.json` and frozen counter snapshots.
2. On final TASK-017, repeat under the same browser/GPU/load/camera/room conditions and save
   `after-intel-run1..3.json` plus snapshots.
3. Expected: AC-16/17/18 limits. Use hardware evidence only; do not substitute development FPS,
   screenshots, another GPU, or software rendering. Report absolute High/Ultra limitations.

### TS-07 — Lifecycle and context restoration

1. Exercise 20 tier swaps, 10 probe enter/exit cycles, five canvas remounts, and one forced context
   loss/restoration using the existing TASK-014 mechanism.
2. Expected: stable attached estimates after settling, correct garden/shared-map users, no duplicate
   loop, no per-frame React state, no stale variant, no black screen or new console error, and raw
   object drift no greater than the matched baseline behavior allows.

### TS-08 — Container cold start and desktop/mobile play

1. Run `podman compose up --build -d`, `podman compose ps`, and web/API/game-server health checks.
2. Run `podman compose --profile test run --rm check` and `podman compose --profile test run --rm
smoke`; inspect the container game at 1440×900 and 390×844 in ES and EN.
3. Join a guest room, walk, chat, zoom, inspect every §2.3 group, and switch all tiers. Finish with
   `podman compose down`.
4. Expected: all checks pass, no layout/control/network/material regression or new console error,
   and the named desktop/mobile evidence is saved.

### TS-09 — Production cleanliness and full quality gate

1. Build production, search the bundle for every development marker/probe preset, and verify only
   manifest-listed same-origin assets are copied.
2. Run `npx pnpm docs:check`, `npx pnpm format:check`, and `npx pnpm check`.
3. Expected: zero development diagnostic markers, exit 0 for all gates, no dependency/rule change,
   and every §14 document/ADR/evidence link present and accurate.

### TS-10 — Browser-unavailable and gated-download fallback drill

1. With no interactive browser connected, record `browser-unavailable` and run selection without
   attempting any ShareTextures request. Separately, if a real page presents login/payment/Patreon/
   Drive or lacks maps, record the actual condition instead of simulating a successful download.
2. Expected: all affected groups select only §4.4 equivalents; provenance identifies the reason;
   resulting filenames, scene presets, coverage, and budgets are unchanged. If a scripted equivalent
   also fails, the task reports the blocker rather than silently shipping a primitive or new source.

## 13. Open questions and assumptions

### Open questions

None blocking. The user already locked the provider policy, 20,524,092-byte absolute cap, 4 MiB net
increase, coverage goal, and schedule. This specification locks the remaining distant-house and
model choices. The following are intake-time facts with deterministic outcomes, not decisions for
the Implementer:

- Whether an interactive browser is connected and the ordinary ShareTextures 1K download works
  without login. No connection or a gate invokes §4.4; it does not make this spec BLOCKED.
- Whether each download's real filenames/archive layout and normal convention match the page
  previews. Any missing map, unexpected member, or ambiguous normal invokes the fallback.
- Whether every scripted primary/fallback remains available and CC0 on its actual retrieval date. A
  failure is escalated to the Orchestrator with evidence and cannot be hidden by another substitute.

### Assumptions

- `main` after PR #4 matches the inspected TASK-016 44-file/14,261,218-byte baseline and after
  counters. A difference requires an Orchestrator amendment before asset or benchmark work.
- The integrated reference GPU remains available. If not, AC-18 is verification-blocked and must be
  reported exactly; no fabricated performance pass is allowed.
- The host's Python 3/Pillow remains available for optional regeneration. The committed app never
  depends on it, and its absence does not authorize a new runtime dependency or source.
- ShareTextures' current ToS continues to permit modified/distributed assets while restricting the
  access mechanism. The operator reviews both pages on the actual download date; a change triggers
  fallback rather than a legal interpretation by the Implementer.
- Existing foliage maps remain mounted on every tier as in the inspected `Foliage`, so garden's
  shared data maps add only one new steady texture. If that code changes before implementation, the
  memory calculation must be remeasured and the spec amended rather than hiding a two-map increase.
- The six selected ShareTextures groups plus scripted sand provide acceptable clean source imagery
  at 512/1K after grayscale tinting. If a source is technically valid but visually gritty, branded,
  identifiable, or incompatible with stylized realism, it fails intake and uses its named fallback.

### Risks and mitigations

| Risk                                                                     | Mitigation                                                                                                                                         |
| ------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| Automated access violates ShareTextures terms                            | Manual-only named-page procedure; separate offline converter; no direct URLs/runtime contact; ADR and verifier rules                               |
| Page previews do not match downloaded maps or no-login claim changes     | Live UI verification, received-file hashes, required-map checks, closed fallback table, no speculative conversion                                  |
| Shared URLs acquire conflicting repeat/wrapping                          | Canonical presets, geometry UVs, unit conflict tests, no texture clones for repeat                                                                 |
| Bench has no UVs and shared GLB resources are mutated repeatedly         | Idempotent missing-only box UV generation, cache ownership, pure tests, three-instance probe                                                       |
| Full-scene coverage misses small props or decorative plants              | Code-derived §2.3 matrix, preset unit coverage, garden albedo, named screenshots and manual inspection                                             |
| Texture memory grows beyond the TASK-016 envelope                        | Seven reused sets plus one garden albedo, exact arithmetic, 32/40/76 MiB hard caps, lifecycle snapshots                                            |
| Lossy normal maps shimmer or foliage fill produces dark patches          | q95 starting point, actual probe views; same-map q98 then lossless remediation only within its group cap, otherwise stop; garden opacity/fill test |
| Material replacements add draws/triangles or distant-house scope expands | Materials-only rule, no models/geometry, six car batches, zero-delta and after≤before snapshot gates                                               |
| New loading path recreates scene blanking                                | Existing `ParkedPBRMaterial`, local fallbacks, no GameCanvas/Boundary edits, blocked-map and 20-swap tests                                         |
| Existing High/Ultra FPS or raw texture drift is misrepresented           | Fresh merged-TASK-016 baseline, raw JSON and both memory measures, explicit limitations                                                            |
| Provider/license drift or direct-link redistribution                     | Pre-intake recheck, exact pages/dates/received hashes, direct-URL rejection, notices and ADR-0005                                                  |

## 14. Documentation impact

- **Documentation required:** yes
- **Reason:** This changes the visible appearance of every non-character world subsystem, texture and
  asset budgets, development verification, shipped third-party inventory, and adds a durable new
  provider-access policy. Current game and technical documents must replace their remaining “still
  procedural” descriptions with the implemented result. The canonical art direction is not modified:
  the user approved higher fidelity inside stylized realism, not a new aesthetic or photoreal
  characters.
- **Game Codex:**
  - `docs/game/world.md` — update the current-build descriptions for every §2.3 group, materials-only
    distant houses, UV-correct benches, textured canopy cores/decorative vegetation, unchanged
    walkability/colliders, and decorative traffic/water. Remove stale statements that roofs, trim,
    fountain, playground, distant houses, or other props remain procedural. Add this spec and the new
    `propMaterials.ts`/`geometryUV.ts` files to metadata; verify `Last reviewed` only after inspection.
  - `docs/game/art-bible.md` — document how the seven PBR groups, opaque garden derivative, palette
    tints, normal/roughness limits, optical materials, and no-model/material-only choices apply the
    existing direction. Explicitly retain the photoreal-character prohibition and link to, rather
    than edit, `docs/art-direction.md`. Remove the obsolete statement that trim/roofs/fountain sand/
    distant houses remain procedural and update metadata.
  - `docs/game/README.md`, `docs/game/roadmap.md`, `docs/game/characters.md`, `docs/game/systems.md`,
    `docs/game/controls.md`, `docs/game/hud.md`, `docs/game/content-voice.md`, and
    `docs/game/vision.md` — **none**; no new chapter, gameplay system, destination, character,
    control, HUD/copy, voice, or roadmap promise is introduced.
- **Engineering Manual:**
  - `docs/technical/rendering-performance.md` — document the actual coverage/presets, UV approach,
    staging/fallback behavior, unchanged batch structure, zero triangle delta, exact file/byte and
    32/40/76 MiB budgets, memory arithmetic, probe evidence, matched benchmark results, and remaining
    GPU limitations. Replace stale 16,329,788-byte and procedural-remainder claims and update metadata.
  - `docs/technical/assets-licensing.md` — replace the current inventory with the verified 68-file
    result and effective/absolute caps; record every selected source, asset-page or scripted URL,
    retrieval/review date, intake method, received/derived hashes, modifications, dimensions and
    bytes. Add the precise manual ShareTextures workflow, stop/fallback rules, separate offline
    converter, archive safety, cross-entry shared-path accounting, and strengthened verifier. Preserve
    older values only as clearly labeled history.
  - `docs/technical/testing.md` — add the new narrow TypeScript/Python tests and commands, live intake
    and fallback drill, probe decode/swatches, per-subsystem blocked-map matrix, lifecycle/context
    checks, matched TASK-016 baseline method, container/manual visual evidence, production marker
    checks, and documentation validation. Update counts only from actual output and add this spec to
    metadata.
  - `docs/technical/architecture.md` — add a narrow asset-intake boundary link to ADR-0005 and the new
    preparation scripts, explaining that manual/manual-fallback intake ends at same-origin static
    derivatives; no runtime architecture or stack changes. Update related-spec/code metadata.
  - `docs/technical/README.md`, `development.md`, `deployment.md`, `networking.md`, and
    `persistence.md` — **none**; no new manual entry point, prerequisite to run committed outputs,
    deployment topology, runtime provider, network contract, database, or persistence behavior. The
    optional preparation workflow is documented in `assets-licensing.md`, not made an app prerequisite.
- **ADRs:**
  - `docs/adr/ADR-0005-sharetextures-manual-intake.md` — create and mark **accepted** based on the
    user's 2026-12-08 decision. Record CC0 plus platform restrictions, manual named-page intake, no
    automation/API/hotlink/direct URL/raw redistribution, offline conversion, scripted fallback map,
    zero-cost constraint, provenance enforcement, and rejected Patreon/other-provider alternatives.
  - `docs/adr/README.md` — add ADR-0005 to the index with its actual status/date/owner and link it
    from `assets-licensing.md` and `architecture.md`.
  - `docs/adr/ADR-0001-zero-cost-stack.md` through `ADR-0004-debian-slim-workerd.md` — **none**; this
    task does not supersede their stack, room, auth-shim, or container-base decisions.
- **Templates/governance:** **none** — `docs/templates/**`, `docs/technical/documentation.md`,
  `AGENTS.md`, and `.opencode/agents/**` already govern this spec, provider ADR, review, and evidence
  process. No ownership, documentation rule, or role change is required.
- **Root/project docs:**
  - `THIRD_PARTY_NOTICES.md` — add every selected ShareTextures/Poly Haven/derived source with author,
    exact page and any allowed scripted download URLs, license/deed, actual retrieval and review
    dates, intake/downloader note, fallback reason where applicable, modifications, dimensions,
    bytes, and SHA-256. Explicitly prohibit direct ShareTextures file links in this inventory and
    update the 68-file total and verifier description.
  - `README.md`, `docs/README.md`, `docs/art-direction.md`, and
    `docs/LIFE_SIMULATOR_AI_ARCHITECTURE.md` — **none**. No new root setup or portal entry point is
    required; the canonical visual and architecture sources are deliberately preserved.
- **Historical records:**
  - `docs/specs/TASK-017-prop-fidelity.md` — this specification; preserve it as the in-flight decision
    record and do not rewrite older specs.
  - `docs/tasks/TASK-017.md` — Orchestrator updates the spec link/status/dependencies, copies this
    documentation-impact list and the 25-criterion count, and later links implementation, review,
    ADR, and evidence. The Implementer does not independently rewrite task scope or completion state.
  - `docs/reviews/TASK-017/evidence.md`, `source-selection.json`, `asset-provenance.json`, raw
    verifier output, named before/after/probe/mobile screenshots, blocked-map reports, lifecycle JSON,
    and baseline/after benchmark/snapshot JSON — created by the Implementer with actual commands,
    results, limitations, fallback reasons, and deviations. No raw source pack, personal browser
    data, or direct ShareTextures file URL is included.
  - `docs/reviews/TASK-017/review.md` — created by the independent Reviewer with the 25-item
    checklist, findings, security/license/performance assessment, and final outcome.
- **Validation:** run `npx pnpm docs:check` and `npx pnpm format:check`, then the full
  `npx pnpm check`; also run `node scripts/verify-assets.mjs` and
  `python3 scripts/test_prepare_prop_fidelity_assets.py` after asset/preparation changes. Manually
  verify every changed metadata path/link and the external ToS/license/allowlist links on the actual
  intake date; confirm no stale procedural-remainder or 44-file/current-cap claim remains in
  maintained docs; confirm canonical art direction, handbook, and reference files are absent from the
  diff; inspect desktop/mobile screenshots, source selection/provenance, ADR-0005, and benchmark
  files; and verify that no direct ShareTextures asset-file URL or raw downloaded file entered the
  repository.
