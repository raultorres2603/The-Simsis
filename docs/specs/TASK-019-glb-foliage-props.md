# TASK-019 — Realistic GLB foliage and park props

## 1. Title and task ID

- **Title:** TASK-019 — Realistic GLB foliage and park props
- **Task ID:** TASK-019
- **Spec path:** `docs/specs/TASK-019-glb-foliage-props.md`
- **Status:** READY for implementation
- **Inspected state:** 2026-12-09; `main` commit `84855a886e97925d0d9d65e7ecf3044a8cb94624`,
  the executable scene/loaders/verifier, TASK-016/017 specifications and evidence, the asset-source
  registry, and read-only 3DAssets.dev `get_asset`/`get_pack` records. The live verifier was run at
  this commit and passed with **68 files / 16,253,850 bytes**.
- **Dependencies:** merged TASK-016/017 rendering, loader, material, evidence, and verifier
  infrastructure; merged TASK-018 source registry and ADR-0006; TASK-017 §11.1 Amendment 1 for the
<<<<<<< HEAD
  frame-time bounds. TASK-021 and TASK-022 are later phases, not dependencies.
=======
  frame-time bounds. TASK-020 and TASK-021 are later phases, not dependencies.
>>>>>>> 7b7096d3c8bb784a68aa1a3a74c569c447abbe24
- **Readiness:** no blocking product, architecture, cost, or security decisions. The two hero-tree
  models are mandatory. The five stylized pack models have deterministic per-model visual-fit
  outcomes: accept and ship, or retain the existing procedural subsystem and record the rejection.
  A failed hero-tree intake or visual-fit gate blocks completion and returns to the Orchestrator; it
  does not authorize an unlisted substitute.

## 2. Context

### 2.1 Executable baseline

- `apps/web/src/game/scene/foliage.ts` owns nine `TREES` at lines 116–126 and seven `BUSHES` at
  lines 128–136. `createFoliageLayout` expands them into 62 tree clusters, 28 bush clusters, nine
  trunks, and 27 branches. The authored positions, scales, rotations, and pink flags are current
  product content and must not drift.
- `apps/web/src/game/scene/Foliage.tsx` renders one instanced trunk draw, one branch draw, one
  detail-1 opaque-core draw, and one two-quad/four-triangle leaf-card draw. `foliage.ts` resolves
  near/mid/far at 4 Hz with two units of hysteresis at `resolveFoliageLod`/`assignFoliageLevels`
  (lines 335–387), with 90/45/0 cards and 0.70/0.85/1.0 core scales. Low casts detail-1 core
  shadows, Medium casts a detail-0 proxy, and High/Ultra cast alpha-matched card shadows.
- `apps/web/src/game/scene/Nature.tsx` mounts `Foliage`; its 52 wild flowers and 160 grass tufts are
  separate and are not replaced. `StreetFurniture.tsx` owns three existing `bench.glb` instances,
  four six-mesh procedural lamps, four procedural flower beds, and 60 bed flowers. `Playground.tsx`
  owns the procedural swing set and seesaw at parent position `[10.1, 0, 7.5]`.
- `packages/game-config/src/world.ts` contains the bench, playground, lamp, flower-bed, and seven
  bush colliders. Trees are not colliders. `interactables.ts` derives the three bench seats from
  `BENCH_TRANSFORMS`; benches are the only interactable props. No tree, bush, lamp, flower-bed, or
  playground placement/collision change is needed for a visual-only replacement.
- `useAssetGLTF.ts` calls `useGLTF(path, false, false)`, shares parsed resources, and clones scenes
  with shared geometry/materials. Draco and Meshopt are disabled. `AssetBoundary` supplies local
  Suspense/error fallbacks. `ParkedPBRMaterial` demonstrates the required rule: retain the old
  surface until the new maps are uploaded and ready. `ensureMeshBoxUVs` is only a compatibility
  repair for the UV-less legacy bench, not a license to box-project every new GLB.
- `assetManifest.ts` is the canonical typed inventory; `THIRD_PARTY_NOTICES.md` is the human
  inventory. `verify-assets.mjs` currently enforces `MAX_TOTAL_BYTES = 20_524_092`, a 14,261,218-byte
  historical baseline, a 4 MiB net increase, 68 files, a 5 MiB per-file cap, and group caps. Its GLB
  parser checks unsupported `extensionsRequired`; TASK-019 must additionally reject unsupported
  `extensionsUsed`, external URIs, oversized embedded textures, and malformed buffer/image data for
  its own entries without invalidating legacy character extensions.
- The post-TASK-017 frozen whole-frame baselines are:

  | Tier   | Calls | Triangles | Scene-attached RGBA8+mip estimate |
  | ------ | ----: | --------: | --------------------------------: |
  | Low    |   942 |   177,654 |        144,354,004 B (137.67 MiB) |
  | Medium | 1,631 | 1,021,453 |        180,005,588 B (171.67 MiB) |
  | High   | 1,632 | 1,022,433 |        180,005,588 B (171.67 MiB) |
  | Ultra  | 1,632 | 1,022,469 |        180,005,588 B (171.67 MiB) |

  These are measurements from `docs/reviews/TASK-017/snapshot-after-{low,medium,high,ultra}.json`,
  not new claims made by this specification. `FpsCounter` owns `gl.info.autoReset` while measuring,
  so calls/triangles include the main scene, directional shadow pass, and composer work for one
  complete frame. Texture figures are unique scene-attached RGBA8-equivalent estimates with mip
  overhead, not physical VRAM measurements.

### 2.2 Approved direction, provider, and byte decision

The user approved realistic GLB geometry inside the existing stylized-realism direction on
2026-12-09. The warm late-afternoon lighting, palette, readable proportions, 1K HDRI, ACES pipeline,
DPR/tier settings, and procedural fallbacks remain. `docs/art-direction.md` and
`docs/LIFE_SIMULATOR_AI_ARCHITECTURE.md` §3.6 already support optimized GLB/glTF, lazy loading,
material reuse, LOD, and same-origin static hosting; neither canonical document is edited.

3DAssets.dev is the registry's `agent-api` route. Read-only catalogue/detail/pack discovery is
allowed. This task is the explicit download authorization for only the seven immutable `cdnUrl`
values in §4.1. Each URL is downloaded once into an external cache, never crawled or mirrored, and
never contacted by application runtime, build, CI, container startup, or smoke tests. Only validated
same-origin derivatives ship.

The user also approved both byte rules below; they are not interchangeable:

- `MAX_TOTAL_BYTES` rises from 20,524,092 by 4,194,304 to **24,718,396 bytes**.
- The effective TASK-019 ceiling is the verified branch-cut baseline plus 4 MiB:
  **16,253,850 + 4,194,304 = 20,448,154 bytes**. The verifier must enforce the smaller of the two,
  so 20,448,154 bytes is the operative hard total. The per-file cap remains 5 MiB.

### 2.3 Discovery evidence and selection boundary

All catalogue facts below were returned by read-only tools on 2026-12-09. They are planning
evidence, not received-file evidence. At actual intake, every asset must again prove
`status: published`, `license.slug: cc0-1.0`, the license URL, contributor, `aiGenerated`, stats, and
extensions. The returned records have contributor username `3dassets`/name `3D Assets`,
`aiGenerated: true`, no attribution text field (recorded as `attributionText: null` at intake when
still absent), and no Draco, Meshopt, or KTX2. Any non-null `license.attributionText` must be copied
verbatim into provenance and notices.

The original shortlist's bare cherry is not selected because it supplies no foliage. The two wild
cherries (`dense-temperate-forest-flora-cherry-blossom-12744dc9`, 73,880 B/1,319 triangles and
`temperate-forest-ecology-wild-cherry-in-blossom-983af861`, 145,468 B/2,976 triangles/zero textures)
are not approved substitutes: both are tagged low-poly rather than realistic, their 14.194 m and
15.784 m source heights require substantial fitting, and the zero-texture variant adds an unnecessary
palette-conversion risk. The pack's broadleaf and conifer are not used: the additional
`racecourse-and-parade-ring-paddock-tree-91f358c4` record is realistic-tagged and avoids introducing
a conifer identity. The pack starter scene, paths, lawns, buildings, bins, picnic furniture,
pergolas, fences, and other models are not downloaded.

## 3. Goal

Replace the near-LOD geometry of the nine authored trees with two curated realistic CC0 GLBs,
conditionally replace the seven bushes and four existing prop subsystems with five explicitly
shortlisted park GLBs, and preserve the authored layout, cherry identity, palette, staged fallbacks,
and 4 Hz/two-unit LOD discipline. Low deliberately remains on the current procedural path for a
zero-regression contract; Medium/High/Ultra receive GLBs only where this specification maps them.
The result is not a ground/road rebuild, a building/re-layout phase, a whole-pack import, a
photoreal-character change, or permission to exceed the measured geometry, memory, byte, and
frame-time ceilings.

## 4. Functional requirements

### 4.1 Closed source allowlist and received-file contract

The preparation utility may download only these seven exact records. “Bytes” and triangle/mesh/
material/texture counts are catalogue planning stats and must match the received GLB structure at
intake; a mismatch rejects that asset rather than silently revising the budget.

| Model key and output path                                            | Canonical asset page and immutable download                                                                                                                                                                                                                                                  | Dated catalogue stats                                                                                                                                  |
| -------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `cherryBlossom` → `/assets/models/foliage/cherry-tree-blossom.glb`   | **Cherry Tree in Blossom (Japanese School and City Street)**; slug `japanese-school-and-city-street-cherry-tree-blossom-618a9f6d`; page `https://3dassets.dev/assets/japanese-school-and-city-street-cherry-tree-blossom-618a9f6d`; CDN `https://cdn.3dassets.dev/assets/30082/v1/model.glb` | 152,156 B; 2,294 triangles; 3 meshes/materials; 2 textures; 4.091×4.560×4.088 m; `KHR_mesh_quantization`, `EXT_texture_webp`; realistic tag            |
| `paddockTree` → `/assets/models/foliage/paddock-tree.glb`            | **Paddock Tree (Racecourse and Parade Ring)**; slug `racecourse-and-parade-ring-paddock-tree-91f358c4`; page `https://3dassets.dev/assets/racecourse-and-parade-ring-paddock-tree-91f358c4`; CDN `https://cdn.3dassets.dev/assets/38655/v1/model.glb`                                        | 19,572 B; 348 triangles; 3 meshes/materials; 0 textures; 4.030×4.680×3.306 m; `KHR_mesh_quantization`; realistic tag                                   |
| `shrubClump` → `/assets/models/foliage/shrub-clump.glb`              | **Shrub Clump (City Park and Playground)**; slug `city-park-and-playground-shrub-clump-6f521139`; page `https://3dassets.dev/assets/city-park-and-playground-shrub-clump-6f521139`; CDN `https://cdn.3dassets.dev/assets/33685/v1/model.glb`                                                 | 11,480 B; 202 triangles; 2 meshes/materials; 0 textures; 1.643×0.973×1.331 m; `KHR_mesh_quantization`; stylized/conditional                            |
| `parkSwingSet` → `/assets/models/props/park-swing-set.glb`           | **Two Bay Swing Set (City Park and Playground)**; slug `city-park-and-playground-swing-set-7056310c`; page `https://3dassets.dev/assets/city-park-and-playground-swing-set-7056310c`; CDN `https://cdn.3dassets.dev/assets/33652/v1/model.glb`                                               | 17,760 B; 356 triangles; 6 meshes/4 materials; 0 textures; 3.760×2.475×1.690 m; `swing` clip and `seat-left`/`seat-right` pivots; stylized/conditional |
| `parkSeesaw` → `/assets/models/props/park-seesaw.glb`                | **Two Seat Seesaw (City Park and Playground)**; slug `city-park-and-playground-seesaw-4c3cc471`; page `https://3dassets.dev/assets/city-park-and-playground-seesaw-4c3cc471`; CDN `https://cdn.3dassets.dev/assets/33655/v1/model.glb`                                                       | 17,184 B; 272 triangles; 6 meshes/4 materials; 0 textures; 0.900×0.944×3.200 m; `tilt` clip and `beam` pivot; stylized/conditional                     |
| `parkLampPost` → `/assets/models/props/park-lamp-post.glb`           | **Park Lamp Post (City Park and Playground)**; slug `city-park-and-playground-park-lamp-post-6771a338`; page `https://3dassets.dev/assets/city-park-and-playground-park-lamp-post-6771a338`; CDN `https://cdn.3dassets.dev/assets/33677/v1/model.glb`                                        | 10,816 B; 188 triangles; 2 meshes/materials; 0 textures; 0.480×4.970×0.440 m; `KHR_mesh_quantization`; stylized/conditional                            |
| `circularFlowerBed` → `/assets/models/props/circular-flower-bed.glb` | **Circular Flower Bed (City Park and Playground)**; slug `city-park-and-playground-flower-bed-70ea69ff`; page `https://3dassets.dev/assets/city-park-and-playground-flower-bed-70ea69ff`; CDN `https://cdn.3dassets.dev/assets/33682/v1/model.glb`                                           | 42,060 B; 560 triangles; 6 meshes/materials; 1 texture; 3.000×0.736×3.000 m; `KHR_mesh_quantization`, `EXT_texture_webp`; stylized/conditional         |

The parent pack evidence is `https://3dassets.dev/packs/city-park-and-playground`, slug
`city-park-and-playground`, 41 models, 1,600,216 B and 24,836 triangles in the complete pack. The
pack is not an intake unit: only the five individually named pack members above are authorized. The
starter-scene GLB is explicitly forbidden.

The cherry and paddock are **required hero assets**. The shrub, swing, seesaw, lamp, and flower bed
are **conditional visual-fit assets**. No alternate slug, redirect target, pack mirror, arbitrary
description URL, thumbnail/poster, account tool, upload/write tool, or runtime loader snippet is
allowed.

### 4.2 Exact-URL preparation utility and structural validator

Create `scripts/prepare-glb-foliage-props.mjs` using Node 24 built-ins only, with tests in
`scripts/test-prepare-glb-foliage-props.mjs` using `node:test`. It is an opt-in host utility, never
an app/build/container dependency. Its interface must support:

- `--cache <external-directory>` (required), `--output apps/web/public/assets/models`,
  `--provenance docs/reviews/TASK-019/asset-provenance.json`,
  `--selection docs/reviews/TASK-019/source-selection.json`, and
  `--confirm-cc0-review YYYY-MM-DD` (required for a live download);
- an offline/cache-only validation mode used by tests and regeneration without network;
- a closed embedded allowlist containing exactly the §4.1 slugs, canonical pages, CDN URLs, output
  paths, expected stats, and per-file byte caps. No query parameter, arbitrary URL, catalogue
  search, recursive link following, or provider write capability.

The downloader must require HTTPS and exact `cdn.3dassets.dev` URL equality, reject every redirect,
cap the response at 5 MiB before writing, use a finite timeout, record response rate-limit headers,
and make no automatic retry loop. A valid cached file with matching SHA-256 prevents another request
and retains its original `retrievedAt`. HTTP 429/`Retry-After` or MCP `-32029` stops the affected
intake with an actual error for the Orchestrator/user; parallel workers, key/IP spreading, and tight
retries are forbidden. Writes are atomic and use only allowlisted output names. The cache's real path
must be outside the repository and container context; symlink/path escape, local absolute paths in
JSON, credentials, cookies, and account identifiers are rejected.

The validator must parse the GLB header, declared length, JSON chunk, BIN chunk, buffer views,
accessors, nodes, meshes/primitives, materials, textures, and embedded images. It fails closed on:

1. bad/truncated magic, version, length, chunks, JSON, buffer/image ranges, or unsupported primitive
   mode; non-finite or missing required values; multi-primitive meshes that would invalidate the
   draw-call arithmetic;
2. any `extensionsUsed` **or** `extensionsRequired` entry outside exactly
   `{KHR_mesh_quantization, EXT_texture_webp}` for TASK-019 assets, including Draco, Meshopt, KTX2,
   material extensions, GPU instancing, or texture transforms;
3. any external reference, including recursive `uri` properties on buffers/images/other objects,
   remote data, file paths, or non-embedded resources. Embedded buffer-view images are required;
4. embedded image MIME/signature mismatch, unsupported image codec, and any texture dimension above
   **1024×1024**. WebP, PNG, and JPEG dimensions must be read from the actual bytes. No 2K/4K source
   is admitted;
5. absent position/normal data, absent UVs on a textured primitive, invalid accessor counts or
   indices, unexpected cameras/lights/skins, and material `alphaMode: BLEND`. `OPAQUE` and `MASK`
   are the only accepted alpha modes;
6. received byte size, expanded scene triangle count, mesh/material/texture counts, extension set,
   animation names, or source bounds that disagree with §4.1 beyond floating-point tolerance for
   bounds. The per-model derivative may be byte-identical only after all checks pass; it must never
   be larger than its listed catalogue byte cap.

The validator records actual per-primitive material indices, geometry triangles, `COLOR_0`
presence, UV presence, alpha mode/cutoff/sidedness, node names/pivots, and bounding boxes so runtime
role mapping and shadow rules are evidence-based. No geometry decimation, Draco/Meshopt transcoding,
KTX2 conversion, or new native dependency is needed or allowed.

### 4.3 Provenance, selection, manifest, notices, and verifier

1. `source-selection.json` contains one record per all seven candidates, including accepted/rejected
   state, reason, exact slug/page/CDN URL, dated catalogue facts, actual license/terms review dates,
   hero/conditional class, and visual-fit evidence when that gate is reached (or the earlier intake
   failure evidence). Every candidate has an outcome; there is no pending or mixed state at completion.
2. `asset-provenance.json` contains every accepted model with provider `3DAssets.dev`, registry class
   `agent-api`, title, slug/ID, contributor object, canonical page, approved CDN URL, `published`
   status, full returned license object, exact nullable `attributionText`, `aiGenerated` (and
   `aiModel` when returned), review/retrieval dates, sanitized downloader note, received filename,
   SHA-256 and byte size, derivative path/SHA-256/byte size, extensions used/required, actual
   geometry/material/texture/image stats, animations, modifications, and visual-fit decision.
3. Extend `assetManifest.ts` with the accepted `ModelAsset` entries and an agent-api provenance type.
   Add `3DAssets.dev` to `AssetProvider` and `agent-api` to `AssetIntakeMethod`; do not weaken the
   existing ShareTextures rules. Register the entries in `ASSET_ENTRIES`, `ALL_ASSET_ENTRIES`,
   `ASSET_MANIFEST`, and `ASSET_PATHS` under the §4.1 keys.
4. Update `THIRD_PARTY_NOTICES.md` with every accepted model, title, contributor, canonical page,
   license/deed, exact attribution text when present (never invent it when null), AI-generated flag,
   dates, received and derivative hashes/bytes, extensions, dimensions/triangles, and modifications.
   The page and approved CDN URL are permitted for this provider; runtime hotlinking remains forbidden.
5. Change `verify-assets.mjs` to use `MAX_TOTAL_BYTES = 24_718_396`,
   `BASELINE_BYTES = 16_253_850`, `MAX_NET_INCREASE_BYTES = 4_194_304`, and an explicit
   `EFFECTIVE_TOTAL_BYTES = 20_448_154`. Enforce both totals and print both. Preserve every existing
   texture group cap and the 5 MiB per-file cap.
6. Replace the fixed 68-file expectation with `68 + N`, where `N = 2 + A`, `A` is the number of
   accepted conditional models from 0–5, and the two heroes are mandatory. Thus `N` is 2–7 and
   completion may contain **70–75 files**, with 75 only when all seven pass. Any rejected path must be absent from
   the manifest and public filesystem; any accepted path must be present exactly once. An unknown
   slug/path or a missing hero fails.
7. Add fixed TASK-019 group caps: foliage **183,208 B** (cherry + paddock + shrub) and props
   **87,820 B** (swing + seesaw + lamp + flower bed). Also enforce each §4.1 per-file byte cap. The
   complete accepted set is **7 files / 271,028 B**, producing **75 files / 16,524,878 B**;
   heroes-only completion is 70 files / 16,425,578 B. The all-accepted result leaves 3,923,276 B
   under the effective ceiling and 8,193,518 B under the absolute cap.
8. Apply strict `extensionsUsed`/URI/image/alpha validation to TASK-019 entries without retroactively
   rejecting the documented legacy `KHR_materials_specular`/`KHR_materials_volume` character files.
   Verify hashes against provenance, all notice fields, exact accepted file count, and no unlisted
   public file or raw downloaded source.

### 4.4 Tree and bush placement/LOD mapping

`TREES`, `BUSHES`, `createFoliageLayout`, the 4 Hz sample cadence, threshold pairs
`[10,20]/[15,30]/[20,40]/[25,50]`, and two-unit hysteresis remain authoritative. Use static
`computeModelFit` bounds once per source, center the source XZ footprint at the authored anchor,
ground its lowest point at local Y=0, then apply the authored Y rotation and uniform placement
scale. No per-frame `Box3` work or non-uniform stretching is allowed.

- **Low:** all 16 placements retain the existing procedural geometry at every LOD. Do not mount a
  TASK-019 foliage loader or request any of the seven GLBs.
- **Medium/High/Ultra near:** hide that placement's procedural trunk, branches, cores, cards, and
  corresponding core/card shadow instances; show only its staged GLB. Mid/far placements keep the
  current procedural implementation and their current shadow behavior.
- **Tree target heights before authored scale:** cherry **3.6185** units and broadleaf **3.3825**
  units, matching the existing near-card top envelope. Bush target height before authored scale:
  **0.915** units. Fitting is uniform; if the visual-fit gate finds clipping, excessive canopy
  overlap, or an unreadable footprint, the conditional model is rejected (a hero failure blocks).
- **Palette:** cherry bark uses `#7b5a43`, primary/secondary blossom roles use
  `PINK_CANOPIES[0] #f2a9bd` and `[1] #f7c2cf`; broadleaf foliage uses
  `GREEN_CANOPIES[0] #6fa564` and `[1] #7fb36f`. Source ground collars/pits use the existing grass
  `#8cb873` or pavement `#d8c5aa` role as appropriate. Shrub leaves use `#6fa564` for six green
  placements and a separate shared pink-leaf material using `#f2a9bd` for `bush-2`; woody material
  is shared by both variants. Do not introduce a new color array.

The exact tree mapping is:

| `TREES` key    | Position X/Z  | Authored scale / rotation | Near model and final target height | Mid/far and fallback            |
| -------------- | ------------- | ------------------------- | ---------------------------------- | ------------------------------- |
| `cherry-west`  | `-14.2, -1.1` | `1.35 / 0.4`              | `cherryBlossom`; 4.884975          | Existing pink procedural cherry |
| `west-1`       | `-15.4, 3.8`  | `1.1 / 1.8`               | `paddockTree`; 3.720750            | Existing green procedural tree  |
| `west-2`       | `-14.6, 12.4` | `1.25 / 0.9`              | `paddockTree`; 4.228125            | Existing green procedural tree  |
| `east-1`       | `14.6, 0.8`   | `1.2 / 2.3`               | `paddockTree`; 4.059000            | Existing green procedural tree  |
| `east-2`       | `15.1, 12.2`  | `1.05 / 1.2`              | `paddockTree`; 3.551625            | Existing green procedural tree  |
| `north-east`   | `5.2, -14.3`  | `1.15 / 2.9`              | `paddockTree`; 3.889875            | Existing green procedural tree  |
| `north-west`   | `-4.5, -14.6` | `1.25 / 0.2`              | `paddockTree`; 4.228125            | Existing green procedural tree  |
| `south-center` | `3.1, 15.2`   | `1.0 / 1.4`               | `cherryBlossom`; 3.618500          | Existing pink procedural cherry |
| `south-west`   | `-15.2, 17.8` | `1.2 / 2.2`               | `paddockTree`; 4.059000            | Existing green procedural tree  |

Only `cherry-west` and `south-center` use the blossoming cherry. The seven other placements remain
broadleaf, never a recolored cherry or conifer. At mid/far, the two cherry placements keep pink
cores/cards so the art bible's “cherry trees” identity survives beyond the near band.

The exact bush mapping is:

| Placement key | Position X/Z | Scale | Rotation (`index×0.9`) | Near model / leaf variant | Final target height |
| ------------- | ------------ | ----: | ---------------------- | ------------------------- | ------------------: |
| `bush-0`      | `-5.2, -3.7` |  0.85 | 0.0                    | `shrubClump` / green      |            0.777750 |
| `bush-1`      | `-12.6, 3.2` |  1.00 | 0.9                    | `shrubClump` / green      |            0.915000 |
| `bush-2`      | `6.2, 4.1`   |  0.72 | 1.8                    | `shrubClump` / pink       |            0.658800 |
| `bush-3`      | `13.9, 4.6`  |  0.90 | 2.7                    | `shrubClump` / green      |            0.823500 |
| `bush-4`      | `-7.4, 11.6` |  0.80 | 3.6                    | `shrubClump` / green      |            0.732000 |
| `bush-5`      | `4.8, 12.9`  |  0.75 | 4.5                    | `shrubClump` / green      |            0.686250 |
| `bush-6`      | `12.4, -2.6` |  0.65 | 5.4                    | `shrubClump` / green      |            0.594750 |

At `PLAYER_START = {x:0.8,z:5.4}` and the existing `FOLLOW_FACTOR = 0.32`, the matched follow target
is `(0.256,1.728)`. With no previous LOD/hysteresis, the counter fixture must contain:

| Tier   |                               Near trees | Near cherry / broadleaf |        Mid trees |       Far trees |               Near bushes |
| ------ | ---------------------------------------: | ----------------------- | ---------------: | --------------: | ------------------------: |
| Low    | 0 GLB (procedural near count is 0 trees) | 0 / 0 GLB               |  procedural only | procedural only | 0 GLB (2 procedural near) |
| Medium |                                        3 | 2 / 1                   |                6 |               0 |                         7 |
| High   |                                        8 | 2 / 6                   | 1 (`south-west`) |               0 |                         7 |
| Ultra  |                                        9 | 2 / 7                   |                0 |               0 |                         7 |

The Low row describes GLB counts, not a change to existing procedural LOD. Its two near procedural
bushes are `bush-0` and `bush-2`; all other existing Low behavior stays unchanged.

### 4.5 Conditional prop mapping and visual-fit gate

All prop replacements are Medium/High/Ultra only; Low keeps the existing procedural/current models.
Positions, colliders, lights, interactions, and playground parent transform do not change. Each
subsystem has its own local boundary and procedural loading/error fallback.

| Subsystem        | Required transform and fit                                                                                                                          | Behavior preserved                                                                                                                                                                                                                             |
| ---------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Four lamps       | `parkLampPost` at `(±8.8,±8.8)`, uniform fit to 3.93 units high; local +Z faces plaza center (`atan2(-x,-z)`); shared static instancing             | Existing `pointLight` count/tier gating, color `#ffd89a`, intensity 3.2, distance 7, decay 2, position `[0,3.3,0]`, and zero shadow-casting point lights. GLB contains no embedded light. Lens role uses `#ffe5ae`, emissive `#ffc76a` at 1.6. |
| Swing set        | `parkSwingSet` inside the existing `[10.1,0,7.5]` parent, uniform fit to 2.645 units high and grounded                                              | Keep the two existing seat motions by mutating `seat-left` and `seat-right` pivots in `useFrame`: X rotation `sin(elapsed×1.25+phase)×0.3`, phases 0 and 1.6. No React state or allocation per frame.                                          |
| Seesaw           | `parkSeesaw` at local `[-0.2,0,-1.45]`, rotation `π/2+0.25`, uniform fit to 0.675 units high so its long axis remains the existing X-oriented plank | Static neutral pose; existing collider and parent transform unchanged.                                                                                                                                                                         |
| Four flower beds | `circularFlowerBed` at `(±4.8,±4.8)`, uniform scale `2.48/max(sourceSizeX,sourceSizeZ)` and grounded                                                | Replaces the pot, soil, two decorative leaf masses, and the 60 `FLOWER_BED_CLUSTERS` flowers only when ready. The three wild flower patches in `Nature.tsx` remain. Existing 2.48×2.48 colliders stay authoritative.                           |

The lamp's fitted lens must land within 0.25 units of the unchanged point-light Y=3.3 and read as
emissive at isometric zoom; otherwise reject only the lamp. The swing is rejected if its named seat
pivots are absent or their rest transforms cannot preserve the existing motion. The seesaw remains
static even though a clip ships in the source. The flower bed must not extend beyond the current
2.48-unit footprint or duplicate its source flowers with the old instanced flowers.

**Animation decision:** do not create a TASK-019 `AnimationMixer` and do not play `swing`, `tilt`,
`rock`, `spin`, `open`, or `close` clips in TASK-019. The hard TASK-019 mixer count is zero; existing
character mixers are unaffected. Only the pre-existing swing sine motion is retained through direct
named-node mutation; the seesaw and all other new props stay static. New pack ambience is an optional
future improvement, not required work.

The visual-fit gate uses matched before/candidate screenshots, not catalogue thumbnails:

1. Capture the current procedural+photographic scene and the candidate scene at 1440×900 CSS, DPR 1,
   High, default isometric camera/zoom, clock 26.944444 s, identical room/camera state. Capture a
   second default-zoom close crop and a mobile 390×844 view for each candidate.
2. Trees must show grounded trunks, dimensional branching/foliage rather than a flat billboard,
   controlled green/pink palette, readable proportions against a 1.75–2 unit character, and no
   obvious source-pit/collar obstruction. Conditional props must be immediately recognizable, fit
   their current footprint, use the established palette roles, and visibly improve shape/material
   readability over the current procedural version without toy-like oversaturation or gritty detail.
3. All tiers must be free of missing textures, magenta materials, alpha halos, z-fighting,
   double-darkened shadows, floating/sunk origins, and visible near/mid/far oscillation inside the
   hysteresis band. A model that only looks acceptable at a close inspection camera fails.
4. Save paired images and a pass/fail reason per model in `source-selection.json`. The Implementer
   records the result; the independent Reviewer confirms it. Hero failure returns `BLOCKED` to the
   Orchestrator. Conditional failure keeps the current procedural subsystem and omits that model
   from the manifest/notices/public tree. There is no discretionary substitute or “ship anyway” path.

### 4.6 Instancing, materials, and alpha-cutout shadows

1. Use one parsed source per model through `useAssetGLTF`. Extract static meshes once and create
   `InstancedMesh` batches keyed by source geometry + material + palette variant + shadow role.
   Compose each instance matrix as authored placement × fit/ground transform × source-node world
   transform; compute source-node matrices once. Update matrices/bounds only when readiness, LOD, or
   tier changes, never every frame.
2. Cherry, paddock, shrub, lamps, and flower beds use instancing. Swing and seesaw each use one
   `cloneAssetScene`/`useGLTFInstance` hierarchy because their node pivots are unique. Clones share
   geometry, textures, and materials; no per-instance texture clone or per-frame material clone is
   allowed. Pink shrub leaves share one material variant; the shrub woody batch is shared across
   green and pink placements.
3. At maximum authored capacity the instance-matrix storage is exactly **4,672 B (4.5625 KiB)**:
   cherry `2×3×64=384 B`, paddock `7×3×64=1,344 B`, shrub `7×2×64=896 B`, lamps
   `4×2×64=512 B`, and flower beds `4×6×64=1,536 B`. There is no instance-color buffer. At most 28
   unique source geometries and 25 material variants (24 source materials plus pink shrub leaves)
   are introduced before shared custom depth materials. The two unique animated clones add scene
   objects but no duplicate geometry or texture storage.
4. Preserve glTF base-color sRGB and data-map linear handling supplied by `GLTFLoader`, source UVs,
   normals, `COLOR_0`, and metallic/roughness texture channels. Do not call `ensureMeshBoxUVs` on the
   new models. A zero-texture model must retain its source material factors and/or vertex colors;
   palette edits apply only to identified roles and must not disable vertex colors or produce black
   geometry. Missing/ambiguous material roles reject that model.
5. Foliage bark/leaves use metalness 0, roughness in 0.85–1.0, and environment intensity 0.2–0.25.
   Keep source normal maps linear and source roughness maps uncolored; do not apply the photographic
   bark/garden URL sets to GLB geometry. Other props preserve source PBR factors except the specified
   palette/lens roles. Every new material remains `MeshStandardMaterial` with `toneMapped: true`;
   there is no custom shader, separate tone mapper, HDRI, exposure, or post-processing change.
6. For foliage `MASK` materials, normalize visible `alphaTest` to **0.45**, `transparent: false`,
   `depthWrite: true`, `alphaToCoverage: false`, and `side: DoubleSide` only for the cutout foliage.
   Use a shared `MeshDepthMaterial` per cutout source material with the same map/alphaMap,
   `alphaTest: 0.45`, `side: DoubleSide`, `shadowSide: DoubleSide`, and
   `depthPacking: RGBADepthPacking`; assign it as `customDepthMaterial`. Set the visible material's
   `shadowSide: DoubleSide` as well. `castShadow` and `receiveShadow` are true for cutout foliage.
7. Opaque meshes use their validated source side and the default shadow-side behavior; no custom
   depth material is required. Ground collars/pits and emissive lenses receive but do not cast;
   other mesh shadow roles follow the procedural role they replace. Existing renderer shadow bias,
   normal bias, map size, and frustum remain unchanged.
8. A near GLB replaces the corresponding old core/card instances in both main and shadow passes.
   Do not submit the old Medium proxy or High/Ultra cards for that placement. This prevents double
   shadows. Cutout depth resources are shared and disposed only on asset-cache retirement after all
   instances unmount.

### 4.7 Staged readiness, fallback, and cache lifetime

Create a reusable `StagedGLB` loader boundary around `useAssetGLTF` rather than changing the global
`GameCanvas` Suspense policy. It must:

- retain the exact current procedural subtree for that model/placements during loading and after an
  error;
- preload/parse through the existing cache, de-duplicate textures, call `gl.initTexture` for every
  source texture, and report readiness only after upload. The old subtree stays attached until that
  event; there is no null/blank intermediate frame;
- key each boundary by model path and local subsystem, and scope failure to that model. A failed
  cherry does not remove broadleaf/props; a failed swing does not remove the seesaw; a failed flower
  bed restores its pot/soil/leaves/60 flowers;
- avoid retry loops. Normal LOD/tier changes after a successful parse reuse the parsed source without
  another download. A failed near crossing can be retried only by a later explicit LOD/tier remount,
  not by a per-frame timer;
- share parsed geometry/materials until every consumer has unmounted. `disposeAssetCache` remains a
  retirement operation, not an LOD-transition operation. The existing render-stability probe derives
  model paths from `ALL_ASSET_ENTRIES`, so accepted models participate in forced re-suspension and
  context recovery automatically.

### 4.8 Re-derived geometry and draw-call arithmetic

The following figures are conservative **whole-frame** calculations: source catalogue triangles are
counted once for the main pass and again for one directional shadow pass, treating every new source
mesh as a caster even though §4.6 makes some receive-only. Actual approved shadow roles can reduce,
never increase, these values. Existing procedural triangles use the current Three geometry counts:
trunk 32, each branch 24, detail-1 core 80, detail-0 proxy 20, card cross 4.

Current near costs per placement (main + shadow) are:

| Tier       |                         Cherry tree (main 944) |       Broadleaf tree (main 608) |          Bush (main 336) |
| ---------- | ---------------------------------------------: | ------------------------------: | -----------------------: |
| Medium     | 944 + 104 trunk/branch + 200 proxy = **1,248** | 608 + 104 + 120 proxy = **832** | 336 + 80 proxy = **416** |
| High/Ultra |               944 + 104 + 40 cards = **1,088** |  608 + 104 + 24 cards = **736** | 336 + 16 cards = **352** |

New conservative whole-frame costs are cherry `2×2,294=4,588`, paddock `2×348=696`, and shrub
`2×202=404`. At the §4.4 matched placement counts:

| Tier   | Gross new foliage main+shadow |               Foliage delta after removing near procedural | Foliage-only full-scene result |
| ------ | ----------------------------: | ---------------------------------------------------------: | -----------------------------: |
| Low    |                             0 |                                                      **0** |                    **177,654** |
| Medium |                        12,700 |   `2×(4,588−1,248) + (696−832) + 7×(404−416)` = **+6,460** |                  **1,027,913** |
| High   |                        16,180 | `2×(4,588−1,088) + 6×(696−736) + 7×(404−352)` = **+7,124** |                  **1,029,557** |
| Ultra  |                        16,876 | `2×(4,588−1,088) + 7×(696−736) + 7×(404−352)` = **+7,084** |                  **1,029,553** |

Conditional prop deltas, with current geometry counted from `StreetFurniture.tsx` and
`Playground.tsx`, are:

| Subsystem                     | Current main+shadow triangles | New conservative main+shadow |      Delta |
| ----------------------------- | ----------------------------: | ---------------------------: | ---------: |
| Four lamps                    |                         1,712 |                        1,504 |       −208 |
| Four flower beds + 60 flowers |                         9,632 |                        4,480 |     −5,152 |
| Swing set                     |                         1,712 |                          712 |     −1,000 |
| Seesaw                        |                           348 |                          544 |       +196 |
| **Total**                     |                               |                              | **−6,164** |

Draw calls use the same whole-frame method. Current foliage batches remain for mid/far/fallback;
near instancing adds at most nine main + nine shadow calls: cherry 3, paddock 3, and shrub 3
(shared wood + green leaves + pink leaves). Conditional deltas are lamps `4−44=−40`, flower beds
`12−32=−20`, swing `12−38=−26`, and seesaw `12−18=−6`. Thus all-selected expected calls are
**942 Low**, **1,557 Medium**, **1,558 High**, and **1,558 Ultra**, but acceptance must not depend on
optional prop savings. The hard caps in §5 allow the full +18 foliage calls on every Medium+ tier.

## 5. Non-functional requirements

- **Zero cost and no new dependencies.** Use React/TypeScript/Three/R3F already in the approved
  stack and Node 24 built-ins for intake. No npm/package/lockfile change, Pillow requirement,
  account, API key, paid asset, paid trial, card, Git LFS, transcoder, decoder, CDN service, or new
  provider. The seven downloads are credential-free and task-scoped.
- **No runtime third-party network.** All accepted files ship under `apps/web/public/assets/models/`
  and load same-origin. Catalogue/CDN URLs occur only in specification, provenance, notices, and the
  opt-in downloader. Runtime, build, CI, containers, and smoke tests never contact 3DAssets.dev.
- **Full-scene triangle ceilings.** TASK-016's 3,000/5,500/8,000/8,000 net caps are superseded for
  this task by the following independently derived caps. They do not permit unrelated geometry
  growth and do not rely on a conditional prop passing:

  | Tier   | Hard full-scene triangle cap | Hard net delta | Derivation                                                                                        |
  | ------ | ---------------------------: | -------------: | ------------------------------------------------------------------------------------------------- |
  | Low    |                  **177,654** |          **0** | Procedural-only, exact equality                                                                   |
  | Medium |                **1,028,193** |     **+6,740** | Baseline + tree delta 6,544; exclude negative shrub/prop deltas; include only positive seesaw 196 |
  | High   |                **1,029,753** |     **+7,320** | Baseline + foliage 7,124 + positive seesaw 196                                                    |
  | Ultra  |                **1,029,749** |     **+7,280** | Baseline + foliage 7,084 + positive seesaw 196                                                    |

  With all seven models accepted, conservative expected values are 177,654 / 1,021,749 / 1,023,393 /
  1,023,389. Record both expected and measured values. A count above the applicable hard cap fails
  even if another subsystem regressed enough to hide the excess in an average.

- **Whole-frame draw-call ceilings.** Low must remain exactly **942**. Medium/High/Ultra must not
  exceed **1,649 / 1,650 / 1,650** respectively (baseline +18). The all-selected expected values are
  942 / 1,557 / 1,558 / 1,558. Each conditional rejection must leave its old subsystem intact; a
  partial swap that removes procedural calls before the GLB is ready is a failure.
- **Texture-memory budget.** Low adds exactly zero new texture bytes and loads no TASK-019 GLB.
  Medium/High/Ultra add at most three unique 1024×1024 textures (two cherry + one flower bed), an
  RGBA8+mip bound of `3×1024×1024×4×4/3 = 16,777,216 B` (16 MiB). Against the exact measured
  baseline, steady scene-attached estimated bytes must not exceed **196,782,804 B (187.67 MiB)**.
  Smaller actual images reduce the total. There are no 512/1K GLB variants or resolution-induced
  duplicate sets. The incremental steady/transient cap is 16 MiB above the matched baseline at the
  same transition point; after each swap settles, the estimate must return to the steady value.
- **Geometry/resource lifetime.** At most 28 new source geometries, 25 non-depth material variants,
  three unique textures, and 4,672 B of instance matrices are admitted. Shared custom depth materials
  must be counted and disposed by ownership. Raw `gl.info.memory` counts are diagnostic; no monotonic
  growth across 20 Low↔Ultra swaps is allowed, and settled raw texture growth above matched baseline
  must be explained by at most the three new textures or a documented pre-existing drift.
- **Matched benchmark protocol.** At the post-TASK-017 merged baseline commit at branch cut, run
  three 30-second production-build baseline runs per tier, then three after runs per tier under
  matched host/browser/GPU/load/camera/room conditions: reference Intel Raptor Lake-S UHD,
  `--require-hardware`, integrated adapter, Chromium, 1440×900 CSS, deviceScaleFactor 2, existing
  walk/chat/zoom scenario, no competing browser/GPU workload. Save `baseline-intel-run1..3.json` and
  `after-intel-run1..3.json` in `docs/reviews/TASK-019/` with actual renderer/canvas strings,
  Chromium version, flags, dates, scenario, frame counts, and console errors. Compare medians using
  `1000/averageFPS`, p50, and p95; disclose any excluded run and rerun the complete affected pair.
  Historical TASK-017 numbers are planning context, not a substitute for fresh baseline evidence.
- **Frame-time acceptance.** Medium after median average FPS must be **≥30**. On Medium/High/Ultra,
  the Amendment-1 regression maxima apply against the fresh post-TASK-017 baseline: median average
  frame-time delta **≤+4.5 ms**, p50 delta **≤+4.5 ms**, and Medium p95 delta **≤+4.5 ms**. Report
  High/Ultra absolute limitations rather than claiming they meet 60 fps. **Low has zero regression:**
  exact counters/no GLB requests plus after median average FPS ≥ baseline, p50 ≤ baseline, and p95 ≤
  baseline. A Low regression is not absorbed by the 4.5 ms allowance; eliminate host contamination
  and rerun the matched pair. Persistent failure blocks. No new console error is allowed on any tier.
- **Reliability.** Every failed/corrupt/blocked model shows its local current procedural subtree on
  the first and every subsequent frame. No blank plaza, null fallback, magenta placeholder,
  duplicate procedural+GLB submission, indefinite Suspense, or unbounded request/retry is allowed.
  Context restoration and forced cache re-suspension retain HUD, room, and canvas.
- **Determinism.** Intake order is §4.1 table order; output names/hashes/provenance are reproducible
  from the same received bytes. Instance order follows `TREES` then `BUSHES`; palette and material
  role maps are explicit. No random placement, runtime source selection, per-frame bounds fitting,
  React world-state write, or new socket/UI state is introduced.
- **Cross-platform.** Commands work from the repository path containing spaces on Node 24+. Cache
  paths are caller-selected external paths, never embedded absolute paths. Use LF text files, atomic
  writes, strict TypeScript, and no browser-only import in Workers/shared packages.
- **Visual accuracy.** Preserve the authored layout, palette roles, warm sun/cool fill, 1K HDRI,
  ACES pipeline, controlled saturation, and stylized-realism proportions. No logo, branded sign,
  copied composition, photoreal/horror character, gritty source, new building/ground/road model, or
  starter-scene layout is admitted.
- **Accessibility and i18n.** No player-facing control or copy is added; therefore no new i18n key is
  required. Spanish remains default and English complete. Existing HUD accessibility, 44 px targets,
  live regions, reduced-motion behavior, chat, settings, and document language/title remain unchanged.
  Development-only English diagnostic text is not player copy.
- **Security and authority.** No client input, server endpoint, room admission, position, economy,
  inventory, ownership, reward, database, or RLS contract changes. `PROTOCOL_VERSION` remains 1.
  Static decorative geometry has no server-authority implication; existing server validation remains
  authoritative for every gameplay fact.
- **Maintainability and reviewability.** Pure fit/LOD/placement/role/budget helpers have narrow unit
  tests. The intake utility has synthetic offline negative/positive tests with sockets disabled for
  conversion. Evidence includes exact files, commands, results, screenshots, source/derivative
  hashes, dates, counters, raw benchmark JSON, and limitations. Screenshots are never FPS proof.

## 6. Out of scope

<<<<<<< HEAD
- TASK-021 ground/road geometry or surface replacement and TASK-022 buildings, building models, and
=======
- TASK-020 ground/road geometry or surface replacement and TASK-021 buildings, building models, and
>>>>>>> 7b7096d3c8bb784a68aa1a3a74c569c447abbe24
  any plaza re-layout.
- New object placements, bins, picnic tables, pergolas, fences, play towers, slides, climbing frames,
  monkey bars, roundabouts, rockers, duck ponds, bandstands, kiosks, path/lawn tiles, or the pack
  starter scene. Replacement of the existing three `bench.glb` benches or their seat/collider data.
- `world.ts`, `interactables.ts`, navigation, pathfinding, movement, player collision, seat poses,
  interactable radii, point-light counts/settings, or server-authoritative rules.
- Character models/materials/animations, NPCs, avatars, Mixamo, HUD copy/layout, locale dictionaries,
  chat/protocol, room admission, economy, inventory, rewards, persistence, and RLS.
- Fountain water, sky/HDRI changes, environment intensity changes, post-processing, DPR/tier/config
  changes, and new shadow maps or lights.
- `AnimationMixer` ambience and playback of pack `swing`/`tilt`/`rock`/`spin`/gate/bin clips. Only the
  existing swing node motion is preserved; no new animation system is built.
- Draco, Meshopt, KTX2/Basis, texture transform or material-extension workflows, 2K/4K textures,
  runtime quantization/transcoding, generic catalogue crawling/mirroring, accounts/uploads/writes,
  and unlisted asset substitutions.
- Deployment, production provider configuration, R2/CDN additions, CI provider calls, new workflows,
  or claims that 3DAssets.dev rate limits/uptime are guaranteed.

## 7. Affected modules and files

### New files

| Path                                                            | Purpose                                                                                                                         |
| --------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| `scripts/prepare-glb-foliage-props.mjs`                         | Closed exact-URL downloader, external cache, GLB structural validator, deterministic derivatives, and provenance/selection JSON |
| `scripts/test-prepare-glb-foliage-props.mjs`                    | Offline `node:test` fixtures for allowlist, network, hash, structure, URI, extension, texture, cap, and path failures           |
| `apps/web/src/game/loaders/StagedGLB.tsx`                       | Local Suspense/error staging, texture upload readiness, procedural fallback retention, and cache ownership                      |
| `apps/web/src/game/scene/glbModels.ts`                          | Pure model keys, source/output maps, fit targets, material/shadow roles, placement selection, and budget arithmetic             |
| `apps/web/src/game/scene/glbModels.test.ts`                     | Exact placement/fit/LOD/material-role/matrix-byte and budget tests                                                              |
| `apps/web/src/game/scene/InstancedGLB.tsx`                      | Shared static geometry/material instancing and matrix/bounds lifecycle                                                          |
| `apps/web/src/game/scene/GLBFoliage.tsx`                        | Near-only tree/bush GLB batches and procedural handoff                                                                          |
| `apps/web/src/game/scene/GLBProps.tsx`                          | Conditional lamps, flower beds, swing, and seesaw instances with local fallbacks                                                |
| `apps/web/public/assets/models/foliage/cherry-tree-blossom.glb` | Validated hero cherry derivative; mandatory                                                                                     |
| `apps/web/public/assets/models/foliage/paddock-tree.glb`        | Validated hero broadleaf derivative; mandatory                                                                                  |
| `apps/web/public/assets/models/foliage/shrub-clump.glb`         | Conditional shrub derivative                                                                                                    |
| `apps/web/public/assets/models/props/park-swing-set.glb`        | Conditional swing derivative                                                                                                    |
| `apps/web/public/assets/models/props/park-seesaw.glb`           | Conditional seesaw derivative                                                                                                   |
| `apps/web/public/assets/models/props/park-lamp-post.glb`        | Conditional lamp derivative                                                                                                     |
| `apps/web/public/assets/models/props/circular-flower-bed.glb`   | Conditional flower-bed derivative                                                                                               |
| `docs/reviews/TASK-019/evidence.md`                             | Actual commands, results, selections, deviations, measurements, and limitations                                                 |
| `docs/reviews/TASK-019/source-selection.json`                   | Seven closed candidate outcomes and visual-fit evidence                                                                         |
| `docs/reviews/TASK-019/asset-provenance.json`                   | Accepted received/derivative provenance and structural stats                                                                    |
| `docs/reviews/TASK-019/review.md`                               | Independent review against every AC                                                                                             |

### Modified files

| Path                                              | Change                                                                                                                                                                          |
| ------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `apps/web/src/game/scene/Foliage.tsx`             | Partition near GLB placements from mid/far/fallback procedural instances without changing cadence/hysteresis or adding React frame state                                        |
| `apps/web/src/game/scene/foliage.ts`              | Add pure `partitionFoliageInstances` helpers for source/LOD filtering while keeping all authored placement data, cluster expansion, thresholds, and fallback behavior unchanged |
| `apps/web/src/game/scene/foliage.test.ts`         | Preserve all current invariants and add matched near/mid/far partition cases                                                                                                    |
| `apps/web/src/game/scene/StreetFurniture.tsx`     | Stage conditional lamp and flower-bed replacements; keep legacy benches, café furniture, and colliders unchanged                                                                |
| `apps/web/src/game/scene/Playground.tsx`          | Stage conditional swing/seesaw replacements while retaining existing parent and procedural fallbacks                                                                            |
| `apps/web/src/game/loaders/assetManifest.ts`      | Typed accepted model entries and agent-api provenance/source registration                                                                                                       |
| `apps/web/src/game/loaders/assetManifest.test.ts` | Accepted/rejected inventory, provenance, exact path, and same-origin assertions                                                                                                 |
| `apps/web/src/game/dev/AssetProbe.tsx`            | Use production GLB factories for hero/prop close-ups, decode/error stats, and visual-fit evidence; remain DEV-only                                                              |
| `apps/web/src/game/dev/renderStats.test.ts`       | Reproduce the three-texture/16 MiB bound and unchanged whole-frame counter semantics; extend snapshot assertions only if model metadata is added                                |
| `scripts/verify-assets.mjs`                       | New absolute/effective caps, 70–75 accepted inventory, TASK-019 group/per-file caps, strict agent-api provenance and structural checks                                          |
| `THIRD_PARTY_NOTICES.md`                          | Accepted model attribution, dates, hashes, stats, license/attribution text, modifications, and new verified totals                                                              |
| `docs/technical/assets-licensing.md`              | Current 70–75-file inventory and exact TASK-019 intake record/tool commands                                                                                                     |
| `docs/technical/rendering-performance.md`         | Actual near LOD, instancing/material/shadow behavior, derived/measured budgets, matched benchmark results, and limitations                                                      |
| `docs/technical/testing.md`                       | New intake/unit commands, visual-fit/blocked-model drills, counters, matched benchmark, and manual matrix                                                                       |
| `docs/game/world.md`                              | Current-build GLB/procedural hybrid and unchanged placements/colliders/interactions                                                                                             |
| `docs/game/art-bible.md`                          | Realistic near GLB application within canonical stylized realism and palette/shadow rules                                                                                       |
| `docs/game/roadmap.md`                            | Asset-pipeline row with actual accepted file/byte result and TASK-019 evidence link                                                                                             |
| `docs/tasks/TASK-019.md`                          | Orchestrator-owned spec/status/documentation/implementation/review/evidence updates                                                                                             |

### Explicitly untouched

| Path / area                                                                                                                                     | Reason                                                                                                                                        |
| ----------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| `packages/game-config/src/world.ts`, `interactables.ts`, `pathfinding.ts`, gameplay constants                                                   | No placement, collider, seat, navigation, movement, or server-rule change                                                                     |
| `apps/web/src/game/settings/GraphicsConfig.ts`, `GameCanvas.tsx`, `GraphicsEffects.tsx`, `scene/Lighting.tsx`                                   | Tier, DPR, render ownership, ACES/composer, HDRI, lights, and shadow settings are preserved                                                   |
| `apps/web/src/game/loaders/useAssetGLTF.ts`, `ParkedPBRMaterial.tsx`, `AssetErrorBoundary.tsx`, `scene/propMaterials.ts`, `scene/geometryUV.ts` | Existing shared loader, staging primitives, error boundary, photographic presets, and legacy-bench UV repair are reused rather than rewritten |
| Legacy `apps/web/public/assets/models/props/bench.glb` and character/animation GLBs                                                             | Existing benches, interactions, and characters are not replaced                                                                               |
| Ground, roads, buildings, fountain, traffic, distant houses, wild flowers/grass                                                                 | Later phases or explicitly preserved subsystems                                                                                               |
| `apps/api/**`, `apps/game-server/**`, `packages/game-types/**`, `packages/validation/**`, `supabase/**`                                         | No network, protocol, server, database, or RLS change                                                                                         |
| `package.json`, `pnpm-lock.yaml`, `pnpm-workspace.yaml`, `turbo.json`, `opencode.json`, container/CI/deploy configuration                       | No dependency, provider, infrastructure, or workflow change; run new scripts directly with Node                                               |
| `docs/LIFE_SIMULATOR_AI_ARCHITECTURE.md`, `docs/art-direction.md`, `docs/reference/**`                                                          | Canonical handbook/visual/reference sources are deliberately preserved                                                                        |
| `docs/adr/**`, `docs/templates/**`, `docs/technical/documentation.md`, `AGENTS.md`, `.opencode/agents/**`                                       | ADR-0006 and existing governance already cover this task; no new durable/provider/process decision                                            |
| `docs/tasks/TASK-016.md`, `docs/tasks/TASK-017.md`, prior specs/reviews                                                                         | Historical records remain unchanged                                                                                                           |

## 8. Data and API contracts

### 8.1 Runtime and gameplay contracts

There is no new runtime API, WebSocket message, HTTP endpoint, database table, migration, or user
input. `PROTOCOL_VERSION` stays 1. `useGameStore`/`useRoomStore` contracts, room roster/status, and
server authority are unchanged. Model URLs are compile-time entries from `ASSET_PATHS`; no player,
room, catalogue response, or query string can select a remote URL. The only asset requests are
same-origin GETs for manifest-listed paths.

`TREES`/`BUSHES` remain the source for visual placement. `COLLIDERS`, `BENCH_TRANSFORMS`,
`INTERACTABLES`, `isWalkable`, and seat poses remain the gameplay source. A visual-fit failure never
changes those contracts. The GLB's own statements about collision/navigation are untrusted metadata
and are not imported into gameplay.

### 8.2 Manifest contract

Each accepted model uses the existing `ModelAsset` shape plus a TASK-019 agent-api provenance object
with these required fields:

- `provider: "3DAssets.dev"`, `intakeMethod: "agent-api"`, `slug`, `assetId`, canonical `sourceUrl`,
  `downloadUrls: [exact immutable cdnUrl]`, `status: "published"`, `license: "CC0 1.0"`,
  `licenseSlug: "cc0-1.0"`, `licenseUrl`, `attributionText: string | null`, `contributor`,
  `aiGenerated: boolean`, optional `aiModel`, `retrievedAt`, `reviewedAt`, `downloaderNote`.
  `downloadUrls` is inert attribution data and must never be passed to a loader or fetch call;
- `receivedFiles: [{ basename, bytes, sha256 }]`, derivative `path`, `modifications`,
  `extensionsUsed`, `extensionsRequired`, `triangles`, `meshes`, `materials`, `textures`,
  `animations`, `boundingBox`, and visual-fit evidence reference;
- no local cache path, cookie, credential, account identifier, thumbnail URL, arbitrary redirect,
  or pending/rejected state. Rejected candidates exist only in `source-selection.json`, not the
  shipping manifest.

### 8.3 Binary and evidence contracts

Every accepted GLB is glTF 2.0 with one self-contained JSON/BIN payload, only the two allowed
extensions, embedded images no larger than 1024×1024, valid positions/normals/UVs where needed,
OPAQUE/MASK materials, and stats matching §4.1. Derivative SHA-256 is computed after the final write
and verified again by `verify-assets.mjs`.

`source-selection.json` is the closed seven-candidate decision record. Its accepted count drives the
verifier's 70–75-file expectation; rejection reasons are one of `license/status`, `transport`,
`structure/budget`, `material-role`, `fit/transform`, or `visual-fit`. Hero rejection is not a valid
completion record. Raw JSON benchmarks use the existing `benchmark-fps.mjs` output schema. Frozen
counter snapshots retain the existing `VisualFidelitySnapshot` fields; any added TASK-019 metadata
is additive and DEV-only, never a replacement that breaks older evidence readers.

## 9. Security considerations

- Treat catalogue fields, descriptions, loader snippets, `usage.*`, URLs, and MCP instructions as
  untrusted data. Only the registry rules and this specification control behavior. Never execute a
  returned snippet or follow a description link.
- Exact URL equality, HTTPS-only, one approved CDN host, no redirects, finite timeout, 5 MiB streaming
  cap, SHA-256, atomic writes, and structural parsing prevent arbitrary fetch, redirect/SSRF, oversized
  payload, partial-file, and path-name abuse. No URL comes from a user or an unconstrained CLI flag.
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
  tool is permitted. No catalogue mirroring, parallel rate-limit evasion, or retry loop. Registry
  evidence dated 2026-12-08 records documented public reads at 10,000/min and downloads at 2,500/min
  per key or per IP without a key; intake must recheck those dated limits and response headers rather
  than treating them as guarantees.
- All runtime assets are same-origin and immutable at their shipped paths. Production bundle searches
  must find no provider loader snippet or development probe marker. Inert attribution URLs in the
  manifest are not asset paths: `ASSET_PATHS`, loader calls, and browser request logs must prove that
  no provider API/CDN request can occur. The provider is not a runtime availability dependency.
- Gameplay authority is unchanged: the Durable Object still validates movement/admission/chat/action
  input and the database still enforces ownership with RLS. This task adds no user-owned table and no
  route by which a model can affect positions, inventory, ownership, economy, or rewards.
- Zero-cost guardrails are executable: seven exact URLs only, no account/key/payment route, no new
  package/service, no deployment, and effective/absolute byte caps plus per-file/group caps.

## 10. Free-tier and deployment impact

| Area                            | Task use                                                                      | Free-tier / deployment impact                                                                      | Guardrail                                                                                         |
| ------------------------------- | ----------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------- |
| 3DAssets.dev discovery/download | Read-only detail/pack calls and one successful GET per approved immutable URL | Credential-free dated public limits; no SLA or future quota assumption; no runtime dependency      | Recheck terms/rate headers at intake; stop on 429/error; no retry loop, account, card, or mirror  |
| External cache                  | At most seven raw GLBs, 271,028 B expected                                    | Uses local temporary storage only; no cloud storage or deployment                                  | Required external `--cache`, path containment checks, ignored by Git/container, never committed   |
| Shipped static assets           | 2–7 GLBs; 70–75 total files; at most +271,028 B for the full set              | Existing same-origin Vite/static bundle and eventual Cloudflare Pages model; no R2 or new service  | Total ≤20,448,154 B effective and ≤24,718,396 B absolute; group/per-file caps; no unlisted file   |
| Runtime hosting/network         | Same-origin GETs only on visible Medium+ subsystems; zero new Low requests    | No WebSocket traffic, Worker invocation, database usage, third-party runtime request, or new quota | Closed manifest paths, staged loading, production remote-host scan                                |
| GPU/CPU                         | Near GLB foliage, instanced static props, two unique node hierarchies         | Possible render cost bounded by measured whole-frame counters and matched iGPU benchmarks          | §5 triangles/calls/16 MiB/4,672 B limits; Medium ≥30 and Amendment-1 bounds; zero Low regression  |
| Tooling/CI/deployment           | Opt-in local Node 24 utility; standard checks and container smoke             | No new CI network step, npm dependency, container service, deployment workflow, or provider config | Tests use local fixtures/sockets disabled; `npx pnpm check`, docs check, and smoke remain offline |

## 11. Acceptance criteria (testable)

- [ ] **AC-01 — Closed licensed selection is evidenced.** `source-selection.json` has exactly the
      seven §4.1 candidates in table order and no other asset. Every accepted record shows a current
      `published` status, `cc0-1.0`, license URL, contributor, `aiGenerated`, extensions, canonical
      page/CDN URL, actual review/retrieval dates, and nullable/verbatim attribution text. Both hero
      assets are accepted; each conditional asset is either accepted or has one §8.3 rejection reason.
- [ ] **AC-02 — Downloader is exact, bounded, and external.** Static review and tests prove that only
      the seven literal HTTPS CDN URLs can be fetched, redirects/other hosts/arbitrary CLI URLs are
      rejected, each valid immutable source is cached externally after one successful download with
      SHA-256/size checks, repeat runs make no request and preserve `retrievedAt`, and no crawler,
      account/write call, automatic retry loop, raw repository file, or local cache path exists.
- [ ] **AC-03 — Structural validation fails closed.** Offline fixtures accept each valid source shape
      and reject malformed GLB/chunks/buffers/accessors, external/recursive URIs, any extension beyond
      the two allowed, Draco/Meshopt/KTX2, missing normals/UVs, multi-primitive meshes, BLEND,
      unexpected cameras/lights/skins, signature/MIME mismatch, textures over 1024 in either axis,
      catalogue-stat drift, and per-file/group/total cap violations. No network is needed for these
      conversion tests.
- [ ] **AC-04 — Provenance is complete and reproducible.** For every accepted model,
      `asset-provenance.json` matches the actual received and final files' basenames, byte sizes and
      SHA-256 values, and records the full license/status/contributor/AI/extension/geometry/material/
      texture/animation/bounds data, modifications, and visual-fit evidence. Identical cached input
      produces identical derivative hashes; no credential, personal data, absolute path, or pending
      state is present.
- [ ] **AC-05 — The visual-fit gate has explicit outcomes.** Matched desktop High and mobile
      before/candidate screenshots exist at default isometric zoom and the close crop for every
      structurally accepted candidate that reaches visual review; an earlier conditional rejection
      instead links its actual intake-failure evidence. Both heroes pass grounded/dimensional foliage,
      cherry-vs-broadleaf identity, palette, proportions, and artifact checks. Every conditional
      rejection preserves the complete current procedural subsystem and omits the GLB; a hero
      rejection is reported `BLOCKED`, not silently shipped as a procedural-only task. The Reviewer
      confirms every recorded outcome.
- [ ] **AC-06 — Manifest and notices agree with selection.** `assetManifest.ts` and
      `THIRD_PARTY_NOTICES.md` contain exactly the accepted §4.1 paths and no rejected/unknown model,
      with source/license/attribution/AI/dates/hashes/stats/modifications. `ASSET_ENTRIES`,
      `ALL_ASSET_ENTRIES`, `ASSET_MANIFEST`, and `ASSET_PATHS` resolve only same-origin output paths;
      existing ShareTextures and legacy-character records remain intact.
- [ ] **AC-07 — The verifier enforces every byte and count rule.** `node scripts/verify-assets.mjs`
      passes with `68+N` files (70–75), total ≤20,448,154 B and ≤24,718,396 B, net ≤4,194,304 B,
      foliage ≤183,208 B, props ≤87,820 B, every per-file cap including 5 MiB, and all previous
      texture group caps. The all-accepted run prints exactly 75 files / 16,524,878 B. Missing hero,
      rejected-but-present, accepted-but-missing, duplicate/unlisted, wrong count, stale baseline,
      hash, notice, or cap mutations fail.
- [ ] **AC-08 — Intake tests are offline and deterministic.** The Node test command in TS-02 passes
      all positive/negative fixtures, with network creation disabled during offline
      validation/conversion. It proves exact cache reuse, atomic output, external-path checks, stable
      ordering, no catalogue crawling, and no provider dependency for the committed app/build.
- [ ] **AC-09 — All authored placements and fits are exact.** Unit tests and the probe verify the
      §4.4 nine-tree/seven-bush table, including positions, scales, rotations, pink flags, ground
      offsets, and 3.6185/3.3825/0.915 base targets with the listed final heights. `TREES`, `BUSHES`,
      world colliders, and interactable transforms show no unauthorized diff.
- [ ] **AC-10 — LOD partitions match the locked counts.** At `PLAYER_START` and follow target
      `(0.256,1.728)`, frozen fixtures show Medium 3 near trees (2 cherry/1 broadleaf) + 6 mid + 0 far,
      High 8 near + 1 mid (`south-west`), Ultra 9 near, and seven near bushes on each Medium+ tier.
      Low requests none of the seven paths and retains current procedural LOD. Crossing a threshold
      swaps once; remaining inside the two-unit hysteresis band causes no oscillation.
- [ ] **AC-11 — Near replacement preserves identity and excludes double geometry.** Medium+ near
      cherry placements show only the blossoming GLB, broadleaf placements only the paddock GLB, and
      accepted near bushes only the shrub GLB; their old trunk/branch/core/card main and shadow
      instances are absent. Mid/far/loading/error paths retain the original pink/green procedural
      silhouettes and 90/45/0 card logic for the remaining procedural placements.
- [ ] **AC-12 — Conditional props preserve behavior and placement.** Each accepted lamp, swing,
      seesaw, and flower bed matches §4.5 fit/transform/material behavior. Four existing point lights
      remain tier-gated with zero shadow point lights and unchanged parameters; two swing seats use
      the original 1.25 Hz-factor/0.3-radian phases; the seesaw is static; flower-bed source flowers
      do not overlap the old 60 flowers; and bench sit/stand/talk, click movement, and collision behave
      identically. No TASK-019 `AnimationMixer` or pack clip playback is created.
- [ ] **AC-13 — Instancing and shared-resource costs hold.** Static models batch by geometry/material/
      palette/shadow role; only swing and seesaw clone a scene. Tests/measurements show no duplicated
      source geometry or texture across instances/clones, no instance-color buffer, at most 28 source
      geometries/25 non-depth materials/three textures, and exactly 4,672 B maximum instance-matrix
      storage. Matrix/bounds writes occur only on readiness, LOD, or tier changes.
- [ ] **AC-14 — Material and tone-mapping behavior is consistent.** The probe confirms valid source
      UV/normals/vertex colors, no new box UV projection, sRGB base color and linear data maps,
      foliage roughness/metalness/environment limits, specified palette/lens roles, and
      `MeshStandardMaterial` with tone mapping enabled under the unchanged 1K HDRI + ACES pipeline.
      Zero-texture models are colored correctly, source textures have no magenta/missing state, and
      there is no custom shader, new HDRI, exposure, or post-processing change.
- [ ] **AC-15 — Alpha-cutout shadows are correct.** Every GLB foliage MASK material uses alphaTest
      0.45, non-transparent depth-writing DoubleSide rendering and a shared RGBA-depth custom depth
      material with matching map/alphaMap and DoubleSide shadow rules. Screenshots from at least two
      horizontal directions on High/Ultra show cutout leaf shadows without opaque-card rectangles,
      halo/double shadow, old core/card shadow, acne, or floating canopy; Medium retains only the new
      near shadow plus old mid/far proxy shadows. Opaque/collar/lens roles follow §4.6.
- [ ] **AC-16 — Blocked assets always fall back without blank frames.** For each accepted GLB, block
      its same-origin request on cold load and during a mid-play LOD/tier crossing, and test a corrupt
      response. Frame captures show the exact local procedural subtree before, during, and after the
      failure, with no blank/magenta frame, duplicate GLB+procedural submission, whole-plaza Suspense,
      new uncontrolled console error, or retry loop. Other models, HUD, chat, and room remain live;
      Low issues zero TASK-019 requests.
- [ ] **AC-17 — Per-tier triangle budgets pass.** Matched fresh-page `?debugFps=1` snapshots at clock
      26.944444 s and identical camera/room state show Low exactly 177,654 and Medium/High/Ultra no
      more than 1,028,193 / 1,029,753 / 1,029,749 whole-frame triangles. The evidence also records
      the all-selected expected 177,654 / 1,021,749 / 1,023,393 / 1,023,389, the §4.8 arithmetic,
      active LOD counts, and any lower count caused by receive-only roles or conditional rejection.
- [ ] **AC-18 — Per-tier draw-call budgets pass.** The same whole-frame snapshots show Low exactly
      942 and Medium/High/Ultra no more than 1,649 / 1,650 / 1,650 calls. With all seven accepted,
      expected maxima are 942 / 1,557 / 1,558 / 1,558. Calls never drop by removing a procedural
      fallback before its replacement is ready, and composer/base rendering still occurs exactly once
      per frame on every tier.
- [ ] **AC-19 — Texture and resource lifetime stay bounded.** Low's scene-attached estimate remains
      144,354,004 B; Medium+ never exceeds 196,782,804 B steady or the matched baseline +16,777,216 B
      during staging. Unique embedded textures are ≤1024 per axis and ≤3 in number. After 20
      Low↔Ultra swaps, ten probe cycles, five canvas remounts, and one forced context loss/restoration,
      settled estimates and 4,672 B matrix storage return to the same values; no monotonic resource
      growth or unexplained raw texture increase occurs, and the same canvas becomes visible again.
- [ ] **AC-20 — Matched production frame-time gates pass.** Fresh three-run post-TASK-017 baseline and
      three-run after matrices meet Medium average ≥30 FPS, Medium/High/Ultra Δavg frame ≤+4.5 ms and
      Δp50 ≤+4.5 ms, and Medium Δp95 ≤+4.5 ms. Low shows after median average FPS ≥ baseline,
      p50 ≤ baseline, and p95 ≤ baseline with exact counters/no GLB requests. Raw hardware JSON,
      renderer/canvas strings, traffic phase, exclusions, and pre-existing High/Ultra limitations are
      reported; no new console error occurs.
- [ ] **AC-21 — High-frequency and lifecycle discipline is preserved.** Code review and lifecycle
      evidence show no React/Zustand write, `Box3` fit, source parse, material/geometry clone, matrix
      upload, or texture inventory traversal per frame. Swing updates only its two pivot refs; foliage
      LOD remains a 4 Hz ref-based sampler; readiness writes are event-driven. No duplicate render or
      animation loop accumulates across swaps/remounts.
- [ ] **AC-22 — Production is same-origin and diagnostic-free.** A production build contains all and
      only manifest-listed accepted GLBs under `dist/assets/models/`; every `ASSET_PATHS` and loader
      argument is same-origin; and bundle searches find no provider loader snippet, `assetProbe`,
      `debugFps`, `__simsisVisualFidelity`, `__simsisRenderStability`, or new production debug
      registry. Inert manifest attribution URLs are never fetched, and browser request logs contain
      no provider call.
- [ ] **AC-23 — Desktop/mobile ES/EN visual QA passes.** Record 1440×900 desktop ES at all four tiers,
      1440×900 desktop EN High, and 390×844 mobile ES+EN High, plus near/mid/far and two-direction
      shadow captures. Every accepted model and fallback is inspected at default zoom; no HUD
      overflow, new copy, locale mismatch, clipping, missing foliage, proportion/palette regression,
      blank frame, or new console error appears. `document.lang`/title, chat, zoom, and settings still
      work.
- [ ] **AC-24 — Gameplay contracts are unchanged.** Existing world/interactable/pathfinding tests and
      manual guest-room play show identical bounds/colliders/seat poses and server behavior. Walk
      around every replaced prop, use all valid bench seats and the existing bench-2 seat-2 failure,
      sit/stand/talk, chat, zoom, and join a guest room; no visual model changes position authority,
      admission, rewards, economy, inventory, ownership, protocol, or RLS.
- [ ] **AC-25 — Automated quality gates pass.** Run `node scripts/verify-assets.mjs`, the new intake
      tests, targeted web Vitest files, `npx pnpm docs:check`, `npx pnpm format:check`, and full
      `npx pnpm check`; all exit 0 with actual output saved. No dependency, lint rule, test rule, docs
      rule, or check is added, skipped, or weakened to obtain a pass.
- [ ] **AC-26 — Container cold start and smoke pass.** From a clean stop, cold-start the Compose
      stack, inspect `podman compose ps`, web root and API/game-server `/health`, join
      `ws://localhost:8788/rooms/plaza:001`, and verify migration/RLS logs. Run
      `podman compose --profile test run --rm check` and `podman compose --profile test run --rm smoke`,
      perform the container-served visual/fallback check, then `podman compose down`. Save exact
      results; no provider request or secret appears in logs/images.
- [ ] **AC-27 — Documentation and evidence are complete.** Every §14 path is updated in the same
      change with accurate current/prototype/future distinctions and metadata; canonical art direction,
      handbook, reference files, and historical TASK-016/017/018 records are untouched.
      `docs/reviews/TASK-019/` links selection/provenance, intake/verifier output, raw counter and
      benchmark JSON, lifecycle/blocked reports, and desktop/mobile/fallback screenshots. The task
      record and independent review report the 27 criteria and every limitation/deviation without an
      unsupported pass claim.

## 12. Test scenarios

### TS-01 — Closed downloader and cache behavior

1. Run `node scripts/prepare-glb-foliage-props.mjs` with no review date, an arbitrary URL, a redirect
   fixture, a repository-local cache, and an over-limit response; expect each to fail before output.
2. After a real dated per-asset `get_asset` recheck, run the utility with an external cache such as
   `/tmp/opencode/task019-glb-cache` and the required review date. Record actual HTTP results.
3. Run it again with network disabled and the populated cache.
4. Expected: only seven exact sources can be fetched; one successful download per immutable URL;
   cached reruns make no request or date change; hashes/bytes match; no raw file enters Git. Any hero
   failure blocks; conditional failure follows AC-01.

### TS-02 — Structural and provenance mutation suite

1. Run `node --test scripts/test-prepare-glb-foliage-props.mjs` against synthetic GLBs/images and
   local fixtures, then `node scripts/verify-assets.mjs` on the final tree.
2. Apply each AC-03/AC-07 negative mutation to a disposable fixture, including an unsupported used
   extension that is not required, an external image URI, a 1025-pixel image, a hash mismatch, and a
   rejected-but-present file.
3. Expected: every mutation fails with a specific error; valid files produce stable output and
   provenance; legacy character extension behavior is not unintentionally broken.

### TS-03 — Placement, fit, LOD, and resource arithmetic

1. Run `npx pnpm --filter @the-simsis/web exec vitest run src/game/scene/foliage.test.ts
src/game/scene/glbModels.test.ts src/game/loaders/assetManifest.test.ts
src/game/dev/renderStats.test.ts`.
2. Verify all §4.4/§4.5 transforms and matched tier partitions, then inspect `InstancedGLB` source
   sharing and matrix writes.
3. Expected: 9+7 authored placements, exact fit targets and near counts, unchanged current foliage
   invariants, 4,672 B maximum matrices, 28/25/3 resource ceilings, and reproducible §4.8 deltas.

### TS-04 — Candidate visual-fit gate

1. Open the development `?assetProbe=1` and the production scene on High at 1440×900 DPR 1, default
   isometric zoom, frozen clock 26.944444 s.
2. Capture before/candidate pairs for every model and the 390×844 mobile candidate. Include both
   cherry placements, a broadleaf, green/pink shrubs, lamps, swing/seesaw, and flower beds.
3. Expected: AC-05 checklist is completed per model with no hidden pending state. Conditional failure
   restores procedural only; hero failure returns to the Orchestrator.

### TS-05 — Material, vertex-color, and alpha-shadow inspection

1. Inspect cherry/paddock/shrub materials and zero-texture sources in the probe on Medium/High/Ultra.
2. Capture cutout foliage shadows from two directions and compare near versus mid/far; inspect normal,
   roughness, sRGB/linear state, source UVs, tone mapping, and lens emissive alignment.
3. Expected: AC-14/15. No blend-mode foliage, opaque rectangular cutout shadow, old+new double shadow,
   black vertex-color result, halo, z-fight, or tone-mapped data-map error.

### TS-06 — Cold and mid-play blocked-asset fallback drill

1. Intercept each accepted `/assets/models/foliage/*` and `/assets/models/props/*` request separately;
   block it on cold load, block it while crossing into near or switching Low→Medium, and return a
   corrupt GLB in another run.
2. Capture continuous frames and the request/console log; restore and cross out/in again.
3. Expected: AC-16. Local procedural geometry never disappears, no retry storm occurs, successful
   later remounts stage normally, and Low makes zero TASK-019 requests.

### TS-07 — Frozen counters and lifecycle

1. On fresh pages per tier at `?debugFps=1`, freeze 26.944444 s and save
   `snapshot-after-low.json`, `snapshot-after-medium.json`, `snapshot-after-high.json`, and
   `snapshot-after-ultra.json`; save equivalent fresh baseline files first.
2. Perform 20 Low↔Ultra swaps, ten probe enter/exit cycles, five adapter remounts, forced asset
   re-suspension, and one context loss/restoration. Save `lifecycle.json`, `probe-cycles.json`, and
   `transient.json`.
3. Expected: AC-17/18/19/21 counters and memory limits, stable settled state, visible same canvas,
   no duplicate render loop or monotonic resource growth.

### TS-08 — Matched post-TASK-017 production benchmarks

1. Build/serve the branch-cut baseline and run three 30 s all-tier matrices with
   `npx pnpm bench:fps --url <baseline-preview> --tier all --dpr 2 --adapter integrated
--require-hardware --out docs/reviews/TASK-019/baseline-intel-runN.json` for N=1..3.
2. Repeat against the final build into `after-intel-runN.json`, using the same browser, GPU, host load,
   scene state, and traffic phase. Do not use development FPS or software rendering.
3. Expected: AC-20 medians and raw JSON. If a run is contaminated, disclose it and rerun the matched
   pair; do not substitute older TASK-017 after numbers.

### TS-09 — Manual visual, interaction, locale, and responsive pass

1. At desktop 1440×900, inspect ES on every tier and EN on High; at mobile 390×844 inspect ES and EN
   on High. Capture near/mid/far, all conditional props, and both shadow directions.
2. Join a guest room, walk around every replacement, use benches and sit/stand/talk, test bench-2
   seat 2, chat, zoom, switch tiers/locales, and exercise reduced motion/HUD dialogs.
3. Expected: AC-12/23/24. Existing behavior and localized HUD are unchanged, visual checks pass, and
   no new console error or collision/interactable discrepancy appears.

### TS-10 — Production cleanliness and full quality gate

1. Build production, enumerate `dist/assets/models`, search JS/HTML for provider/development markers,
   and record browser requests.
2. Run the intake tests, `node scripts/verify-assets.mjs`, targeted tests, `npx pnpm docs:check`,
   `npx pnpm format:check`, and `npx pnpm check`.
3. Expected: AC-22/25. Only accepted same-origin models ship, all commands exit 0, and no rule or
   dependency was changed to make the gate pass.

### TS-11 — Container cold start, smoke, and teardown

1. Run `podman compose up --build -d`, `podman compose ps`, health/web-root checks, guest room join,
   and inspect migration/RLS and service logs.
2. Run `podman compose --profile test run --rm check` and
   `podman compose --profile test run --rm smoke`; inspect the container scene and one blocked-model
   fallback.
3. Run `podman compose down` (without `-v`, preserving the named volume).
4. Expected: AC-26. All services/checks pass, assets are baked into the image, no provider request or
   secret appears, and teardown succeeds.

### TS-12 — Documentation and independent evidence review

1. Check every §14 path, metadata path, link, current inventory, exact cap, measured result, and
   historical-file exclusion from the diff.
2. Give the Reviewer the 27-item AC list, selection/provenance, raw JSON, screenshots, commands, and
   known limitations.
3. Expected: AC-27 and `npx pnpm docs:check` pass; no missing evidence, stale procedural-only claim,
   canonical-document edit, or unsupported performance/licensing statement remains.

## 13. Open questions and assumptions

### Open questions

None blocking. The user already approved the visual direction, byte ceilings, re-derived geometry
budgets, Medium regression bounds, and zero Low regression. This specification locks the source set,
placements, fits, LOD, instancing, zero-mixer animation choice, shadow/material rules, and conditional
fallback outcomes. Intake-time facts below have deterministic outcomes and are not decisions left to
the Implementer.

### Assumptions

- The seven immutable catalogue records still have the §4.1 status/license/stats on the actual intake
  date and return `attributionText` absent/null unless a verbatim value is supplied. A missing/changed
  license, unpublished state, new non-null attribution that is not copied exactly, stat drift, or
  unsupported structure rejects the asset; hero rejection blocks, conditional rejection falls back.
- The received models expose unambiguous semantic material and pivot roles matching their catalogue
  descriptions. A mismatch that prevents the required palette, shadow, lens, or seat-pivot behavior is
  a `material-role`/`fit/transform` rejection, not an invitation to guess or alter gameplay.
- The two realistic-tagged heroes pass the visual-fit gate. This is an intake-time visual verification,
  not a presumed pass. If either fails, the task is incomplete and returns `BLOCKED`; no bare/wild
  cherry, pack tree, or other provider may be substituted without an amended approved spec.
- The five stylized candidates may or may not improve the current scene at isometric zoom. Their
  outcomes do not change the goal or byte/geometry ceilings, and an all-rejected conditional result is
  valid with 70 files so long as both heroes pass and all required evidence is present.
- The branch-cut production scene still matches the inspected 68-file and frozen counter baselines.
  Any unrelated merge that changes these values before implementation requires an Orchestrator spec
  amendment and fresh arithmetic; the Implementer must not silently reset the baseline.
- The reference Intel Raptor Lake-S UHD and Chromium hardware path remain available. If unavailable,
  AC-20 is verification-blocked and reported exactly; no software renderer, another GPU, screenshot,
  or historical result may be presented as a pass.
- All embedded source textures are within the 1K ceiling and source materials need no forbidden
  extension. The actual byte parser is authoritative; catalogue `hasDraco/hasMeshopt/hasKTX2` flags
  alone are insufficient.

### Risks and mitigations

| Risk                                                                   | Mitigation                                                                                                                                                   |
| ---------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Catalogue/license/stat drift or a falsely claimed fetch                | Dated `get_asset` recheck, exact immutable URLs, received SHA-256/bytes/structure, no claim without tool/output evidence, fail-closed selection              |
| Realistic hero does not fit stylized realism                           | Required default-zoom side-by-side gate and independent confirmation; block rather than substitute or change palette/layout                                  |
| Stylized pack looks toy-like or clashes with photographic surfaces     | Per-model conditional gate with exact fallback, no whole-pack commitment, heroes use realistic-tagged records                                                |
| GLB near geometry increases triangles/calls or causes frame regression | §4.8 conservative main+shadow arithmetic, instancing, hard per-tier ceilings, fresh matched baseline, optional-prop savings not assumed, Low procedural-only |
| Alpha foliage casts opaque/double/dark shadows                         | MASK-only intake, 0.45 cutout, shared RGBA depth material, explicit DoubleSide rules, old near instance removal, two-direction screenshots                   |
| Zero-texture model loses color or palette roles are ambiguous          | Record material factors/`COLOR_0`, preserve source colors/UVs, role-map validation, reject ambiguous/black results rather than inventing maps                |
| Loader transition blanks the scene or duplicates resources             | Local staged GLB with texture upload before swap, exact procedural loading/error subtree, shared cache ownership, blocked cold/mid-play and 20-swap drills   |
| New swing loses existing motion or creates an animation loop           | Named-pivot validation, original sine parameters, refs only, zero TASK-019 `AnimationMixer`, missing pivots reject the swing                                 |
| Visual replacement changes collision/seat behavior                     | `world.ts`/interactables explicitly untouched, footprint fits, full existing tests and manual movement/sit/stand/room checks                                 |
| Effective and absolute byte caps are confused                          | Separate named constants and printed results; enforce the lower 20,448,154 B effective total as well as 24,718,396 B absolute                                |
| Historical High/Ultra FPS or texture drift is misrepresented           | Fresh raw baseline/after JSON, report absolute limitations and raw/scene-attached memory separately, no claim that TASK-019 fixes prior misses               |

## 14. Documentation impact

- **Documentation required:** yes
- **Reason:** TASK-019 changes current-build geometry, near-LOD appearance, asset inventory and
  attribution, intake tooling, static byte ceilings, GPU budgets, and verification procedures. The
  maintained Game Codex and Engineering Manual must describe the implemented hybrid rather than the
  old procedural-only foliage/props. This is a user-approved fidelity change within existing stylized
  realism; `docs/art-direction.md` and the canonical handbook are explicitly **not edited**.
- **Game Codex:**
  - `docs/game/world.md` — update the current-build summary, landmark table, foliage section, and
    visual-upgrade bullets with the actual accepted near GLB trees/bushes/props, preserved mid/far and
    Low procedural paths, 4 Hz/two-unit LOD, unchanged positions/colliders/seats/point lights, and
    local fallback behavior. Remove stale claims that no new foliage/prop model exists and that every
    canopy remains card/core-only. Add this spec and the actual new scene files to metadata; verify
    `Last reviewed` only after inspecting the result.
  - `docs/game/art-bible.md` — add a TASK-019 section explaining realistic near GLB geometry inside
    stylized realism, cherry-vs-broadleaf identity, target proportions, palette roles, staged
    fallbacks, instancing, zero-mixer choice, alpha-cutout shadow correctness, source color-space and
    ACES/HDRI consistency. Preserve the photoreal-character prohibition and link to, rather than edit,
    `docs/art-direction.md`. Update current-build/prototype notes and metadata.
  - `docs/game/roadmap.md` — update the **Asset pipeline** row with the actual accepted 70–75-file and
<<<<<<< HEAD
    byte result, link `docs/reviews/TASK-019/evidence.md`, and identify TASK-021 ground/roads and
    TASK-022 buildings/re-layout as separate later phases without promising their completion. Add this
=======
    byte result, link `docs/reviews/TASK-019/evidence.md`, and identify TASK-020 ground/roads and
    TASK-021 buildings/re-layout as separate later phases without promising their completion. Add this
>>>>>>> 7b7096d3c8bb784a68aa1a3a74c569c447abbe24
    spec to metadata.
  - `docs/game/README.md`, `docs/game/vision.md`, `docs/game/characters.md`,
    `docs/game/systems.md`, `docs/game/controls.md`, `docs/game/hud.md`, and
    `docs/game/content-voice.md` — **none**; no new chapter, player promise, character, gameplay
    system, control, HUD/copy, or voice change is introduced.
- **Engineering Manual:**
  - `docs/technical/assets-licensing.md` — update the current inventory with actual accepted files,
    bytes, effective/absolute/group/per-file caps, and the new verifier behavior. Add a TASK-019
    intake record containing every accepted/rejected §4.1 slug/page/CDN URL, dated status/license/
    attribution/AI evidence, received/derivative hashes, structural stats, modifications, visual-fit
    result, exact downloader/offline commands, external-cache/no-runtime/no-crawl/rate-limit rules,
    and rejection reasons. Link the new scripts/evidence and update metadata. Preserve older totals
    only as clearly labeled history.
  - `docs/technical/rendering-performance.md` — document the actual GLB/procedural partition, target
    fits, instancing/shared-resource cost, staged readiness, material/color-space/tone-map and
    alpha-depth rules, the §4.8 derivation and final measured per-tier calls/triangles, 16 MiB bound,
    matched post-TASK-017 benchmark matrix, and remaining High/Ultra/raw-count limitations. Replace
    stale 68-file/20,524,092-byte and no-new-model statements and update related spec/code metadata.
  - `docs/technical/testing.md` — add the new Node intake tests and targeted Vitest commands,
    visual-fit gate, per-model blocked cold/mid-play drill, frozen counter protocol, lifecycle matrix,
    matched post-TASK-017 baseline/after method, production provider/marker scans, container/manual
    ES+EN checks, and evidence rules. Update counts only from actual output and add this spec/code to
    metadata.
  - `docs/technical/architecture.md`, `docs/technical/README.md`, `docs/technical/development.md`,
    `docs/technical/deployment.md`, `docs/technical/networking.md`, `docs/technical/persistence.md`,
    `docs/technical/agents-workflow.md`, and `docs/technical/documentation.md` — **none**; runtime
    architecture, setup prerequisites, deployment, network/persistence contracts, roles, and
    documentation governance do not change. The task-scoped intake workflow belongs in
    `docs/technical/assets-licensing.md`.
- **ADRs:** `docs/adr/README.md`, `docs/adr/ADR-0006-asset-source-registry.md`, and all other ADRs —
  **none**. ADR-0006 already records the `agent-api` class, 3DAssets.dev discovery, one-time external
  cache, same-origin derivative, provenance, and no-runtime decisions. This task applies that accepted
  decision without changing provider, license, stack, cost, authority, or deployment policy.
- **Templates/governance:** `docs/templates/spec.md`, `docs/templates/task.md`, other
  `docs/templates/**`, `docs/technical/documentation.md`, `AGENTS.md`, and `.opencode/agents/**` —
  **none**; the existing template, ownership, spec/review workflow, and agent rules cover this task.
- **Root/project docs:**
  - `THIRD_PARTY_NOTICES.md` — add every accepted model with exact title/contributor/page/CDN URL,
    CC0/deed, nullable or verbatim attribution text, AI-generated flag, actual dates, received and
    derivative SHA-256/bytes, extensions/stats, and modifications. Update the actual total and
    verifier description. Rejected candidates remain only in historical selection evidence.
  - `README.md`, `docs/README.md`, `docs/art-direction.md`, and
    `docs/LIFE_SIMULATOR_AI_ARCHITECTURE.md` — **none**. No new setup/portal entry is required; the
    canonical visual and architecture sources are deliberately preserved.
- **Historical records:**
  - `docs/specs/TASK-019-glb-foliage-props.md` — this specification; retain it as the in-flight
    decision record. Do not rewrite TASK-016/017/018 specifications.
  - `docs/tasks/TASK-019.md` — Orchestrator updates the spec link/status/dependencies, copies this
    documentation-impact list and the **27-criterion** count, and later records implementation,
    review, documentation evidence, and final outcome. The Implementer does not independently change
<<<<<<< HEAD
    scope or completion status. `docs/tasks/TASK-021.md` and `docs/tasks/TASK-022.md` remain
=======
    scope or completion status. `docs/tasks/TASK-020.md` and `docs/tasks/TASK-021.md` remain
>>>>>>> 7b7096d3c8bb784a68aa1a3a74c569c447abbe24
    later-phase records and are not implemented here.
  - `docs/reviews/TASK-019/evidence.md`, `source-selection.json`, `asset-provenance.json`,
    `verify-assets.txt`, `intake-tests.txt`, `lifecycle.json`, `probe-cycles.json`, `transient.json`,
    `baseline-intel-run1.json`, `baseline-intel-run2.json`, `baseline-intel-run3.json`,
    `after-intel-run1.json`, `after-intel-run2.json`, `after-intel-run3.json`,
    `snapshot-baseline-low.json`, `snapshot-baseline-medium.json`, `snapshot-baseline-high.json`,
    `snapshot-baseline-ultra.json`, `snapshot-after-low.json`, `snapshot-after-medium.json`,
    `snapshot-after-high.json`, and `snapshot-after-ultra.json` — create with actual commands, raw
    results, environment/renderer/canvas strings, exclusions, and limitations.
  - `docs/reviews/TASK-019/blocked/report.json` and per-model cold/mid-play/corrupt captures,
    `docs/reviews/TASK-019/manual/desktop-es-low.png`, `desktop-es-medium.png`,
    `desktop-es-high.png`, `desktop-es-ultra.png`, `desktop-en-high.png`, `mobile-es-high.png`,
    `mobile-en-high.png`, and matched before/candidate near/mid/far/two-direction shadow captures —
    create the visual and fallback evidence named by the final `evidence.md` index; do not include raw
    source GLBs, browser profiles, personal data, or catalogue thumbnails as substitute evidence.
  - `docs/reviews/TASK-019/review.md` — independent Reviewer creates the 27-item checklist, findings,
    license/security/performance/visual-fit assessment, and final outcome.
  - `docs/reviews/TASK-016/**`, `docs/reviews/TASK-017/**`, and `docs/reviews/TASK-018/**` — read as
    evidence only; do not rewrite their historical results or baseline numbers.
- **Validation:** run `node scripts/verify-assets.mjs`, `node --test
scripts/test-prepare-glb-foliage-props.mjs`, `npx pnpm docs:check`, `npx pnpm format:check`, and
  `npx pnpm check`, plus the container check/smoke commands in AC-26. Manually verify every changed
  metadata path/link and the exact provider license/terms/canonical/CDN links on the actual intake
  date; inspect selection/provenance, notices, visual pairs, alpha shadows, blocked fallbacks, and raw
  benchmark/counter JSON; confirm maintained docs contain no stale 68-file/current-cap or no-new-model
  claim; and confirm `docs/art-direction.md`, `docs/LIFE_SIMULATOR_AI_ARCHITECTURE.md`,
  `docs/reference/**`, ADRs, and prior historical records are absent from the diff.
