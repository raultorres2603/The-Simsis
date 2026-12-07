# TASK-016 — Visual Fidelity: Procedural Cars, Foliated Trees, and Optimized CC0 Surfaces

## 1. Title and task ID

- **Title:** TASK-016 — Visual Fidelity: Procedural Cars, Foliated Trees, and Optimized CC0 Surfaces
- **Task ID:** TASK-016
- **Spec path:** `docs/specs/TASK-016-visual-fidelity.md`
- **Status:** READY for implementation
- **Inspected state:** 2026-12-07, `main` commit `93ef9da`. Inspected the canonical handbook, art
  direction, documentation governance, task record, scene/renderer code, loaders, graphics tiers,
  development probes, asset manifest, notices, verifier, and current technical/game documentation.
  `node scripts/verify-assets.mjs` passed with 20 files and 11.57 MiB; the exact measured baseline is
  12,135,484 bytes. Poly Haven's and ambientCG's official license pages and every source page named
  below were fetched on 2026-12-07; both providers state CC0 1.0 for the selected downloadable
  assets. A temporary, uncommitted preparation probe confirmed that the named source files exist and
  that the prescribed WebP recipe fits the budget with substantial headroom.
- **Dependencies:** TASK-014 render-stability work and its measurement/loading fixes must be merged
  into `main` before `feature/visual-fidelity` is cut. TASK-014 owns `GameCanvas` and the top-level
  Suspense/boundary design; its specification inspected on 2026-12-07 removes the blanket plaza
  Suspense and corrects the development draw-call counter. This task consumes that result and stages
  its own materials locally rather than redesigning the canvas or asset-error boundary. The user has
  already approved the hybrid CC0/procedural strategy, a roughly 4–6 MiB asset increase, foliated
  trees, more recognizable cars, and a fidelity upgrade within stylized realism.
- **Readiness:** No blocking product, architecture, cost, security, asset-source, or visual-direction
  decisions remain. The implementation start is schedule-gated only on TASK-014. If a named source
  is unavailable or no longer CC0 at download time, implementation must stop and return to the
  Orchestrator rather than substitute an asset. Material staging is explicitly scoped below; it does
  not require an unspecified TASK-014 API.
- **Acceptance criteria:** 21 testable criteria in §11.

## 2. Context

### 2.1 Request and approved interpretation

The user described the current cars as too simple, the trees as lacking visible foliage, and the
materials as insufficiently realistic but still requiring optimization. The target is the four
**decorative** cars in `DistantScene.tsx`; there are no drivable cars in the plaza. The target trees
are the nine trees and seven bushes in `Nature.tsx`. This is a client-only material, geometry, and
batching task. It does not add driving, playable streets, photoreal characters, a new aesthetic, or a
scene-wide replacement of every prop.

The canonical [`docs/art-direction.md`](../art-direction.md) remains unchanged: isometric stylized
realism, a warm late-afternoon plaza, controlled saturation, and readable proportions. Photographic
sources provide surface structure, not a pivot to gritty photorealism. Existing palette tints and
character assets remain authoritative.

### 2.2 Executable baseline

- `DistantScene.tsx` builds each of four cars from two boxes, four cylinders, and two emissive
  spheres. A `useFrame` clock moves them on fixed outer-road paths. The roads are untextured planes.
- `Nature.tsx` uses `IcosahedronGeometry(1, 1)` for 62 tree-canopy clusters and 28 bush clusters,
  eleven flat-color materials, cylinder trunks/branches, and procedural `stone` bark. Existing
  `GrassTufts` and `FlowerInstances` establish the required instancing and disposal conventions.
- `Ground.tsx` already uses the CC0 grass set and procedural pavement. `Cafe.tsx`, `Residence.tsx`,
  and `House.tsx` use procedural plaster. `textures.ts` is the fallback/procedural surface source.
- `usePBRMaterial.ts` suspends until its three maps load, tags albedo as sRGB and data maps as linear,
  and shares cached textures by URL. A shared URL must not receive conflicting repeat or wrapping
  transforms.
- `GraphicsConfig.ts` supplies `textureScale` 0.5/1/1/1, anisotropy 1/2/4/8, environment
  `lodDistances` [10,20]/[15,30]/[20,40]/[25,50], tier DPR caps, and shadow settings. Environment
  `lodDistances` is currently unused; this task gives it a focused foliage meaning without changing
  its values.
- `FpsCounter.tsx` reports FPS and calls; `AssetProbe.tsx` is the existing development-only asset
  validation scene at `?assetProbe=1`; `scripts/benchmark-fps.mjs` is the production-build frame-time
  harness. These are evidence tools, not production UI.
- `assetManifest.ts`, `THIRD_PARTY_NOTICES.md`, `docs/technical/assets-licensing.md`, and
  `scripts/verify-assets.mjs` are the existing inventory/license controls. The current verifier has a
  15 MiB total cap and checks signatures, attribution, paths, and extensions. It must be raised only
  to the explicit total in §4.7, not removed or replaced with an unbounded budget.

The existing performance record already contains misses on integrated High/Ultra and some p95
targets. This task must compare against a fresh TASK-014 baseline and must not describe those old
limits as fixed by visual fidelity work.

### 2.3 Fixed construction decisions

**Cars are procedural, not downloaded glTF.** A generic compact hatchback recipe gives exact control
of silhouette, UVs, triangle count, palette, and six-material batching. At the observed distance (about
86 CSS pixels long at 1440 × 900, default desktop zoom), a licensed vehicle library would add download
weight and decimation work without improving the requested read. Merging geometry by material and
instancing four cars also removes the current 32 separate car draws. No vehicle model, logo, or
brand-specific design is introduced.

**Foliage is LOD-mixed: alpha-tested six-leaf cluster cards near/mid, simple canopy cores far.** One
crossed-card geometry per existing cluster preserves the authored canopy volumes while producing real
leaf silhouettes. A smaller opaque core prevents see-through holes; far LOD retains a cheap, readable
canopy. Cards and cores are globally instanced, rather than adding a mesh per leaf. High/Ultra use
alpha-matched depth shadows; Low/Medium use only the cheap core shadow. This is preferable to a fully
transparent canopy (sorting and overdraw), a larger tree glTF (asset and triangle cost), or retaining
flat icosahedrons at every distance.

## 3. Goal

Deliver recognizable generic cars with shaped bodywork, separate glazing, lights, grille, mirrors,
and rimmed wheels; trees and bushes with visible green/cherry leaf silhouettes and photographic bark;
and richer road, pavement, facade, and car-paint materials while keeping the current art direction,
input behavior, room protocol, and graphics-tier structure. All new external content is bundled,
CC0, traceable, and prepared offline. The result is not a photoreal character or city-driving feature,
a new rendering architecture, or an unlimited texture-download pass.

## 4. Functional requirements

### 4.1 Procedural traffic cars

1. Add `TrafficCars.tsx` and a pure `trafficGeometry.ts` factory for one generic hatchback aligned
   with local +X forward, Y up, ground at Y=0, and Z across the car. Reuse one tier-specific geometry
   set for all four cars. Preserve the existing four lane/axis/direction/speed/offset definitions and
   their motion formula exactly; wrapping, orientation, and network behavior must not change.
2. Construct the shaped lower body from an extruded side profile, not stacked boxes. In X/Y order,
   the closed profile is `(-1.20,0.28)`, `(1.20,0.28)`, `(1.20,0.43)`, `(1.10,0.54)`,
   `(0.55,0.64)`, `(-0.48,0.68)`, `(-1.02,0.60)`, `(-1.20,0.46)`. Extrude it to 1.08 units
   wide with 0.045 bevel, two bevel segments on Medium+, and one on Low. This fixes the lower bumper,
   +X hood, and shorter rear deck. The cabin is the closed trapezoid `(-0.72,0.64)`,
   `(0.68,0.64)`, `(0.34,1.08)`, `(-0.34,1.14)`, extruded to 0.88 wide with 0.02 bevel and one
   segment. The solid cabin supplies the painted roof and pillars; separate dark glazing sits 0.006
   units above its surfaces:
   - front glass: lower edge X=0.61/Y=0.73 to upper edge X=0.41/Y=1.00, Z=±0.39, offset +0.006
     on X to avoid coplanar flicker;
   - rear glass: lower edge X=-0.67/Y=0.73 to upper edge X=-0.41/Y=1.02, Z=±0.39, offset -0.006
     on X for the same reason;
   - each side at Z=±0.446: front pane `[(0.04,0.72),(0.57,0.72),(0.33,1.02),(0.04,1.075)]`
     and rear pane `[(-0.61,0.72),(-0.04,0.72),(-0.04,1.085),(-0.36,1.06)]` in X/Y.

   Glass uses `#668596`, is opaque, and has no transmission or transparent sorting.

3. Include all of the following in the merged procedural model:
   - bumpers sized `0.10 × 0.12 × 1.02` at `(±1.17,0.29,0)`;
   - a dark grille sized `0.03 × 0.12 × 0.44` at `(1.215,0.39,0)`, with three slats sized
     `0.035 × 0.018 × 0.40` at Y=0.35/0.39/0.43;
   - headlights sized `0.035 × 0.12 × 0.20` at `(1.205,0.48,±0.34)` and taillights with the same
     dimensions at `(-1.205,0.49,±0.34)`;
   - mirrors sized `0.16 × 0.08 × 0.10` at `(0.42,0.84,±0.56)` and side skirts sized
     `1.65 × 0.08 × 0.05` at `(0,0.27,±0.56)`;
   - four tires at X=±0.76, Y=0.28, Z=±0.56, radius 0.245 and width 0.18, with 12/16/20 radial
     segments on Low/Medium/High-Ultra, using `#2f3338`;
   - four lighter rims of radius 0.135 using `#b6b9bc`, plus five merged spokes per wheel on
     Medium+; Low may omit only the spokes, not the rims or mirrors.
4. Use exactly six instanced draw calls for all four cars in the main scene: paint, glazing, tires and
   dark trim, rims/chrome, headlights, and taillights. Apply per-instance paint colors from the current
   blue, coral, gold, and sage cars. Use `BufferGeometryUtils.mergeGeometries` from the existing Three
   package for static parts grouped by material; normalize attribute schemas before merging and fail
   a unit test if merging returns null. Do not add per-car meshes, a glTF, wheel-spin animation, or a
   new animation loop. One existing-style `useFrame` updates instance matrices imperatively without
   React state or per-frame geometry/material allocation.
5. Cap procedural triangles per complete car at 1,000 on Low, 1,600 on Medium, and 2,200 on
   High/Ultra. Only body/cabin geometry casts car shadows; small trim, lights, rims, and spokes receive
   but do not cast. Moving car instances may disable frustum culling to avoid recomputing bounds every
   frame.
6. Apply the car-paint maps in §4.4 only to the paint batch. Paint uses clamped UVs, `normalScale`
   0.18, metalness 0.45, and roughness from the prepared map. Glazing uses roughness 0.18 and metalness
   0.20 without transparency. Headlights use color `#ffe2a1`/emissive `#ffc76a` and taillights use
   color `#b84f45`/emissive `#7d1f18`; their emissive intensities must not exceed 0.8/0.5
   respectively, so existing bloom does not erase their shapes.

### 4.2 Foliated vegetation and environment LOD

1. Preserve `TREES`, `BUSHES`, cluster positions/scales/material indices, all world colliders,
   `GrassTufts`, and `FlowerInstances`. Delegate only trunks, branches, tree canopies, and bush
   canopies to new `Foliage.tsx` plus pure `foliage.ts` helpers.
2. Render one instanced trunk draw and one instanced branch draw with the existing geometry dimensions
   and photographic bark. Render one instanced opaque canopy-core draw using the existing icosahedron
   and per-instance palette colors. This replaces the current separate trunk/branch/canopy meshes;
   it does not move a tree or change a bush collider.
3. Render one instanced alpha-tested leaf-card draw when cards are active. There are exactly 90 card
   instances at full detail: 62 tree clusters plus 28 bush clusters. Each instance is a shared
   two-quad vertical cross (four triangles), rotated deterministically from tree/bush rotation and
   cluster index. Every quad samples the complete six-leaf atlas, so a full cross depicts a small
   cluster rather than one giant leaf.
4. For each cluster, card width is `1.35 × cluster scale X`, card height is
   `1.15 × max(cluster scale Y, scale Z)`, and both crossed quads use those dimensions. The sum of card
   quad areas divided by the sum of the original cluster ellipse areas (`π × scaleX × scaleY`) must be
   at most 1.25. The near-core scale is 0.70 and mid-core scale is 0.85; the far-core scale is 1.0.
   At full near LOD, the combined authored opaque-core area plus card area divided by the original
   canopy area must be at most 1.75. These are explicit authored-coverage/overdraw proxies and must be
   asserted in `foliage.test.ts`; they must not be misreported as GPU-measured overdraw.
5. Use the camera's XZ follow target (the same `localPlayerRuntime.position × 0.32` target used by
   `CameraRig`), not the distant orthographic camera position, as the foliage LOD reference. Sample at
   4 Hz with no React state. For each tree/bush:
   - **Near:** distance at most `config.lodDistances[0]`; all 90 possible cluster cards and 0.70 cores.
   - **Mid:** distance at most `config.lodDistances[1]`; deterministic even-numbered cluster cards
     (45 when every placement is in Mid) and 0.85 cores.
   - **Far:** beyond the second threshold; no cards and 1.0 cores.

   Apply two world units of hysteresis on both thresholds, update matrices/colors only when a level
   changes, and recompute instanced bounds only after such a change. No crossfade, transparency,
   per-frame React state, or random reselection is allowed.

6. Leaf material is `MeshStandardMaterial` with `transparent=false`, `depthWrite=true`,
   `alphaTest=0.45`, `alphaToCoverage=false`, `side=THREE.DoubleSide`, metalness 0, roughness driven by
   the leaf map, and `envMapIntensity=0.20`. It receives shadows. No additive blending, transparency
   sorting, wind shader, or per-leaf mesh is permitted.
7. On Low/Medium, cards do not cast shadows and opaque cores cast the existing simplified canopy
   shadows. On High/Ultra, near/mid cores stop casting and cards cast through an assigned
   `MeshDepthMaterial` using the same albedo/alpha texture, alphaTest 0.45, DoubleSide, and
   `RGBADepthPacking`; far cores continue to cast. This gives alpha-accurate shadows only where the
   tier can afford them and prevents double-darkening. Dispose the custom depth material with the leaf
   material.

### 4.3 Exact CC0 source shortlist and no-substitution rule

Only the following sources are approved. `CC0 1.0` means the canonical deed at
`https://creativecommons.org/publicdomain/zero/1.0/`. Provider terms were checked on 2026-12-07 at
`https://polyhaven.com/license` and `https://docs.ambientcg.com/license/`; the Implementer must recheck
those two pages and each asset page immediately before downloading and record the actual UTC download
date. No OpenGameArt entry, CC-BY asset, vehicle model, or other source is authorized by this task.

| Manifest key / use           | Asset, author, and exact source page                                                                                       | Exact source files to download                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| ---------------------------- | -------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `road`                       | **Asphalt Floor**, eye-candy.xyz, `https://polyhaven.com/a/asphalt_floor`                                                  | `https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/asphalt_floor/asphalt_floor_diff_1k.jpg`<br>`https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/asphalt_floor/asphalt_floor_nor_gl_1k.jpg`<br>`https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/asphalt_floor/asphalt_floor_rough_1k.jpg`                                                                                                                                                                                                                     |
| `pavement`                   | **Pavement 01**, Rob Tuytel, `https://polyhaven.com/a/pavement_01`                                                         | `https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/pavement_01/pavement_01_diff_1k.jpg`<br>`https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/pavement_01/pavement_01_nor_gl_1k.jpg`<br>`https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/pavement_01/pavement_01_rough_1k.jpg`                                                                                                                                                                                                                                 |
| `facade`                     | **Beige Wall 001**, Dimitrios Savva (photography) and Rico Cilliers (processing), `https://polyhaven.com/a/beige_wall_001` | `https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/beige_wall_001/beige_wall_001_diff_1k.jpg`<br>`https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/beige_wall_001/beige_wall_001_nor_gl_1k.jpg`<br>`https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/beige_wall_001/beige_wall_001_rough_1k.jpg`                                                                                                                                                                                                               |
| `bark`                       | **Bark Brown 02**, Rob Tuytel, `https://polyhaven.com/a/bark_brown_02`                                                     | `https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/bark_brown_02/bark_brown_02_diff_1k.jpg`<br>`https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/bark_brown_02/bark_brown_02_nor_gl_1k.jpg`<br>`https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/bark_brown_02/bark_brown_02_rough_1k.jpg`                                                                                                                                                                                                                     |
| `carPaint`                   | **Blue Metal Plate**, Rob Tuytel, `https://polyhaven.com/a/blue_metal_plate`                                               | `https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/blue_metal_plate/blue_metal_plate_diff_1k.jpg`<br>`https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/blue_metal_plate/blue_metal_plate_nor_gl_1k.jpg`<br>`https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/blue_metal_plate/blue_metal_plate_rough_1k.jpg`                                                                                                                                                                                                   |
| `foliage`                    | **Leaf Set 001**, ambientCG, `https://ambientcg.com/a/LeafSet001`                                                          | `https://ambientcg.com/get?file=LeafSet001_1K-JPG.zip`; use only `LeafSet001_1K-JPG_Color.jpg`, `LeafSet001_1K-JPG_NormalGL.jpg`, `LeafSet001_1K-JPG_Opacity.jpg`, and `LeafSet001_1K-JPG_Roughness.jpg`                                                                                                                                                                                                                                                                                                                           |
| existing `grass` Low variant | **Grass Ground**, Charlotte Baglioni, `https://polyhaven.com/a/grass_ground`                                               | Reuse the already shipped `grass_ground_diff_1k.jpg`, `grass_ground_nor_gl_1k.jpg`, and `grass_ground_rough_1k.jpg`; their provenance URLs are `https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/grass_ground/grass_ground_diff_1k.jpg`, `https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/grass_ground/grass_ground_nor_gl_1k.jpg`, and `https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/grass_ground/grass_ground_rough_1k.jpg`. Do not download a second grass set or change the High/Medium grass source |

The preparation script must use these literal URLs and must not query for alternatives. Raw JPG/ZIP
files stay outside Git and the container context. If any URL fails, its page is not explicitly CC0,
or the ZIP does not contain the four named maps, the source is blocked; there is no Implementer
substitution choice.

### 4.4 Offline preparation recipe and committed texture files

Add one opt-in preparation utility, `scripts/prepare-visual-fidelity-assets.py`, using Python 3 and
Pillow already inspected on the development host (12.3.0). It is not imported by the app, build,
container, or quality gate; it must not install packages, contact a nonlisted host, or write raw
sources into the repository. It downloads only to a caller-selected temporary directory, verifies
JPEG/ZIP structure, strips metadata on output, emits SHA-256/size evidence, and writes only the 24
files below. The application loads only these same-origin WebP files through existing loaders. After
manually rechecking the licenses, the exact regeneration command from the repository root is:

```sh
python3 scripts/prepare-visual-fidelity-assets.py \
  --cache /tmp/opencode/task016-assets \
  --output apps/web/public/assets/textures \
  --provenance docs/reviews/TASK-016/asset-provenance.json \
  --confirm-cc0-review 2026-12-07
```

The confirmation argument is the date the operator actually reviewed the license pages, not permission
to skip that review. The utility fails closed without it and prints per-group and total byte counts.
It records each source's actual UTC download date in the cache; reusing a cached file preserves that
original date and records conversion separately rather than relabelling it as a fresh download.

General conversion rules:

- Use Lanczos resizing. Save albedo at WebP quality 88, normal at 95, and roughness at 90, method 6.
  Do not add KTX2, a transcoder, or an npm preparation dependency.
- For palette-controlled albedo, compute Rec.709 luminance, determine the 5th and 95th percentiles
  (opaque pixels only for foliage), and linearly map that interval to the stated grayscale range;
  clamp outside values. Output equal R/G/B so the runtime material/instance tint controls the palette.
  Normal maps remain OpenGL +Y and linear. Roughness remains linear.
- The `1k` variant for road/pavement/facade contains 1024 albedo and 512 normal/roughness. The `512`
  variant contains 512 maps. Both variants reference the same committed 512 normal and roughness
  files; manifest file enumeration must de-duplicate those shared paths.
- Bark, car paint, and foliage have only a `512` variant and use the existing fallback selection to
  serve every tier. Existing grass keeps its 1K JPEG variant and gains a 512 WebP variant.

| Group         | Required committed files under `apps/web/public/assets/textures/`                                                                                                      | Source-specific transformation                                                                                                                                                                                                                                                                                                      |
| ------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Road (4)      | `road/asphalt_floor_albedo_1024.webp`, `road/asphalt_floor_albedo_512.webp`, `road/asphalt_floor_normal_512.webp`, `road/asphalt_floor_roughness_512.webp`             | Resize only; retain the clean fine aggregate, not the rejected cracked `asphalt_02`. Runtime tint `#b9d2eb`, normalScale 0.35.                                                                                                                                                                                                      |
| Pavement (4)  | `pavement/pavement_01_albedo_1024.webp`, `pavement/pavement_01_albedo_512.webp`, `pavement/pavement_01_normal_512.webp`, `pavement/pavement_01_roughness_512.webp`     | Albedo grayscale range 0.65–1.0; runtime tint canonical pavement `#d8c5aa`, normalScale 0.55.                                                                                                                                                                                                                                       |
| Facade (4)    | `facade/beige_wall_001_albedo_1024.webp`, `facade/beige_wall_001_albedo_512.webp`, `facade/beige_wall_001_normal_512.webp`, `facade/beige_wall_001_roughness_512.webp` | Albedo grayscale range 0.78–1.0; preserve each existing wall tint and use normalScale 0.45.                                                                                                                                                                                                                                         |
| Grass Low (3) | `grass/grass_ground_albedo_512.webp`, `grass/grass_ground_normal_512.webp`, `grass/grass_ground_roughness_512.webp`                                                    | Downsample the currently shipped grass maps; existing 1K tint/repeat is unchanged.                                                                                                                                                                                                                                                  |
| Bark (3)      | `bark/bark_brown_02_albedo_512.webp`, `bark/bark_brown_02_normal_512.webp`, `bark/bark_brown_02_roughness_512.webp`                                                    | Albedo grayscale range 0.45–0.85; runtime tint `#a67c5b`, normalScale 0.90, repeat [2,3].                                                                                                                                                                                                                                           |
| Car paint (3) | `car/car_paint_albedo_512.webp`, `car/car_paint_normal_512.webp`, `car/car_paint_roughness_512.webp`                                                                   | Crop all three maps to exactly `(left=320, top=256, right=704, bottom=640)` from the 1K sources, then resize to 512. This excludes vertical panel seams. Albedo grayscale range 0.75–1.0; roughness is remapped per channel to `0.24 + 0.16 × source`. Clamp UVs.                                                                   |
| Foliage (3)   | `foliage/leaf_cluster_albedo_alpha_512.webp`, `foliage/leaf_cluster_normal_512.webp`, `foliage/leaf_cluster_roughness_512.webp`                                        | Resize all four source maps to 512. Albedo grayscale range 0.55–1.0 using only opacity>128 pixels for percentiles; put the source opacity in WebP alpha. Dilate nearest opaque RGB four pixels into transparent regions before saving to suppress mip halos. Clamp UVs and tint per instance from the existing green/pink palettes. |

The car crop is a deliberate, inspected source region, not an instruction to find a nicer crop. No
logos, license plates, people, building identities, or reference-game pixels may be introduced.

### 4.5 Applying richer surfaces without changing the scene contract

1. **Road:** both outer-road planes use `road`. Generate UVs from local geometry dimensions so one
   texture tile covers 2.3 × 2.3 world units and use repeat [1,1]. This avoids applying conflicting
   repeats to the shared URL on horizontal and vertical roads. Existing lane markings and sidewalks
   remain procedural. The current flat road material is the local fallback.
2. **Pavement:** replace only the procedural hero pavement material on the plaza circle and five path
   segments with `pavement`; retain the existing 2.4-world-unit UV scale, geometry, borders, and
   procedural material as the local loading/error fallback.
3. **Facades:** replace only `wallMaterial` in `Cafe.tsx`, `Residence.tsx`, and `House.tsx` with
   `facade`, repeat [2,2], and the current per-building colors. Trim, foundation stone, shingles,
   playground sand, fountain stone, distant houses, and all other prop materials stay procedural;
   their hooks and geometry are not broadly refactored.
4. **Grass:** Medium/High/Ultra keep the current 1K grass maps and tint/repeat. Low selects the new
   512 variant, eliminating the old one-resolution-only deviation for newly selected photo surfaces.
5. **Bark and foliage:** use the shared materials described in §4.2 and §4.4. Existing palette color
   arrays remain the only canopy color source.
6. Every photographic subsystem has a local `AssetBoundary` whose loading and error fallback is the
   existing procedural/flat material or geometry for that subsystem. A failed photo map never removes
   a whole building, all of Nature, or `PlazaScene`, and it never leaves a magenta production
   placeholder. The reset key includes asset ID and selected resolution.

### 4.6 Resolution selection, loading stability, and resource ownership

1. Extend `TextureResolution` with `'512'`. Add a manifest helper mapping `textureScale <= 0.5` to
   `'512'` and larger values to `'1k'`; `selectTextureVariant` fallback order is `'2k'`, `'1k'`,
   `'512'`. No 2K asset is added. Every photo material passes the tier's anisotropy through the existing
   device-cap clamp and uses sRGB only for albedo.
2. Extend `UsePBRMaterialOptions` only with the required `normalScale`, `metalness`,
   `envMapIntensity`, `alphaTest`, `side`, and repeat/clamp wrapping controls. Preserve existing
   defaults and consumers. An asset's repeat/wrapping is canonical wherever its URL is shared.
3. Add `ParkedPBRMaterial.tsx` to stage loading locally with the existing `AssetBoundary`; it does not
   change that boundary or `GameCanvas`. Before a photographic subsystem first enters normal play, the
   parked component starts the selected URLs through `useTexture.preload`, then resolves them through
   `usePBRMaterial` so decode and the loader's GPU upload effect complete before its readiness effect
   fires. It returns no geometry. The caller keeps the procedural fallback attached during this initial
   staging. On tier change, the old material remains attached while the target variant is staged in
   the same way; only the readiness event swaps the material, after which the old variant is released
   once its users unmount. A failed target keeps the old/procedural material and reports only the local
   error. There must be no fresh unpreloaded `useTexture` request in an already-visible material and
   no blanket plaza Suspense to catch it after TASK-014.
4. Geometry is built once per tier and shared by instances. Materials, merged geometries, custom depth
   materials, and any cloned textures are memoized and disposed with the same ownership conventions as
   existing code. Source primitive geometries are disposed after merging. `usePBRMaterial` retains each
   selected URL with a per-URL user count in an effect and releases it on cleanup; only a zero-user URL
   is disposed and removed from the drei cache. This is required because 1K and 512 variants share
   normal/roughness URLs. `disposePBRTextureAsset` is for whole-asset retirement only and must not be
   called for an ordinary tier swap. No geometry/material creation, React/Zustand write, or texture
   traversal occurs every frame.

### 4.7 Asset inventory, provenance, and hard budgets

1. Extend `AssetAttribution` with optional `retrievedAt` (`YYYY-MM-DD`) and `downloadUrls` fields.
   They are mandatory for `road`, `pavement`, `facade`, `bark`, `carPaint`, `foliage`, and `grass`.
   Grass uses its documented 2026-12-06 retrieval; each new source uses its actual download date.
   New entries use license `CC0 1.0`, the canonical CC0 URL, the exact source/download URLs above, and
   a modification note covering crops, grayscale ranges, resizing, alpha composition, and WebP work.
2. `getAssetFilePaths` and `getAllAssetPaths` return unique paths even where two variants share a
   normal/roughness file. Register every new entry in `ASSET_ENTRIES`, `ALL_ASSET_ENTRIES`, and
   `ASSET_MANIFEST.textures`; add only fixed lookup paths needed by consumers. The final manifest and
   filesystem each contain exactly **44 shipped asset files**: the original 20 plus the 24 in §4.4.
3. Record the same provenance, per-file bytes, SHA-256, dimensions, and total in
   `THIRD_PARTY_NOTICES.md` and `docs/technical/assets-licensing.md`. The preparation report and raw
   verifier output belong in `docs/reviews/TASK-016/`.
4. The net committed increase is at most **4 MiB = 4,194,304 bytes**, stricter than the approved
   4–6 MiB envelope. With the measured 12,135,484-byte baseline, the verifier's new absolute total
   cap is exactly **16,329,788 bytes** (15.573299 MiB). The existing 5 MiB per-file cap remains.
5. Per-group caps make over-budget selection mechanical rather than discretionary:

| New group           |                             Maximum committed bytes |
| ------------------- | --------------------------------------------------: |
| Road (4 files)      |                                1,310,720 (1.25 MiB) |
| Pavement (4 files)  |                                 917,504 (0.875 MiB) |
| Facade (4 files)    |                                 393,216 (0.375 MiB) |
| Grass Low (3 files) |                                 393,216 (0.375 MiB) |
| Bark (3 files)      |                                 655,360 (0.625 MiB) |
| Car paint (3 files) |                                 131,072 (0.125 MiB) |
| Foliage (3 files)   |                                  262,144 (0.25 MiB) |
| **Total ceiling**   | **4,194,304 bytes; group subtotal 4,063,232 bytes** |

6. Extend `verify-assets.mjs` to enforce the exact total, unique manifest/filesystem coverage,
   retrieval fields for these seven entries, WebP dimensions, power-of-two sizes, the expected 512 or
   1024 dimension from each new filename, and a real alpha channel in the foliage albedo. It must
   continue to reject unsupported GLB extensions and raw-source/public-ignore violations. If a normal
   map shows compression artifacts, the only permitted remediation is to regenerate that same map at
   quality 98, then lossless if necessary, while remaining within every cap; exceeding a cap returns
   to the Orchestrator.

### 4.8 Development probe and evidence instrumentation

1. Extend `?assetProbe=1` with a static example of the actual procedural car, one actual foliated tree,
   and small road/pavement/facade/bark material samples. Use the production factories/materials, not a
   second visual implementation. Keep the existing humanoid/bench checks and initial camera
   `[4.4,3.1,5.6]`, target `[0,0.9,0]`. Place the car at `[0,0,-1.8]` with Y rotation -0.25, a
   0.65-scale tree at `[-2.6,0,-1.8]`, and four 0.65-unit material cubes at
   `[2.25,0.5,-1.8]` (road), `[2.95,0.5,-1.8]` (pavement), `[2.25,1.25,-1.8]` (facade), and
   `[2.95,1.25,-1.8]` (bark). The probe must decode every one of the 24 new files and report all
   loader errors.
2. Extend the development-only counters/probe to report `gl.info.render.calls`, triangles, geometry
   and texture counts, plus unique texture dimensions and **estimated RGBA8-equivalent texture bytes**
   including 4/3 mip overhead. Texture enumeration runs on demand after loading or a tier switch, not
   every frame. A development snapshot must identify the selected variant, include the four actual
   traffic transforms for screenshot alignment, and distinguish full-scene working-set memory from
   the probe's decode-all memory. Preserve TASK-014's `gl.info.autoReset` ownership and all-pass
   accumulation; this task adds metrics without reverting the counter to last-pass-only values.
3. Keep all probe/counter additions behind `import.meta.env.DEV`; no new query string, setting, player
   label, or production diagnostic is needed. `?debugFps=1` remains the quick in-scene signal and
   `?assetProbe=1` remains the asset/visual probe.

## 5. Non-functional requirements

- **Zero cost and no new dependencies.** No npm package or lockfile change, paid asset, account,
  transcoder, meshopt/Draco decoder, Git LFS, CDN service, or card-required tool. Pillow is an
  existing one-off host tool only and is never needed to run/build the committed result.
- **No runtime third-party network.** New images are static, same-origin files under
  `apps/web/public/assets/`; models/textures never travel through WebSockets. Existing HTTP/CDN static
  hosting is sufficient.
- **Frame-time budget.** Use three 30-second production-build baseline and three after runs per tier
  on the same Intel Raptor Lake-S UHD (or a documented equivalent integrated GPU), Chromium,
  1440 × 900 CSS, deviceScaleFactor 2, adapter `integrated`, with no competing browser. On Medium,
  median average FPS is at least 30, the increase in `1000 / averageFPS` is at most 1.0 ms, median p50
  frame-time regression is at most 1.0 ms, and median p95 regression is at most 2.0 ms. On every
  other tier, average-frame-time and p50 regressions are at most 1.5 ms and no new console error is
  allowed. Existing absolute High/Ultra misses are reported, not hidden.
- **Texture-memory budget.** Estimated unique RGBA8-equivalent texture payload with mip overhead is
  at most 36 MiB of new steady-state textures on Medium/High/Ultra (hard ceiling 40 MiB), and at most
  12 MiB net above baseline on Low (hard ceiling 16 MiB). During a resolution swap, transient net
  texture growth is at most 72 MiB and must return to the steady cap after disposal. These estimates
  are not claims about driver-specific physical VRAM.
- **Rendering budgets.** Net full-scene draw calls do not increase at any tier. Cars use six calls;
  trunks/branches/core/cards use at most four. Net added triangles are at most 3,000 Low, 5,500
  Medium, and 8,000 High/Ultra at default placements. DPR and all existing `GraphicsConfig` values
  remain unchanged.
- **Reliability.** A missing/corrupt asset affects only its local subsystem and shows the old
  procedural fallback. Repeated tier changes, remounts, probe entry/exit, and WebGL restoration must
  not accumulate textures/materials or expose the whole-scene blank behavior TASK-014 addresses.
- **Determinism.** Geometry, card selection, palette assignment, LOD hysteresis, source crop, and
  asset preparation are deterministic. Runtime traffic keeps its current clock behavior. Benchmark
  comparisons use the same scene state and traffic phase.
- **Compatibility.** Use existing Three/R3F loaders and WebP/JPG/PNG only. Keep TypeScript strict and
  browser-only code out of Workers/shared packages. Paths with spaces must work in every preparation
  and verification command.
- **Visual accuracy.** Keep the canonical palette tints, warm lighting, controlled saturation, and
  readable stylized proportions. No character model/material changes, gritty source substitution,
  logos, environment map, post-processing effect, or 2K/4K download.
- **Accessibility and i18n.** No player-facing controls or copy are added, so no i18n key is needed.
  Existing HUD accessibility, reduced-motion behavior, Spanish default, and English completeness are
  unchanged. Development-only English diagnostic text is not player copy.
- **Security and authority.** No client input, server endpoint, room admission, position, economy,
  inventory, ownership, reward, database, or RLS contract changes. `PROTOCOL_VERSION` remains 1.
- **Maintainability and reviewability.** Pure geometry/LOD/selection logic has narrow unit tests.
  Review evidence includes actual before/after files, commands, renderer strings, screenshots, counts,
  hashes, provenance dates, and measured limitations. Screenshots are never presented as FPS proof.

## 6. Out of scope

- Photoreal or replacement characters, character textures, animations, or appearance contracts.
- Drivable/physics cars, wheel-spin simulation, new roads, traffic networking, new vehicle models,
  license plates, manufacturer logos, or brand-specific car replicas.
- Moving/removing trees or bushes, changing their colliders, wind animation, or new vegetation types.
- Full scene-wide retexturing of roofs, trim, fountain, furniture, playground, distant houses, or
  characters. Only the hero surfaces explicitly named in §4 are changed.
- KTX2/Basis, Draco, meshopt, quantization, new npm/native runtime dependencies, 2K/4K texture packs,
  environment maps, post-processing changes, new graphics settings, or canonical art-direction edits.
- New provider accounts, deployment workflows, hosted asset migration, R2, Git LFS, or cost-bearing
  services. No production deployment is authorized by this specification.
- Changes to HTTP routes, WebSocket messages, Durable Objects, Supabase migrations/RLS, game state
  stores, controls, HUD copy, or i18n dictionaries.
- Editing `docs/LIFE_SIMULATOR_AI_ARCHITECTURE.md`, `docs/art-direction.md`, or `docs/reference/**`.
- Additional RTX measurements are optional evidence, not a required second hardware gate. Further
  fidelity passes and any asset substitution require a later task/specification.

## 7. Affected modules and files

### New files

| Path                                                   | Purpose                                                                                    |
| ------------------------------------------------------ | ------------------------------------------------------------------------------------------ |
| `apps/web/src/game/scene/TrafficCars.tsx`              | Six-batch instanced traffic renderer and existing clock motion                             |
| `apps/web/src/game/scene/trafficGeometry.ts`           | Pure tiered procedural car geometry, material batch definitions, and motion helper         |
| `apps/web/src/game/scene/trafficGeometry.test.ts`      | Geometry, triangle, bounds, merge, palette, and motion tests                               |
| `apps/web/src/game/scene/Foliage.tsx`                  | Instanced bark, canopy cores, alpha cards, tier shadows, and disposal                      |
| `apps/web/src/game/scene/foliage.ts`                   | Pure cluster expansion, LOD/hysteresis, and authored-coverage calculations                 |
| `apps/web/src/game/scene/foliage.test.ts`              | 90-cluster, LOD, palette, coverage, and hysteresis tests                                   |
| `apps/web/src/game/dev/renderStats.ts`                 | Development-only renderer/texture snapshot and RGBA8-equivalent estimator                  |
| `apps/web/src/game/dev/renderStats.test.ts`            | De-duplication, dimension, and mip-estimate tests                                          |
| `apps/web/src/game/loaders/ParkedPBRMaterial.tsx`      | Local selected-variant preload, GPU-readiness staging, old-material retention, and swap    |
| `apps/web/src/game/loaders/pbrTextureLifetime.ts`      | Pure per-URL retain/release and zero-user eviction bookkeeping                             |
| `apps/web/src/game/loaders/pbrTextureLifetime.test.ts` | Shared-variant, zero-user, out-of-order cleanup, and retirement tests                      |
| `scripts/prepare-visual-fidelity-assets.py`            | Opt-in exact-source download, conversion, and provenance/hash report                       |
| 24 WebP files listed in §4.4                           | Same-origin optimized road, pavement, facade, grass-Low, bark, car-paint, and foliage maps |
| `docs/reviews/TASK-016/evidence.md`                    | Commands, measurements, manual checks, limitations, and links                              |
| `docs/reviews/TASK-016/asset-provenance.json`          | Download dates/URLs, transformations, file sizes, dimensions, and SHA-256                  |
| `docs/reviews/TASK-016/review.md`                      | Independent review result (Reviewer)                                                       |

### Modified files

| Path                                              | Change                                                                               |
| ------------------------------------------------- | ------------------------------------------------------------------------------------ |
| `apps/web/src/game/scene/DistantScene.tsx`        | Replace primitive `Car` with `TrafficCars`; apply/fall back road PBR material        |
| `apps/web/src/game/scene/Nature.tsx`              | Preserve placements/grass/flowers and delegate bark/canopies to `Foliage`            |
| `apps/web/src/game/scene/Ground.tsx`              | Resolution-select grass; add photographic pavement with procedural local fallback    |
| `apps/web/src/game/scene/Cafe.tsx`                | Replace only wall material with `facade`                                             |
| `apps/web/src/game/scene/Residence.tsx`           | Replace only wall material with `facade`                                             |
| `apps/web/src/game/scene/House.tsx`               | Replace only wall material with `facade`                                             |
| `apps/web/src/game/loaders/usePBRMaterial.ts`     | Required option support and per-URL lifetime tracking                                |
| `apps/web/src/game/loaders/assetManifest.ts`      | 512 support, six new texture entries, grass variant, provenance fields, unique paths |
| `apps/web/src/game/loaders/assetManifest.test.ts` | 44-file, provenance, shared-path, and resolution-selection tests                     |
| `apps/web/src/game/dev/FpsCounter.tsx`            | Development-only triangles/memory/count evidence                                     |
| `apps/web/src/game/dev/AssetProbe.tsx`            | Actual car/tree/material samples and decode/error/memory evidence                    |
| `scripts/verify-assets.mjs`                       | Exact 4 MiB increase cap, WebP/dimension/alpha/provenance and filesystem checks      |
| `THIRD_PARTY_NOTICES.md`                          | New CC0 notices, download dates/URLs, modifications, and inventory                   |
| Documentation and historical evidence in §14      | Current behavior, budgets, test guidance, provenance, and task/review evidence       |

### Explicitly untouched

| Path / area                                                                                             | Reason                                                                      |
| ------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------- |
| `apps/web/src/game/GameCanvas.tsx` and `loaders/AssetErrorBoundary.tsx`                                 | TASK-014 owns top-level stability and boundary design                       |
| `apps/web/src/game/settings/GraphicsConfig.ts`                                                          | Existing tier values are consumed, not retuned                              |
| `apps/web/src/game/textures.ts`                                                                         | Existing procedural generators remain local fallbacks; no wholesale rewrite |
| `apps/web/src/game/loaders/useAssetGLTF.ts`, `GLTFModel.tsx`                                            | No car/tree glTF is introduced                                              |
| `apps/api/**`, `apps/game-server/**`, `packages/game-types/**`, `packages/validation/**`, `supabase/**` | Pure client visuals; server, protocol, validation, and RLS unchanged        |
| `packages/game-config/src/world.ts` and colliders                                                       | Tree placements and gameplay geometry do not change                         |
| `package.json`, `apps/web/package.json`, `pnpm-lock.yaml`, `compose.yaml`, Containerfiles               | No dependency, script-gate, deployment, or container-architecture change    |
| `docs/art-direction.md`, `docs/LIFE_SIMULATOR_AI_ARCHITECTURE.md`, `docs/reference/**`                  | Canonical visual/architecture sources are explicitly preserved              |

## 8. Data and API contracts

### Runtime and network contracts

There are no HTTP, WebSocket, database, migration, RLS, or persisted-player-data changes. Room
admission, movement, positions, traffic definitions, economy, inventory, ownership, rewards, and
`PROTOCOL_VERSION=1` remain unchanged. Traffic remains decorative client animation, never server
state. No model or texture is sent through a socket.

### Asset-manifest contract

- `TextureResolution` becomes `'512' | '1k' | '2k'`; no 2K file is added.
- `AssetAttribution.retrievedAt` is an optional ISO date for legacy entries and required for the seven
  texture entries named in §4.7. `downloadUrls` is an optional HTTPS URL array for legacy entries and
  required for those seven entries.
- `PBRTextureVariant` keeps `albedo`, `normal`, and `roughness` URL fields. Two variants may reference
  the same 512 normal/roughness URLs; file-enumeration helpers de-duplicate them. Texture selection
  falls back from 2K to 1K to 512 and reports the resolved variant.
- `ASSET_MANIFEST.textures` gains `road`, `pavement`, `facade`, `bark`, `carPaint`, and `foliage`;
  `grass` gains its 512 variant. No new model or animation entry exists.
- PBR URL lifetime is reference-counted per URL. Each mounted material retains its selected three
  URLs; cleanup releases them. Only a zero-user URL is disposed/cleared, so shared 512 data maps
  survive a variant swap while unused old albedos are released. Whole-asset disposal is reserved for
  retirement, not tier changes.
- The only new public file paths are the 24 exact WebP paths in §4.4. All use `/assets/textures/...`
  at runtime and resolve under `apps/web/public/` at build time.

### Graphics and evidence contracts

`GraphicsConfig` values and stores are unchanged. Foliage consumes `lodDistances` using the follow
target and hysteresis in §4.2. `createTrafficGeometry(tier)` returns the six shared material batches;
`sampleTrafficTransform(definition, elapsedSeconds)` preserves the legacy motion;
`createFoliageLayout(trees, bushes)` expands the fixed clusters; and
`resolveFoliageLod(distance, previousLevel, config)` applies the tier thresholds and hysteresis.
`TrafficCarBatch` accepts static transforms for the development probe, while `TrafficCars` supplies
the four moving defaults. `Foliage` accepts optional definitions and a Near override for the probe;
`Nature` uses the production placements and follow-target sampler. These are shared rendering
helpers, not duplicated probe visuals.

When `import.meta.env.DEV` and `?debugFps=1` are both active,
`window.__simsisVisualFidelity.getSnapshot()` returns tier, selected resolutions, renderer string,
calls, triangles, geometry/texture counts, unique texture dimensions, estimated bytes, actual traffic
transforms, and timestamp. The global is absent otherwise and in production. Benchmark JSON and
screenshots are stored under `docs/reviews/TASK-016/`; they are historical evidence, not runtime
configuration.

## 9. Security considerations

- Downloads are preparation-time HTTPS fetches from the exact Poly Haven and ambientCG URLs in §4.3;
  runtime code cannot import a URL or accept a user texture. No runtime third-party request or API key
  exists.
- Revalidate CC0 before intake. CC0 does not authorize logos, trademarks, personal data, or implied
  endorsement. The procedural car is generic and the selected textures contain no identities.
- Reject malformed/truncated JPEG, ZIP, WebP, or unexpected ZIP members; do not execute downloaded
  `.blend`, `.usdc`, `.mtlx`, or `.tres` content. Strip image metadata and record SHA-256 for every
  shipped derivative. Raw sources remain outside Git/container context.
- Do not load scripts, HTML, SVG, external references, Draco/meshopt decoders, or executable model
  content. No new glTF is accepted in this task.
- No secrets, credentials, client-supplied asset path, new user input, or new user-owned table is
  introduced. Existing server authority and RLS remain untouched.
- Development probes remain excluded from production so diagnostic renderer/memory information is not
  exposed as a new production attack surface.

## 10. Free-tier and deployment impact

| Area                | Task use                                                | Free-tier / deployment impact                                                        | Guardrail                                                                   |
| ------------------- | ------------------------------------------------------- | ------------------------------------------------------------------------------------ | --------------------------------------------------------------------------- |
| Static assets       | 24 WebP files, at most 4 MiB net                        | Uses existing same-origin static bundle; no new service or provider quota assumption | Absolute total 16,329,788 bytes; per-file 5 MiB maximum                     |
| Runtime network     | Initial/tier-selected image downloads only              | Slightly larger HTTP working set; no WebSocket or API traffic increase               | Preload selected variant; same-origin only; old variant disposed after swap |
| GPU/CPU             | Procedural cars, foliage cards, PBR maps                | Possible fill-rate/memory cost offset by aggressive static batching                  | §5 draw/triangle/memory/frame-time gates and all-tier measurements          |
| Tooling             | Existing Python/Pillow one-off preparation              | No build/CI/hosted runner dependency and no npm install                              | Committed outputs build without Python; preparation never auto-installs     |
| Cloudflare/Supabase | No change                                               | No deployment, Worker, Durable Object, database, storage, or auth impact             | No provider configuration or deployment files modified                      |
| Licensing           | Six new CC0 texture sources plus derived existing grass | No subscription, attribution fee, or paid marketplace                                | Provenance fields, notices, hashes, and verifier are mandatory              |

## 11. Acceptance criteria (testable)

- [ ] **AC-01 — Complete procedural car read.** `trafficGeometry.test.ts` proves that all four
      instances share one tier-specific geometry set. `docs/reviews/TASK-016/cars-probe-after.png` shows a
      representative car with a shaped hood/rear deck, painted roof and pillars, front/rear glazing, two
      side panes on each side, B-pillars, bumpers, three-slat grille, two mirrors, two headlights, two
      taillights, four tires, and four lighter rims. Medium+ includes five spokes per wheel; no logo or
      downloaded car model is present.
- [ ] **AC-02 — Traffic behavior and batching are preserved.** Unit tests match the former progress,
      lane, axis, direction, speed, offset, and wrap behavior at boundary samples. The main scene uses
      exactly six car draw calls for four cars, no per-frame React state/allocation, and the original four
      paint colors.
- [ ] **AC-03 — Visible green and cherry foliage.** At default desktop zoom on High, all nine trees and
      seven bushes retain their placements and have discrete leaf silhouettes from either Near or Mid
      cards. A synthetic all-Near configuration activates 62 tree and 28 bush card instances. Each full
      cross has two quads/four triangles and samples the six-leaf atlas. Existing green/pink palettes,
      colliders, flowers, and grass are unchanged.
- [ ] **AC-04 — LOD follows the tier contract.** Unit and browser checks demonstrate near/mid/far at
      every `lodDistances` pair, 90/45/0 counts in synthetic all-Near/all-Mid/all-Far configurations,
      0.70/0.85/1.0 core scales, deterministic even-cluster selection, no per-frame React state, and no
      oscillation inside the 2-unit hysteresis band.
- [ ] **AC-05 — Alpha, shadows, and overdraw stay bounded.** Materials use alphaTest 0.45 with no
      transparency sorting. Low/Medium cards cast no shadow; High/Ultra cards use the alpha-matched custom
      depth material and cores do not double-cast. Tests prove card-area ratio ≤1.25 and near combined
      coverage ratio ≤1.75; four probe views show no rectangular edges, opaque cards, black halos, or
      z-sort flicker.
- [ ] **AC-06 — Required hero surfaces are upgraded.** Road, plaza pavement, the three primary
      building walls, bark, and car paint use the exact named photographic sets; Low grass uses the new
      512 derivative. UV scale/tints/normal scales match §4.4–§4.5, and trim/roofs/fountain/playground/
      distant houses remain procedural.
- [ ] **AC-07 — Tier texture selection and color spaces are correct.** Tests prove 0.5 selects 512,
      larger scales select 1K, and 2K→1K→512 fallback works. Road/pavement/facade 1K variants use 1024
      albedo plus 512 normal/roughness with shared paths; bark/car/foliage resolve to 512. Runtime checks
      show anisotropy 1/2/4/8 capped by the device, sRGB albedo, linear data maps, and no 2K/KTX2 file.
- [ ] **AC-08 — Loading never blanks the plaza.** On initial load and 20 consecutive Low↔Ultra tier
      changes, target maps are preloaded/parked before swap and old resources are released afterward.
      Blocking one new map at a time affects only its subsystem and displays its previous procedural/flat
      fallback; `PlazaScene`, HUD, characters, and room connection remain mounted with no black frame.
- [ ] **AC-09 — Provenance is complete and CC0-only.** All seven required texture entries have author,
      source page, exact download URL(s), CC0 1.0/deed, actual retrieval date, and modification notes.
      Every new image derivative has dimensions, bytes, and SHA-256 in the inventory/evidence;
      manifest, notices, and `asset-provenance.json` agree. No other new asset license or source
      appears.
- [ ] **AC-10 — The committed bundle is within hard limits.** `node scripts/verify-assets.mjs` proves
      exactly 44 unique shipped files and 16,329,788 bytes or fewer in total, a net increase of at most
      4,194,304 bytes, every §4.7 group cap, no unlisted public asset, and every file below 5 MiB. No raw
      JPG, ZIP, source archive, glTF car, or unapproved/duplicate source set was added.
- [ ] **AC-11 — Texture payload respects steady and transient budgets.** Development snapshots and
      dimension calculations prove at most 40 MiB net estimated texture growth on Medium/High/Ultra,
      16 MiB on Low, and 72 MiB during a tier swap, including 4/3 mip overhead. Counts return to the
      steady values after 20 tier changes; evidence labels these as RGBA8-equivalent estimates.
- [ ] **AC-12 — Draw and triangle budgets hold at every tier.** At identical camera/room states, net
      full-scene calls are after≤before on Low/Medium/High/Ultra, cars use six calls, the
      trunk/branch/canopy-core/leaf-card subsystem uses at most four, and net added triangles do not
      exceed 3,000/5,500/8,000/8,000 respectively. Existing grass/flower draws and the frozen graphics
      table are unchanged.
- [ ] **AC-13 — Measured frame-time regression is bounded.** The three-run TASK-014-baseline versus
      after matrix on the same integrated GPU satisfies every Medium gate in §5 (average FPS≥30,
      average-frame-time delta≤1.0 ms, p50 delta≤1.0 ms, p95 delta≤2.0 ms) and the 1.5 ms average/p50
      limit on every other tier. Raw JSON, renderer string, canvas backing, and any pre-existing misses
      are included; no console error occurs.
- [ ] **AC-14 — Car screenshots are comparable and substantive.** `cars-scene-before.png` and
      `cars-scene-after.png` use High, 1440 × 900, DPR 1, reset camera, zoom multiplier 1.0, identical
      local-player/room state, and the same blue-car progress within 0.5 world units, confirmed by the
      development traffic-transform snapshots. The after image shows the AC-01 silhouette/details at
      actual distance; `cars-probe-after.png` uses the untouched initial
      probe camera/target for close inspection.
- [ ] **AC-15 — Foliage screenshots prove leaves rather than blobs.** `foliage-scene-before.png` and
      `foliage-scene-after.png` use the same High desktop/reset/zoom state and show both a green and cherry
      tree. `foliage-probe-front.png`, `foliage-probe-right.png`, `foliage-probe-back.png`, and
      `foliage-probe-left.png` show the actual tree from the four TS-03 views at the initial probe
      distance with readable leaf edges, textured bark, plausible tier shadow, and no card/halo artifacts.
      A mobile 390 × 844 after shot remains readable.
- [ ] **AC-16 — Surface screenshots preserve the approved look.** `surfaces-scene-before.png` and
      `surfaces-scene-after.png` show the same plaza/road/building framing, while `surfaces-probe-after.png`
      shows tile joints, clean asphalt grain, plaster microdetail, bark furrows, and car-paint response.
      The existing wall/pavement/car/leaf palette tints and warm light remain; no character or canonical
      art-direction file changed.
- [ ] **AC-17 — The development probe is comprehensive and production-safe.** `?assetProbe=1`
      decodes all 24 new files, lists all new entries, and reports zero errors while displaying actual
      car/tree/material samples and memory/counts. `?debugFps=1` reports calls, triangles, and texture
      statistics on demand. Production bundle searches find no `assetProbe`, `debugFps`, or
      `__simsisVisualFidelity` marker.
- [ ] **AC-18 — Resource ownership survives lifecycle tests.** Automated and browser checks show
      shared geometry/materials, disposal of merged inputs and custom depth materials, correct texture
      cache ownership, no new per-frame React state or texture traversal, and stable counts after 20 tier
      changes, 10 probe enter/exit cycles, five canvas remounts, and one TASK-014 context
      loss/restoration cycle.
- [ ] **AC-19 — Automated coverage and quality gates pass.** New
      geometry/LOD/manifest/render-stats/texture-lifetime tests pass, `node scripts/verify-assets.mjs`
      passes, `npx pnpm --filter @the-simsis/web test`
      passes, and `npx pnpm check` exits 0 with formatting, docs, lint, typecheck, all tests, and build.
      No test/lint rule or production dependency was weakened or added.
- [ ] **AC-20 — Container and manual play checks pass.** Cold-start with `podman compose up --build -d`;
      verify healthy services, web root, API/game-server health, and guest room join. Run
      `podman compose --profile test run --rm check` and `podman compose --profile test run --rm smoke`.
      A container-served manual pass records desktop 1440 × 900 and mobile 390 × 844 visuals, all four
      tiers, ES/EN smoke, chat/movement, and teardown with `podman compose down` and no console error.
- [ ] **AC-21 — Documentation and evidence are complete.** Every required path in §14 is updated in
      the same change, `docs/art-direction.md` is untouched, task/review records link the raw screenshots,
      provenance, verifier output, and baseline/after benchmark JSON, and `npx pnpm docs:check` plus
      `npx pnpm format:check` pass. The Reviewer can reproduce every acceptance claim from named files.

## 12. Test scenarios

### TS-01 — Procedural geometry and traffic regression

1. Run `npx pnpm --filter @the-simsis/web exec vitest run src/game/scene/trafficGeometry.test.ts`.
2. Expected: six valid merged geometry batches, finite position/normal/UV attributes, correct bounds,
   tier triangle caps, required detail parts, palette assignments, and exact legacy motion/wrap
   samples. No glTF or brand asset is loaded.

### TS-02 — Foliage coverage and LOD hysteresis

1. Run `npx pnpm --filter @the-simsis/web exec vitest run src/game/scene/foliage.test.ts`.
2. Expected: 62 tree + 28 bush clusters, four triangles per full card cross, 90/45/0 instances in
   synthetic all-Near/all-Mid/all-Far configurations, correct palette/core scales, ratio≤1.25 and
   combined near ratio≤1.75, and no threshold oscillation inside the 2-unit hysteresis band.

### TS-03 — Asset decode, dimensions, and visual probe

1. Start the development stack and open `http://localhost:5173/?assetProbe=1` on High.
2. Wait for every new texture and sample to decode, then inspect the car/tree/materials from the fixed
   initial view and capture foliage from front `[4.4,3.1,5.6]`, right `[-4.4,3.1,5.6]`, back
   `[4.4,3.1,-5.6]`, and left `[-4.4,3.1,-5.6]`, all targeting `[0,0.9,0]`.
3. Expected: 24 new files decoded, zero loader/console errors, AC-01/03/05/06 visuals, and correct
   probe-only decode-all statistics. The production build contains no probe code.

### TS-04 — Tier switching and local failure fallback

1. With Network request blocking available, load normally, then switch Low→Medium→High→Ultra→Low 20
   times and record counts after each settled swap.
2. Repeat with each new map blocked once, including a mid-play target-resolution request.
3. Expected: no plaza-wide suspension or black frame; only the affected road/pavement/wall/bark/car/
   foliage subsystem uses its old fallback; counts settle without accumulation; room/HUD remain live.

### TS-05 — Provenance and byte-budget gate

1. Run the preparation utility only if regenerating assets, then `node scripts/verify-assets.mjs`.
2. Compare its report with `asset-provenance.json`, `THIRD_PARTY_NOTICES.md`, and the technical
   inventory; list the actual public files independently.
3. Expected: 44 unique files, exact provenance/dimensions/hashes, all group caps, and total≤16,329,788
   bytes. Removing a notice date, adding an unlisted file, or exceeding a cap fails the verifier.

### TS-06 — Baseline/after renderer measurements

1. On merged TASK-014, land only the measurement instrumentation without changing scene visuals. Run
   three production 30 s benchmarks per tier at 1440 × 900, deviceScaleFactor 2, integrated adapter;
   save `baseline-intel-*.json` and in-scene counter/traffic snapshots.
2. After the visual implementation, repeat under the same browser/GPU/scene conditions and save
   `after-intel-*.json` plus snapshots.
3. Expected: AC-11/12/13 limits. Report actual values and baseline limitations; do not substitute a
   screenshot, development-server FPS, or software renderer for hardware evidence.

### TS-07 — Lifecycle and context restoration

1. Exercise 20 tier swaps, 10 probe enter/exit cycles, five canvas remounts, and one forced context
   loss/restoration using TASK-014's development mechanism.
2. Expected: stable geometry/material/texture counts after settling, no duplicate animation loop, no
   per-frame React state, no stale selected variant, and no black screen or console error.

### TS-08 — Container cold start, desktop/mobile play, and teardown

1. Run `podman compose up --build -d`, `podman compose ps`, and check web/API/game-server health.
2. Run `podman compose --profile test run --rm check` and `podman compose --profile test run --rm
smoke`; then inspect the container-served game at 1440 × 900 and 390 × 844 in ES and EN.
3. Join a guest room, walk, chat, zoom, and switch every tier. Finish with `podman compose down`.
4. Expected: all commands/checks pass, visual evidence is captured, no layout/control/network
   regression or console error occurs, and teardown succeeds.

### TS-09 — Documentation and full quality gate

1. Run `npx pnpm docs:check`, `npx pnpm format:check`, and `npx pnpm check`.
2. Expected: exit 0 for each, all §14 paths present and accurate, the canonical art direction and
   handbook unchanged, and evidence linked from the task/review records.

## 13. Open questions and assumptions

### Open questions

None blocking. The car approach, foliage technique, source files, preparation recipe, budgets, LOD
semantics, shadow tiers, visual evidence, and acceptance thresholds are fixed above. The remaining
schedule dependency is TASK-014's merge, not an open design question.

### Assumptions

- TASK-014 merges its specified removal of the blanket plaza Suspense, corrected all-pass development
  counters, and context-restoration test hook. This task's `ParkedPBRMaterial` uses the retained local
  `AssetBoundary` and existing loader cache; no additional TASK-014 loading API or second boundary
  system is assumed.
- TASK-014 does not add or replace shipped assets, so the 12,135,484-byte baseline still holds at the
  branch cut. If its merge changes that baseline, the Orchestrator must amend the absolute cap before
  implementation rather than silently treating the increase as part of TASK-016.
- The integrated reference GPU used by the existing benchmark evidence remains available. If hardware
  access is unavailable, AC-13 is verification-blocked and must be reported exactly; it cannot be
  inferred from another GPU or a screenshot.
- The inspected host's Python 3/Pillow remains available for optional regeneration. The committed app
  never depends on them. A missing preparation tool does not authorize different source content or a
  new runtime dependency.
- Provider pages/files remain available and CC0 at actual intake. A changed license, unavailable
  asset, or unexpected archive is an Orchestrator escalation, not a substitution opportunity.
- The user-approved hybrid envelope is recorded by the Orchestrator/task context. This spec chooses a
  stricter 4 MiB net cap within that approval; no larger follow-up increase is implied.

### Risks and mitigations

| Risk                                                                            | Mitigation                                                                                                                                    |
| ------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| Photographic loading re-suspends the visible scene or recreates the black blink | Use `ParkedPBRMaterial`, TASK-014's removal of blanket Suspense, local procedural fallbacks, 20-swap/failure tests, and no GameCanvas edit    |
| Alpha cards create fill-rate, halo, sorting, or shadow artifacts                | 90-instance cap, two quads per cluster, authored coverage tests, alphaTest only, mip bleed, Low/Medium core shadows, High/Ultra matched depth |
| Richer geometry raises calls/triangles despite the fidelity goal                | Six car batches and global foliage/bark instancing; net calls must not increase and triangle caps are measured                                |
| Texture memory grows at tier switches                                           | Selected-variant-only steady loading, old-material retention then disposal, explicit steady/72 MiB transient caps and lifecycle snapshots     |
| Lossy WebP normal maps shimmer or band                                          | Quality 95 starting point, named probe comparisons, same-map quality-98/lossless-only remediation within the hard cap                         |
| Photo colors overpower stylized realism                                         | Exact grayscale normalization, fixed palette tints, clean source shortlist, no new lighting/effects, paired screenshots                       |
| License or provenance drift                                                     | Exact URL allowlist, pre-intake license recheck, mandatory dates/download URLs/hashes/notices, verifier failure on omissions                  |
| Existing integrated-GPU misses are misrepresented as solved                     | Fresh TASK-014 baseline and raw after data; regression budgets plus explicit retention of pre-existing limitations                            |

## 14. Documentation impact

- **Documentation required:** yes
- **Reason:** This changes visible world content, environment LOD, rendering and texture budgets,
  development verification, and the shipped third-party inventory. Current technical and game docs
  must describe the implemented result rather than the primitive baseline. The canonical art direction
  is **not** modified because the user approved a fidelity upgrade within the existing stylized-realism
  direction through TASK-016; this is not a new aesthetic or a photoreal-character decision.
- **Game Codex:**
  - `docs/game/world.md` — update the current-build visual descriptions for the four detailed
    decorative cars, foliated nine trees/seven bushes, photographic hero surfaces, unchanged
    walkability/colliders, and the fact that streets remain nonplayable. Add this spec to `Related
spec` and the new scene files to `Related code`; verify `Last reviewed` only after inspection.
  - `docs/game/art-bible.md` — record how procedural car detail, leaf cards/cores, palette-controlled
    photographic materials, and tier shadow treatment apply the existing art direction. Explicitly
    retain the prohibition on photoreal characters and link to, rather than edit, the canonical art
    direction. Add this spec and relevant scene files to metadata.
  - `docs/game/README.md`, `docs/game/roadmap.md`, and other Game Codex files — **none**; no new
    chapter, gameplay system, destination, or roadmap promise is introduced.
- **Engineering Manual:**
  - `docs/technical/rendering-performance.md` — document the actual car/foliage batching, follow-target
    environment LOD and hysteresis, alpha/shadow rules, resolution selection, measured draw/triangle/
    texture budgets, preload/fallback behavior, fresh benchmark results, and remaining GPU limits.
    Remove the obsolete statement that environment `lodDistances` has no consumer and update metadata.
  - `docs/technical/assets-licensing.md` — replace the 20-file/11.57-MiB current inventory with the
    verified 44-file result; record the 16,329,788-byte absolute cap and 4 MiB net increase, all new
    CC0 sources/dates/direct URLs/modifications/dimensions/hashes, the exact preparation utility, and
    strengthened verifier coverage. Preserve historical values only in clearly labeled history.
  - `docs/technical/testing.md` — add the new narrow test files/commands, probe decode and fallback
    tests, lifecycle/context checks, before/after benchmark method, container/manual visual evidence,
    and documentation validation. Update current counts only from actual output and add this spec to
    metadata.
  - `docs/technical/README.md`, `architecture.md`, `development.md`, `deployment.md`, and
    `networking.md` — **none**; there is no new entry point, architecture boundary, setup required to
    run the committed app, deployment, or network contract. The optional preparation utility is
    documented in `assets-licensing.md`, not presented as an application prerequisite.
- **ADRs:** `none` — the work is a reversible client-rendering implementation within the approved
  stack, static asset hosting, zero-cost policy, and existing visual direction. ambientCG is only an
  additional preparation-time donor of one CC0 atlas under the existing asset-intake policy, not a
  runtime provider, provider migration, new license class, or hosting decision. Individual source
  files remain replaceable through the normal asset-intake process. There is no stack, security,
  persistence, deployment, or durable art-direction change; therefore `docs/adr/README.md` and
  `docs/templates/adr.md` are also untouched.
- **Templates/governance:** `none` — `docs/templates/**`, `docs/technical/documentation.md`,
  `AGENTS.md`, and `.opencode/agents/**` already cover this spec/review process and need no rule or
  ownership change.
- **Root/project docs:**
  - `THIRD_PARTY_NOTICES.md` — add every new CC0 asset and derived file with author, exact source and
    download URLs, license/deed, actual retrieval date, modifications, dimensions, sizes, and hashes;
    update the inventory date and verifier description.
  - `README.md`, `docs/README.md`, `docs/art-direction.md`, and
    `docs/LIFE_SIMULATOR_AI_ARCHITECTURE.md` — **none**. No new root setup or portal entry point is
    required; the two canonical sources are deliberately preserved for the reasons above.
- **Historical records:**
  - `docs/specs/TASK-016-visual-fidelity.md` — this specification; preserve it as the in-flight
    decision record and do not rewrite older specs.
  - `docs/tasks/TASK-016.md` — Orchestrator updates the spec link/status/dependencies, copies this
    documentation-impact list and acceptance count, and later links implementation/review/evidence.
    The Implementer does not independently rewrite task scope or mark completion.
  - `docs/reviews/TASK-016/evidence.md`, `asset-provenance.json`, the named screenshot pairs/probe
    images, baseline/after JSON, and raw verifier output — created by the Implementer with actual
    commands, results, limitations, and any deviations.
  - `docs/reviews/TASK-016/review.md` — created by the independent Reviewer with the acceptance
    checklist, findings, security/license/performance assessment, and final outcome.
- **Validation:** run `npx pnpm docs:check` and `npx pnpm format:check`, then the full
  `npx pnpm check`; also run `node scripts/verify-assets.mjs` after asset changes. Manually verify
  every changed metadata path/link, confirm no stale 20-file/current-environment-LOD statement
  remains in maintained docs, confirm the canonical art direction and handbook are absent from the
  diff, and inspect the desktop/mobile screenshots plus the provenance and benchmark files.
