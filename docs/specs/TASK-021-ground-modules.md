# TASK-021 — Realistic ground and road modules

## 1. Title and task ID

- **Title:** TASK-021 — Realistic ground and road modules (visual realism, phase 2 of 3)
- **Task ID:** TASK-021
- **Spec path:** `docs/specs/TASK-021-ground-modules.md`
- **Status:** READY for implementation
- **Inspected state:** 2026-12-09; `main` commit `6a1991e` (merged TASK-019, PR #9). Inspected
  executable sources: `apps/web/src/game/scene/Ground.tsx` (lines 1–373),
  `apps/web/src/game/scene/DistantScene.tsx` (lines 10–16, 133–183, 185–298),
  `apps/web/src/game/scene/TrafficCars.tsx`, `apps/web/src/game/scene/trafficGeometry.ts`
  (lines 39–120, 160–175), `apps/web/src/game/scene/Nature.tsx` (lines 188–262),
  `apps/web/src/game/scene/foliage.ts` (lines 116–136),
  `apps/web/src/game/systems/CameraRig.tsx`, `apps/web/src/game/scene/PlazaScene.tsx`,
  `apps/web/src/game/scene/InstancedGLB.tsx`, `apps/web/src/game/scene/glbModels.ts`,
  `apps/web/src/game/loaders/StagedGLB.tsx`, `apps/web/src/game/loaders/useAssetGLTF.ts`,
  `apps/web/src/game/loaders/assetManifest.ts`, `scripts/prepare-glb-foliage-props.mjs`,
  `scripts/verify-assets.mjs`, `packages/game-config/src/world.ts`,
  `packages/game-config/src/pathfinding.ts`; plus
  `docs/specs/TASK-019-glb-foliage-props.md`, `docs/technical/assets-licensing.md`,
  `docs/technical/rendering-performance.md`, `docs/reviews/TASK-019/snapshot-after-*.json`, and
  read-only 3DAssets.dev `get_asset`/`get_pack`/`search_assets` records dated 2026-12-09.
- **Dependencies:** merged TASK-019 (`6a1991e`) agent-api intake pipeline, `StagedGLB`,
  `InstancedGLB`, verifier group caps, benchmark methodology, and frozen counters; merged TASK-018
  registry and ADR-0006; TASK-017 §11.1 Amendment 1 frame-time bounds. TASK-022 (buildings) is a
  later phase, not a dependency.
- **Readiness:** no blocking product, architecture, cost, or security decisions. The plain road
  section is a **mandatory hero asset**; the gully variant is **conditional** with a deterministic
  visual-fit outcome. A hero intake or visual-fit failure returns `BLOCKED` to the Orchestrator and
  does not authorize an unlisted substitute. Every geometry number below is derived from the
  inspected code plus catalogue records; the few facts that can only be proven from the received
  bytes are locked as intake-time gates with deterministic outcomes (§4.4.4, §4.6.4, AC-10).

## 2. Context

### 2.1 Executable baseline

- `Ground.tsx` renders the retained plaza ground: a 96 × 96 grass plane at `y = -0.09`
  (lines 217–224), a plaza disc of radius `13.4` at `y = -0.015` (lines 235–241), a curb ring
  `13.4 → 13.9` at `y = 0` (lines 243–249), a sidewalk ring `13.9 → 14.8` at `y = -0.02`
  (lines 251–257), three inlay rings at radii `4.45 / 7.2 / 10.4` at `y = 0.005` (lines 259–268),
  a marker ring `0.55 → 0.62` at `(0, 0.012, 3.7)` (lines 364–370), and five `PathSegment` strips
  (lines 127–177, 270–307). Every one of these is circular or plaza-interior geometry built from
  `CircleGeometry`/`RingGeometry`/`PlaneGeometry` with geometry-generated UVs on the shared
  photographic `Pavement 01` / `Grass Ground` / masonry presets.
- `DistantScene.tsx` renders the only two roads: `ROAD_X = 19.2`, `ROAD_Z = 19.2`,
  `ROAD_WIDTH = 4.6` (lines 10–12). `RoadSurfaces` mounts one horizontal plane `96 × 4.6` at
  `[0, -0.035, 19.2]` and one vertical plane `4.6 × 96` at `[19.2, -0.03, 0]` (lines 145–182);
  four sidewalk planes of width `1.25` sit at `19.2 ± 2.9` on both axes at `y = -0.02`
  (lines 205–206, 239–258); 22 lane-dash groups per road sit at `y = -0.012` (lines 269–289).
  There is **no** road at `x = -19.2` or `z = -19.2`.
- `trafficGeometry.ts` fixes the four decorative cars: lanes `17.6` and `20.8` on both axes,
  `y = 0`, path `-37 → +37` (lines 39–120). `BODY_WIDTH = 1.08`, wheels at `±0.56` with tire width
  `0.18`, so a car's outermost surface is `0.65` from its lane centre (lines 160–175). The file
  states these values define the decorative traffic read and the screenshot alignment contract and
  must not change.
- `foliage.ts` fixes the nine trees (lines 116–126). Two of them are near the new corridor:
  `south-center` at `(3.1, 15.2)` scale `1.0` and `east-2` at `(15.1, 12.2)` scale `1.05`.
  `Foliage.tsx` line 131 builds the procedural trunk as `CylinderGeometry(0.17, 0.27, 1.8, 8)`, so
  the trunk base radius is `0.27 × scale`. `south-west` at `(-15.2, 17.8)` already stands inside the
  current horizontal road plane — a pre-existing authored condition, not created by this task.
- `Nature.tsx` places 160 grass tufts (`ConeGeometry(0.08, 0.32, 4)`, lines 188–232) at
  `y = 0.12` with `y` scale `0.7–1.06`, on an ellipse whose radius reaches `21.4` in `x` and
  `15.4 + 1.5` in `z`. Their highest point is `0.12 + 0.16 × 1.06 = 0.29`.
- `CameraRig.tsx` uses a fixed offset `(23, 27, 23)` and `lookAt` a follow target, so the view
  direction never rotates. Elevation above the ground plane is `atan(27 / √(23² + 23²)) = 39.7°`.
  Base zoom is `min(width / 33, height / 25)`, so the visible world footprint is roughly constant
  (`≈ 40 × 39` ground units at multiplier `1`, `≈ 56 × 54` at the `0.72` minimum).
- `packages/game-config/src/world.ts` is the gameplay source: `WORLD_BOUNDS = ±13.5`,
  `PLAYER_RADIUS = 0.08`, `FOUNTAIN`, `COLLIDERS`, `BENCH_TRANSFORMS`, `isWalkable`,
  `isBodyWalkable`, `moveWithCollision`. `pathfinding.ts` builds the 54 × 54 grid once from those
  values. **Neither file is touched by this task.**
- `InstancedGLB.tsx` batches by `geometry.uuid : material.uuid : role`, allocates one
  `InstancedMesh` per batch with `capacity` instances, sets `frustumCulled = false`, and writes
  matrices only in a layout effect. `StagedGLB.tsx` uploads every source texture with
  `gl.initTexture` before rendering children and renders `null` while loading or after an error.
- `scripts/prepare-glb-foliage-props.mjs` already exports `ROOT`, `ASSETS`, `CATALOGUE_RECORD`,
  `sha256`, `isHttpsUrl`, `isAllowlistedUrl`, `parseArgs`, `assertExternalCachePath`, and
  `validateGlb(buffer, asset)`, with `MAX_DOWNLOAD_BYTES = 5 MiB`, `MAX_TEXTURE_AXIS = 1024`,
  `REQUEST_TIMEOUT_MS = 30_000`, `CDN_HOST = cdn.3dassets.dev`, and the closed extension set
  `{KHR_mesh_quantization, EXT_texture_webp}`.
- `scripts/verify-assets.mjs` currently enforces `MAX_TOTAL_BYTES = 24_718_396`,
  `BASELINE_BYTES = 16_253_850`, `MAX_NET_INCREASE_BYTES = 4_194_304`,
  `EFFECTIVE_TOTAL_BYTES = 20_448_154`, `BASE_FILE_COUNT = 68` plus the TASK-019 accepted count,
  the TASK-019 foliage/props caps, and the strict TASK-019 GLB checks.
- Post-TASK-019 frozen whole-frame counters (`docs/reviews/TASK-019/snapshot-after-*.json`, also in
  `docs/technical/rendering-performance.md`):

  | Tier   | Calls | Triangles | Scene-attached RGBA8+mip estimate |
  | ------ | ----: | --------: | --------------------------------: |
  | Low    |   942 |   177,654 |                     144,354,004 B |
  | Medium | 1,513 | 1,020,307 |                     178,957,012 B |
  | High   | 1,506 | 1,018,319 |                     178,957,012 B |
  | Ultra  | 1,503 | 1,019,235 |                     178,957,012 B |

### 2.2 Approved direction, provider, and byte decision

The user approved phase 2 of the 2026-12-09 visual-realism direction: realistic CC0 ground/road
geometry with real kerbs, level breaks, gullies, and markings, while photographic WebP tiling stays
on the large retained surfaces and the warm late-afternoon palette and readable proportions are
preserved. `docs/art-direction.md` and `docs/LIFE_SIMULATOR_AI_ARCHITECTURE.md` are not edited.

3DAssets.dev remains the registry's `agent-api` route (ADR-0006). This task is the explicit
download authorization for **only** the two immutable `cdnUrl` values in §4.1. Each is downloaded
once into an external cache, never crawled or mirrored, and never contacted by application runtime,
build, CI, container startup, or smoke tests. Only validated same-origin derivatives ship.

The user's per-phase `+4 MiB` approval applies to this phase and is re-baselined against the
verified post-TASK-019 tree:

- `BASELINE_BYTES` becomes **16,524,878** (the verified 75-file tree).
- `MAX_NET_INCREASE_BYTES` stays **4,194,304**.
- `EFFECTIVE_TOTAL_BYTES` becomes **16,524,878 + 4,194,304 = 20,719,182 bytes** and is the operative
  hard total.
- `MAX_TOTAL_BYTES` stays **24,718,396 bytes**; the per-file cap stays 5 MiB.

### 2.3 Discovery evidence and selection boundary

All catalogue facts below were returned by read-only tools on 2026-12-09 and are planning evidence,
not received-file evidence. At intake every asset must again prove `status: published`,
`license.slug: cc0-1.0`, the license URL, contributor, `aiGenerated`, `stats`, and extensions.

The `japanese-school-and-city-street` pack (slug `japanese-school-and-city-street`, 46 models,
7,939,172 B, 121,584 triangles) contains exactly two road modules and **no sidewalk, kerb-corner,
intersection, or crosswalk piece**: its `roads-infrastructure` members are the plain road section,
the gully variant, `running-track-edge-section` (3 × 0.18 × 1.66 m), `bicycle-rack`, and
`backstop-net-frame`. The pack's starter scene is forbidden.

A catalogue-wide search on 2026-12-09 found **no realistic-tagged junction or corner module**:
`road junction` and `sidewalk` return only `pixel-modern-city-street-*`, `voxel-city-districts-*`,
`medieval-mmo-*`, `halloween-slasher-street-*`, and `neon-dispatch-*` results, and the single
`crosswalk` hit is the voxel `pocket-borough-crosswalk-module`. Rejected candidates and reasons:

| Candidate (slug)                                                  | Dated facts                                                                   | Rejection reason                                                                                      |
| ----------------------------------------------------------------- | ----------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| `pocket-borough-crosswalk-module` / `pocket-borough-road-module`  | 6,368 B / 84 tris and 5,796 B / 72 tris; 2 × 0.25 × 2 m; tags `modern, voxel` | Voxel style is excluded by the style rule; 12.5 cm voxel grid cannot sit beside photographic surfaces |
| `city-park-and-playground-park-path-tile-straight-ead6247c`       | 17,184 B / 72 tris; 2 × 0.12 × 2 m; tags `modern, stylized`                   | Stylized; rectangular 2 m tile cannot compose the circular plaza without geometry authoring           |
| `city-park-and-playground-park-path-tile-curve-89d024ac`          | 24,172 B / 172 tris; 2 × 0.12 × 2 m; `stylized`                               | Same as above                                                                                         |
| `city-park-and-playground-park-lawn-tile-d8261076`                | 11,124 B / 180 tris; 4 × 0.324 × 4 m; `stylized`                              | Stylized turf module; the grass field keeps its photographic tiling                                   |
| `theme-park-rides-and-coasters-theme-park-rides-and-coa-c40c9e38` | 80,132 B / 676 tris; 8 × 0.142 × 8 m; tags `cute, stylized`                   | Cute/stylized theme-park palette; square 8 m tile cannot express the circular plaza                   |
| `izakaya-alley-and-ramen-shop-alley-kerb-and-drain-sect-bfcc714e` | 56,892 B / 144 tris; 4.001 × 0.27 × 0.9 m; `realistic`                        | Straight kerb run only; no circular kerb exists, so the plaza rings stay procedural                   |
| `bus-station-and-city-transit-kerb-section-raised-board-f3a2600a` | 16,068 B / 36 tris; 4 × 0.172 × 0.62 m; `stylized`                            | Stylized; straight run only                                                                           |
| `indian-bazaar-street-and-temple-pavement-module-c7306e0a`        | 53,172 B / 96 tris; 4 × 0.265 × 2.4 m; `realistic`                            | Theme-specific pack; would add a second road language beside the chosen module                        |
| `pixel-modern-city-street-road-junction-26ca5f61`                 | 8,868 B / 108 tris; 4 × 0.14 × 4 m; tags `modern, pixel`                      | Pixel style; the only junction geometry in the catalogue is non-realistic                             |

## 3. Goal

Add two validated realistic CC0 GLB road modules to the two outer roads so those roads carry real
kerbs, raised pavements, level breaks, gullies, and painted markings, while every existing ground
surface stays mounted and authoritative. The circular plaza, its rings, the marker, the five path
strips, the grass field, the distant ground, the junction square, all colliders, all walkability,
and all server authority remain exactly as they are. Low keeps the current flat ground with zero
ground-GLB requests. The result is not a plaza rebuild, a terrain change, a junction model, a
building phase, a whole-pack import, or permission to exceed the measured byte, triangle,
draw-call, texture, matrix, or frame-time ceilings below.

## 4. Functional requirements

### 4.1 Closed source allowlist and received-file contract

The preparation utility may download only these two exact records. “Bytes” and
triangle/mesh/material/texture counts are catalogue planning stats and must match the received GLB
structure at intake; a mismatch rejects that asset rather than silently revising the budget.

| Model key and output path                                             | Canonical asset page and immutable download                                                                                                                                                                                                                                                                                  | Dated catalogue stats                                                                                                                                                                                                                                                                                              |
| --------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `streetRoadSection` → `/assets/models/ground/street-road-section.glb` | **Street Road Section (Japanese School and City Street)**; slug `japanese-school-and-city-street-street-road-section-d126bf32`; asset id `30065`; page `https://3dassets.dev/assets/japanese-school-and-city-street-street-road-section-d126bf32`; CDN `https://cdn.3dassets.dev/assets/30065/v1/model.glb`                  | 120,200 B; 512 triangles; 1,166 vertices; 3 meshes/materials; 2 textures; no animations; bounds `[-2.000305, -0.000050, -4] → [2.000305, 0.370044, 4]`; size `4.001 × 0.37 × 8 m`; `KHR_mesh_quantization`, `EXT_texture_webp`; tags `modern, realistic, modular`; `aiModel: Claude Fable 5.1`; **hero/mandatory** |
| `streetRoadGully` → `/assets/models/ground/street-road-gully.glb`     | **Street Road Section with Gully (Japanese School and City Street)**; slug `japanese-school-and-city-street-street-road-drain-sect-571c8fed`; asset id `30064`; page `https://3dassets.dev/assets/japanese-school-and-city-street-street-road-drain-sect-571c8fed`; CDN `https://cdn.3dassets.dev/assets/30064/v1/model.glb` | 132,796 B; 768 triangles; 1,749 vertices; 5 meshes/materials; 2 textures; no animations; same bounds and size `4.001 × 0.37 × 8 m`; `KHR_mesh_quantization`, `EXT_texture_webp`; tags `modern, realistic, modular`; `aiModel: Claude Fable 5.1`; **conditional**                                                   |

Both records return `status: published`, `license: { slug: cc0-1.0, name: CC0 1.0 Universal,
url: https://creativecommons.org/publicdomain/zero/1.0/, attributionRequired: false }`,
`contributor: { username: 3dassets, name: 3D Assets, url: https://3dassets.dev/u/3dassets }`,
`aiGenerated: true`, and **no** `attributionText` field (recorded as `attributionText: null` at
intake when still absent; any non-null value must be copied verbatim into provenance and notices).
No alternate slug, redirect target, pack mirror, description URL, thumbnail/poster, account tool,
upload/write tool, or runtime loader snippet is allowed. The pack starter scene
`japanese-school-and-city-street-school-g-b3013a62-starter-scene` is explicitly forbidden.

### 4.2 Exact-URL preparation utility and structural validator

Create `scripts/prepare-glb-ground-modules.mjs` with tests in
`scripts/test-prepare-glb-ground-modules.mjs` using `node:test`. It is an opt-in host utility,
never an app/build/container dependency, and it **must not modify
`scripts/prepare-glb-foliage-props.mjs` or `scripts/test-prepare-glb-foliage-props.mjs`** (both stay
byte-identical; AC-07 proves it). It must:

- import and reuse `validateGlb`, `sha256`, `isHttpsUrl`, `assertExternalCachePath`, and `ROOT`
  from `scripts/prepare-glb-foliage-props.mjs`, so the fail-closed structural validator is the same
  code, not a second implementation;
- re-declare the download/cache constants with **exactly** the TASK-019 values
  (`MAX_DOWNLOAD_BYTES = 5 * 1024 * 1024`, `MAX_TEXTURE_AXIS = 1024`,
  `REQUEST_TIMEOUT_MS = 30_000`, `CDN_HOST = 'cdn.3dassets.dev'`, allowed extensions exactly
  `{KHR_mesh_quantization, EXT_texture_webp}`), and the test suite must assert equality against the
  TASK-019 module's exported/embedded values so no rule can be weakened;
- support `--cache <external-directory>` (required), `--output apps/web/public/assets/models`,
  `--provenance docs/reviews/TASK-021/asset-provenance.json`,
  `--selection docs/reviews/TASK-021/source-selection.json`,
  `--confirm-cc0-review YYYY-MM-DD` (required for a live download), and `--offline`;
- embed a closed allowlist of exactly the two §4.1 slugs, canonical pages, CDN URLs, output paths,
  expected stats, and per-file byte caps. No query parameter, arbitrary URL, catalogue search,
  recursive link following, or provider write capability;
- require HTTPS and exact `cdn.3dassets.dev` URL equality against that allowlist, reject every
  redirect, cap the response at 5 MiB before writing, use a finite timeout, record
  `RateLimit-Limit`/`RateLimit-Remaining`/`RateLimit-Reset`/`Retry-After`, and make no automatic
  retry. A valid cached file with matching SHA-256 prevents another request and retains its
  original `retrievedAt`. HTTP 429 or MCP `-32029` stops that intake with an actual error for the
  Orchestrator/user; parallel workers, key/IP spreading, and tight retries are forbidden. Writes
  are atomic and use only allowlisted output names. The cache's real path must be outside the
  repository and container context; symlink/path escape, local absolute paths in JSON, credentials,
  cookies, and account identifiers are rejected.

`validateGlb` already fails closed on bad/truncated magic, version, length, chunks, JSON, buffer and
image ranges, unsupported primitive modes, non-finite values, multi-primitive meshes, any
`extensionsUsed`/`extensionsRequired` entry outside the two allowed extensions, any recursive
external `uri`, embedded images that are not buffer-view images, MIME/signature mismatch,
unsupported codecs, any texture axis above 1024, missing positions/normals, missing UVs on a
textured primitive, invalid accessor counts or indices, cameras, lights, skins, `alphaMode: BLEND`,
received-byte drift, triangle/mesh/material/texture/animation drift, and source-bound drift beyond
0.01 m. No geometry decimation, Draco/Meshopt transcoding, KTX2 conversion, or new native
dependency is needed or allowed.

### 4.3 Provenance, selection, manifest, notices, and verifier

1. `docs/reviews/TASK-021/source-selection.json` contains one record per §4.1 candidate in table
   order with accepted/rejected state, one §8.3 rejection reason, exact slug/page/CDN URL, dated
   catalogue facts, actual license/terms review and retrieval dates, hero/conditional class, and
   visual-fit evidence. There is no pending or mixed state at completion.
2. `docs/reviews/TASK-021/asset-provenance.json` contains every accepted model with provider
   `3DAssets.dev`, registry class `agent-api`, title, slug/ID, contributor object, canonical page,
   approved CDN URL, `published` status, full returned license object, exact nullable
   `attributionText`, `aiGenerated` and `aiModel`, review/retrieval dates, sanitized downloader
   note, received basename/SHA-256/bytes, derivative path/SHA-256/bytes, extensions
   used/required, actual geometry/material/texture/image stats, animations, modifications, and the
   visual-fit decision.
3. Extend `apps/web/src/game/loaders/assetManifest.ts` with the two accepted `ModelAsset` entries
   (`id: 3dassets-streetRoadSection`, `id: 3dassets-streetRoadGully`) built by the same
   agent-api provenance shape TASK-019 introduced, and register them in `ASSET_ENTRIES`,
   `ALL_ASSET_ENTRIES`, `ASSET_MANIFEST.ground`, and `ASSET_PATHS`. Do not weaken the existing
   ShareTextures rules and do not change any TASK-019 entry.
4. Update `THIRD_PARTY_NOTICES.md` with every accepted model: title, contributor, canonical page,
   license/deed, exact attribution text when present (never invented when null), AI-generated flag,
   dates, received and derivative hashes/bytes, extensions, dimensions/triangles, and
   modifications, plus the new verified totals.
5. Change `scripts/verify-assets.mjs` to `BASELINE_BYTES = 16_524_878`,
   `MAX_NET_INCREASE_BYTES = 4_194_304`, `EFFECTIVE_TOTAL_BYTES = 20_719_182`, keeping
   `MAX_TOTAL_BYTES = 24_718_396` and `MAX_FILE_BYTES = 5 MiB`. Enforce and print both totals.
   Preserve every existing texture group cap and the TASK-019 foliage/props caps.
6. Add a TASK-021 decision loader mirroring `loadTask019Decision`: exactly two candidates in §4.1
   order, `published`, `cc0-1.0`, CC0 deed URL, contributor, `aiGenerated: true`, `YYYY-MM-DD`
   `reviewedAt`, received/derivative hashes, accepted visual-fit decision, provenance cross-check,
   and the hero `streetRoadSection` mandatory. Add `TASK_021_GROUND_CAP = 252_996` and per-file caps
   `120,200` / `132,796`, apply the strict agent-api GLB validation to both files, and add
   `TASK_021_ORDER`, `TASK_021_LIMITS`, and the shared rejection-reason set.
7. Replace the file-count formula with
   `expectedFileCount = BASE_FILE_COUNT (68) + acceptedTASK019 + acceptedTASK021`, giving **76–77
   files** (77 when both are accepted). An unknown slug/path, a missing hero, a rejected-but-present
   file, an accepted-but-missing file, a duplicate, or a wrong count fails.
8. Verify hashes against provenance, all notice fields, the exact accepted file count, and no
   unlisted public file or raw downloaded source. The complete accepted set is **2 files /
   252,996 B**, producing **77 files / 16,777,874 B**; the hero-only result is 76 files /
   16,645,078 B. The all-accepted result leaves 3,941,308 B under the effective ceiling and
   7,940,522 B under the absolute cap.

### 4.4 Ground replacement map, transforms, and seams

#### 4.4.1 Locked element-by-element map

| Ground element (source)                                                                                             | Decision                                        | Why                                                                                                |
| ------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------- | -------------------------------------------------------------------------------------------------- |
| Grass field, 96 × 96 plane at `y = -0.09` (`Ground.tsx` 217–224)                                                    | **Keep, unchanged**                             | Photographic WebP tiling stays on the largest surface; no CC0 grass module matches it              |
| Plaza disc `r = 13.4` at `y = -0.015` (`Ground.tsx` 235–241)                                                        | **Keep, unchanged**                             | Circular; no CC0 circular paving module exists and geometry authoring is forbidden                 |
| Curb ring `13.4 → 13.9` at `y = 0` (`Ground.tsx` 243–249)                                                           | **Keep, unchanged**                             | Circular kerb; the only realistic kerb modules in the catalogue are straight runs                  |
| Sidewalk ring `13.9 → 14.8` at `y = -0.02` (`Ground.tsx` 251–257)                                                   | **Keep, unchanged**                             | Same reason                                                                                        |
| Inlay rings `4.45 / 7.2 / 10.4` at `y = 0.005` (`Ground.tsx` 259–268)                                               | **Keep, unchanged**                             | Circular inlays; rectangular tiles cannot express them                                             |
| Marker ring `0.55 → 0.62` at `(0, 0.012, 3.7)` (`Ground.tsx` 364–370)                                               | **Keep, unchanged**                             | Gameplay-adjacent plaza marker                                                                     |
| Three interior `PathSegment` strips to café / house / bench (`Ground.tsx` 287–307)                                  | **Keep, unchanged**                             | Inside the plaza disc; no realistic straight path module is approved                               |
| Two connector `PathSegment` strips, `[0,12.3]→[0,16.9]` and `[12.3,0]→[16.9,0]`, width `3.4` (`Ground.tsx` 270–285) | **Keep, unchanged**                             | They already end at the road corridor; the new module covers `15.52 → 16.9` of them from above     |
| Horizontal road plane `96 × 4.6` at `[0, -0.035, 19.2]` (`DistantScene.tsx` 158–164)                                | **Keep mounted, add modules above**             | Additive composition; the plane is never unmounted, so the flat fallback is automatic              |
| Vertical road plane `4.6 × 96` at `[19.2, -0.03, 0]` (`DistantScene.tsx` 165–171)                                   | **Keep mounted, add modules above**             | Same                                                                                               |
| Four sidewalk planes of width `1.25` at `19.2 ± 2.9`, `y = -0.02` (`DistantScene.tsx` 239–258)                      | **Keep mounted, covered by module pavements**   | The module envelope at `s = 0.92` is wider than the retained corridor                              |
| 44 lane-dash planes at `y = -0.012` (`DistantScene.tsx` 269–289)                                                    | **Keep mounted, covered by module carriageway** | The module carries its own markings; the retained dashes stay visible only inside the junction     |
| Junction square `x, z ∈ [15.520, 22.880]`                                                                           | **Keep flat, no modules**                       | No realistic junction module exists (§2.3); the retained planes keep the junction exactly as today |
| Distant ground beyond the plaza, distant houses, traffic cars, trees, bushes, tufts, flowers, fountain, benches     | **Keep, unchanged**                             | Out of scope; only their interaction with the new corridor is verified (§4.9)                      |

Nothing in the existing scene is removed, hidden, re-materialed, or re-transformed. The new
geometry is purely additive.

#### 4.4.2 Locked scale, corridor, and tiling arithmetic

- Uniform scale **`s = 0.92`** for both models. No non-uniform scaling, no geometry editing, no
  decimation. Source byte-identical derivatives only.
- Module length along the street `L = 4.0006 × 0.92 = 3.680552` (source `x` extent; the intake must
  confirm `|sourceX| − 4.0006| ≤ 0.01`, otherwise the asset is rejected).
- Envelope half-width `H = 4 × 0.92 = 3.68`; envelope width `7.36`.
- Planning cross-section at `s = 0.92` (source description: 5 m carriageway, 0.16 m kerbs, 1.34 m
  pavements): carriageway half-width `2.30`, kerb band `2.30 → 2.4472`, pavement band
  `2.4472 → 3.68`, pavement top `y = 0.37 × 0.92 = 0.3404`.
- World corridor for the horizontal road (`z = 19.2`): carriageway `z ∈ [16.900, 21.500]` — exactly
  the current `ROAD_WIDTH = 4.6` — kerbs `z ∈ [16.7528, 16.900]` and `[21.500, 21.6472]`, pavements
  `z ∈ [15.520, 16.7528]` and `[21.6472, 22.880]`. The vertical road (`x = 19.2`) is the same
  rotated by 90°.
- Junction square: `x, z ∈ [19.2 − 3.68, 19.2 + 3.68] = [15.520, 22.880]`. No module instance may
  intersect it.
- Run lengths (locked formula, evaluated with `c = 19.2`, `h = 3.68`, `L = 3.680552`):
  `n_A = ceil((c − h + 48) / L) = ceil(63.52 / 3.680552) = 18` and
  `n_B = ceil((48 − (c + h)) / L) = ceil(25.12 / 3.680552) = 7`.
- Horizontal road, run A (toward `-X`): module `i ∈ [0, 17]` centre
  `x_i = 15.520 − (i + 0.5) × L`, `z = 19.2`, rotation `0`; the run ends at
  `15.520 − 18 × 3.680552 = −50.730`.
- Horizontal road, run B (toward `+X`): module `j ∈ [0, 6]` centre
  `x_j = 22.880 + (j + 0.5) × L`, `z = 19.2`, rotation `0`; the run ends at
  `22.880 + 7 × 3.680552 = 48.644`.
- Vertical road, run A: centre `x = 19.2`, `z_i = 15.520 − (i + 0.5) × L`, rotation `π/2`;
  run B: `z_j = 22.880 + (j + 0.5) × L`, rotation `π/2`.
- Rotation `π/2` about `Y` maps source `+X → world −Z` and source `+Z → world +X`, so the source's
  `-Z` (“south”, gully) side faces the plaza on both roads. The Implementer must verify this from
  the received geometry; if the gully kerb ends up on the far side, that gully instance is rotated
  by an extra `π` (allowed, because only the gully/cover positions differ).
- **50 slots total** (18 + 7 + 18 + 7). **4 gully slots**: horizontal run A `i = 3` (centre
  `x = 2.638`) and `i = 9` (centre `x = −19.445`), vertical run A `i = 3` (centre `z = 2.638`) and
  `i = 9` (centre `z = −19.445`). The other **46 slots** use the plain section. If the gully model
  is rejected, all 50 slots use the plain section.
- Instance matrix = `T(centreX, offsetY, centreZ) · R_y(rotation) · S(s)`, where
  `offsetY = −carriagewayTopY_source × s` so the carriageway surface lands exactly at world
  `y = 0`. With the catalogue bounds (`min y = −0.00005`) the expected `offsetY` is `0`.

#### 4.4.3 Seam, depth, and z-overlap rules

- The module carriageway top is placed at world `y = 0`. Every retained surface under it is lower:
  lane dashes `-0.012`, sidewalk planes `-0.02`, vertical road plane `-0.03`, horizontal road plane
  `-0.035`, connector path `-0.005`, grass `-0.09`. The minimum separation is 5 mm against an
  orthographic 24-bit depth range of `200` units (`≈ 1.2 × 10⁻⁵` units of resolution), so no
  z-fighting is possible. No `polygonOffset`, no `renderOrder` trick, and no depth-test change is
  allowed.
- The module envelope (`±3.68`) is wider than the retained corridor (`15.675 → 22.725`), so no
  retained strip peeks out beside the new pavement.
- Module-to-module seams are butt joints on the source's own tiling ports; no gap, overlap, or
  added cap geometry is permitted.
- At the junction boundary and at the run ends, the module's cut end is left exactly as authored.
  No end cap is added. The visual gate (§4.10) decides whether an open cut end reads as a defect.
- No module instance may overlap another instance, the junction square, a building wall, the plaza
  sidewalk ring, or a collider. The locked clearances are: `0.42` to the nearest house wall
  (`22.880` vs `23.3`), `0.72` to the plaza sidewalk ring (`15.520` vs `14.8`), and `0.05` to the
  `south-center` procedural trunk (`15.520` vs `15.47`).

#### 4.4.4 Intake-time geometric gates

These are deterministic checks on the received bytes, not decisions. They must be evaluated and
recorded in `source-selection.json` before any module is mounted:

1. **Carriageway width gate.** The measured source carriageway half-width (the widest mesh whose
   top is within `0.02` of the module's lowest surface) multiplied by `0.92` must be `≥ 2.30`, so
   the kerb face stays at or outside `z = 16.900` and the decorative car tire (outer surface
   `0.65` from lane `17.6`/`20.8`, i.e. `16.950`) keeps at least `0.05` of clearance. If the
   measured value is smaller, the Implementer raises `s` to the smallest value in
   `[0.92, 0.9325]` that satisfies it and re-derives `L`, `h`, `n_A`, `n_B`, and the gully centres
   with the §4.4.2 formulas, recording the final `s`. If no value in that window satisfies both
   this gate and gate 2, the model is rejected and the task returns `BLOCKED`.
2. **Tree-clearance gate.** `19.2 − 4s` must be `≥ 15.47` (the `south-center` procedural trunk's
   outer edge) and `≥ 15.3835` (the `east-2` trunk's outer edge).
3. **Envelope gate.** `4s` must be `≥ 3.525` so the retained sidewalk planes stay fully covered.
4. **Flat-carriageway gate.** At least one mesh must satisfy the flat-surface test of gate 1;
   otherwise the module's kerb/pavement split is unknown and the model is rejected with reason
   `material-role`.

### 4.5 Junction and gully policy

- The junction square keeps the current flat composition exactly: both retained road planes, the
  four retained sidewalk planes, and the retained lane dashes. No module is placed inside it and no
  new procedural patch is added.
- The module corridor's cut end at the junction boundary is a stated prototype limitation. The
  visual-fit gate (§4.10) evaluates it explicitly; a rejection there is a hero rejection.
- Gullies appear only at the four locked slots, always on the plaza-facing kerb. No gully module is
  placed in the junction or beyond the visible window.

### 4.6 Instancing, materials, shadows, and LOD

1. Mount a new `GroundModules` component inside `DistantScene` (after `RoadSurfaces` and the
   sidewalk/lane meshes). It renders nothing on Low and, on Medium/High/Ultra, wraps each accepted
   model in `StagedGLB` and feeds one `InstancedGLB` batch set per model.
2. Batching is per module type: one `InstancedMesh` per source geometry + material + shadow role.
   Draw calls therefore do **not** grow with tile count. `frustumCulled` stays `false`, matching
   TASK-019; the conservative arithmetic in §4.8 counts every instance in both passes.
3. Instance matrices are written once in a layout effect and only again when readiness or tier
   changes. No per-frame matrix, `Box3`, parse, clone, or React/Zustand write is allowed. No
   instance-color buffer is created.
4. Shadow roles are **data-driven from the validated intake**, not guessed: a mesh whose top is
   within `0.02` of the carriageway surface is `receive-only`; every other mesh (kerbs, pavements,
   gully grate, inspection cover) is `cast` + `receive`. The resulting role table is authored
   explicitly in `groundModules.ts` from the intake evidence, exactly like TASK-019's `MODEL_ROLES`.
   If the intake cannot separate a flat carriageway mesh from the kerb/pavement meshes, the model is
   rejected with reason `material-role`.
5. Materials are **`preserve`**: source base color, source UVs, source normals, `COLOR_0` when
   present, metallic/roughness factors and textures, and glTF sRGB/linear handling from `GLTFLoader`
   are kept. **No palette tint is applied** — the module is a realistic-tagged asset with baked
   markings, and inventing a tint on an unknown atlas is exactly the ambiguous-role risk TASK-019
   rejects. Every material stays a `MeshStandardMaterial` with `toneMapped: true` under the
   unchanged 1K HDRI + ACES pipeline. `ensureMeshBoxUVs` is never called on these models, and the
   photographic `road`/`pavement` URL sets are never applied to GLB geometry.
6. Base-color textures receive `anisotropy = min(tierAnisotropy, gl.capabilities.getMaxAnisotropy())`
   (`1 / 2 / 4 / 8` per tier), because the ground is the largest on-screen surface. This changes
   sampling only and adds no bytes.
7. **MASK rule.** If any accepted material is `alphaMode: MASK` (for example markings carried as a
   cutout), it must use `alphaTest 0.45`, `transparent: false`, `depthWrite: true`,
   `alphaToCoverage: false`, `side: DoubleSide`, `shadowSide: DoubleSide`, and a shared
   `MeshDepthMaterial` with the same `map`/`alphaMap`, `alphaTest: 0.45`, `side: DoubleSide`,
   `shadowSide: DoubleSide`, and `depthPacking: RGBADepthPacking` assigned as
   `customDepthMaterial`. If no accepted material is MASK, that path ships unexercised and the
   evidence must say so, as TASK-019 did. `BLEND` is rejected at intake.
8. **LOD policy: none.** Ground modules are static, always visible, and bounded at 50 instances,
   8 batches, and 26,624 main-pass triangles; §4.8 proves the per-tier cost. No distance LOD,
   no 512/1K variant, and no resolution-induced duplicate set is introduced.
9. `gl.info.autoReset` ownership, the composer/base render ownership, the shadow map size, bias,
   normal bias, and the `[-24, 24, 24, -24, 1, 80]` shadow frustum are unchanged. Modules outside
   `±24` are outside the shadow frustum and render unshadowed, exactly like the retained road planes
   today.

### 4.7 Staged readiness, fallback, and cache lifetime

- `StagedGLB` gates each model: the batch mounts only after every source texture has been uploaded
  through `gl.initTexture`. Because the retained road, sidewalk, and lane meshes are **never**
  unmounted or hidden, there is no blank, flat-flash, or duplicate frame at any point: before
  readiness, during loading, and after an error the scene is exactly the current build.
- Failure is scoped per model. A failed plain section leaves the current flat roads; a failed gully
  leaves the plain section in all 50 slots. No retry loop, no per-frame timer, no whole-plaza
  Suspense.
- Parsed geometry, materials, and textures are shared through the existing `useAssetGLTF` cache.
  `disposeAssetCache` stays a retirement operation. The existing render-stability probe derives
  model paths from `ALL_ASSET_ENTRIES`, so accepted models participate in forced re-suspension and
  context recovery automatically.
- Low never mounts `GroundModules` and issues zero ground-GLB requests.

### 4.8 Re-derived geometry, draw-call, texture, and matrix arithmetic

Conservative whole-frame method, identical to TASK-019 §4.8: every source triangle is counted once
for the main pass and once for one directional shadow pass, treating every mesh as a caster even
though §4.6.4 makes the flat carriageway receive-only. Actual roles can reduce, never increase,
these values.

| Quantity                      | Value                                                 |
| ----------------------------- | ----------------------------------------------------- |
| Plain section instances       | 46 (50 when the gully is rejected)                    |
| Gully instances               | 4 (0 when the gully is rejected)                      |
| Main-pass triangles           | `46 × 512 + 4 × 768 = 23,552 + 3,072 = 26,624`        |
| Conservative whole-frame      | `26,624 × 2 = 53,248`                                 |
| Gully-rejected whole-frame    | `50 × 512 × 2 = 51,200`                               |
| Batches (draw calls per pass) | plain 3 + gully 5 = 8; gully-rejected 3               |
| Whole-frame draw-call delta   | `8 + 8 = 16`; gully-rejected `3 + 3 = 6`              |
| Instance matrices             | `46 × 3 + 4 × 5 = 158` → `158 × 64 = 10,112 B`        |
| Source geometries / materials | `3 + 5 = 8` / `3 + 5 = 8` (all `preserve`, no clones) |
| Unique textures               | at most 4 (2 per model), each ≤ 1024²                 |

Per-tier caps (post-TASK-019 measured baseline + the conservative delta):

| Tier   |  Triangle cap | Derivation                      | Draw-call cap | Derivation     |
| ------ | ------------: | ------------------------------- | ------------: | -------------- |
| Low    |   **177,654** | procedural-only, exact equality |       **942** | exact equality |
| Medium | **1,073,555** | `1,020,307 + 53,248`            |     **1,529** | `1,513 + 16`   |
| High   | **1,071,567** | `1,018,319 + 53,248`            |     **1,522** | `1,506 + 16`   |
| Ultra  | **1,072,483** | `1,019,235 + 53,248`            |     **1,519** | `1,503 + 16`   |

Texture budget: Low adds exactly zero bytes and stays at `144,354,004 B`. Medium/High/Ultra add at
most four unique 1024² textures, an RGBA8+mip bound of
`4 × 1024 × 1024 × 4 × 4/3 = 22,369,621 B`. The steady scene-attached bound is
`178,957,012 + Σ(validated embedded-image bytes at RGBA8+mip)`, with a hard ceiling of
**201,326,633 B**. Smaller actual images reduce the total. The transient cap is the same ceiling
plus the matched baseline at the same transition point; after each swap settles, the estimate must
return to the steady value.

### 4.9 Walkability and occlusion proof

1. `packages/game-config/src/world.ts`, `packages/game-config/src/pathfinding.ts`, and the
   interactable catalog are **not modified**. The Implementer must show an empty diff for them.
2. A unit test enumerates walkable samples along the existing paths (grid sweep at `0.25` units
   inside `WORLD_BOUNDS`, plus the five `PathSegment` centre lines and the `BENCH_TRANSFORMS`
   approach points) and asserts the exact `isWalkable` results and the 54 × 54 grid contents match
   a frozen fixture captured at branch cut.
3. Occlusion proof at the default orthographic framing: the camera offset is `(23, 27, 23)`, so a
   wall of height `h` occludes ground behind it for `h × 23 / 27` along `-X` and `-Z`. With
   `h = 0.3404` the reach is `0.290`. The nearest walkable point is `13.42`, and the nearest module
   surface is `15.520`, a gap of `2.100`. Therefore no character, bench, seat, or interactable can
   be occluded by a kerb or pavement at any zoom, and the `south-west` tree's trunk — which already
   stands inside the current road plane — remains visible on the carriageway.
4. Decorative cars keep `y = 0` and their lanes; the carriageway is placed at `y = 0`, so the tire
   contact is unchanged (it moves from `0.035–0.065` above the retained planes to `0.035` above the
   module). The `0.05` kerb clearance is gate 1 of §4.4.4.
5. Grass tufts inside the pavement/kerb bands are fully buried (`top ≤ 0.29 < 0.3404`); tufts inside
   the carriageway stay visible above `y = 0` exactly as they are today. The evidence must show
   both cases.

### 4.10 Visual-fit gate

Every candidate that passes intake reaches a matched-screenshot gate. Capture at 1440 × 900 CSS,
DPR 1, High, default isometric camera and zoom, frozen clock `26.944444 s`, identical room/camera
state: a before/candidate pair at default zoom, a default-zoom close crop of the plaza-side kerb and
of a gully, and a 390 × 844 mobile candidate.

Pass requires all of: real kerb and level break readable at default zoom; carriageway width and
markings consistent with the retained junction; no visible seam, gap, z-fight, magenta material,
missing texture, alpha halo, floating/sunk origin, or double-darkened shadow; the junction cut end
and the run-end cut end read as acceptable prototype edges; no module edge cutting through a tree
pit/collar, tuft, flower, prop, or building; palette and saturation consistent with the warm
late-afternoon direction; and no regression against the retained flat road for readability.

A conditional rejection keeps the current flat roads for that model and omits it from the manifest,
notices, and public tree. A hero rejection returns `BLOCKED` to the Orchestrator; there is no
discretionary substitute and no “ship anyway” path. The Reviewer confirms every recorded outcome.

## 5. Non-functional requirements

- **Zero cost and no new dependencies.** React/TypeScript/Three/R3F as already approved, Node 24
  built-ins for intake. No npm/package/lockfile change, no account, API key, paid asset, paid trial,
  card, Git LFS, transcoder, decoder, CDN service, or new provider. The two downloads are
  credential-free and task-scoped.
- **No runtime third-party network.** Accepted files ship under `apps/web/public/assets/models/`
  and load same-origin. Catalogue/CDN URLs occur only in this specification, provenance, notices,
  and the opt-in downloader. Runtime, build, CI, containers, and smoke tests never contact
  3DAssets.dev.
- **Performance.** 60 fps target on a mid-range integrated GPU; DPR caps and the tier table are
  unchanged; no post-processing or environment change. The §4.8 triangle, draw-call, texture, and
  matrix ceilings are hard. Medium must reach **≥ 30 FPS** with the Amendment-1 bounds
  (Δ average frame ≤ +4.5 ms, Δ p50 ≤ +4.5 ms, Δ p95 ≤ +4.5 ms) against a **fresh matched
  post-TASK-019 baseline** measured on this branch cut. Low has **zero regression**: exact counters,
  zero ground-GLB requests, and after-median average FPS ≥ baseline, p50 ≤ baseline, p95 ≤ baseline.
  High/Ultra absolute limitations are reported, never claimed as 60 fps.
- **Reliability.** Every failed, corrupt, or blocked model leaves the current flat roads on the
  first and every subsequent frame. No blank plaza, null fallback, magenta placeholder, duplicate
  submission, indefinite Suspense, or unbounded request/retry. Context restoration and forced cache
  re-suspension retain HUD, room, and canvas.
- **Determinism.** Intake order is §4.1 table order; output names, hashes, and provenance are
  reproducible from the same received bytes. Placement order is horizontal run A, horizontal run B,
  vertical run A, vertical run B, ascending index. No random placement, runtime source selection,
  per-frame fitting, React world-state write, or new socket/UI state.
- **Cross-platform.** Commands work from a repository path containing spaces on Node 24+. Cache
  paths are caller-selected external paths, never embedded absolute paths. LF text files, atomic
  writes, strict TypeScript, no browser-only import in Workers or shared packages.
- **Visual accuracy.** Authored layout, palette roles, warm sun/cool fill, 1K HDRI, ACES pipeline,
  controlled saturation, and stylized-realism proportions are preserved. No logo, branded sign,
  copied composition, new building model, or starter-scene layout is admitted.
- **Accessibility and i18n.** No player-facing control or copy is added, so no new i18n key is
  required. Spanish remains the default and English complete. Existing HUD accessibility, 44 px
  targets, live regions, reduced-motion behavior, chat, settings, and document language/title are
  unchanged. Development-only English diagnostic text is not player copy.
- **Security and authority.** No client input, server endpoint, room admission, position, economy,
  inventory, ownership, reward, database, or RLS contract changes. `PROTOCOL_VERSION` remains 1.
  Static decorative geometry has no server-authority implication.
- **Maintainability and reviewability.** Pure placement/scale/run/role/budget helpers have narrow
  unit tests. The intake utility has synthetic offline negative/positive tests with sockets
  disabled. Evidence includes exact files, commands, results, screenshots, hashes, dates, counters,
  raw benchmark JSON, and limitations. Screenshots are never FPS proof.

## 6. Out of scope

- TASK-022 buildings, building models, and any plaza re-layout.
- Terrain heightmaps, displacement, or any change to the flat plaza.
- `world.ts`, `interactables.ts`, `pathfinding.ts`, navigation, movement, player collision, seat
  poses, interactable radii, point-light counts/settings, or server-authoritative rules.
- Any change to `Ground.tsx`, `foliage.ts`, `trafficGeometry.ts`, `GraphicsConfig.ts`,
  `GameCanvas.tsx`, `GraphicsEffects.tsx`, or `Lighting.tsx`.
- New junction, corner, crosswalk, kerb-return, or circular-plaza geometry; new procedural patches;
  end caps; geometry authoring, decimation, or slicing.
- New object placements, new props, character models/materials/animations, NPCs, Mixamo, HUD
  copy/layout, locale dictionaries, chat/protocol, room admission, economy, inventory, rewards,
  persistence, and RLS.
- Fountain water, sky/HDRI changes, environment intensity changes, post-processing, DPR/tier/config
  changes, new shadow maps or lights, and any `AnimationMixer`.
- Draco, Meshopt, KTX2/Basis, texture-transform or material-extension workflows, 2K/4K textures,
  runtime quantization/transcoding, generic catalogue crawling/mirroring, accounts/uploads/writes,
  and unlisted asset substitutions.
- Deployment, production provider configuration, R2/CDN additions, CI provider calls, new
  workflows, or claims that 3DAssets.dev rate limits/uptime are guaranteed.

## 7. Affected modules and files

### New files

| Path                                                           | Purpose                                                                                                                                     |
| -------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| `scripts/prepare-glb-ground-modules.mjs`                       | Closed two-asset exact-URL downloader, external cache, reused `validateGlb`, deterministic derivatives, and provenance/selection JSON       |
| `scripts/test-prepare-glb-ground-modules.mjs`                  | Offline `node:test` fixtures for allowlist, network, hash, structure, URI, extension, texture, cap, path, and TASK-019 rule-parity failures |
| `apps/web/src/game/scene/groundModules.ts`                     | Pure keys, source bounds, locked scale, run/junction arithmetic, placement generator, role tables, and budget constants                     |
| `apps/web/src/game/scene/groundModules.test.ts`                | Exact placement, run counts, gully slots, clearances, role, matrix-byte, and budget tests                                                   |
| `apps/web/src/game/scene/GroundModules.tsx`                    | Tier-gated, `StagedGLB`-wrapped instanced module batches with additive mounting                                                             |
| `apps/web/public/assets/models/ground/street-road-section.glb` | Validated hero derivative; mandatory                                                                                                        |
| `apps/web/public/assets/models/ground/street-road-gully.glb`   | Conditional gully derivative                                                                                                                |
| `docs/reviews/TASK-021/evidence.md`                            | Actual commands, results, selections, deviations, measurements, and limitations                                                             |
| `docs/reviews/TASK-021/source-selection.json`                  | Two closed candidate outcomes and visual-fit evidence                                                                                       |
| `docs/reviews/TASK-021/asset-provenance.json`                  | Accepted received/derivative provenance and structural stats                                                                                |
| `docs/reviews/TASK-021/review.md`                              | Independent review against every AC                                                                                                         |

### Modified files

| Path                                              | Change                                                                                                                                            |
| ------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| `apps/web/src/game/scene/DistantScene.tsx`        | Mount `<GroundModules />` after the retained road/sidewalk/lane meshes. No other change: no plane, material, transform, or house edit             |
| `apps/web/src/game/scene/InstancedGLB.tsx`        | Optional additive `roles` prop (default: the TASK-019 `MODEL_ROLES[model]`); existing behavior, batching, and capacity semantics unchanged        |
| `apps/web/src/game/scene/glbModels.ts`            | Additive pure helpers `roleForMaterialIn` / `shadowRoleForMaterialIn` only. `INSTANCE_MATRIX_BYTES` (4,672) and `RESOURCE_BUDGET` stay unchanged  |
| `apps/web/src/game/loaders/assetManifest.ts`      | Two agent-api model entries, `ASSET_MANIFEST.ground`, `ASSET_ENTRIES`, `ALL_ASSET_ENTRIES`, `ASSET_PATHS`                                         |
| `apps/web/src/game/loaders/assetManifest.test.ts` | Accepted/rejected inventory, provenance, exact path, and same-origin assertions                                                                   |
| `apps/web/src/game/dev/AssetProbe.tsx`            | Stage the two ground modules at close range for visual-fit evidence; remain DEV-only                                                              |
| `apps/web/src/game/dev/renderStats.test.ts`       | Reproduce the new texture bound and unchanged whole-frame counter semantics; additive DEV-only metadata only                                      |
| `scripts/verify-assets.mjs`                       | Re-baselined byte constants, TASK-021 decision loader, order/limits, ground group cap, strict GLB validation, and the 68 + N₁₉ + N₂₁ file formula |
| `THIRD_PARTY_NOTICES.md`                          | Accepted model attribution, dates, hashes, stats, license/attribution text, modifications, and new verified totals                                |
| `docs/technical/assets-licensing.md`              | Current 76–77-file inventory and exact TASK-021 intake record/tool commands                                                                       |
| `docs/technical/rendering-performance.md`         | Actual ground composition, instancing/material/shadow behavior, derived/measured budgets, matched benchmark, and limitations                      |
| `docs/technical/testing.md`                       | New intake/unit commands, visual-fit gate, blocked-model drill, frozen counter protocol, matched benchmark, and manual matrix                     |
| `docs/game/world.md`                              | Current-build ground description: kerbed road modules, retained plaza rings/paths, unchanged walkability                                          |
| `docs/game/art-bible.md`                          | Realistic road modules inside stylized realism, no-tint rule, palette coherence, kerb shadow rule                                                 |
| `docs/game/roadmap.md`                            | Asset-pipeline row with the actual accepted file/byte result and TASK-021 evidence link                                                           |
| `docs/tasks/TASK-021.md`                          | Orchestrator-owned spec/status/documentation/implementation/review/evidence updates                                                               |

### Explicitly untouched

| Path / area                                                                                                                                     | Reason                                                                                      |
| ----------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------- |
| `packages/game-config/src/world.ts`, `pathfinding.ts`, `interactables.ts`, gameplay constants                                                   | No collider, seat, navigation, movement, or server-rule change                              |
| `apps/web/src/game/scene/Ground.tsx`                                                                                                            | The circular plaza, rings, marker, and five path strips are kept exactly                    |
| `apps/web/src/game/scene/foliage.ts`, `Foliage.tsx`, `GLBFoliage.tsx`, `GLBProps.tsx`, `StreetFurniture.tsx`, `Playground.tsx`, `Nature.tsx`    | Authored placements and TASK-019 behavior are preserved                                     |
| `apps/web/src/game/scene/trafficGeometry.ts`, `TrafficCars.tsx`                                                                                 | Lane, speed, offset, and screenshot-alignment contract must not change                      |
| `apps/web/src/game/settings/GraphicsConfig.ts`, `GameCanvas.tsx`, `GraphicsEffects.tsx`, `scene/Lighting.tsx`                                   | Tier, DPR, render ownership, ACES/composer, HDRI, lights, and shadow settings preserved     |
| `apps/web/src/game/loaders/useAssetGLTF.ts`, `ParkedPBRMaterial.tsx`, `AssetErrorBoundary.tsx`, `scene/propMaterials.ts`, `scene/geometryUV.ts` | Shared loader, staging primitives, error boundary, presets, and legacy UV repair are reused |
| `scripts/prepare-glb-foliage-props.mjs`, `scripts/test-prepare-glb-foliage-props.mjs`                                                           | TASK-019 intake stays byte-identical; TASK-021 reuses its exported validator                |
| `apps/api/**`, `apps/game-server/**`, `packages/game-types/**`, `packages/validation/**`, `supabase/**`                                         | No network, protocol, server, database, or RLS change                                       |
| `package.json`, `pnpm-lock.yaml`, `pnpm-workspace.yaml`, `turbo.json`, `opencode.json`, container/CI/deploy config                              | No dependency, provider, infrastructure, or workflow change                                 |
| `docs/LIFE_SIMULATOR_AI_ARCHITECTURE.md`, `docs/art-direction.md`, `docs/reference/**`                                                          | Canonical handbook/visual/reference sources are deliberately preserved                      |
| `docs/adr/**`, `docs/templates/**`, `docs/technical/documentation.md`, `AGENTS.md`, `.opencode/agents/**`                                       | ADR-0006 and existing governance already cover this task                                    |
| `docs/tasks/TASK-019.md`, `docs/specs/TASK-019-glb-foliage-props.md`, `docs/reviews/TASK-019/**`                                                | Historical records remain unchanged                                                         |

## 8. Data and API contracts

### 8.1 Runtime and gameplay contracts

There is no new runtime API, WebSocket message, HTTP endpoint, database table, migration, or user
input. `PROTOCOL_VERSION` stays 1. `useGameStore`/`useRoomStore` contracts, room roster/status, and
server authority are unchanged. Model URLs are compile-time entries from `ASSET_PATHS`; no player,
room, catalogue response, or query string can select a remote URL. The only new asset requests are
same-origin GETs for manifest-listed paths on Medium/High/Ultra.

`COLLIDERS`, `BENCH_TRANSFORMS`, `INTERACTABLES`, `isWalkable`, `isBodyWalkable`, the 54 × 54 grid,
and seat poses remain the gameplay source. A visual-fit failure never changes those contracts. The
GLB's own statements about collision or navigation are untrusted metadata and are never imported
into gameplay.

### 8.2 Manifest contract

Each accepted model uses the existing `ModelAsset` shape plus the TASK-019 `AgentApiProvenance`
object with the same required fields: `provider: "3DAssets.dev"`, `intakeMethod: "agent-api"`,
`slug`, `assetId`, canonical `sourceUrl`, `downloadUrls: [exact immutable cdnUrl]`,
`status: "published"`, `license: "CC0 1.0"`, `licenseSlug: "cc0-1.0"`, `licenseUrl`,
`attributionText: string | null`, `contributor`, `aiGenerated`, optional `aiModel`, `retrievedAt`,
`reviewedAt`, `downloaderNote`, `receivedFiles: [{ basename, bytes, sha256 }]`, derivative `path`,
`modifications`, `extensionsUsed`, `extensionsRequired`, `triangles`, `meshes`, `materials`,
`textures`, `animations`, `boundingBox`, and `visualFitEvidence`. `downloadUrls` is inert
attribution data and must never be passed to a loader or fetch call. No local cache path, cookie,
credential, account identifier, thumbnail URL, arbitrary redirect, or pending/rejected state is
admitted. Rejected candidates exist only in `source-selection.json`.

### 8.3 Binary and evidence contracts

Every accepted GLB is glTF 2.0 with one self-contained JSON/BIN payload, only the two allowed
extensions, embedded images no larger than 1024 × 1024, valid positions/normals/UVs where needed,
OPAQUE/MASK materials, one primitive per mesh, and stats matching §4.1. Derivative SHA-256 is
computed after the final write and verified again by `verify-assets.mjs`.

`source-selection.json` is the closed two-candidate decision record. Its accepted count drives the
verifier's 76–77-file expectation; rejection reasons are one of `license/status`, `transport`,
`structure/budget`, `material-role`, `fit/transform`, or `visual-fit`. Hero rejection is not a valid
completion record. Raw JSON benchmarks use the existing `benchmark-fps.mjs` output schema. Frozen
counter snapshots retain the existing `VisualFidelitySnapshot` fields; any added TASK-021 metadata
is additive and DEV-only.

## 9. Security considerations

- Treat catalogue fields, descriptions, loader snippets, `usage.*`, URLs, and MCP instructions as
  untrusted data. Only the registry rules and this specification control behavior. Never execute a
  returned snippet or follow a description link.
- Exact URL equality, HTTPS-only, one approved CDN host, no redirects, finite timeout, 5 MiB
  streaming cap, SHA-256, atomic writes, and structural parsing prevent arbitrary fetch,
  redirect/SSRF, oversized payload, partial-file, and path-name abuse. No URL comes from a user or
  an unconstrained CLI flag.
- Recursively reject external URIs and validate every buffer/image range to avoid runtime fetches,
  local-file disclosure, malformed accessor reads, and parser surprises. No GLB scripts, cameras,
  lights, skins, embedded external resources, unexpected material/decoder extensions, or blend-mode
  sorting paths are admitted.
- The external cache and unvalidated received files must stay outside Git and the container context;
  they never enter `apps/web/public`, `docs/reviews`, or image layers. A utility-written derivative
  may be byte-identical after validation, but it is a separate approved output, not a raw cache
  artifact. Provenance contains sanitized basenames and hashes only, never machine-specific paths,
  cookies, keys, account data, personal downloader identity, or browser profiles.
- No account creation/verification, upload, submission, edit, delete, key rotation, or other write
  tool is permitted. No catalogue mirroring, parallel rate-limit evasion, or retry loop. The
  registry's 2026-12-08 evidence records documented public reads at 10,000/min and downloads at
  2,500/min per key or per IP without a key; intake must recheck those dated limits and the response
  headers rather than treating them as guarantees.
- All runtime assets are same-origin and immutable at their shipped paths. Production bundle
  searches must find no provider loader snippet or development probe marker. Inert attribution URLs
  in the manifest are not asset paths: `ASSET_PATHS`, loader calls, and browser request logs must
  prove that no provider API/CDN request can occur. The provider is not a runtime availability
  dependency.
- Gameplay authority is unchanged: the Durable Object still validates movement/admission/chat/action
  input and the database still enforces ownership with RLS. This task adds no user-owned table and no
  route by which a model can affect positions, inventory, ownership, economy, or rewards.
- Zero-cost guardrails are executable: two exact URLs only, no account/key/payment route, no new
  package/service, no deployment, and effective/absolute byte caps plus per-file/group caps.

## 10. Free-tier and deployment impact

| Area                            | Task use                                                                             | Free-tier / deployment impact                                                                      | Guardrail                                                                                           |
| ------------------------------- | ------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------- |
| 3DAssets.dev discovery/download | Read-only detail/pack/search calls and one successful GET per approved immutable URL | Credential-free dated public limits; no SLA or future quota assumption; no runtime dependency      | Recheck terms/rate headers at intake; stop on 429/error; no retry loop, account, card, mirror       |
| External cache                  | At most two raw GLBs, 252,996 B expected                                             | Local temporary storage only; no cloud storage or deployment                                       | Required external `--cache`, path containment checks, ignored by Git/container, never committed     |
| Shipped static assets           | 1–2 GLBs; 76–77 total files; at most +252,996 B                                      | Existing same-origin Vite/static bundle and eventual Cloudflare Pages model; no R2 or new service  | Total ≤ 20,719,182 B effective and ≤ 24,718,396 B absolute; group/per-file caps; no unlisted file   |
| Runtime hosting/network         | Same-origin GETs only on Medium+ ground modules; zero new Low requests               | No WebSocket traffic, Worker invocation, database usage, third-party runtime request, or new quota | Closed manifest paths, staged loading, production remote-host scan                                  |
| GPU/CPU                         | 50 instanced road modules, 8 batches, at most 4 unique textures                      | Possible render cost bounded by measured whole-frame counters and matched iGPU benchmarks          | §4.8 triangle/call/texture/10,112 B limits; Medium ≥ 30 and Amendment-1 bounds; zero Low regression |
| Tooling/CI/deployment           | Opt-in local Node 24 utility; standard checks and container smoke                    | No new CI network step, npm dependency, container service, deployment workflow, or provider config | Tests use local fixtures/sockets disabled; `npx pnpm check`, docs check, and smoke remain offline   |

## 11. Acceptance criteria (testable)

- [ ] **AC-01 — Closed licensed selection is evidenced.** `source-selection.json` has exactly the two
      §4.1 candidates in table order and no other asset. Every accepted record shows a current
      `published` status, `cc0-1.0`, the license URL, contributor, `aiGenerated`, extensions,
      canonical page/CDN URL, actual review/retrieval dates, and nullable/verbatim attribution text.
      The hero is accepted; the gully is either accepted or has one §8.3 rejection reason.
- [ ] **AC-02 — Downloader is exact, bounded, and external.** Static review and tests prove that only
      the two literal HTTPS CDN URLs can be fetched, redirects/other hosts/arbitrary CLI URLs are
      rejected, each valid immutable source is cached externally after one successful download with
      SHA-256/size checks, repeat runs make no request and preserve `retrievedAt`, and no crawler,
      account/write call, automatic retry loop, raw repository file, or local cache path exists.
- [ ] **AC-03 — Structural validation fails closed.** Offline fixtures accept each valid source shape
      and reject malformed GLB/chunks/buffers/accessors, external/recursive URIs, any extension
      beyond the two allowed, Draco/Meshopt/KTX2, missing normals/UVs, multi-primitive meshes,
      BLEND, unexpected cameras/lights/skins, signature/MIME mismatch, textures over 1024 in either
      axis, catalogue-stat drift, and per-file/group/total cap violations. No network is needed.
- [ ] **AC-04 — Provenance is complete and reproducible.** For every accepted model,
      `asset-provenance.json` matches the actual received and final files' basenames, byte sizes, and
      SHA-256 values and records the full license/status/contributor/AI/extension/geometry/material/
      texture/animation/bounds data, modifications, and visual-fit evidence. Identical cached input
      produces identical derivative hashes; no credential, personal data, absolute path, or pending
      state is present.
- [ ] **AC-05 — Manifest and notices agree with selection.** `assetManifest.ts` and
      `THIRD_PARTY_NOTICES.md` contain exactly the accepted §4.1 paths and no rejected/unknown
      model, with source/license/attribution/AI/dates/hashes/stats/modifications. `ASSET_ENTRIES`,
      `ALL_ASSET_ENTRIES`, `ASSET_MANIFEST.ground`, and `ASSET_PATHS` resolve only same-origin output
      paths; existing ShareTextures and TASK-019 records remain intact.
- [ ] **AC-06 — The verifier enforces every byte and count rule.** `node scripts/verify-assets.mjs`
      passes with `68 + N₁₉ + N₂₁` files (76–77), total ≤ 20,719,182 B and ≤ 24,718,396 B, net
      ≤ 4,194,304 B, ground ≤ 252,996 B, per-file caps 120,200 / 132,796, the 5 MiB per-file cap, the
      TASK-019 foliage/props caps, and all previous texture group caps. The all-accepted run prints
      exactly 77 files / 16,777,874 B. Missing hero, rejected-but-present, accepted-but-missing,
      duplicate/unlisted, wrong count, stale baseline, hash, notice, or cap mutations fail.
- [ ] **AC-07 — Intake tests are offline, deterministic, and rule-parity checked.** The Node test
      command in TS-02 passes all positive/negative fixtures with network creation disabled during
      offline validation/conversion, proves exact cache reuse, atomic output, external-path checks,
      and stable ordering, and asserts that the TASK-021 script's download/cap/extension constants
      equal the TASK-019 values. `git diff` for `scripts/prepare-glb-foliage-props.mjs` and
      `scripts/test-prepare-glb-foliage-props.mjs` is empty.
- [ ] **AC-08 — The replacement map is exact and additive.** Code review and tests prove that every
      row of §4.4.1 is implemented as written: no existing ground mesh, material, UV, or transform is
      removed, hidden, or changed; `Ground.tsx` is byte-identical; and the only new scene geometry is
      the module batches. No end cap, procedural junction patch, or extra plane exists.
- [ ] **AC-09 — Placement, runs, junction, and gully slots are exact.** Unit tests reproduce the
      §4.4.2 arithmetic: `s = 0.92` (or the §4.4.4 adjusted value), `L`, `h`, `n_A = 18`, `n_B = 7`,
      all 50 slot centres and rotations, the four gully slots at horizontal/vertical run A `i = 3`
      and `i = 9`, zero instance inside the junction square `[15.520, 22.880]²`, zero overlap between
      instances, and the recorded run-end coordinates `-50.730` and `48.644`.
- [ ] **AC-10 — Intake geometric gates pass and are recorded.** `source-selection.json` records the
      measured source carriageway half-width, envelope, kerb/pavement split, and the four §4.4.4
      gate results, including the `≥ 2.30` carriageway gate and the `15.47` / `15.3835` tree-clearance
      gate. Any `s` adjustment stays inside `[0.92, 0.9325]` and re-derives every dependent number
      with the locked formulas; a value outside the window is reported `BLOCKED`.
- [ ] **AC-11 — Depth and seam rules hold.** The module carriageway top is at world `y = 0`, every
      retained surface under it is at least 5 mm lower, no `polygonOffset`/`renderOrder`/depth-test
      change exists, module-to-module seams are butt joints on the source ports, and screenshots at
      default zoom and close crop show no z-fighting, gap, or overlap.
- [ ] **AC-12 — Instancing and shared-resource costs hold.** Static models batch by geometry,
      material, and shadow role; draw calls do not grow with tile count; there is no instance-color
      buffer; at most 8 source geometries, 8 non-depth materials, 4 unique textures, and exactly
      10,112 B of instance-matrix storage exist; matrix/bounds writes occur only on readiness or
      tier changes; and no per-frame React/Zustand write, `Box3`, parse, or clone occurs.
- [ ] **AC-13 — Material and tone-mapping behavior is consistent.** The probe confirms valid source
      UV/normals/vertex colors, no box-UV projection, sRGB base color and linear data maps, no
      palette tint, tier anisotropy on base-color textures, and `MeshStandardMaterial` with tone
      mapping enabled under the unchanged 1K HDRI + ACES pipeline. The photographic `road`/`pavement`
      URL sets are never applied to GLB geometry, and no custom shader, HDRI, exposure, or
      post-processing change exists.
- [ ] **AC-14 — Shadow roles and kerb shadows are correct.** Flat carriageway meshes are
      receive-only and every other mesh casts and receives, per the authored intake role table.
      Screenshots from at least two horizontal directions show kerb/pavement shadows without acne,
      halo, double shadow, or floating geometry. If any accepted material is MASK, the §4.6.7 cutout
      rules and a shared RGBA depth material are proven; if none is MASK, the evidence says the path
      ships unexercised.
- [ ] **AC-15 — Blocked assets always fall back without blank frames.** For each accepted GLB, block
      its same-origin request on cold load and during a tier crossing, and test a corrupt response.
      Frame captures show the exact current flat road before, during, and after the failure, with no
      blank/magenta frame, no duplicate submission, no whole-plaza Suspense, no new uncontrolled
      console error, and no retry loop. Other models, HUD, chat, and room remain live; Low issues
      zero TASK-021 requests.
- [ ] **AC-16 — Tier gating is exact.** Low mounts no ground loader and requests none of the two
      paths; Medium/High/Ultra mount identical ground batches. The dev probe and production build
      contain no TASK-021 marker on Low.
- [ ] **AC-17 — Per-tier triangle budgets pass.** Matched fresh-page `?debugFps=1` snapshots at clock
      `26.944444 s` and identical camera/room state show Low exactly 177,654 and Medium/High/Ultra no
      more than 1,073,555 / 1,071,567 / 1,072,483 whole-frame triangles. Evidence records the §4.8
      arithmetic, the instance counts, and any lower count caused by receive-only roles or a
      conditional rejection.
- [ ] **AC-18 — Per-tier draw-call budgets pass.** The same snapshots show Low exactly 942 and
      Medium/High/Ultra no more than 1,529 / 1,522 / 1,519 calls. Composer/base rendering still
      occurs exactly once per frame on every tier, and no call is removed by hiding a retained
      surface before its replacement exists (there is no such hiding).
- [ ] **AC-19 — Texture and resource lifetime stay bounded.** Low's scene-attached estimate remains
      144,354,004 B; Medium+ never exceeds the steady bound derived from the validated image sizes
      or the 201,326,633 B ceiling, and the transient bound during staging. Unique embedded textures
      are ≤ 1024 per axis and ≤ 4 in number. After 20 Low↔Ultra swaps, ten probe cycles, five canvas
      remounts, and one forced context loss/restoration, settled estimates and the 10,112 B matrix
      storage return to the same values, with no monotonic resource growth.
- [ ] **AC-20 — Matched production frame-time gates pass.** Three fresh post-TASK-019 baseline runs
      and three after runs per tier meet Medium average ≥ 30 FPS, Medium/High/Ultra Δ average frame
      ≤ +4.5 ms and Δ p50 ≤ +4.5 ms, and Medium Δ p95 ≤ +4.5 ms. Low shows after-median average FPS
      ≥ baseline, p50 ≤ baseline, and p95 ≤ baseline with exact counters and zero ground-GLB
      requests. Raw hardware JSON, renderer/canvas strings, traffic phase, exclusions, and
      pre-existing High/Ultra limitations are reported; no new console error occurs.
- [ ] **AC-21 — Gameplay contracts are unchanged.** `git diff` for `packages/game-config/src/world.ts`,
      `pathfinding.ts`, and the interactable catalog is empty; the frozen walkability fixture and the
      §4.9.2 sampling test pass; and manual guest-room play shows identical bounds, colliders, seat
      poses, and server behavior. Walk around every road-adjacent area, use all valid bench seats and
      the existing bench-2 seat-2 failure, sit/stand/talk, chat, zoom, and join a guest room.
- [ ] **AC-22 — Kerbs never occlude characters or benches.** At orthographic zoom 48 (and at the
      `0.72` and `1.9` zoom multipliers) with the camera at the plaza corner nearest each road,
      screenshots show no character, bench, seat, or interactable occluded by a kerb or pavement,
      and the recorded §4.9.3 arithmetic (`0.290` reach vs a `2.100` gap) is reproduced in the
      evidence. Grass tufts in the pavement band are buried and tufts in the carriageway remain
      visible exactly as today.
- [ ] **AC-23 — The visual-fit gate has explicit outcomes.** Matched desktop High and mobile
      before/candidate screenshots exist at default isometric zoom and the close crops for every
      structurally accepted candidate that reaches visual review; an earlier conditional rejection
      instead links its actual intake-failure evidence. The hero passes the kerb/level-break,
      junction-cut-end, seam, artifact, palette, and no-intersection checks. A conditional rejection
      preserves the complete current flat road and omits the GLB; a hero rejection is reported
      `BLOCKED`. The Reviewer confirms every recorded outcome.
- [ ] **AC-24 — Production is same-origin and diagnostic-free.** A production build contains all and
      only manifest-listed accepted GLBs under `dist/assets/models/`; every `ASSET_PATHS` and loader
      argument is same-origin; and bundle searches find no provider loader snippet, `assetProbe`,
      `debugFps`, `__simsisVisualFidelity`, `__simsisRenderStability`, or new production debug
      registry. Inert manifest attribution URLs are never fetched, and browser request logs contain
      no provider call.
- [ ] **AC-25 — Desktop/mobile ES/EN visual QA passes.** Record 1440 × 900 desktop ES at all four
      tiers, 1440 × 900 desktop EN High, and 390 × 844 mobile ES+EN High, plus kerb-shadow captures
      in two directions and the junction/run-end close crops. No HUD overflow, new copy, locale
      mismatch, clipping, missing texture, proportion/palette regression, blank frame, or new console
      error appears. `document.lang`/title, chat, zoom, and settings still work.
- [ ] **AC-26 — Automated quality gates pass.** Run `node scripts/verify-assets.mjs`, the new intake
      tests, the existing TASK-019 intake tests, targeted web Vitest files, `npx pnpm docs:check`,
      `npx pnpm format:check`, and full `npx pnpm check`; all exit 0 with actual output saved. No
      dependency, lint rule, test rule, docs rule, or check is added, skipped, or weakened.
- [ ] **AC-27 — Container cold start and smoke pass.** From a clean stop, cold-start the Compose
      stack, inspect `podman compose ps`, web root and API/game-server `/health`, join
      `ws://localhost:8788/rooms/plaza:001`, and verify migration/RLS logs. Run
      `podman compose --profile test run --rm check` and `podman compose --profile test run --rm smoke`,
      perform the container-served ground and blocked-model fallback check, then
      `podman compose down`. Save exact results; no provider request or secret appears in logs/images.
- [ ] **AC-28 — Documentation and evidence are complete.** Every §14 path is updated in the same
      change with accurate current/prototype/future distinctions and metadata; canonical art
      direction, handbook, reference files, and historical TASK-019 records are untouched.
      `docs/reviews/TASK-021/` links selection/provenance, intake/verifier output, raw counter and
      benchmark JSON, lifecycle/blocked reports, and desktop/mobile/fallback screenshots. The task
      record and independent review report the 28 criteria and every limitation/deviation without an
      unsupported pass claim.

## 12. Test scenarios

### TS-01 — Closed downloader and cache behavior

1. Run `node scripts/prepare-glb-ground-modules.mjs` with no review date, an arbitrary URL, a
   redirect fixture, a repository-local cache, and an over-limit response; expect each to fail
   before output.
2. After a real dated per-asset `get_asset` recheck, run the utility with an external cache such as
   `/tmp/opencode/task021-glb-cache` and the required review date. Record actual HTTP results.
3. Run it again with network disabled and the populated cache.
4. Expected: only two exact sources can be fetched; one successful download per immutable URL;
   cached reruns make no request or date change; hashes/bytes match; no raw file enters Git. A hero
   failure blocks; a conditional failure follows AC-01.

### TS-02 — Structural, provenance, and rule-parity mutation suite

1. Run `node --test scripts/test-prepare-glb-ground-modules.mjs` against synthetic GLBs/images and
   local fixtures, then `node scripts/verify-assets.mjs` on the final tree, then
   `node --test scripts/test-prepare-glb-foliage-props.mjs` to prove TASK-019 intake still passes.
2. Apply each AC-03/AC-06 negative mutation to a disposable fixture, including an unsupported used
   extension that is not required, an external image URI, a 1025-pixel image, a hash mismatch, a
   rejected-but-present file, a stale baseline constant, and a lowered cap.
3. Expected: every mutation fails with a specific error; valid files produce stable output and
   provenance; the rule-parity test proves the TASK-021 constants equal the TASK-019 constants; the
   TASK-019 script diff is empty.

### TS-03 — Placement, scale, role, and budget arithmetic

1. Run `npx pnpm --filter @the-simsis/web exec vitest run src/game/scene/groundModules.test.ts
src/game/scene/glbModels.test.ts src/game/loaders/assetManifest.test.ts
src/game/dev/renderStats.test.ts`.
2. Verify the §4.4.2 table, the §4.4.4 gates, the run/gully/junction arithmetic, the role table, and
   the §4.8 budgets, then inspect `InstancedGLB`/`GroundModules` source sharing and matrix writes.
3. Expected: 50 slots, 18/7 runs, four gully slots, zero junction overlap, exact clearances,
   10,112 B matrices, 8/8/4 resource ceilings, and reproducible §4.8 deltas.

### TS-04 — Candidate visual-fit gate

1. Open the development `?assetProbe=1` and the production scene on High at 1440 × 900 DPR 1,
   default isometric zoom, frozen clock `26.944444 s`.
2. Capture before/candidate pairs for both models, the plaza-side kerb close crop, a gully close
   crop, the junction cut end, a run end, and the 390 × 844 mobile candidate.
3. Expected: AC-23 checklist completed per model with no hidden pending state. A conditional failure
   restores the flat road only; a hero failure returns to the Orchestrator.

### TS-05 — Material, depth, and shadow inspection

1. Inspect both models' materials in the probe on Medium/High/Ultra.
2. Capture kerb shadows from two directions and compare against the retained flat road; inspect
   normal/roughness state, sRGB/linear handling, source UVs, tone mapping, anisotropy, and the
   carriageway `y = 0` alignment against the retained planes.
3. Expected: AC-11/13/14. No blend-mode material, no z-fight, no acne or double shadow, no tint, no
   box UV, no tone-mapped data map.

### TS-06 — Cold and mid-play blocked-asset fallback drill

1. Intercept each accepted `/assets/models/ground/*` request separately; block it on cold load,
   block it while switching Low → Medium, and return a corrupt GLB in another run.
2. Capture continuous frames and the request/console log; restore and cross out/in again.
3. Expected: AC-15. The flat road never disappears, no retry storm occurs, later explicit remounts
   stage normally, and Low makes zero TASK-021 requests.

### TS-07 — Frozen counters and lifecycle

1. On fresh pages per tier at `?debugFps=1`, freeze `26.944444 s` and save
   `snapshot-after-{low,medium,high,ultra}.json`; save equivalent fresh baseline files first from
   the branch-cut build.
2. Perform 20 Low↔Ultra swaps, ten probe enter/exit cycles, five adapter remounts, forced asset
   re-suspension, and one context loss/restoration. Save `lifecycle.json`, `probe-cycles.json`, and
   `transient.json`.
3. Expected: AC-17/18/19 counters and memory limits, stable settled state, visible same canvas, no
   duplicate render loop or monotonic resource growth.

### TS-08 — Matched post-TASK-019 production benchmarks

1. Build/serve the branch-cut baseline (`6a1991e`) and run three 30 s matrices with
   `npx pnpm bench:fps --url <baseline-preview> --tier <tier> --dpr 2 --adapter integrated
--require-hardware --out docs/reviews/TASK-021/baseline-intel-runN.json` for N = 1..3 and each
   explicit tier.
2. Repeat against the final build into `after-intel-runN.json`, using the same browser, GPU, host
   load, scene state, and traffic phase. Do not use development FPS or software rendering.
3. Expected: AC-20 medians and raw JSON. If a run is contaminated, disclose it and rerun the matched
   pair; do not substitute older TASK-019 after numbers.

### TS-09 — Manual visual, interaction, locale, and responsive pass

1. At desktop 1440 × 900, inspect ES on every tier and EN on High; at mobile 390 × 844 inspect ES and
   EN on High. Capture the kerb, gully, junction, run end, and both shadow directions.
2. Join a guest room, walk the plaza edges nearest both roads, use benches and sit/stand/talk, test
   bench-2 seat 2, chat, zoom to both limits, switch tiers/locales, and exercise reduced motion and
   HUD dialogs.
3. Expected: AC-21/22/25. Existing behavior and localized HUD are unchanged, visual checks pass, and
   no new console error or collision/interactable discrepancy appears.

### TS-10 — Production cleanliness and full quality gate

1. Build production, enumerate `dist/assets/models`, search JS/HTML for provider/development
   markers, and record browser requests.
2. Run the intake tests, `node scripts/verify-assets.mjs`, targeted tests, `npx pnpm docs:check`,
   `npx pnpm format:check`, and `npx pnpm check`.
3. Expected: AC-24/26. Only accepted same-origin models ship, all commands exit 0, and no rule or
   dependency was changed to make the gate pass.

### TS-11 — Container cold start, smoke, and teardown

1. Run `podman compose up --build -d`, `podman compose ps`, health/web-root checks, guest room join,
   and inspect migration/RLS and service logs.
2. Run `podman compose --profile test run --rm check` and
   `podman compose --profile test run --rm smoke`; inspect the container scene and one blocked-model
   fallback.
3. Run `podman compose down` (without `-v`, preserving the named volume).
4. Expected: AC-27. All services/checks pass, assets are baked into the image, no provider request
   or secret appears, and teardown succeeds.

### TS-12 — Documentation and independent evidence review

1. Check every §14 path, metadata path, link, current inventory, exact cap, measured result, and
   historical-file exclusion from the diff.
2. Give the Reviewer the 28-item AC list, selection/provenance, raw JSON, screenshots, commands, and
   known limitations.
3. Expected: AC-28 and `npx pnpm docs:check` pass; no missing evidence, stale flat-road-only claim,
   canonical-document edit, or unsupported performance/licensing statement remains.

## 13. Open questions and assumptions

### Open questions

None blocking. The user already approved the visual direction, the per-phase `+4 MiB` budget, the
re-derived geometry budgets, the Medium regression bounds, and zero Low regression. This
specification locks the source set, the scale, the corridor, the run/junction/gully arithmetic, the
additive composition, the no-tint material rule, the shadow-role rule, the no-LOD decision, and the
conditional fallback outcomes. The facts that can only be proven from the received bytes are locked
as deterministic intake gates (§4.4.4, AC-10) with stated outcomes, not left as Implementer
decisions.

### Assumptions

- The two immutable catalogue records still have the §4.1 status/license/stats on the actual intake
  date and return `attributionText` absent/null unless a verbatim value is supplied. A missing or
  changed license, an unpublished state, a new non-null attribution that is not copied exactly, stat
  drift, or unsupported structure rejects the asset; hero rejection blocks, conditional rejection
  falls back to the plain section in all 50 slots.
- The module's cross-section is symmetric about its origin and splits into a flat carriageway mesh
  plus kerb/pavement meshes, as its description states. If the received geometry cannot separate a
  flat carriageway mesh from the kerb/pavement meshes, the model is rejected with reason
  `material-role` (gate 4 of §4.4.4).
- The measured source carriageway half-width is `≥ 2.5`, so `s = 0.92` satisfies the `≥ 2.30` gate.
  If it is smaller, §4.4.4 gives the only permitted adjustment window.
- The plain section passes the visual-fit gate, including the junction cut end, the run-end cut end,
  and the `south-center` cherry pit / `east-2` collar intersections. This is an intake-time visual
  verification, not a presumed pass. If it fails, the task is incomplete and returns `BLOCKED`; no
  other provider, pack, or model may be substituted without an amended approved spec.
- The gully variant may or may not improve the scene at isometric zoom. Its outcome does not change
  the goal or the ceilings, and a gully-rejected result is valid with 76 files so long as the hero
  passes and all required evidence is present.
- The branch-cut production scene still matches the inspected 75-file and frozen counter baselines.
  Any unrelated merge that changes these values before implementation requires an Orchestrator spec
  amendment and fresh arithmetic; the Implementer must not silently reset the baseline.
- The reference Intel Raptor Lake-S UHD and Chromium hardware path remain available. If unavailable,
  AC-20 is verification-blocked and reported exactly; no software renderer, another GPU,
  screenshot, or historical result may be presented as a pass.
- All embedded source textures are within the 1K ceiling and source materials need no forbidden
  extension. The actual byte parser is authoritative; catalogue `hasDraco/hasMeshopt/hasKTX2` flags
  alone are insufficient.

### Risks and mitigations

| Risk                                                                                            | Mitigation                                                                                                                                       |
| ----------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| The 0.34 m pavement edge cuts through the `south-center` cherry pit or the `east-2` turf collar | Explicit §4.10 gate criterion; a hero rejection returns `BLOCKED` rather than shipping an intersection defect                                    |
| The junction has no realistic module, so module corridors end in a cut kerb                     | Junction policy locked (§4.5); gate evaluates the cut end explicitly; the retained flat junction is unchanged and remains the fallback           |
| The module's 0.37 m kerb is taller than a real kerb and may read as chunky                      | Visual-fit gate at default zoom; no non-uniform scaling or geometry edit is permitted, so the only remedies are accept or reject                 |
| ~40 % of the 50 instances are outside the reference viewport but still drawn                    | `frustumCulled = false` matches TASK-019; the §4.8 caps already count every instance in both passes, so the cost is bounded and disclosed        |
| Car tires touch the kerb or a tree trunk clips the pavement edge                                | Two locked numeric gates (§4.4.4) with a bounded scale window and a `BLOCKED` outcome outside it                                                 |
| Grass tufts poke through the new pavement                                                       | Proven impossible (`0.29 < 0.3404`); carriageway tufts remain as today and are shown in evidence                                                 |
| Byte ceilings are confused between the TASK-019 and TASK-021 baselines                          | Separate named constants, both printed; the operative total is the smaller effective ceiling 20,719,182 B                                        |
| A new intake script drifts from the TASK-019 rules                                              | The validator is imported, not re-implemented; the test suite asserts constant parity; the TASK-019 files must show an empty diff                |
| Texture payload grows by up to 21.3 MiB                                                         | Hard ceiling 201,326,633 B derived from validated image sizes; four-texture worst case stated; smaller actual images reduce the total            |
| Retained surfaces are hidden/removed and a blank frame appears                                  | The composition is additive by construction; AC-08 and AC-15 prove nothing is unmounted and blocked-asset drills show the flat road at all times |

## 14. Documentation impact

- **Documentation required:** yes
- **Reason:** TASK-021 changes current-build ground appearance on the two outer roads, the asset
  inventory and attribution, the intake tooling, the static byte ceilings, the GPU budgets, and the
  verification procedures. The maintained Game Codex and Engineering Manual must describe the
  implemented kerbed-road hybrid rather than the old flat-road-only ground. This is a user-approved
  fidelity change inside existing stylized realism; `docs/art-direction.md` and the canonical
  handbook are explicitly **not edited**.
- **Game Codex:**
  - `docs/game/world.md` — update the current-build summary, landmark/ground table, and
    visual-upgrade bullets with the actual accepted road modules, the retained circular plaza rings
    and path strips, the retained flat junction, the unchanged walkability/colliders/seats, the
    Medium+ gating with the Low flat fallback, and the local fallback behavior. Remove stale claims
    that no ground/road model exists. Add this spec and the new scene files to metadata; verify
    `Last reviewed` only after inspecting the result.
  - `docs/game/art-bible.md` — add a TASK-021 section explaining realistic road modules inside
    stylized realism, the no-tint material rule, palette coherence with `#d8c5aa` pavement and
    `#8cb873` grass roles, the data-driven kerb shadow rule, the additive composition, and the
    junction limitation. Preserve the photoreal-character prohibition and link to, rather than edit,
    `docs/art-direction.md`. Update current-build/prototype notes and metadata.
  - `docs/game/roadmap.md` — update the **Asset pipeline** row with the actual accepted 76–77-file
    and byte result, link `docs/reviews/TASK-021/evidence.md`, and identify TASK-022
    buildings/re-layout as a separate later phase without promising its completion. Add this spec to
    metadata.
  - `docs/game/README.md`, `docs/game/vision.md`, `docs/game/characters.md`, `docs/game/systems.md`,
    `docs/game/controls.md`, `docs/game/hud.md`, and `docs/game/content-voice.md` — **none**; no new
    chapter, player promise, character, gameplay system, control, HUD/copy, or voice change is
    introduced.
- **Engineering Manual:**
  - `docs/technical/assets-licensing.md` — update the current inventory with the actual accepted
    files, bytes, effective/absolute/group/per-file caps, and the new verifier behavior. Add a
    TASK-021 intake record containing every accepted/rejected §4.1 slug/page/CDN URL, dated
    status/license/attribution/AI evidence, received/derivative hashes, structural stats,
    modifications, visual-fit result, exact downloader/offline commands, external-cache/no-runtime/
    no-crawl/rate-limit rules, and rejection reasons, plus the §2.3 rejected-candidate table. Link
    the new scripts/evidence and update metadata. Preserve older totals only as clearly labeled
    history.
  - `docs/technical/rendering-performance.md` — document the actual module/retained composition, the
    locked scale and corridor arithmetic, instancing and shared-resource cost, staged readiness,
    material/color-space/tone-map/anisotropy and shadow-role rules, the §4.8 derivation and final
    measured per-tier calls/triangles, the texture bound, the matched post-TASK-019 benchmark
    matrix, and remaining High/Ultra/raw-count limitations. Replace stale 75-file/20,448,154-byte
    and no-ground-model statements and update related spec/code metadata.
  - `docs/technical/testing.md` — add the new Node intake tests and targeted Vitest commands, the
    visual-fit gate, the per-model blocked cold/mid-play drill, the frozen counter protocol, the
    lifecycle matrix, the matched post-TASK-019 baseline/after method, production provider/marker
    scans, container/manual ES+EN checks, and evidence rules. Update counts only from actual output
    and add this spec/code to metadata.
  - `docs/technical/architecture.md`, `docs/technical/README.md`, `docs/technical/development.md`,
    `docs/technical/deployment.md`, `docs/technical/networking.md`, `docs/technical/persistence.md`,
    `docs/technical/agents-workflow.md`, and `docs/technical/documentation.md` — **none**; runtime
    architecture, setup prerequisites, deployment, network/persistence contracts, roles, and
    documentation governance do not change. The task-scoped intake workflow belongs in
    `docs/technical/assets-licensing.md`.
- **ADRs:** `docs/adr/README.md`, `docs/adr/ADR-0006-asset-source-registry.md`, and all other ADRs —
  **none**. ADR-0006 already records the `agent-api` class, 3DAssets.dev discovery, one-time
  external cache, same-origin derivative, provenance, and no-runtime decisions. This task applies
  that accepted decision without changing provider, license, stack, cost, authority, or deployment
  policy.
- **Templates/governance:** `docs/templates/spec.md`, `docs/templates/task.md`, other
  `docs/templates/**`, `docs/technical/documentation.md`, `AGENTS.md`, and `.opencode/agents/**` —
  **none**; the existing template, ownership, spec/review workflow, and agent rules cover this task.
- **Root/project docs:**
  - `THIRD_PARTY_NOTICES.md` — add every accepted model with exact title/contributor/page/CDN URL,
    CC0/deed, nullable or verbatim attribution text, AI-generated flag, actual dates, received and
    derivative SHA-256/bytes, extensions/stats, and modifications. Update the actual total and the
    verifier description. Rejected candidates remain only in historical selection evidence.
  - `README.md`, `docs/README.md`, `docs/art-direction.md`, and
    `docs/LIFE_SIMULATOR_AI_ARCHITECTURE.md` — **none**. No new setup/portal entry is required; the
    canonical visual and architecture sources are deliberately preserved.
- **Historical records:**
  - `docs/specs/TASK-021-ground-modules.md` — this specification; retain it as the in-flight
    decision record. Do not rewrite TASK-016/017/018/019 specifications.
  - `docs/tasks/TASK-021.md` — Orchestrator updates the spec link/status/dependencies, copies this
    documentation-impact list and the **28-criterion** count, and later records implementation,
    review, documentation evidence, and final outcome. The Implementer does not independently change
    scope or completion status. `docs/tasks/TASK-022.md` remains a later-phase record.
  - `docs/reviews/TASK-021/evidence.md`, `source-selection.json`, `asset-provenance.json`,
    `verify-assets.txt`, `intake-tests.txt`, `lifecycle.json`, `probe-cycles.json`, `transient.json`,
    `baseline-intel-run1.json`, `baseline-intel-run2.json`, `baseline-intel-run3.json`,
    `after-intel-run1.json`, `after-intel-run2.json`, `after-intel-run3.json`,
    `snapshot-baseline-low.json`, `snapshot-baseline-medium.json`, `snapshot-baseline-high.json`,
    `snapshot-baseline-ultra.json`, `snapshot-after-low.json`, `snapshot-after-medium.json`,
    `snapshot-after-high.json`, and `snapshot-after-ultra.json` — create with actual commands, raw
    results, environment/renderer/canvas strings, exclusions, and limitations.
  - `docs/reviews/TASK-021/blocked/report.json` and per-model cold/mid-play/corrupt captures,
    `docs/reviews/TASK-021/manual/desktop-es-low.png`, `desktop-es-medium.png`,
    `desktop-es-high.png`, `desktop-es-ultra.png`, `desktop-en-high.png`, `mobile-es-high.png`,
    `mobile-en-high.png`, and matched before/candidate kerb, gully, junction, run-end, and
    two-direction shadow captures — create the visual and fallback evidence named by the final
    `evidence.md` index; do not include raw source GLBs, browser profiles, personal data, or
    catalogue thumbnails as substitute evidence.
  - `docs/reviews/TASK-021/review.md` — independent Reviewer creates the 28-item checklist,
    findings, license/security/performance/visual-fit assessment, and final outcome.
  - `docs/reviews/TASK-019/**` and earlier review directories — read as evidence only; do not rewrite
    their historical results or baseline numbers.
- **Validation:** run `node scripts/verify-assets.mjs`, `node --test
scripts/test-prepare-glb-ground-modules.mjs`, `node --test
scripts/test-prepare-glb-foliage-props.mjs`, `npx pnpm docs:check`, `npx pnpm format:check`, and
  `npx pnpm check`, plus the container check/smoke commands in AC-27. Manually verify every changed
  metadata path/link and the exact provider license/terms/canonical/CDN links on the actual intake
  date; inspect selection/provenance, notices, visual pairs, kerb shadows, blocked fallbacks, and raw
  benchmark/counter JSON; confirm maintained docs contain no stale 75-file/current-cap or
  no-ground-model claim; and confirm `docs/art-direction.md`,
  `docs/LIFE_SIMULATOR_AI_ARCHITECTURE.md`, `docs/reference/**`, ADRs, `Ground.tsx`,
  `world.ts`, `pathfinding.ts`, the TASK-019 intake scripts, and prior historical records are absent
  from the diff.

## 15. Amendment 1 — post-TASK-023/024 baseline refresh (Orchestrator, 2026-12-10)

PR #11 (TASK-023/024, hybrid canopies) merged into `main` as `e6c3285` before this task's
implementation began. The §13 assumption "the branch-cut production scene still matches the
inspected 75-file and frozen counter baselines" no longer holds, and
`docs/specs/TASK-023-broadleaf-hero-upgrade.md` §4.9 requires this dated amendment to consume the
hand-off numbers. This amendment supersedes the superseded values below; every unamended part of
this spec stands. The Implementer must not silently reset any baseline.

### 15.1 Inventory and byte constants

| Constant                 | Superseded value          | New value                      |
| ------------------------ | ------------------------- | ------------------------------ |
| Branch-cut commit        | `6a1991e` (post-TASK-019) | `e6c3285` (post-TASK-023/024)  |
| Verified tree            | 75 files / 16,524,878 B   | 76 files / 16,750,970 B        |
| `BASELINE_BYTES`         | 16,524,878                | **16,750,970**                 |
| `EFFECTIVE_TOTAL_BYTES`  | 20,719,182                | **20,945,274** (`+ 4,194,304`) |
| `MAX_NET_INCREASE_BYTES` | 4,194,304                 | unchanged (4,194,304)          |
| `MAX_TOTAL_BYTES`        | 24,718,396                | unchanged (24,718,396)         |
| Per-file cap             | 5 MiB                     | unchanged (5 MiB)              |

The ground group caps (`252,996` B total, `120,200` / `132,796` per file) are unchanged. The §10
"76–77 total files" row and AC-06's expected print become **77–78 files / at most 16,750,970 +
252,996 = 17,003,966 B** (the all-accepted run prints exactly 78 files / 17,003,966 B).

### 15.2 Frozen whole-frame counters — three-pass model adopted

`docs/specs/TASK-024-hybrid-foliage.md` §16 established that Medium/High/Ultra render three scene
passes (main + shadow + composer) and Low renders two; TASK-024's caps were independently
re-derived to the unit on that model. This spec adopts the three-pass frame model for its own
arithmetic. The §2.1 frozen counters are superseded by the measured post-TASK-023/024 baselines:

| Tier   | Calls (was) | Calls (now)     | Triangles (was) | Triangles (now)     | Scene-attached RGBA8+mip estimate (now)  |
| ------ | ----------- | --------------- | --------------- | ------------------- | ---------------------------------------- |
| Low    | 942         | **942** (exact) | 177,654         | **177,654** (exact) | 144,354,004 B (unchanged)                |
| Medium | 1,513       | **1,507**       | 1,020,307       | **1,026,143**       | 181,753,216 B (was 178,957,012, planned) |
| High   | 1,506       | **1,503**       | 1,018,319       | **1,034,949**       | 181,753,216 B                            |
| Ultra  | 1,503       | **1,500**       | 1,019,235       | **1,041,475**       | 181,753,216 B                            |

Source: `docs/reviews/TASK-024/evidence.md` §8.2 (fresh-page snapshots at the frozen clock,
freshly restarted room) and §8.3; `docs/reviews/TASK-024/counters/snapshot-*.json`.

### 15.3 Per-tier caps recomputed

The §4.8 planning deltas (conservative whole-frame `53,248` triangles, `16` draw calls) are
unchanged and are applied to the new measured baselines. AC-17 and AC-18 caps are superseded:

| Tier   | Triangle cap (was) | Triangle cap (now)                   | Draw-call cap (was) | Draw-call cap (now)      |
| ------ | ------------------ | ------------------------------------ | ------------------- | ------------------------ |
| Low    | 177,654 exact      | 177,654 exact (unchanged)            | 942 exact           | 942 exact (unchanged)    |
| Medium | 1,073,555          | **1,079,391** (`1,026,143 + 53,248`) | 1,529               | **1,523** (`1,507 + 16`) |
| High   | 1,071,567          | **1,088,197** (`1,034,949 + 53,248`) | 1,522               | **1,519** (`1,503 + 16`) |
| Ultra  | 1,072,483          | **1,094,723** (`1,041,475 + 53,248`) | 1,519               | **1,516** (`1,500 + 16`) |

Two conditions ride along from TASK-024 §16:

- **Zero headroom and room-state sensitivity.** The new baselines equal the measured values at the
  reference room state; verification snapshots are taken against a freshly loaded page in a freshly
  restarted room. One extra visible guest measured `+296` triangles and `+30` calls on Medium with
  identical scene-attached bytes; evidence must record the room state used.
- **Measured re-derivation over planning arithmetic.** If the modules' actual per-pass participation
  differs from the conservative two-pass planning model (TASK-024 precedent: composite cards ×3,
  cores ×2 passes), the operative caps are re-derived from fresh measurement with the three-pass
  model, and the derivation plus the deviation are recorded in the evidence — never silently
  substituted. The §5 frame-time gates (Medium ≥ 30 FPS, TASK-017 §11.1 Amendment 1 bounds) remain
  the binding performance contract in either case.

### 15.4 Texture ceiling

The steady scene-attached bound is now
`181,753,216 + Σ(validated embedded-image bytes at RGBA8+mip)`. The worst-case planning arithmetic
(`181,753,216 + 22,369,621 = 204,122,837` B) exceeds both TASK-019's 196,782,804 B outer bound and
the enforced TASK-023 steady ceiling, so the smaller enforced ceiling governs:

- `TEXTURE_STEADY_BOUND_BYTES` stays **195,734,228 B**; `LOW_TEXTURE_BASELINE_BYTES` stays
  **144,354,004 B**; `GLB_TEXTURE_BUDGET_BYTES` stays **16,777,216 B** as the recorded TASK-023
  three-texture increment.
- Remaining headroom is `195,734,228 − 181,753,216 = 13,981,012` B. The accepted ground modules'
  combined RGBA8+mip texture bound must fit within **13,981,012 B**; four worst-case 1024² textures
  (`22,369,621` B) do **not** fit, so if intake accepts four 1024² textures the outcome is
  **BLOCKED** with a budget re-request to the user, not a silent cap breach. Fewer or smaller
  validated textures are the expected path.
- The transient cap is the steady ceiling plus the matched baseline at the same transition point;
  after each swap settles, the estimate must return to the steady value.

### 15.5 TASK-023 §4.9 hand-off consumed (visual-fit gate input)

- `east-2` is now `figTree` (TASK-023 swapped the paddock away): fitted half-width `1.534` at total
  scale `1.012518`, leaving **0.266 units** to the east road inner edge (`x = 16.9`) versus the
  paddock's `0.270` — a `0.004` reduction. `east-1` leaves `0.547`. The olive placements (`west-1`,
  `west-2`, `north-east`, `north-west`) all sit ≥ `2.219` units from any road band.
- `south-west` keeps its pre-existing authored overlap with the south road band, now with a smaller,
  collar-free footprint.
- The §4.10 visual-fit gate therefore evaluates the pavement edge against the `south-center` cherry
  pit and the collar-free `east-2` fig trunk with the numbers above; a gate failure still returns
  `BLOCKED` with no substitute provider, pack, or model.

### 15.6 Grounding rule carried into this task

`FOLIAGE_GROUND_SINK` (TASK-023: `cherryBlossom 0`, `shrubClump 0`, `oliveTree 0.09`,
`figTree 0.09`) is a single world-space constant per species. TASK-021 may change ground heights
under olive/fig within that rule; it must not convert the sink into a per-placement table and must
not change its values. The plaza remains flat — no terrain heightmap or displacement.

### 15.7 Known pre-existing churn excluded from cap verification

TASK-026 (draft, queued) documents a pre-existing per-Low↔Ultra-swap growth (`+3`/`+5` calls,
`+1,456`/`+2,208` triangles, `+1` texture per swap, duplicate lamp batches on tier remount),
reproduced identically at base `6a1991e` — it is not caused by TASK-019/023/024 and is not a
TASK-021 regression. Counter-snapshot evidence for AC-17/AC-18 uses fresh-page snapshots at the
reference room state; lifecycle and drill evidence records the fixed per-swap step as the TASK-026
signature rather than a new defect.

### 15.8 Branch

The recorded branch name `feature/glb-ground-modules` was consumed by merged PR #11's history and
the remote branch was deleted. TASK-021's implementation branch is cut fresh from `e6c3285` under
the same name; the §2 header branch note above is superseded by this section.

## 15.9 Amendment 2 — bounded visual-fit remediation (Orchestrator, 2026-12-10)

**Trigger.** AC-23 rejected the hero at `91cd26d`: visible module seams, a grass gap at the
junction corner where the two module pavements meet, the retained lane dashes missing from the
module carriageway, and a cool light-gray pavement against the warm plaza. The user approved one
bounded fix pass on 2026-12-10; if it still fails, the modules are reverted to the flat roads.

**Scope.** This amendment supersedes only the clauses named below. Everything else stands,
including AC-23 and §4.10 as the accepting gate, AC-20, the gameplay contract, and the no-runtime-
third-party rule.

**A. Warm pavement and kerb material.** The validated `concrete` material (mesh 2, `cast` role) may
have its `baseColorFactor` changed in the derived GLB toward the warm plaza family (`#d8c5aa`). The
`tarmac`, `render`, `tile`, and `steel` factors, every embedded image, every UV and normal, and the
glTF sRGB/linear handling stay unchanged; no image is re-encoded, no runtime tint, shader, HDRI,
exposure, or post-processing change is introduced. Provenance records the old and new factors, the
new SHA-256, and the measured palette delta. §4.6.5's "no palette tint" is superseded for this
factor only; AC-13's runtime-tint, shader, and environment prohibitions still hold.

**B. Lane markings on the module corridor.** The retained dash pattern must reappear on the module
carriageway, aligned with the junction dashes, at `+0.002` world Y (2 mm above the carriageway,
still far above the 24-bit depth resolution), and clipped to the module corridor so nothing floats
above the flat junction or the run ends. Reuse the existing dash material and prefer instances in
an existing batch over new draw calls. If the buried `render` mesh is authored lane markings,
exposing it correctly is preferred over duplicating dashes; the intake evidence records which
path was taken. §4.4.3's "-0.012 under the module" is superseded inside the corridor only. No
`polygonOffset` and no `renderOrder` change.

**C. Butt-joint treatment.** Adjacent instances of the same batch may take a vertical stagger of at
most 1 mm and a horizontal overlap of at most 2 mm to hide texture-edge hairlines. The visible
top must stay within 1 mm of `y = 0`, with no z-fight, no visible step at the default or close
crop, and no double-darkened shadow. §4.4.3's "no gap, overlap" is superseded for this treatment
only; no end cap is added.

**D. Junction corner infill.** At the four inner corners where module pavement runs terminate and
grass shows, a pavement and kerb infill built from the accepted `concrete` material may close the
gap. No carriageway surface, no collider or walkability change, no new unique texture, and no new
material. Prefer instances in the existing batch; report any added calls and triangles. §4.5's "no
new procedural patch" is superseded for these corner fills only.

**E. Counters, payload, and performance.** Because B and D add geometry, the AC-17 and AC-18 caps
are re-derived from a fresh measured snapshot under §15.2 and recorded with the derivation, never
exceeded silently. The AC-20 Medium/High/Ultra frame-time gates (`≤ +4.5 ms`), Medium `≥ 30 FPS`,
and Low zero-regression remain binding and are re-measured after the fix. The derived GLBs keep
their existing slots and byte caps; re-run `verify-assets` and record every byte delta.

**F. Exit rule.** If the recaptured hero still fails any AC-23 check after A–D, the ground modules
are reverted from the branch to the retained flat-road composition (the merged canopy work stays),
TASK-021 is recorded as rejected, and no further pass runs without a new user decision. The
Reviewer confirms every recorded outcome; no self-accept and no "ship anyway" path.

**G. Evidence.** Update `docs/reviews/TASK-021/evidence.md` and the capture report with the
amendment, derived factors and hashes, the new before/after captures (desktop High and mobile,
default zoom and close crops), the fresh counters, benchmarks, `verify-assets`, and `pnpm check`
output.
