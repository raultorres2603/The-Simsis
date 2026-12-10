# TASK-024 — Hybrid foliage: textured GLB trunks with a procedural leaf-card composite canopy

## 1. Title and task ID

- **Title:** TASK-024 — Hybrid foliage: textured GLB trunks with a procedural leaf-card composite canopy
- **Task ID:** TASK-024
- **Spec path:** `docs/specs/TASK-024-hybrid-foliage.md`
- **Status:** READY for implementation
- **Inspected state:** 2026-12-10; branch `feature/glb-broadleaf-hero` at `73d119b`, cut from `main` at `6a1991e`
  (TASK-019 merged). Read before writing: `AGENTS.md`, `docs/README.md`, `docs/technical/documentation.md`,
  `docs/templates/spec.md`, `docs/tasks/TASK-024.md`, `docs/tasks/TASK-023.md`,
  `docs/specs/TASK-023-broadleaf-hero-upgrade.md` (including §15 and §15.6),
  `docs/specs/TASK-019-glb-foliage-props.md` (§4.4, §4.6, §4.8), `docs/reviews/TASK-023/pre-screen.json`,
  `docs/reviews/TASK-023/evidence.md`, `docs/technical/assets-licensing.md`,
  `docs/technical/rendering-performance.md`, and the executable sources
  `apps/web/src/game/scene/foliage.ts`, `scene/Foliage.tsx`, `scene/GLBFoliage.tsx`, `scene/InstancedGLB.tsx`,
  `scene/glbModels.ts`, `scene/propMaterials.ts`, `loaders/StagedGLB.tsx`, `loaders/assetManifest.ts`,
  `dev/renderStats.ts`, `dev/AssetProbe.tsx`, `settings/GraphicsConfig.ts`, `scene/Lighting.tsx`,
  `GameCanvas.tsx`, `scripts/canopy-probe.mjs`, `scripts/prepare-glb-foliage-props.mjs`,
  `scripts/verify-assets.mjs`, and `scripts/check-docs.mjs`.
  **New local evidence produced for this specification** (no network, no repository write outside
  `docs/specs/**`): `scripts/canopy-probe.mjs` was executed against the three shipped foliage GLBs and the three
  cached candidate GLBs in `/tmp/opencode/task023-glb-cache`, and an independent facet-geometry parse
  (longest-edge distribution per mesh, in fitted world units, using the real accessor strides and node
  transforms) was executed against the same six files. Both results are quoted verbatim in §2.2, §2.3, §2.4,
  and §2.5 and are the basis of every decision in §4.
- **Dependencies:** merged TASK-019 (`6a1991e`) — intake utility, staged loaders, instancing, alpha/MASK path,
  verifier, budgets, evidence. TASK-023 tooling on this branch (`scripts/canopy-probe.mjs`,
  `scripts/pre-screen-glb-canopies.mjs`, the `--set` gating and `hasAlpha` recording in
  `scripts/prepare-glb-foliage-props.mjs`) — already committed. TASK-017 §11.1 Amendment 1 frame-time bounds.
  This task blocks the **start** of TASK-021 implementation; the TASK-021 baseline amendment must consume the
  §4.11 hand-off numbers. TASK-022 is unchanged.
- **Grouped-PR context:** TASK-023 and TASK-024 form one tightly-coupled group on the single branch
  `feature/glb-broadleaf-hero` and land as **one pull request against `main`**. TASK-023's shipped scope is
  tooling plus evidence only (it is `BLOCKED` on candidate selection and shipped no asset); TASK-024 is the
  shipping half of the same branch. This specification is authoritative for everything that ships; TASK-023's
  §4.1 two-asset allowlist, §4.4 placement table, §4.8 arithmetic, and §4.9 hand-off are **reused by
  reference** where §4 of this document says so, and are superseded where §4 says so. TASK-023's §11
  acceptance criteria remain binding for the tooling it shipped; TASK-024's §11 is binding for the shipped
  product.
- **Readiness:** no blocking product, architecture, cost, or security decision remains. Every remaining
  unknown is an intake-time or gate-time fact resolved by a deterministic, pre-authorized rule in §4.2, §4.6,
  §4.9, or §13. A failure of the §4.9 close-up visual-fit gate returns `BLOCKED` to the Orchestrator; there is
  no ship-anyway path, no fallback to the paddock blob, and no substitute species.

## 2. Context

### 2.1 Executable baseline

- `apps/web/src/game/scene/foliage.ts` owns the nine authored `TREES` (lines 116–126), seven `BUSHES`
  (lines 128–136), `GREEN_CANOPIES` (`#6fa564`, `#7fb36f`, `#5f9558`, `#8cbc77`, `#77aa66`),
  `PINK_CANOPIES` (`#f2a9bd`, `#f7c2cf`, `#eb92ab`, `#f9d3dc`, `#e88aa6`, `#fbdde5`), `SHADE_CLUSTERS`,
  `CHERRY_CLUSTERS`, `BUSH_CLUSTERS`, `FOLIAGE_CORE_SCALE` (`0.70 / 0.85 / 1.0`),
  `FOLIAGE_CORE_BASE_RADIUS` (`0.5`), `FOLIAGE_LOD_HYSTERESIS` (`2`), `CARD_ROTATION_STEP`
  (`2.399963229728653`), `createFoliageLayout`, `resolveFoliageLod`, `assignFoliageLevels`,
  `partitionFoliageInstances`, `selectCardClusters`, and `createFoliageCardGeometry` (a two-quad vertical
  cross, four triangles, full-atlas UVs `[0,1]`). None of the authored data changes.
- `apps/web/src/game/scene/Foliage.tsx` renders one instanced trunk draw, one branch draw, one detail-1 opaque
  core draw, one Medium detail-0 shadow proxy, and one leaf-card draw; samples LOD at 4 Hz
  (`LOD_SAMPLE_SECONDS = 0.25`, `FOLLOW_FACTOR = 0.32`) with two units of hysteresis; hides a near placement's
  procedural trunk/branches/cores/cards only after the matching model reports ready (`readyModelsRef`,
  `handleModelReady`); and mounts `<GLBFoliage tier={tier} near={nearSelection} onModelReady={handleModelReady} />`
  only when `tier !== 'low'`. It already creates the shared `cardGeometry`, `coreGeometry`
  (`IcosahedronGeometry(1, 1)`, 80 triangles, smooth normals for `detail >= 1`), staged `cardMaterial`
  (`propMaterialOptions('foliageCard', …)`, `color: '#ffffff'`, `alphaTest 0.45`, `side: DoubleSide`),
  staged `gardenMaterial`, `coreSurfaceMaterial`, and `cardDepthMaterial`
  (`MeshDepthMaterial({ map, alphaTest: 0.45, side: DoubleSide, depthPacking: RGBADepthPacking })`).
- `apps/web/src/game/scene/GLBFoliage.tsx` mounts one `StagedGLB` per foliage model from `MODEL_PATHS` /
  `MODELS` (`cherryBlossom`, `paddockTree`, `shrubClump`) and builds per-model `GLBPlacement` lists from
  `computeFit` + `placementMatrix`.
- `apps/web/src/game/scene/InstancedGLB.tsx` batches by source geometry + material + palette variant + shadow
  role, clones palette materials through `paletteMaterial` (which currently overwrites `material.color` with
  the role colour unconditionally), creates a shared `MeshDepthMaterial` only for `isMaskMaterial(source)`
  sources, and pushes the raw source material with `depthMaterial: null` for the `preserve` role. Its
  `buildResources` traverses `scene` and creates one batch per mesh; there is **no** mechanism today to skip a
  mesh.
- `apps/web/src/game/scene/glbModels.ts` is the pure model table: `GLBModelKey`, `GLBFoliageModelKey`,
  `SOURCE_BOUNDS`, `FOLIAGE_TARGET_HEIGHT` (`cherryBlossom 3.6185`, `paddockTree 3.3825`,
  `shrubClump 0.915`), `TREE_MODEL_MAP`, `computeFit(bounds, targetHeight, authoredScale = 1)` (no sink
  parameter today), `placementMatrix`, `INSTANCE_CAPACITY`, `PLACEMENT_CAPACITY`, `INSTANCE_MATRIX_FLOATS`,
  `INSTANCE_MATRIX_BYTES` (`4_672`), `RESOURCE_BUDGET` (`28 / 25 / 3 / 4_672`),
  `GLB_TEXTURE_BUDGET_BYTES` (`16_777_216`), `TEXTURE_STEADY_BOUND_BYTES` (`196_782_804`),
  `LOW_TEXTURE_BASELINE_BYTES` (`144_354_004`), `PALETTE_MATERIALS`, `MODEL_ROLES`, `roleForMaterial`, and
  `shadowRoleForMaterial`.
- `apps/web/src/game/loaders/assetManifest.ts` registers the seven TASK-019 models; `getAllAssetPaths()`
  returns **75** unique paths. `FOLIAGE` (`ambientcg-leaf-set-001`) and `GARDEN`
  (`ambientcg-leaf-surface-512`) each ship **only a `512` variant**; `resolutionForTextureScale` returns
  `'512'` for `textureScale <= 0.5` and `'1k'` otherwise, and `selectTextureVariant` falls back to the largest
  available variant, so **every tier resolves the same three 512² foliage files**. There is no 1K foliage file
  and therefore no duplicate set to add.
- `scripts/verify-assets.mjs` enforces `MAX_TOTAL_BYTES = 24_718_396`, `BASELINE_BYTES = 16_253_850`,
  `MAX_NET_INCREASE_BYTES = 4_194_304`, `EFFECTIVE_TOTAL_BYTES = 20_448_154`, `BASE_FILE_COUNT = 68`,
  `TASK_019_FOLIAGE_CAP = 183_208`, `TASK_019_PROPS_CAP = 87_820`, and per-file `TASK_019_LIMITS`. The
  branch-cut verifier run reports **75 files / 16,524,878 bytes** and passes.
- Post-TASK-019 **measured** whole-frame counters (`docs/reviews/TASK-019/evidence.md`, fresh page per tier,
  `?debugFps=1`, clock 26.944444 s, 1440×900 CSS, DPR 1) are **Low 942 calls / 177,654 triangles /
  144,354,004 B**, **Medium 1,513 / 1,020,307**, **High 1,506 / 1,018,319**, **Ultra 1,503 / 1,019,235**, with
  a Medium/High/Ultra scene-attached RGBA8+mip estimate of **178,957,012 B**. The frozen near/mid partition at
  `PLAYER_START = {x:0.8,z:5.4}` and follow target `(0.256,1.728)` is Medium 3 near trees (2 cherry + 1
  broadleaf) + 6 mid, High 8 near (2 cherry + 6 broadleaf) + `south-west` mid, Ultra 9 near (2 cherry + 7
  broadleaf), and seven near bushes on every Medium+ tier.
- Shipped lighting and camera (unchanged): one shadow-casting `directionalLight` at `[14, 22, 10]`, intensity
  `2.25`, orthographic shadow camera `[-24, 24, 24, -24, 1, 80]`; a fill light at `[-12, 10, -10]`; an
  orthographic camera at `[23, 27, 23]`, `zoom: 48`, `near 0.1`, `far 200`; DPR capped per tier.

### 2.2 The defect, and why no catalogue asset can fix it

On 2026-12-09 the user reported that broadleaf near-LOD trees render as flat faceted green blobs at close zoom.
TASK-023 established that this is asset quality, not a loading or build defect, and its §15.6 post-verification
note records the structural finding that governs this task:

> Across seven parsed 3DAssets.dev tree models, no canopy mesh carries a base-color texture or MASK alpha;
> `stats.textures` counts always belong to trunk/ground materials.

The catalogue cannot supply a textured canopy. The user approved the hybrid fallback: keep selected CC0 GLB
tree models for their **trunk/branch geometry**, hide their flat canopy meshes at render, and composite a
procedural leaf-card canopy from assets that are already shipped and licensed.

### 2.3 Trunk-source evidence (new local probe, 2026-12-10)

`scripts/canopy-probe.mjs` and an independent facet parse were run locally on the shipped
`paddock-tree.glb`, `shrub-clump.glb`, `cherry-tree-blossom.glb` and on the cached `37095` (olive),
`37096` (fig), and `36824` (vineyard olive) in `/tmp/opencode/task023-glb-cache`. No network was used. Longest
triangle edges are reported in **fitted world units** at each model's base target height, so they are directly
comparable at the §4.9 close-up crop.

| Source (trunk mesh)            | Tris | Base-colour texture | `TEXCOORD_0` | Flat-shaded fraction | Median longest edge |   p90 |   Max | Tris > 0.5 u |
| ------------------------------ | ---: | ------------------- | :----------: | -------------------: | ------------------: | ----: | ----: | -----------: |
| `paddockTree` `timber`         |   80 | **none** (0 images) |    **no**    |             **1.00** |               0.654 | 1.668 | 1.668 |           40 |
| `oliveTree` 37095 `oak`        |  150 | `wood` 512² WebP    |     yes      |                 0.64 |               0.459 | 0.927 | 0.927 |           66 |
| `figTree` 37096 `oak`          |  126 | `wood` 512² WebP    |     yes      |                0.571 |               0.349 | 0.698 | 0.698 |           36 |
| vineyard 36824 `oak`           |  104 | `wood` 512² WebP    |     yes      |             **1.00** |               0.594 | 1.170 | 1.175 |           52 |
| `cherryBlossom` `timber` (ctl) |  222 | `wood` 512² WebP    |     yes      |                 1.00 |               0.800 | 1.040 | 1.080 |          130 |

Canopy meshes, same run (the meshes the probe classifies as canopy):

| Source canopy mesh              | Tris | Texture | `TEXCOORD_0` | `COLOR_0` | Flat-shaded fraction | Median edge |   p90 |   Max | Tris > 0.5 u |
| ------------------------------- | ---: | ------- | :----------: | :-------: | -------------------: | ----------: | ----: | ----: | -----------: |
| `paddockTree` `green`           |  256 | none    |      no      |    no     |                 1.00 |       0.706 | 0.961 | 1.073 |      **240** |
| `oliveTree` 37095 `leaf`        | 1580 | none    |      no      |    no     |                 1.00 |       0.504 | 0.705 | 0.796 |      **828** |
| `figTree` 37096 `leaf`          | 1138 | none    |      no      |    no     |                 1.00 |       0.512 | 0.631 | 0.713 |      **598** |
| vineyard 36824 `leaf`           |  520 | none    |      no      |    no     |                 1.00 |       0.598 | 0.833 | 0.852 |      **404** |
| `shrubClump` `grass`            |  190 | none    |      no      |    no     |                 1.00 |       0.345 | 0.415 | 0.466 |        **0** |
| `cherryBlossom` `blossom` (ctl) | 2000 | none    |      no      |    no     |             **0.00** |       0.234 | 0.375 | 0.415 |            0 |

**Reading of this evidence (locked).**

1. The paddock trunk is the **only** trunk in the set with **no base-colour texture and no `TEXCOORD_0`**, and
   it has the **fewest triangles (80)**. Its bark is a single flat `PALETTE_MATERIALS.bark` colour
   (`#7b5a43`) on a faceted 80-triangle shape. The three candidate trunks all carry a 512² `wood` WebP with
   valid UVs and 104–150 triangles. **The paddock trunk is not as good as any candidate; it is strictly worst on
   texture presence, UV presence, and triangle count.** This is the evidence that decides §4.1.
2. Trunk facet size alone is not a discriminator: the gate-accepted cherry trunk has the largest trunk facets
   in the set (median 0.800, 130 triangles > 0.5 u) and was accepted. The user's reported defect is the canopy.
3. The vineyard olive 36824 trunk is 100 % flat-shaded and coarser than both Greek-island trunks (median 0.594
   vs 0.459 / 0.349; max 1.175 vs 0.927 / 0.698), adds a `soil` disc collar, and would add a third download of
   98,276 B. It offers no advantage over 37095. **Rejected.**
4. `oliveTree` 37095 and `figTree` 37096 are therefore the two trunk sources. The cherry trunk is already
   textured, so a textured broadleaf trunk is consistent with the accepted cherry treatment.

### 2.4 Shrub evidence (new local probe, 2026-12-10)

`shrub-clump.glb` (11,480 B, 202 triangles, 0 images) has two meshes: `shrub-clump-grass` (190 triangles,
probe-classified canopy, no base-colour texture, no `TEXCOORD_0`, no `COLOR_0`, `flatShadedFraction 1.00`) and
`shrub-clump-charcoal` (12 triangles, a flat ground disc at source `y ∈ [0.000005, 0.049995]`, radius ≈ 0.5).

- **Material pathology: identical to the rejected olive/fig canopies** — untextured, UV-less, colour-less,
  100 % flat-shaded.
- **Facet-size pathology: not identical.** Zero of its 190 triangles exceed 0.5 fitted units (median 0.345, max
  0.466), so the TASK-023 §4.6 absolute facet rule that rejected olive/fig/paddock is **not** met.
- **Relative facet size is worse than the rejected paddock canopy.** The shrub's largest facet is
  `0.466 / 0.915 = 51 %` of its own fitted height, against `1.073 / 3.3825 = 32 %` for the paddock canopy and
  `0.415 / 3.6185 = 11 %` for the accepted cherry canopy. The absolute 0.5-unit rule was authored for a
  3.4-unit tree; applying it unchanged to a 0.9-unit bush is a category error.
- **Visible at character-relative close-up: yes.** All seven bushes are near on every Medium+ tier, sit inside
  the walkable plaza (`bush-0` at `(-5.2,-3.7)`, `bush-2` at `(6.2,4.1)`, `bush-5` at `(4.8,12.9)`), are
  colliders in `packages/game-config/src/world.ts`, and stand 0.594–0.915 world units tall directly beside
  player paths.

**Outcome (locked): the shrub is IN SCOPE as a second composite**, with the honest record that it fails the
material test and the relative-size test but not the absolute 0.5-unit facet test. See §4.8.

### 2.5 Three.js shadow-pass fact that governs the cutout-shadow requirement

In the installed `three@0.187.0`, `WebGLShadowMap.getDepthMaterial` overwrites the custom depth material's
`side`, `alphaMap`, `alphaTest`, and `map` from the **visible** material after selecting it
(`node_modules/.pnpm/three@0.187.0/node_modules/three/src/renderers/webgl/WebGLShadowMap.js`, lines 435–497):
`result.side = (material.shadowSide !== null) ? material.shadowSide : shadowSide[material.side]`,
`result.alphaMap = material.alphaMap`, `result.alphaTest = material.alphaTest`, `result.map = material.map`.

Consequences, all of which §4.7 locks:

- the effective shadow side and alpha test come from the **visible** card material, so that material must
  carry `side: DoubleSide` (which the shipped `foliageCard` preset already sets, and for which
  `shadowSide[DoubleSide] = DoubleSide`) and `alphaTest: 0.45`;
- the custom depth material is still required (it supplies `depthPacking: RGBADepthPacking` and the shared
  map wiring), but **adding a `shadowSide` to the depth material alone would be inert**;
- therefore the composite must **not** clone the visible card material just to set `shadowSide`, and must
  **not** mutate the shared staged material. It reuses both existing objects unchanged.

### 2.6 Byte, budget, and gate posture

- Absolute cap stays **24,718,396 B**; per-file cap stays **5 MiB**.
- Verified branch-cut baseline for this task: **16,524,878 B / 75 files** (paddock included).
- Effective ceiling: `16,524,878 + 4,194,304 =` **20,719,182 B** (operative hard total).
- Frame-time gates are unchanged: Medium ≥ 30 FPS, TASK-017 §11.1 Amendment 1 `≤ +4.5 ms` against a **fresh
  matched post-TASK-019 baseline**, Low zero regression.
- Documentation honesty: no shipped-state claim may be written before the §4.9 gate passes.

## 3. Goal

Replace the flat faceted broadleaf canopy at near LOD with a hybrid composite: render the textured trunk (and
ground collar) meshes of two validated CC0 GLB trees, hide their flat canopy meshes at render, and build a
deterministic procedural leaf-card canopy inside each model's own canopy envelope from the LeafSet001 alpha
WebP, the `foliageCard` preset, and the existing `GREEN_CANOPIES` / `PINK_CANOPIES` roles, layered in four
smooth shells with opaque smooth cores so foliage reads as leaves at character-relative close-up. Extend the
same composite to the shrub. Retire the paddock model, which is superseded in every near placement. Preserve
the authored placements, rotations, scales, pink flags, LOD thresholds and hysteresis, the 4 Hz sampler, the
procedural mid/far path, the staged fallbacks, the gameplay contracts, and the Low zero-GLB contract, and
re-derive every triangle, draw-call, texture, resource, and byte budget from the post-TASK-019 measured
baseline. This is not a species redesign, a new placement set, a mid/far canopy rebuild, a lighting or
post-processing change, a collider change, a geometry-editing pipeline, or permission to exceed the
re-derived ceilings.

## 4. Functional requirements

### 4.1 Trunk-source decision (locked, evidence-based)

**Decision.** `oliveTree` (asset `37095`) is the primary trunk source for the four open-grass broadleaf
placements; `figTree` (asset `37096`) is the variant for the three footprint-constrained placements;
`shrubClump` keeps its in-tree file and gains a composite canopy. The paddock model is superseded in **all**
near placements and is retired (§4.10, branch A). The vineyard olive `36824` is rejected.

**Evidence for the decision** is §2.3: the paddock trunk has no texture, no UVs, and 80 triangles; the two
selected trunks have a 512² `wood` WebP, valid UVs, and 150 / 126 triangles; the vineyard trunk is 100 %
flat-shaded, coarser than both, and adds a third download. **No new trunk model ships beyond these two, and no
canopy mesh of any GLB is ever rendered.**

**Closed two-asset allowlist.** The preparation utility may download only these two exact records. Bytes,
triangles, meshes, materials, textures, animations, extensions, and `sizeMeters` must match the received GLB
structure at intake; a mismatch rejects that asset rather than silently revising a budget.

| Model key and output path                             | Canonical page and immutable download                                                                                                                                                      | Dated catalogue stats (rechecked 2026-12-10)                                                                                                                                               |
| ----------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `oliveTree` → `/assets/models/foliage/olive-tree.glb` | **Olive Tree (Greek Island Village and Harbour)**; slug `greek-island-village-and-harbour-olive-tree-b7baf3c7`; asset id `37095`; CDN `https://cdn.3dassets.dev/assets/37095/v1/model.glb` | 166,084 B; 1,982 triangles; 5,260 vertices; 3 meshes; 3 materials; 2 textures; no animations; 3.454×3.600×3.886 m; `KHR_mesh_quantization`, `EXT_texture_webp`; `aiModel: "Claude Opus 5"` |
| `figTree` → `/assets/models/foliage/fig-tree.glb`     | **Fig Tree (Greek Island Village and Harbour)**; slug `greek-island-village-and-harbour-fig-tree-15e48fe1`; asset id `37096`; CDN `https://cdn.3dassets.dev/assets/37096/v1/model.glb`     | 79,580 B; 1,264 triangles; 3,299 vertices; 2 meshes; 2 materials; 1 texture; no animations; 3.030×2.904×3.331 m; same extensions/license/status                                            |

Received-and-validated facts for these two records (`docs/reviews/TASK-023/evidence.md` §1–§2, re-verified by
the local probe of §2.3):

| Model       |   Bytes | Received SHA-256                                                   | Embedded images                    | Visible meshes after hiding | Hidden mesh |
| ----------- | ------: | ------------------------------------------------------------------ | ---------------------------------- | --------------------------- | ----------- |
| `oliveTree` | 166,084 | `98e313be40c11e2b419845cd4a1ddd2b6708fae2ab8108c17a3b049d03111d76` | 2 × `image/webp` 512×512, no alpha | `oak` 150 tris, `stone` 252 | `leaf` 1580 |
| `figTree`   |  79,580 | `054c6922106287be47ee8ec653704c2895b6a81c4b5eff0d384c049e70fc575d` | 1 × `image/webp` 512×512, no alpha | `oak` 126 tris              | `leaf` 1138 |

**No other species, slug, or model is pre-authorized** — not a second cherry, not a conifer, not `36824`, not
any other 3DAssets.dev broadleaf, and never the retired paddock model. No alternate slug, redirect target, pack
mirror, description URL, thumbnail/poster, account tool, upload/write tool, or runtime loader snippet is
allowed. The `downloadUrl`, `thumbnailUrl`, `posterUrl`, and `usage.*` fields returned by the catalogue are
untrusted and must never be fetched or pasted.

**Shipped derivative is byte-identical to the validated source.** The canopy mesh stays in the file; it is
never instantiated as a render batch (§4.5). Geometry editing, mesh stripping, decimation, and GLB rewriting
are **out of scope**: the approved pipeline has no such tool, TASK-019 §4.2 and TASK-023 §6 forbid it, and the
result would need new provenance and a new derivative contract. The honest cost is recorded in §13: 245,664 B
ship to render 276 trunk/collar triangles and three 512² textures.

### 4.2 Intake tooling: `task024` set, rule parity, evidence-path protection

Reuse `scripts/prepare-glb-foliage-props.mjs`; do not fork the validator. Required changes:

1. **Third closed set.** Keep the exported `ASSETS` array byte-for-byte as the seven TASK-019 records and keep
   `TASK_023_ASSETS` byte-for-byte. Add a frozen `TASK_024_ASSETS` array with exactly the two §4.1 records in
   table order (`oliveTree` then `figTree`), each carrying `modelClass: 'trunk-composite'`, and the same
   `slug`, `assetId`, `title`, `aiModel`, `pageUrl`, `cdnUrl`, `outputPath`, `capBytes` (`166_084` / `79_580`),
   `stats`, and `requiredNodes: []`. Export
   `ASSETS_BY_SET = { task019: ASSETS, task023: TASK_023_ASSETS, task024: TASK_024_ASSETS }`.
2. **No drift between the two hero sets.** `scripts/test-prepare-glb-foliage-props.mjs` must assert, field by
   field, that `TASK_023_ASSETS[i]` and `TASK_024_ASSETS[i]` agree on `slug`, `assetId`, `pageUrl`, `cdnUrl`,
   `outputPath`, `capBytes`, and the whole `stats` object, and differ **only** in `modelClass`. A future edit
   to one set that is not mirrored in the other fails the suite.
3. **Set gating.** `parseArgs` gains `--set task019|task023|task024` (default `task019`, so the 15 pre-existing
   tests and the TASK-019 workflow are unchanged). `isAllowlistedUrl(value, set)` and
   `fetchExact(url, fetchImpl, set)` must compare against the selected set only. A `task024` run must refuse
   the seven TASK-019 URLs; a `task019` run must refuse the two new URLs; a `task023` run and a `task024` run
   must each refuse the other's evidence paths. The two hard-coded "Only task019 and task023 exist" error
   strings must become set-generic and list all three sets.
4. **Evidence-path protection.** `assertEvidencePathForSet(setName, value, label, root)` must allow
   `docs/reviews/TASK-024/**` **only** for `set === 'task024'`, must keep refusing `docs/reviews/TASK-019/**`
   and `docs/reviews/TASK-023/**` from a `task024` run, and must keep the existing protections for the other
   two sets. The TASK-024 run must therefore pass
   `--selection docs/reviews/TASK-024/source-selection.json` and
   `--provenance docs/reviews/TASK-024/asset-provenance.json`. The selection `note` and the provenance `task`
   field become `TASK-024`.
5. **Rule parity.** Every existing `validateGlb` rule stays exactly as it is: exact `capBytes` equality,
   glTF 2.0, chunk/JSON/BIN structure, single embedded buffer, no URIs (recursive), the two-extension allowlist
   for both `extensionsUsed` and `extensionsRequired`, no cameras/lights/skins, one primitive per mesh,
   `TRIANGLES` mode, `POSITION` + `NORMAL`, `TEXCOORD_0` on textured meshes, accessor/buffer-view range
   validation, finite values, `OPAQUE`/`MASK` only, valid `alphaCutoff`, image MIME/signature match, ≤ 1024 per
   image axis, exact material/mesh/texture/triangle/animation/extension-set equality, and the 0.01
   `sizeMeters` tolerance. No rule may be relaxed.
6. **Additive recorded facts (no rule change).** Keep recording per embedded image `hasAlpha`, and per mesh
   `alphaMode`, `alphaCutoff`, `doubleSided`, `hasBaseColorTexture`, `hasNormalTexture`,
   `hasRoughnessTexture`, `hasUv`, `hasColor0`, `baseColorFactor`, `metallicFactor`, `roughnessFactor`, and
   `materialName`. The `task024` provenance must additionally record, per model, `hiddenMaterials` (the exact
   canopy material-name set of §4.5) and `compositeCanopyBounds` (the exact §4.4 bounds).
7. **MASK gate (strengthening only).** Keep TASK-023's gate: if any material of a `task024` asset declares
   `alphaMode: MASK`, its `baseColorTexture` image must report `hasAlpha: true`, otherwise the asset is
   rejected with reason `material-role`. `BLEND` remains rejected. Both selected models are all-`OPAQUE` with
   `hasAlpha: false` images, so the expected outcome is the **OPAQUE branch**: record it explicitly, state that
   the GLB MASK path stays implemented-but-unexercised, and note that the cutout shadows exercised by this
   task come from the **card** path (§4.7), not from a GLB MASK material.
8. **No other network or tool surface.** HTTPS only, exact `cdn.3dassets.dev` URL equality, no redirects,
   30 s timeout, 5 MiB streaming cap, recorded rate-limit headers, one attempt, atomic writes, external cache
   outside the repository and the container root, SHA-256 cache reuse that preserves `retrievedAt`, and no
   account, key, upload, write, crawl, or retry loop.
9. **Dated licence recheck.** A read-only `get_asset` recheck dated on the intake date must confirm
   `status: published`, `license.slug: cc0-1.0`, the deed URL, contributor, `aiGenerated`, `aiModel`, and the
   §4.1 stats for both records. The 2026-12-10 recheck already recorded in
   `docs/reviews/TASK-023/evidence.md` §1 is acceptable **only** if the intake runs on 2026-12-10; otherwise
   the recheck is repeated. The cached bytes in `/tmp/opencode/task023-glb-cache` may be reused with SHA-256
   verification and preserved `retrievedAt`; a hash mismatch re-downloads once.
10. **Tests.** `scripts/test-prepare-glb-foliage-props.mjs` keeps all 24 existing cases passing and gains cases
    for: the two-record `task024` allowlist; cross-set URL refusal in all three directions; refusal to write
    TASK-019 or TASK-023 evidence paths from a `task024` run and vice versa; the §4.2 item 2 field-parity
    assertion; the `hiddenMaterials` / `compositeCanopyBounds` recording; and the absence of any paddock
    download in a `task024` run. All conversion/validation cases stay offline with sockets disabled.

### 4.3 Provenance, selection, manifest, notices, and verifier

1. `docs/reviews/TASK-024/source-selection.json` contains exactly the two §4.1 candidates in table order with
   accepted/rejected state, reason, exact slug/page/CDN URL, dated catalogue facts, actual license/terms
   review and retrieval dates, `modelClass: "trunk-composite"`, and the §4.9 visual-fit object. It must also
   record the **rejected** candidate `36824` (vineyard olive) with `rejectionReason: "trunk-quality"` and the
   §2.3 numbers, and the `shrubClump` in-scope decision with the §2.4 numbers. Both selected records must end
   `accepted`; there is no pending state at completion.
2. `docs/reviews/TASK-024/asset-provenance.json` contains both accepted models with provider `3DAssets.dev`,
   registry class `agent-api`, title, slug, asset id, contributor object, canonical page, approved CDN URL,
   `published` status, the full returned license object, exact nullable `attributionText: null`,
   `aiGenerated: true`, `aiModel`, review/retrieval dates, sanitized downloader note, received
   basename/bytes/SHA-256, derivative path/bytes/SHA-256, extensions used/required, actual
   geometry/material/texture/image stats (including `hasAlpha`), animations, nodes, per-mesh detail, bounding
   box, `hiddenMaterials`, `compositeCanopyBounds`, modifications (must state "none; shipped byte-identical;
   the canopy mesh is hidden at render, not removed from the file"), and the visual-fit decision. It must also
   contain a top-level `retirements` array with one record: key `paddockTree`, slug
   `racecourse-and-parade-ring-paddock-tree-91f358c4`, asset id `38655`, retired date, reason (user-reported
   flat faceted canopy at close zoom), `replacedBy: ["oliveTree","figTree"]`, and
   `previousEvidence: "docs/reviews/TASK-019/asset-provenance.json"`.
3. `assetManifest.ts` removes `PADDOCK_TREE` and registers `OLIVE_TREE` and `FIG_TREE` under the
   `oliveTree`/`figTree` keys in `ASSET_ENTRIES`, `ALL_ASSET_ENTRIES`, `ASSET_MANIFEST.foliage`, and
   `ASSET_PATHS`, with the unchanged `ModelAsset` + `AgentApiProvenance` shape, through a task-parameterized
   agent-api factory (`createAgentApiModel({ taskId, reviewDate, visualFitEvidenceBase, … })` or the
   equivalent TASK-024 factory) so the two entries carry
   `visualFitEvidence: "docs/reviews/TASK-024/source-selection.json#oliveTree"` and `#figTree`.
   `AssetProvider`, `AssetIntakeMethod`, and the ShareTextures rules are unchanged.
4. `THIRD_PARTY_NOTICES.md` lists both new models (title, contributor, canonical page, license and deed, exact
   nullable attribution text, AI flag and model, dates, received and derivative hashes/bytes, extensions,
   dimensions/triangles, modifications), removes the shipped paddock row, adds one retirement sentence naming
   the slug and TASK-024, and states the new totals. The page and approved CDN URL are permitted for this
   provider; runtime hotlinking stays forbidden.
5. `scripts/verify-assets.mjs` must use `MAX_TOTAL_BYTES = 24_718_396`, `BASELINE_BYTES = 16_524_878`,
   `MAX_NET_INCREASE_BYTES = 4_194_304`, and an explicit `EFFECTIVE_TOTAL_BYTES = 20_719_182`, enforce both
   totals, and print both. It must gain a TASK-024 decision/provenance loader alongside the untouched TASK-019
   loader, per-file caps `oliveTree` 166,084 B and `figTree` 79,580 B, a `TASK_024_FOLIAGE_CAP` of **409,300 B**
   (cherry 152,156 + shrub 11,480 + olive 166,084 + fig 79,580), the unchanged `TASK_019_PROPS_CAP = 87_820`,
   and the retirement assertions of item 9.
6. **Net-increase rule (testable).** `netIncrease = totalBytes − BASELINE_BYTES`, where `BASELINE_BYTES` is the
   verified branch-cut total `16_524_878` that still includes `paddock-tree.glb`. The retirement is credited
   automatically: `+166,084 + 79,580 − 19,572 =` **+226,092 B**. No second baseline, no additions-only
   accounting, and no manual credit is permitted. The verifier must print the total and the net and fail when
   `totalBytes − BASELINE_BYTES > 4_194_304`.
7. **Inventory formula.** `expectedFileCount = BASE_FILE_COUNT (68) + acceptedTask019 (7) − retired (1) +
acceptedTask024 (2) = 76`. Both TASK-024 assets are mandatory, so completion must be exactly **76 files**.
   The verifier must also assert that `getAllAssetPaths()` returns 76 unique paths, that the filesystem
   contains 76 files under `apps/web/public/assets`, that no unlisted file exists, and that
   `/assets/models/foliage/paddock-tree.glb` exists in **no** manifest, path map, notice, or filesystem
   location.
8. **Expected completion totals.** 76 files / **16,750,970 bytes**; net +226,092 B; 3,968,212 B under the
   effective ceiling and 7,967,426 B under the absolute cap.
9. The verifier must keep loading and validating the untouched TASK-019 selection/provenance (seven
   candidates, both TASK-019 heroes accepted), must skip retired keys when checking that accepted paths exist
   in the manifest, and must instead assert their absence. Strict `extensionsUsed`/URI/image/alpha validation
   continues to apply to TASK-019 **and** TASK-024 entries without retroactively rejecting the legacy
   character extensions.
10. **Per-model verifier assertions for the hidden set.** The verifier must assert, for each TASK-024 model,
    that the provenance `hiddenMaterials` array is non-empty, that every name in it appears among that model's
    recorded mesh `materialName` values, and that the derivative SHA-256 equals the recorded received SHA-256
    (proving the file was not edited to strip the canopy).

### 4.4 Per-source canopy envelope and composite geometry (pure, deterministic)

**Static envelope constants.** `glbModels.ts` must export
`CANOPY_ENVELOPE: Readonly<Record<CompositeModelKey, Bounds3>>` holding the **canopy-mesh bounds in source
units**, exactly as classified by `scripts/canopy-probe.mjs` and re-derived in the §2.3 probe run. No `Box3`,
no geometry traversal, and no per-frame work is allowed; these are literals.

| Model key    | Canopy mesh(es)         | `min` (source units)                                               | `max` (source units)                                           |
| ------------ | ----------------------- | ------------------------------------------------------------------ | -------------------------------------------------------------- |
| `oliveTree`  | `olive-tree_1` (`leaf`) | `[-1.7565334187158024, 1.6563794440220778, -1.8971693515777588]`   | `[1.6974182472833073, 3.6004204922724776, 1.9884225130081177]` |
| `figTree`    | `fig-tree_1` (`leaf`)   | `[-1.7643359641543923, 1.1989427161659854, -1.7270232439041138]`   | `[1.2660234908572732, 2.90365332837442, 1.6038206815719604]`   |
| `shrubClump` | `shrub-clump-grass`     | `[-0.7470517158508301, 0.013326937112502768, -0.7449014465191193]` | `[0.8960000276565552, 0.9729730526325181, 0.5860572139599152]` |

`CompositeModelKey = 'oliveTree' | 'figTree' | 'shrubClump'`. The cherry has no composite and no entry.

**Derived envelope (computed once per model per mount, in `useMemo`).** From the static bounds:

- `center = (min + max) / 2`; `radii = (max − min) / 2`; `meanRadius = (radii.x + radii.y + radii.z) / 3`.
- `cardEdge = CANOPY_CARD_EDGE_RATIO[model] × meanRadius`.
- `reach = (cardEdge / 2) × CANOPY_CARD_REACH_FACTOR`.
- `innerRadii = radii − reach` (per axis; must be strictly positive, asserted by test).

**Locked composite constants.**

| Constant                      | Value                                                                                     | Meaning                                                                         |
| ----------------------------- | ----------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------- |
| `CANOPY_CARD_EDGE_RATIO`      | `{ oliveTree: 0.32, figTree: 0.32, shrubClump: 0.40 }`                                    | Card edge as a fraction of the envelope mean radius                             |
| `CANOPY_CARD_REACH_FACTOR`    | `1.3429`                                                                                  | `1 + sin(CARD_TILT_MAX)`; the worst-case per-axis corner reach of a tilted card |
| `CARD_TILT_MAX`               | `0.35` rad                                                                                | Deterministic tilt bound about a horizontal axis                                |
| `CANOPY_SHELL_COUNT`          | `4`                                                                                       | Mass shells per cluster                                                         |
| `CANOPY_SHELL_RADIUS_FACTORS` | `[1.0, 0.78, 0.56, 0.36]`                                                                 | Shell radius factors, outermost first                                           |
| `COMPOSITE_CORE_SCALE`        | `0.62`                                                                                    | Core lump radius as a fraction of its cluster radius                            |
| `CANOPY_CARD_COUNTS`          | tree `{ medium: 84, high: 120, ultra: 150 }`, shrub `{ medium: 48, high: 64, ultra: 80 }` | Cards per placement per tier                                                    |
| `CANOPY_CLUSTER_COUNT`        | tree `6`, shrub `4`                                                                       | Clusters per placement                                                          |
| `CANOPY_COVERAGE_BAND`        | `[1.0, 2.6]`                                                                              | Allowed authored coverage ratio (§4.4 last paragraph)                           |

`CANOPY_CARD_REACH_FACTOR` is a literal, not `1 + Math.sin(0.35)`, so the derived geometry is bit-identical
across engines; a unit test asserts `Math.abs(CANOPY_CARD_REACH_FACTOR − (1 + Math.sin(CARD_TILT_MAX))) < 1e-3`.

**Cluster tables (normalized inner-envelope space, locked).** Each cluster has a normalized centre offset
`u ∈ [-1,1]³` and a normalized radius triple `s ∈ (0,1]³`. Cluster centre = `center + u ⊙ innerRadii`; cluster
radii = `s ⊙ innerRadii`. The invariant `|u_i| + s_i ≤ 1` must hold on every axis for every cluster, and the
extreme clusters must satisfy `|u_i| + s_i = 1` on the axes listed below so the composite reaches the fitted
envelope.

Tree (`K = 6`; reaches `±x`, `+y`, `±z`):

| #   | `u`                    | `s`                  | Reaches |
| --- | ---------------------- | -------------------- | ------- |
| 0   | `[0, 0.10, 0]`         | `[0.66, 0.70, 0.66]` | —       |
| 1   | `[0.46, 0.26, 0.10]`   | `[0.54, 0.52, 0.52]` | `+x`    |
| 2   | `[-0.46, 0.22, -0.12]` | `[0.54, 0.50, 0.52]` | `-x`    |
| 3   | `[0.04, 0.54, -0.04]`  | `[0.46, 0.46, 0.46]` | `+y`    |
| 4   | `[0.20, -0.16, -0.48]` | `[0.44, 0.42, 0.52]` | `-z`    |
| 5   | `[-0.22, -0.20, 0.48]` | `[0.42, 0.40, 0.52]` | `+z`    |

Shrub (`K = 4`; reaches `±x`, `+y`, `±z`):

| #   | `u`                    | `s`                  | Reaches    |
| --- | ---------------------- | -------------------- | ---------- |
| 0   | `[0, 0.06, 0]`         | `[0.64, 0.66, 0.64]` | —          |
| 1   | `[0.44, 0.12, 0.44]`   | `[0.56, 0.54, 0.56]` | `+x`, `+z` |
| 2   | `[-0.44, 0.02, -0.44]` | `[0.56, 0.52, 0.56]` | `-x`, `-z` |
| 3   | `[0.05, 0.48, -0.16]`  | `[0.44, 0.52, 0.44]` | `+y`       |

**Card placement (closed form, M-independent).** For card index `i` of a placement with `K` clusters and `N`
cards:

- `clusterIndex = i % K`; `shellIndex = Math.floor(i / K) % CANOPY_SHELL_COUNT`.
- Direction: `phi = i × CARD_ROTATION_STEP` (the existing golden angle `2.399963229728653`);
  `yNorm = 1 − 2 × fract(i × 0.6180339887498949)`; if `yNorm < -0.35` then `yNorm = -0.35`;
  `r = sqrt(1 − yNorm²)`; `d = (r cos phi, yNorm, r sin phi)`.
- `cardCenter = clusterCenter + (d ⊙ clusterRadii) × CANOPY_SHELL_RADIUS_FACTORS[shellIndex]`.
- Orientation: yaw `θ = fract(i × 0.7548776662466927) × 2π` (a second, independent golden-ratio sequence), then
  a tilt `τ = (h − 0.5) × 2 × CARD_TILT_MAX` about the card's local X axis, where `h` is the deterministic
  hash below. Quaternion = `Q_y(θ) · Q_x(τ)`.
- Scale: uniform `cardEdge`.
- Colour: `GREEN_CANOPIES[1]` (or `PINK_CANOPIES[1]` for the pink shrub variant) on `shellIndex === 0`;
  `GREEN_CANOPIES[0]` (or `PINK_CANOPIES[0]`) on every inner shell.

Because the direction, yaw, and tilt depend only on `i`, and never on `N`, **a higher tier strictly adds cards
in the directions already used by the lower tier and never moves an existing card.** Tier switching therefore
adds and removes outer cards without re-shuffling the crown.

**Deterministic hash (no `Math.random`, no `Math.sin` hashing).** `h` must come from a 32-bit integer hash of
`(MODEL_SEED[model], clusterIndex, i)` using only `Math.imul` and bit operations, so the result is bit-identical
on every JavaScript engine. The exact generator is:

```
let x = (MODEL_SEED[model] ^ Math.imul(clusterIndex + 1, 0x9e3779b1) ^ Math.imul(i + 1, 0x85ebca6b)) >>> 0;
x ^= x >>> 15; x = Math.imul(x, 0x2c1b3c6d) >>> 0;
x ^= x >>> 12; x = Math.imul(x, 0x297a2d39) >>> 0;
x ^= x >>> 15;
h = (x >>> 0) / 4294967296;
```

`MODEL_SEED = { oliveTree: 0x0240_0001, figTree: 0x0240_0002, shrubClump: 0x0240_0003 }`. A unit test must pin
`h` for a fixed `(model, clusterIndex, i)` triple to a literal, must assert `0 ≤ h < 1`, and must assert that
the same triple yields the same value on repeated calls.

**Core lumps.** One opaque smooth lump per cluster, using the shared `coreGeometry`
(`IcosahedronGeometry(1, 1)`, 80 triangles, smooth normals): position `clusterCenter`, uniform-per-axis scale
`clusterRadii × COMPOSITE_CORE_SCALE`, no rotation, colour `GREEN_CANOPIES[0]` (or `PINK_CANOPIES[0]` for the
pink shrub variant). Cores **receive** shadows and **do not cast** (§4.7).

**Envelope containment (hard, testable).** The composite must never exceed the model's canopy bounds, because
the §4.6 footprint guards and the TASK-021 hand-off are derived from `SOURCE_BOUNDS`. A unit test must build
the composite instance matrices for every model and every tier and assert:

- the axis-aligned bounding box of all card corners and core extents is **inside** `CANOPY_ENVELOPE[model]`
  within `1e-6` source units;
- the bounding-box top is **at least** `CANOPY_ENVELOPE[model].max[1] − 0.15` source units (the crown reaches
  the fitted height; the residual is the untitled/tilted card-reach spread);
- the bounding-box bottom is **at least** `CANOPY_ENVELOPE[model].min[1] − 1e-6`;
- `innerRadii` is strictly positive on every axis.

**Coverage proxy (authored, testable).** `coverage = N × 2 × CANOPY_CARD_EDGE_RATIO² / (4π)` must lie inside
`CANOPY_COVERAGE_BAND` for every model and tier (the two card quads of `createFoliageCardGeometry` are counted
separately). With the locked constants the values are tree `1.369 / 1.956 / 2.445` and shrub
`1.222 / 1.630 / 2.037`. This is an authored overdraw proxy in the sense of `cardAreaRatio`; it is **not** a GPU
measurement, and it does not replace the §4.12 frame-time gate. `MAX_CARD_AREA_RATIO` and
`MAX_NEAR_COMBINED_RATIO` in `foliage.ts` remain the **procedural-path** constants and are unchanged.

**Geometry reuse.** The composite uses `createFoliageCardGeometry()` **unchanged** — the existing two-quad
vertical cross, four triangles, full-atlas UVs. No new card geometry, no new core geometry, no new UV set, and
no `ensureMeshBoxUVs` call is introduced. The cross is chosen over a single quad precisely because a vertical
cross is never edge-on from any horizontal view direction, which is the first line of defence against the
billboard-flatness criterion of §4.9.

### 4.5 Hidden-canopy mechanism (static, probe-derived, no runtime mutation)

1. `glbModels.ts` must export
   `HIDDEN_CANOPY_MATERIALS: Readonly<Record<GLBModelKey, readonly string[]>>` with exactly
   `{ oliveTree: ['leaf'], figTree: ['leaf'], shrubClump: ['grass'] }` and an empty array for every other
   model, plus a pure `isHiddenCanopyMaterial(model: GLBModelKey, materialName: string | null): boolean`.
2. The set is **probe-derived, not heuristic**: every name must be the `materialName` of a mesh that
   `scripts/canopy-probe.mjs` classifies as canopy for the shipped file. `scripts/test-canopy-probe.mjs` must
   gain a case that reads the shipped `olive-tree.glb`, `fig-tree.glb`, and `shrub-clump.glb` and asserts that
   the probe's `canopy.materialNames` equals exactly `['leaf']`, `['leaf']`, and `['grass']` respectively, and
   that `cherry-tree-blossom.glb` still classifies `['blossom']` (unchanged control).
3. `InstancedGLB.buildResources` must **skip** every mesh whose source material name is hidden, before any
   batch, material clone, or depth material is created. The skip is evaluated once, when resources are built
   for a parsed source; there is no per-frame check, no `visible` mutation, no `layers` mutation, no geometry
   swap, and no `scale`-to-zero trick.
4. Hidden meshes must therefore create **no** `InstancedMesh`, upload **no** geometry, clone **no** material,
   and upload **no** texture. A test must assert that a hidden material name yields zero batches and that a
   visible material name yields exactly one batch per (geometry, material, role).
5. **No wasted texture upload.** `StagedGLB`'s `collectTextures` walks the whole parsed scene, including hidden
   meshes. Both selected models are safe (olive's two textures belong to `oak` and `stone`, fig's one texture
   belongs to `oak`, all visible), but the Implementer must assert and record that **every texture referenced
   by a hidden mesh is also referenced by a visible mesh**; if that ever fails, it is a finding, not a silent
   waste.
6. The hidden meshes remain in the shipped file and in the parsed scene graph; they are simply never
   instantiated. `docs/reviews/TASK-024/evidence.md` must record the per-model visible/hidden mesh and
   triangle split.

### 4.6 Placement map, fit, ground sink, and footprint guard

`TREES`, `BUSHES`, `createFoliageLayout`, the 4 Hz cadence, the threshold pairs `[10,20]/[15,30]/[20,40]/[25,50]`,
and the two-unit hysteresis remain authoritative. Authored positions, scales, rotations, and pink flags are
byte-identical. Only the model-key mapping and the fit constants change.

**Uniform fit with a world-space ground sink.** `computeFit(bounds, targetHeight, authoredScale = 1, sink = 0)`
keeps its current behaviour for `sink = 0` and, for `sink > 0`, becomes:

- `scale = targetHeight / (bounds.max[1] − bounds.min[1])`;
- `offsetX = −centerX · scale`, `offsetZ = −centerZ · scale`;
- `offsetY = −bounds.min[1] · scale − sink / authoredScale`;
- `finalHeight = targetHeight · authoredScale − sink`.

`placementMatrix` is unchanged, so the world sink after `offsetY · authoredScale` is exactly `sink` and the
model's lowest point lands at world `Y = −sink`. Static bounds are computed once per source; no per-frame
`Box3`, no non-uniform stretch, and no rotation change.

**Constants.**

- `FOLIAGE_TARGET_HEIGHT`: `cherryBlossom 3.6185` (unchanged), `shrubClump 0.915` (unchanged),
  `oliveTree 3.3825`, `figTree 2.80`. Both new values are TASK-023 §4.4's locked derivation and are reused by
  reference; they are not re-derived here.
- `FOLIAGE_GROUND_SINK` (new): `cherryBlossom 0`, `shrubClump 0`, `oliveTree 0.09`, `figTree 0.09`. The grass
  plane sits at `Y = −0.09`, so without a sink the new models would hover 0.09 units above the ground. Cherry
  and shrub are deliberately unchanged so the accepted cherry look and the shrub's existing grounding do not
  regress; their pre-existing 0.09 float stays a recorded limitation, out of scope.
- `SOURCE_BOUNDS.oliveTree` and `SOURCE_BOUNDS.figTree` are the §4.1 catalogue `boundingBox` values and must
  equal the intake-validated bounds.

**Placement table (the only mapping change).**

| `TREES` key  | Position X/Z  | Authored scale / rotation | Near model  | Base target | Final height (after sink) | Composite variant |
| ------------ | ------------- | ------------------------- | ----------- | ----------: | ------------------------: | ----------------- |
| `west-1`     | `-15.4, 3.8`  | `1.1 / 1.8`               | `oliveTree` |    `3.3825` |                `3.630750` | green             |
| `west-2`     | `-14.6, 12.4` | `1.25 / 0.9`              | `oliveTree` |    `3.3825` |                `4.138125` | green             |
| `east-1`     | `14.6, 0.8`   | `1.2 / 2.3`               | `figTree`   |    `2.8000` |                `3.270000` | green             |
| `east-2`     | `15.1, 12.2`  | `1.05 / 1.2`              | `figTree`   |    `2.8000` |                `2.850000` | green             |
| `north-east` | `5.2, -14.3`  | `1.15 / 2.9`              | `oliveTree` |    `3.3825` |                `3.799875` | green             |
| `north-west` | `-4.5, -14.6` | `1.25 / 0.2`              | `oliveTree` |    `3.3825` |                `4.138125` | green             |
| `south-west` | `-15.2, 17.8` | `1.2 / 2.2`               | `figTree`   |    `2.8000` |                `3.270000` | green             |

`cherry-west` (`cherryBlossom`, final `4.884975`) and `south-center` (`cherryBlossom`, final `3.618500`) are
unchanged and receive **no** composite. The seven `BUSHES` keep their authored positions, scales, rotations,
and pink flag; `bush-2` keeps the pink variant, and the composite honours `bushLeafVariant`.

**Footprint guard (hard, numeric, testable).** Because the composite is contained in the canopy bounds
(§4.4) and the canopy bounds equal `SOURCE_BOUNDS` for all three composite models, the TASK-023 §4.4 guards
apply unchanged. The Implementer must compute the fitted ground-footprint rectangle from the intake-validated
`SOURCE_BOUNDS` and assert, within `1e-3`:

- **G1** walkable intrusion depth into `WORLD_BOUNDS` (`±13.5`) on each axis `≤ 1.35` units. Locked results:
  olive `west-1` 0 / 0; `west-2` x `0.928` / z `1.181`; `north-east` z `1.299` (x 0); `north-west` z `1.181`;
  fig `east-1` x `0.653`; `east-2` x 0 / z `0.386`; `south-west` x `0.053`. Worst value `1.299`, margin `0.051`.
- **G2** clearance from the fitted footprint to the east road inner edge (`x = 16.9`) `≥ 0.25` units. Locked
  results: fig `east-1` `0.547`, fig `east-2` `0.266`; no olive placement comes within 9 units of that edge,
  and the closest olive footprint to any road band is `west-2` at `2.219` units from the south road inner edge
  (`z = 16.9`).
- **G3** no placement may be moved, rotated, rescaled, or re-keyed to satisfy G1/G2, and no collider may be
  added; trees are not colliders today and stay that way. Bush colliders in `world.ts` are untouched.

**Pre-authorized remedy (single, deterministic).** If the received bounds differ from §4.1 within the 0.01
`sizeMeters` tolerance such that G1 or G2 fails, or if the §4.9 walk-under check fails, the Implementer must
lower **that model's single base target** in `0.05` steps from the locked value until the guard passes, with
floors `oliveTree ≥ 2.90` and `figTree ≥ 2.60`, then re-derive every fit, final height, footprint number, and
evidence entry. Per-placement targets, composite geometry edits, collider changes, and model substitutions
are forbidden. If the floor is reached and the guard still fails, the task returns `BLOCKED`.

**Near-tier counts (unchanged partition).**

| Tier   | Near trees | cherry / olive / fig |          Near bushes | Mid trees        |
| ------ | ---------: | -------------------: | -------------------: | ---------------- |
| Low    |      0 GLB |            0 / 0 / 0 | 0 GLB (2 procedural) | procedural only  |
| Medium |          3 |            2 / 0 / 1 |                    7 | 6                |
| High   |          8 |            2 / 4 / 2 |                    7 | 1 (`south-west`) |
| Ultra  |          9 |            2 / 4 / 3 |                    7 | 0                |

Medium's single near broadleaf is `east-1` (fig); High's six are `west-1`, `west-2`, `east-1`, `east-2`,
`north-east`, `north-west`; Ultra adds `south-west`.

### 4.7 Materials, palette, and the cutout-shadow contract

**Composite cards.** The composite reuses the **existing staged `foliageCard` material instance** from
`Foliage.tsx` (`ParkedPBRMaterial` over `ASSET_ENTRIES.foliage` with
`propMaterialOptions('foliageCard', { resolution, anisotropy, color: '#ffffff' })`) and the **existing shared
`cardDepthMaterial`**. It creates **no** new material, **no** material clone, **no** new depth material, and
**no** new texture. Per-instance colour comes from `InstancedMesh.setColorAt` exactly as the procedural cards
do. The preset already provides `alphaTest: 0.45`, `side: DoubleSide`, metalness 0, roughness multiplier 1,
`envMapIntensity: 0.2`, and the clamped `[1,1]` foliage transform; nothing about it changes.

**Why no clone and no `shadowSide` mutation.** §2.5 proves that three 0.187 overwrites the custom depth
material's `side`, `alphaMap`, `alphaTest`, and `map` from the visible material. The visible card material
already has `side: DoubleSide` (so the effective shadow side is `DoubleSide`) and `alphaTest: 0.45`. Adding
`shadowSide` to the depth material alone would be inert, and setting `shadowSide` on the shared staged material
would mutate the accepted procedural card path. Therefore **no change is made**, and the §2.5 finding must be
recorded in the evidence with the file and line reference so a future agent does not "fix" a non-bug.

**Palette (locked).** Leaf tints come only from the existing arrays, by role:

| Variant               | Outer shell (`shellIndex === 0`) | Inner shells and core lumps   |
| --------------------- | -------------------------------- | ----------------------------- |
| tree green            | `GREEN_CANOPIES[1]` `#7fb36f`    | `GREEN_CANOPIES[0]` `#6fa564` |
| shrub green           | `GREEN_CANOPIES[1]` `#7fb36f`    | `GREEN_CANOPIES[0]` `#6fa564` |
| shrub pink (`bush-2`) | `PINK_CANOPIES[1]` `#f7c2cf`     | `PINK_CANOPIES[0]` `#f2a9bd`  |

No new colour literal and no new colour array is introduced. The outer shell takes the lighter entry and the
inner shells and cores the darker entry so the crown reads with depth under the unchanged sun and ACES pipeline.
The species read must stay broadleaf-green at plaza scale; the §4.9 gate judges it.

**Composite cores.** The cores reuse the existing `coreSurfaceMaterial` (`useStagedTint(gardenMaterial,
coreMaterial, '#ffffff')`) and the existing `coreGeometry`. `castShadow` is **false** and `receiveShadow` is
**true** for the core batch, so the canopy shadow comes only from the cutout cards and nothing double-darkens.
This mirrors the existing High/Ultra procedural rule ("near/mid cores are discarded from the shadow pass").

**Shadow roles for GLB meshes (locked).**

| Model / material            | Palette role | Shadow role        | Rationale                                                   |
| --------------------------- | ------------ | ------------------ | ----------------------------------------------------------- |
| `oliveTree` `oak`           | `bark`       | `cast`             | trunk                                                       |
| `oliveTree` `stone`         | `pavement`   | `receive-only`     | kerb ring, mirrors cherry `concrete` and paddock `turfDark` |
| `figTree` `oak`             | `bark`       | `cast`             | trunk                                                       |
| `shrubClump` `charcoal`     | `shrubWoody` | `cast` (unchanged) | existing role, not re-authored                              |
| `cherryBlossom` (all three) | unchanged    | unchanged          | accepted look, untouched                                    |

**Source-colour preservation for textured trunk materials (locked).** The two new models exist to deliver bark
detail, so a base-colour texture must never be multiplied by a palette tint. For `oliveTree` and `figTree`
only:

1. a material whose source has a base-colour texture keeps its source `color` factor and `map` unchanged;
2. a material without a base-colour texture takes the existing role colour from `PALETTE_MATERIALS[role]`;
3. `metalness` is forced to `0`;
4. `roughness` keeps the source factor when a roughness map exists, otherwise the role value (`0.85–1.0`);
5. `envMapIntensity` takes the role value (`0.2–0.25`);
6. `toneMapped` stays `true`, `emissive` is forced to black, and every material remains a
   `MeshStandardMaterial`;
7. source UVs, normals, `COLOR_0`, sRGB base colour, and linear data maps are preserved; no
   `ensureMeshBoxUVs` and no photographic bark/garden URL set is applied to GLB geometry.

The mechanism must be a per-model flag in `MODEL_ROLES` (`preserveSourceColorWhenTextured: true` for the two
new models, `false` for every existing model), consumed inside `paletteMaterial`. Cherry, shrub, lamps, swing,
seesaw, and flower beds must behave exactly as they do today. Without this flag, `paletteMaterial` would
multiply the 512² `wood` texture by `PALETTE_MATERIALS.bark` (`#7b5a43`) and crush the bark detail this task
ships.

**Alpha outcome.** Every material of both selected models is `OPAQUE` and both embedded WebP images report
`hasAlpha: false`. That is the OPAQUE branch: the evidence must state it explicitly, confirm the GLB MASK path
stayed implemented-but-unexercised, and state that the cutout shadows this task finally exercises come from the
**card** path, not from a GLB MASK material. `BLEND` is always rejected by the validator.

**Cutout-shadow requirement.** The composite card batch casts with `customDepthMaterial` set to the shared
`cardDepthMaterial`, and `receiveShadow` is true. Screenshots from **two horizontal directions** on High and
Ultra must show cutout leaf shadows with no opaque-card rectangles, no halo, no double shadow, no old
core/card shadow, no acne, and no floating canopy. The renderer shadow bias, normal bias, map size, and frustum
are unchanged. A near GLB plus its composite replaces the corresponding procedural core/card instances in both
the main and shadow passes; the old Medium proxy and High/Ultra cards must not be submitted for that placement.

### 4.8 Shrub composite (second composite, locked)

The shrub is in scope per §2.4. Its composite uses:

- the shipped `shrub-clump.glb` unchanged, with `grass` **hidden** and `charcoal` (12 triangles) visible;
- `CANOPY_ENVELOPE.shrubClump` as in §4.4;
- `CANOPY_CARD_EDGE_RATIO.shrubClump = 0.40`, `K = 4`, `CANOPY_CARD_COUNTS.shrub = { medium: 48, high: 64,
ultra: 80 }`;
- the green palette pair for six placements and the pink pair for `bush-2`, honouring `bushLeafVariant`;
- `FOLIAGE_TARGET_HEIGHT.shrubClump = 0.915` and `FOLIAGE_GROUND_SINK.shrubClump = 0`, both unchanged, so the
  shrub's existing 0.09 float is preserved as a recorded limitation and no accepted shrub behaviour regresses.

The shrub has no trunk mesh, so the composite is canopy-only over the visible ground disc. There is no
"trunkless canopy" risk for the shrub because the ground disc and the composite are gated by the same
readiness signal (§4.10).

If the §4.9 gate shows the shrub composite reading worse than the current shrub at default zoom, the shrub
composite is **removed** from scope by the single pre-authorized remedy of §13 (restore `grass` to the visible
set and unmount its composite instances), the shrub file is unchanged, and the budget tables of §4.11 are
re-derived without the shrub composite. That remedy does not apply to the trees: a tree gate failure is
`BLOCKED`.

### 4.9 Close-up visual-fit gate (the defect that spawned this task group)

The TASK-019 gate judged canopy quality at default isometric zoom and let a faceted blob pass. TASK-023's gate
is judged at character-relative close-up first, and TASK-024 keeps that rigor and adds the composite-specific
criteria.

**Capture protocol.** 1440×900 CSS, DPR 1, frozen clock 26.944444 s, identical room and camera state, HUD
hidden, for every framing below; matched **before** and **after** pairs:

1. **Close-up crop (primary, "~2 m").** The local avatar stands `2.0` units from the trunk on the plaza side of
   the tree (the side facing `WORLD_BOUNDS`); the camera keeps the default isometric angle `[23, 27, 23]` and
   is zoomed so the fitted tree height occupies at least 60 % of the 900 px viewport height. One capture per
   olive placement, per fig placement, and per shrub placement class (one green, one pink), plus one per model
   in the DEV asset probe. The actual zoom and measured occupancy must be recorded, because TASK-023's
   evidence records a zoom figure that is not reproducible from its own 60 % rule.
2. **Mid-distance crop ("~10 m").** The avatar stands `10.0` units from the trunk on the plaza side at the
   **default** production zoom (`zoom: 48`), same camera angle. One capture per species.
3. **Default isometric zoom**, whole scene, all four tiers.
4. **Mobile 390×844**, High, ES and EN.
5. **Shadow directions.** Two horizontal camera directions on High and Ultra — the default `[23, 27, 23]` and
   the opposite corner `[-23, 27, -23]` — each showing the near canopy's ground shadow. The shipped camera is
   not changed; the mechanism used to produce the second direction must be DEV-only or an out-of-repository
   judgement harness, and must be recorded.
6. **Low-sun judgement capture.** One out-of-repository capture with the directional light lowered to an
   elevation of 20° (the shipped sun is at `[14, 22, 10]`, elevation ≈ 52°), reproducing the production fit,
   palette, materials, camera direction, and DPR, to prove the no-billboard criterion at a low sun angle. It is
   a judgement harness, not a product screenshot, and it must never change shipped lighting.

**Reference images.** Every framing needs a matched pair against **both**:

- `docs/reviews/TASK-023/visual-fit/paddock-closeup-before.png` and
  `paddock-default-zoom-before.png` — the reported defect; and
- the **current procedural near look**, captured in-app by blocking the near GLB requests at the same framing
  (the §4.13 drill produces exactly this state).

**Pass criteria — every one must hold for the trees and for the shrub:**

- the canopy reads as **leaves**, not as flat facets and not as a single flat billboard: explicitly, no
  flat-shaded polygon larger than roughly 0.5 units may be readable in the canopy at the close-up crop, and
  the paddock's faceted silhouette must not reappear;
- at the ~2 m and ~10 m views the crown reads as **layered volumes**: at least three distinguishable depth
  shells, and no view direction in which a single card plane dominates the silhouette;
- **no billboard flatness head-on at low sun angles** (capture 6 and the two directions of capture 5);
- the trunk is **grounded**: no visible gap between the model's lowest point and the ground surface, no
  floating kerb ring, and no sunk trunk beyond the §4.6 sink;
- **proportions**: the visible tree top is within `0.18` world units **below** the §4.6 final height and never
  above it; the composite's footprint never exceeds the fitted footprint;
- **walk-under check:** with the avatar at the nearest walkable point (bounds edge minus `PLAYER_RADIUS`),
  the kerb ring or collar must not read as an obstacle the avatar clips through; if it does, the §4.6 remedy
  applies;
- palette consistency against the warm palette (`#8cb873` grass, `GREEN_CANOPIES`, the 1K HDRI, ACES): a
  rejection requires a recorded reason (neon saturation, grey-brown foliage, or a colour that fights the
  plaza);
- **no regression at default zoom:** the composite near tree must not read as flatter, noisier, more
  transparent, less saturated, or less readable than the current procedural near tree at default isometric
  zoom, and the plaza as a whole must not look worse than the TASK-016-era procedural near trees;
- no missing texture, magenta material, alpha halo, z-fighting, double-darkened shadow, floating or sunk
  origin, source-pit obstruction, or visible near/mid/far oscillation inside the hysteresis band;
- cutout shadows are correct from both directions of capture 5;
- a model that only looks acceptable at the default zoom **fails**.

**Outcomes.** Per-model pass/fail with the paired images and a written reason is recorded in
`docs/reviews/TASK-024/source-selection.json` under `visualFit`, and in `docs/reviews/TASK-024/evidence.md`.
The Implementer records; the independent Reviewer confirms each outcome. A **tree** failure returns `BLOCKED`
to the Orchestrator. There is no "ship anyway" path and no fallback to the retired paddock model. The single
pre-authorized remedy ladder for a composite-tuning failure is §13: `COMPOSITE_CORE_SCALE` may be moved in
`0.06` steps inside `[0.44, 0.80]`, and the olive `stone` kerb ring may be added to
`HIDDEN_CANOPY_MATERIALS.oliveTree` if and only if the walk-under check fails. Every ladder step must be
recorded and must re-run the complete capture set.

### 4.10 LOD, tiers, readiness coupling, and the fallback invariant

**Tier policy (locked).**

| Tier   | Near trees                                              | Near bushes                  | Mid/far    | GLB requests | Composite instances |
| ------ | ------------------------------------------------------- | ---------------------------- | ---------- | -----------: | ------------------: |
| Low    | procedural only, unchanged                              | procedural only, unchanged   | procedural |        **0** |               **0** |
| Medium | trunk GLB + composite, `84` cards / `6` cores per tree  | disc + composite, `48` / `4` | procedural |            3 |                 yes |
| High   | trunk GLB + composite, `120` cards / `6` cores per tree | disc + composite, `64` / `4` | procedural |            3 |                 yes |
| Ultra  | trunk GLB + composite, `150` cards / `6` cores per tree | disc + composite, `80` / `4` | procedural |            3 |                 yes |

The three GLB requests on Medium+ are `cherry-tree-blossom.glb`, `olive-tree.glb`, `fig-tree.glb`, plus
`shrub-clump.glb` — i.e. the same four requests the merged build already makes, with `paddock-tree.glb`
replaced by the two new files. Mid and far are the **unchanged** procedural path at every tier. Thresholds and
hysteresis are untouched.

**Readiness coupling (the invariant that makes a blocked asset safe).** The trunk and its composite must appear
in the **same React commit**. `Foliage.tsx` must therefore gate `onModelReady(model, true)` on **both** the
parsed GLB and the staged composite materials:

- `Foliage.tsx` computes `compositeMaterialsReady = cardMaterial !== null && gardenMaterial !== null` and
  passes it to `GLBFoliage` together with `readyModels`.
- `GLBFoliage` keeps a local `parsed` set fed by `StagedGLB`'s `onReady` / `onError`, and a single effect that
  calls `onModelReady(model, ready)` where
  `ready = parsed.has(model) && (!COMPOSITE_MODELS.has(model) || compositeMaterialsReady)`.
  `COMPOSITE_MODELS = { oliveTree, figTree, shrubClump }`; `cherryBlossom` is unaffected and keeps its current
  GLB-only readiness.
- The existing mount/unmount `onModelReady(model, false)` resets are preserved.
- The composite component reads the same `readyModels` set, so on the commit where the procedural subtree is
  removed, the trunk batches and the composite instances are written together.

**Invariant (hard).** For every composite model, the rendered state is always one of: procedural subtree only,
or trunk + composite together. **Never** a trunk without a canopy and **never** a composite without its trunk
or ground disc. The blocked-asset drill (§4.13, AC-14) proves it.

**Composite batching (locked).** One `InstancedMesh` for **all** composite cards across every model and
variant, and one `InstancedMesh` for **all** composite core lumps. Both reuse the existing `cardGeometry` and
`coreGeometry` and the existing materials, so the composite adds exactly **three draw calls** to a frame in
which every near placement is active: cards main, cards shadow, cores main. Instances from different models and
variants share a batch because geometry and material are shared and colour is per instance. Capacity is
allocated once at the **Ultra maximum** on every Medium+ tier (`1,610` cards, `70` cores), so a tier switch
never remounts the batch and only changes `count`. Matrices, colours, `count`, `visible`, and
`computeBoundingSphere()` are written only on readiness, LOD, or tier changes — never per frame.

**Cherry unchanged.** `cherryBlossom` keeps its three batches, its roles, its `3.6185` target, its `0` sink, its
`2 × 3` capacity, and its absence from `HIDDEN_CANOPY_MATERIALS` and `COMPOSITE_MODELS`. `cherry-west` and
`south-center` must show only the cherry GLB at near, exactly as today.

**Staged readiness and cache lifetime.** `StagedGLB`, `AssetBoundary`, and `useAssetGLTF` are reused unchanged:
the exact procedural subtree for a placement stays attached during loading and after an error, readiness is
reported only after every source texture is uploaded through `gl.initTexture`, failures are scoped per model,
there is no retry loop, and `disposeAssetCache` remains a retirement operation. A failed olive, fig, or shrub
load falls back to the **existing procedural near geometry** for that placement — never to a removed paddock
model, never to a canopyless trunk, and never to a trunkless canopy.

### 4.11 Re-derived geometry, draw-call, texture, resource, and byte arithmetic

All figures are conservative **whole-frame** values: one main pass plus one directional shadow pass, every
visible GLB mesh treated as a caster unless its role is `receive-only`.

**Per-placement unit costs.**

| Item                                                                               | Main tris | Shadow tris | Whole frame |
| ---------------------------------------------------------------------------------- | --------: | ----------: | ----------: |
| `oliveTree` trunk-only (`oak` 150 cast + `stone` 252 receive-only)                 |       402 |         150 |     **552** |
| `figTree` trunk-only (`oak` 126 cast)                                              |       126 |         126 |     **252** |
| `shrubClump` ground disc (`charcoal` 12 cast)                                      |        12 |          12 |      **24** |
| Removed `paddockTree` (`timber` 80 + `green` 256 cast, `turfDark` 12 receive-only) |       348 |         336 |     **684** |
| Removed `shrubClump` (`grass` 190 + `charcoal` 12, both cast)                      |       202 |         202 |     **404** |
| Composite cards, per placement, `N` cards                                          |       4 N |         4 N |     **8 N** |
| Composite cores, per placement, `K` clusters                                       |      80 K |           0 |    **80 K** |

**Triangles (whole frame).**

| Tier   | Post-TASK-019 measured | Removed | Added trunks | Added cards | Added cores |   Delta | Conservative expected |        Hard cap |
| ------ | ---------------------: | ------: | -----------: | ----------: | ----------: | ------: | --------------------: | --------------: |
| Low    |                177,654 |       0 |            0 |           0 |           0 |       0 |           **177,654** | 177,654 (exact) |
| Medium |              1,020,307 |   3,512 |          420 |       3,360 |       2,720 |  +2,988 |         **1,023,295** |       1,023,295 |
| High   |              1,018,319 |   6,932 |        2,880 |       9,344 |       5,120 | +10,412 |         **1,028,731** |       1,028,731 |
| Ultra  |              1,019,235 |   7,616 |        3,132 |      12,880 |       5,600 | +13,996 |         **1,033,231** |       1,033,231 |

Removed: Medium `684 + 7×404`; High `6×684 + 7×404`; Ultra `7×684 + 7×404`. Added cards: Medium
`8×84 + 7×8×48`; High `6×8×120 + 7×8×64`; Ultra `7×8×150 + 7×8×80`. Added cores: tree `6×80 = 480`,
shrub `4×80 = 320`.

The cap equals the conservative expected value, so the actual count must be lower or equal; the `receive-only`
kerb role and any receive-only collar can only reduce it. Whole-frame deltas are **+0.29 %** on Medium,
**+1.02 %** on High, and **+1.37 %** on Ultra.

**Honest note on the TASK-019 caps.** TASK-019's own Ultra cap was `1,029,749`; this task's re-derived Ultra
cap is `1,033,231`, i.e. **3,482 triangles (0.34 %) above the TASK-019 cap**. TASK-019's caps are superseded
for this task exactly as TASK-023 §4.8 superseded them, because the composite's card and core triangles are new
geometry that did not exist when those caps were derived. The binding constraints are the §4.12 frame-time
gates and the hard caps above. TASK-021's baseline amendment must consume the new caps, not the TASK-019 ones.

**Draw calls (whole frame).** Batches are per source geometry + material + role, never per placement.

| Tier   | Measured baseline | Baseline foliage batches | New foliage batches |  Expected |    Hard cap |
| ------ | ----------------: | -----------------------: | ------------------: | --------: | ----------: |
| Low    |               942 |                        — |                   — |   **942** | 942 (exact) |
| Medium |             1,513 |                       14 |                  12 | **1,511** |       1,512 |
| High   |             1,506 |                       14 |                  15 | **1,507** |       1,508 |
| Ultra  |             1,503 |                       14 |                  15 | **1,504** |       1,505 |

Baseline foliage batches are cherry `3 main + 2 shadow`, paddock `3 main + 2 shadow`, shrub `2 main + 2
shadow` = 14. New batches are cherry `5` (unchanged), olive `2 main + 1 shadow = 3`, fig `1 main + 1 shadow =
2`, shrub `1 main + 1 shadow = 2`, composite cards `1 main + 1 shadow = 2`, composite cores `1 main = 1`. On
Medium the olive batches have no active placement, are `visible = false`, and contribute **zero** calls, so
Medium drops by two. The cap is the expected value plus one call of capture headroom; a measured count above
the expected value must be explained in the evidence.

**Textures.** Paddock has zero textures, so its removal frees none. The two models add **3 unique textures**
(olive `wood` 512², olive `concrete` 512², fig `wood` 512²), each validated ≤ 1024 per axis. The
`estimateTextureBytes` formula is `ceil(w × h × 4 × 4/3)`, so the increment is
`3 × ceil(512 × 512 × 4 × 4/3) = 3 × 1,398,102 =` **4,194,306 B**.

- `GLB_TEXTURE_BUDGET_BYTES` becomes **4,194,306** (asserted as `3 * Math.ceil(512 * 512 * 4 * (4 / 3))`).
- `TEXTURE_STEADY_BOUND_BYTES` becomes `178,957,012 + 4,194,306 =` **183,151,318**.
- `LOW_TEXTURE_BASELINE_BYTES` stays **144,354,004**.
- TASK-019's outer bound **196,782,804 B** stays a hard ceiling that must not be exceeded.
- The transient allowance is the matched baseline + 4,194,306 B.
- Unique GLB textures become **6** (3 existing + 3 new).
- **Zero new foliage/garden textures.** The composite reuses `ASSET_ENTRIES.foliage` and
  `ASSET_ENTRIES.garden`, and both resolve to their single `512` variant at every tier: `resolutionForTextureScale`
  returns `'1k'` on Medium+, and `selectTextureVariant` falls back to the only available variant. A test must
  assert that the resolved variant is `'512'` for `textureScale` `0.5` **and** `1.0`, so no 1K foliage file, no
  duplicate set, and no new texture byte can appear.

**Resources.**

- Unique source geometries: `28 − 3 (paddock) + 2 (olive oak, stone) + 1 (fig oak) =` **28**; the composite adds
  **0** because it reuses `cardGeometry` and `coreGeometry`. Ceiling stays **28**.
- Non-depth material variants: `25 − 3 + 2 + 1 =` **25**; the composite adds **0** because it reuses the staged
  card and core materials. Ceiling stays **25**.
- Unique GLB textures: **6**.
- Instance-matrix storage at maximum authored capacity, allocated at the Ultra maximum on every Medium+ tier:
  cherry `2×3 = 6`, olive `4×2 = 8`, fig `3×1 = 3`, shrub `7×1 = 7`, lamps `4×2 = 8`, beds `4×6 = 24` → **56**;
  composite cards `7×150 + 7×80 =` **1,610**; composite cores `7×6 + 7×4 =` **70**; total `1,736 × 64 =`
  **111,104 B**. `INSTANCE_CAPACITY` gains `compositeCards: 1_610` and `compositeCores: 70` so the existing
  single formula still produces `INSTANCE_MATRIX_BYTES = 111_104`.
- Instance-colour storage for the composite: `(1,610 + 70) × 12 =` **20,160 B**, exported as
  `COMPOSITE_INSTANCE_COLOR_BYTES` and asserted by test. The pre-existing procedural instance-colour storage
  (90 clusters × 12 B = 1,080 B) is unchanged and outside this constant.
- Per-tier written card counts: Medium `7×84 + 7×48 = 924`; High `7×120 + 7×64 = 1,288`; Ultra `1,610`.
- `PLACEMENT_CAPACITY`: `oliveTree { green: 4, pink: 0 }`, `figTree { green: 3, pink: 0 }`,
  `shrubClump { green: 6, pink: 1 }` (unchanged), `paddockTree` removed.
- Zero `AnimationMixer` instances; both sources ship no animations.

**Bytes and inventory (branch A, locked).**

| Quantity                 |                              Value |
| ------------------------ | ---------------------------------: |
| `BASELINE_BYTES`         |                         16,524,878 |
| Removed paddock          |                            −19,572 |
| Added olive + fig        |                           +245,664 |
| Completion total         |                     **16,750,970** |
| Net increase             |                       **+226,092** |
| `MAX_NET_INCREASE_BYTES` |                          4,194,304 |
| `EFFECTIVE_TOTAL_BYTES`  |                     **20,719,182** |
| `MAX_TOTAL_BYTES`        |                         24,718,396 |
| Completion file count    |                             **76** |
| `TASK_024_FOLIAGE_CAP`   |                        **409,300** |
| `TASK_019_PROPS_CAP`     |                 87,820 (unchanged) |
| Per-file caps            | olive 166,084 / fig 79,580 / 5 MiB |

**Retirement branches (both stated, branch A locked).**

| Branch         | Condition                                                                    |            File count |                                               Total bytes |          Net | Foliage cap |
| -------------- | ---------------------------------------------------------------------------- | --------------------: | --------------------------------------------------------: | -----------: | ----------: |
| **A (locked)** | olive + fig replace paddock in **all seven** near broadleaf placements       | `75 − 1 + 2 =` **76** | `16,524,878 − 19,572 + 166,084 + 79,580 =` **16,750,970** | **+226,092** | **409,300** |
| B1             | paddock kept in at least one near placement, both new trunks ship            |         `75 + 2 =` 77 |                       `16,524,878 + 245,664 =` 16,770,542 |     +245,664 |     428,872 |
| B2             | paddock kept, **no** new trunk ships (composite over the paddock trunk only) |                    75 |                                    16,524,878 (unchanged) |            0 |     183,208 |
| B3             | paddock kept, olive only                                                     |         `75 + 1 =` 76 |                       `16,524,878 + 166,084 =` 16,690,962 |     +166,084 |     329,720 |

Branch A is locked because §4.1's evidence shows the paddock trunk is strictly worst and because both selected
trunks cover all seven placements. Branches B1–B3 exist only so that a future task that reverses this decision
has the arithmetic; they are **not** pre-authorized.

**Paddock retirement contract (branch A).** `paddock-tree.glb` must be absent from the shipped product at
completion:

1. delete `apps/web/public/assets/models/foliage/paddock-tree.glb`;
2. remove the `paddockTree` entry from `assetManifest.ts` (`ASSET_ENTRIES`, `ALL_ASSET_ENTRIES`,
   `ASSET_MANIFEST.foliage`, `ASSET_PATHS`) and from `glbModels.ts` (`GLBModelKey`, `GLBFoliageModelKey`,
   `SOURCE_BOUNDS`, `FOLIAGE_TARGET_HEIGHT`, `FOLIAGE_GROUND_SINK`, `TREE_MODEL_MAP`, `INSTANCE_CAPACITY`,
   `PLACEMENT_CAPACITY`, `MODEL_ROLES`), from `GLBFoliage.tsx` (`MODEL_PATHS`, `MODELS`), and from the DEV
   `AssetProbe.tsx` factories;
3. remove the shipped paddock row from `THIRD_PARTY_NOTICES.md` and add one retirement sentence naming the slug
   and TASK-024; the file must not contain the string `paddock-tree.glb`;
4. `docs/reviews/TASK-024/asset-provenance.json` and `source-selection.json` record the supersession;
   `docs/technical/assets-licensing.md` records it in the current inventory;
5. `docs/reviews/TASK-019/**`, `docs/specs/TASK-019-glb-foliage-props.md`, and `docs/tasks/TASK-019.md` are
   **untouched historical evidence** and keep recording the paddock model as an accepted TASK-019 asset. The
   verifier must keep validating that historical record while asserting the retired file and manifest entry are
   absent;
6. the intake allowlist keeps the TASK-019 paddock record only inside the `task019` set so TASK-019 evidence
   stays reproducible; a `task024` run can never download or write it.

### 4.12 Performance and frame-time requirements

- Medium after median average FPS **≥ 30**.
- Against a **fresh three-run matched baseline at the branch-cut commit** (post-TASK-019, same host, browser,
  GPU, load, camera, room state, traffic phase; `--require-hardware`, integrated adapter, 1440×900 CSS,
  DPR 2, existing walk/chat/zoom scenario): Medium/High/Ultra `Δ` average frame **≤ +4.5 ms** and `Δ` p50
  **≤ +4.5 ms**; Medium `Δ` p95 **≤ +4.5 ms**. Historical TASK-019 after-numbers are **not** a substitute for a
  fresh baseline.
- Low: after median average FPS ≥ baseline, p50 ≤ baseline, p95 ≤ baseline, with exact counters and zero GLB
  requests. A Low regression is not absorbed by the 4.5 ms allowance.
- No new console error on any tier. Pre-existing High/Ultra absolute FPS limits are reported, not claimed as
  60 fps.
- Screenshots are never FPS proof. Raw hardware JSON, renderer/canvas strings, Chromium version, flags, dates,
  scenario, frame counts, and console errors must be saved; a contaminated run is disclosed and the complete
  affected pair is rerun.

### 4.13 Reliability, lifecycle, and blocked-asset drills

- A failed, corrupt, or blocked `olive-tree.glb`, `fig-tree.glb`, or `shrub-clump.glb` shows its local
  procedural subtree on the first and every subsequent frame. No blank plaza, null fallback, magenta
  placeholder, duplicate procedural + GLB submission, indefinite Suspense, or unbounded request/retry.
- The drills must cover, per model: blocked on cold load; blocked during a mid-play LOD or tier crossing; and
  a corrupt GLB served in another run. Each drill must capture continuous frames and the request/console log,
  then restore and cross out/in again.
- The drill must prove the §4.10 invariant explicitly: at no captured frame does a trunk appear without its
  composite, or a composite without its trunk/disc.
- Context restoration and forced cache re-suspension retain HUD, room, and canvas. The render-stability probe
  derives its paths from `ALL_ASSET_ENTRIES`, so the two new models participate automatically.
- After 20 Low↔Ultra swaps, ten probe cycles, five canvas remounts, and one forced context loss/restoration,
  settled estimates and matrix storage return to the same values with no monotonic growth.

## 5. Non-functional requirements

- **Zero cost and no new dependencies.** React/TypeScript/Three/R3F as already approved; Node 24 built-ins for
  intake. No npm/package/lockfile change, no account, API key, paid asset, paid trial, card, Git LFS,
  transcoder, decoder, CDN service, or new provider. Two credential-free, task-scoped downloads, both already
  cached with verified hashes.
- **No runtime third-party network.** Both files ship under `apps/web/public/assets/models/foliage/` and load
  same-origin. Catalogue/CDN URLs occur only in this specification, provenance, notices, and the opt-in
  downloader. Runtime, build, CI, containers, and smoke tests never contact 3DAssets.dev.
- **Performance.** The §4.11 triangle, draw-call, texture, resource, and byte ceilings are hard caps, not
  targets; a count above the applicable cap fails even if another subsystem regressed enough to hide it in an
  average. Low must stay exactly 942 calls / 177,654 triangles / 144,354,004 B with zero GLB requests.
- **Frame time.** §4.12, against a fresh matched post-TASK-019 baseline.
- **Reliability.** §4.13.
- **Determinism.** Intake order is the §4.1 table order; output names, hashes, and provenance are reproducible
  from the same received bytes; instance order follows `TREES` then `BUSHES`; role maps, hidden sets, cluster
  tables, and card counts are explicit literals. The composite arrangement is closed-form and bit-exact (§4.4):
  no `Math.random`, no `Math.sin`-based hashing, no per-frame `Box3`, no runtime source selection, no React
  world-state write, and no new socket or UI state.
- **No per-frame React state.** The composite writes instance matrices and colours only on readiness, LOD, or
  tier changes. The 4 Hz LOD sampler stays ref-based.
- **Cross-platform.** Commands work from the repository path containing spaces on Node 24+. Cache paths are
  caller-selected external paths, never embedded absolute paths. LF text files, atomic writes, strict
  TypeScript, no browser-only import in Workers or shared packages.
- **Visual accuracy.** Authored layout, palette roles, warm sun/cool fill, 1K HDRI, ACES pipeline, controlled
  saturation, and stylized-realism proportions are preserved. No logo, branded sign, copied composition,
  photoreal/horror character, gritty source, new building/ground/road model, or starter scene is admitted.
- **Accessibility and i18n.** No player-facing control or copy is added, so no new i18n key is required.
  Spanish remains the default and English complete; `document.lang`, the document title, HUD accessibility,
  44 px targets, live regions, and reduced-motion behaviour are unchanged. Development-only English diagnostic
  text is not player copy.
- **Security.** No client input, server endpoint, room admission, position, economy, inventory, ownership,
  reward, database, or RLS contract changes. `PROTOCOL_VERSION` remains 1. Static decorative geometry has no
  server-authority implication.
- **Maintainability and reviewability.** Pure envelope/cluster/count/hash/fit/LOD/role/budget helpers keep
  narrow unit tests; the intake utility keeps offline negative/positive tests with sockets disabled; evidence
  includes exact files, commands, results, screenshots, hashes, dates, counters, raw benchmark JSON, and
  limitations.
- **No rule weakening.** No lint, test, docs, format, or verifier rule is added, skipped, relaxed, or deleted
  to obtain a pass; the only verifier changes are the new constants, the TASK-024 decision loader, the
  retirement assertions, and the new caps.

## 6. Out of scope

- Cherry models, park props, benches, lamps, flower beds, swing, seesaw, and every non-foliage subsystem.
- TASK-021 ground/road modules and TASK-022 buildings or plaza re-layout; mid/far procedural canopy fidelity;
  new animation systems; sky, HDRI, lighting, exposure, post-processing, DPR, tier, or shadow-map changes; any
  change to the shipped sun direction or shadow frustum.
- Any placement, collider, seat, navigation, pathfinding, movement, interactable, point-light, or
  server-authoritative change; `world.ts`, `interactables.ts`, `pathfinding.ts`, protocol, database, and RLS
  are untouched.
- Character models/materials/animations, NPCs, avatars, Mixamo, HUD copy/layout, locale dictionaries, chat,
  room admission, economy, inventory, rewards, persistence.
- Wind, sway, or any animation of the composite cards; a second leaf texture; a new leaf atlas; a 1K or 2K
  foliage variant; a different card geometry; a different core geometry.
- Geometry decimation, mesh stripping, GLB rewriting, Draco, Meshopt, KTX2/Basis, texture transforms,
  material extensions, 2K/4K textures, runtime quantization or transcoding, catalogue crawling/mirroring,
  accounts/uploads/writes, and unlisted asset substitutions.
- The pre-existing 0.09-unit float of the cherry model and the shrub (recorded as a limitation).
- Deployment, production provider configuration, R2/CDN additions, CI provider calls, new workflows, or claims
  that 3DAssets.dev rate limits or uptime are guaranteed.
- The interim hotfix offered to the user on 2026-12-10 (reverting broadleaf near placements to procedural cards
  on `main`); if approved it is a separate `fix/` branch outside this group.

## 7. Affected modules and files

### New files

| Path                                                                                             | Purpose                                                                                                 |
| ------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------- |
| `apps/web/public/assets/models/foliage/olive-tree.glb`                                           | Validated olive derivative, shipped byte-identical; trunk + kerb visible, canopy hidden                 |
| `apps/web/public/assets/models/foliage/fig-tree.glb`                                             | Validated fig derivative, shipped byte-identical; trunk visible, canopy hidden                          |
| `apps/web/src/game/scene/canopyComposite.ts`                                                     | Pure envelope, cluster, card, core, hash, count, and coverage helpers (§4.4)                            |
| `apps/web/src/game/scene/canopyComposite.test.ts`                                                | Envelope, containment, determinism, count, coverage, and hash tests                                     |
| `apps/web/src/game/scene/CompositeCanopy.tsx`                                                    | The two shared composite batches, gated by `readyModels` and `near` (§4.10)                             |
| `docs/reviews/TASK-024/evidence.md`                                                              | Commands, results, probe tables, budget arithmetic, deviations, measurements, and limitations           |
| `docs/reviews/TASK-024/source-selection.json`                                                    | Two accepted trunk candidates, the `36824` rejection, the shrub decision, visual-fit, retirement record |
| `docs/reviews/TASK-024/asset-provenance.json`                                                    | Received/derivative provenance, `hiddenMaterials`, `compositeCanopyBounds`, `retirements`               |
| `docs/reviews/TASK-024/review.md`                                                                | Independent review against every AC                                                                     |
| `docs/reviews/TASK-024/visual-fit/**`, `manual/**`, `blocked/**`, `counters/**`, `benchmarks/**` | Gate pairs, manual desktop/mobile captures, drill frames, counter JSON, raw benchmark JSON              |

### Modified files

| Path                                              | Change                                                                                                                                                                                                                                                                                                                                           |
| ------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `scripts/prepare-glb-foliage-props.mjs`           | `TASK_024_ASSETS`, `ASSETS_BY_SET.task024`, generic `--set` errors, `assertEvidencePathForSet` for TASK-024, `hiddenMaterials` / `compositeCanopyBounds` recording                                                                                                                                                                               |
| `scripts/test-prepare-glb-foliage-props.mjs`      | New offline cases for the `task024` set, three-way cross-set refusal, evidence-path refusal, task023/task024 field parity, hidden-set recording; all 24 existing pass                                                                                                                                                                            |
| `scripts/test-canopy-probe.mjs`                   | New case asserting the probe's canopy material names equal the shipped hidden sets for olive, fig, shrub, and the unchanged cherry control                                                                                                                                                                                                       |
| `scripts/verify-assets.mjs`                       | `BASELINE_BYTES 16_524_878`, `EFFECTIVE_TOTAL_BYTES 20_719_182`, TASK-024 decision/provenance loader, retirement absence assertions, 76-file inventory, `TASK_024_FOLIAGE_CAP 409_300`, per-file caps, hidden-set assertions                                                                                                                     |
| `apps/web/src/game/scene/glbModels.ts`            | Remove `paddockTree`; add `oliveTree`/`figTree` keys, `SOURCE_BOUNDS`, `CANOPY_ENVELOPE`, `HIDDEN_CANOPY_MATERIALS`, `isHiddenCanopyMaterial`, `COMPOSITE_MODELS`, `FOLIAGE_TARGET_HEIGHT`, `FOLIAGE_GROUND_SINK`, `computeFit(..., sink)`, `TREE_MODEL_MAP`, capacities, roles, `preserveSourceColorWhenTextured`, composite constants, budgets |
| `apps/web/src/game/scene/glbModels.test.ts`       | Mapping, fit, sink, final heights, footprint guards, hidden set, envelope, budgets, colour-preservation flag                                                                                                                                                                                                                                     |
| `apps/web/src/game/scene/InstancedGLB.tsx`        | Skip hidden canopy meshes in `buildResources`; apply `preserveSourceColorWhenTextured` in `paletteMaterial`                                                                                                                                                                                                                                      |
| `apps/web/src/game/scene/GLBFoliage.tsx`          | `MODEL_PATHS`/`MODELS` swap, sink-aware `computeFit`, parsed-set + `compositeMaterialsReady` readiness coupling                                                                                                                                                                                                                                  |
| `apps/web/src/game/scene/Foliage.tsx`             | Compute and pass `compositeMaterialsReady` and `readyModels`; mount `CompositeCanopy` on Medium+ only                                                                                                                                                                                                                                            |
| `apps/web/src/game/loaders/assetManifest.ts`      | Remove `PADDOCK_TREE`; add `OLIVE_TREE`/`FIG_TREE` through a task-parameterized agent-api factory                                                                                                                                                                                                                                                |
| `apps/web/src/game/loaders/assetManifest.test.ts` | 76 unique paths, new entries, paddock absence, resolved `512` foliage/garden variant at every texture scale                                                                                                                                                                                                                                      |
| `apps/web/src/game/dev/AssetProbe.tsx`            | Replace the paddock probe factory with olive, fig, and shrub factories that also mount the composite; remain DEV-only                                                                                                                                                                                                                            |
| `apps/web/src/game/dev/renderStats.test.ts`       | New `TEXTURE_STEADY_BOUND_BYTES`, `GLB_TEXTURE_BUDGET_BYTES`, `INSTANCE_MATRIX_BYTES`, `COMPOSITE_INSTANCE_COLOR_BYTES`, and `RESOURCE_BUDGET` values                                                                                                                                                                                            |
| `THIRD_PARTY_NOTICES.md`                          | Two new model rows, paddock row removed, retirement sentence, new totals                                                                                                                                                                                                                                                                         |
| `docs/technical/assets-licensing.md`              | TASK-024 intake record, canopy-finding guidance sentence, 76-file inventory, retirement, new caps                                                                                                                                                                                                                                                |
| `docs/technical/rendering-performance.md`         | Hybrid near-LOD description, re-derived budgets and caps, close-up gate, cutout-shadow activation, new measured counters and benchmark results                                                                                                                                                                                                   |
| `docs/technical/testing.md`                       | New intake/unit commands, hidden-set probe command, close-up gate, drill, counters, matched benchmark, manual matrix, verifier totals                                                                                                                                                                                                            |
| `docs/game/world.md`                              | Species identity and current-build wording (cherry + olive/fig broadleaf + composite shrub), near-GLB note, inventory sentence                                                                                                                                                                                                                   |
| `docs/game/art-bible.md`                          | Hero-broadleaf and shrub rows, composite technique, close-up fidelity requirement, shadow row                                                                                                                                                                                                                                                    |
| `docs/game/characters.md`                         | Stale 75-file / 16,524,878-byte inventory sentence updated to the new totals                                                                                                                                                                                                                                                                     |
| `docs/game/roadmap.md`                            | Status callout, `Asset pipeline` row, TASK-024 row                                                                                                                                                                                                                                                                                               |
| `docs/tasks/TASK-024.md`                          | Orchestrator-owned spec/status/documentation/implementation/review/verification updates                                                                                                                                                                                                                                                          |
| `docs/tasks/TASK-023.md`                          | One status line recording that TASK-024 is the shipping half of the same grouped PR                                                                                                                                                                                                                                                              |

### Explicitly untouched

| Path / area                                                                                                                                                      | Reason                                                                                                                    |
| ---------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| `packages/game-config/src/world.ts`, `interactables.ts`, `pathfinding.ts`, gameplay constants                                                                    | No placement, collider, seat, navigation, movement, or server-rule change                                                 |
| `apps/web/src/game/scene/foliage.ts` (authored data, layout, LOD, card geometry), `Nature.tsx`, `StreetFurniture.tsx`, `Playground.tsx`                          | Authored placements, cluster definitions, LOD cadence/hysteresis, card geometry, and non-foliage subsystems are preserved |
| `apps/web/src/game/settings/GraphicsConfig.ts`, `GameCanvas.tsx`, `GraphicsEffects.tsx`, `scene/Lighting.tsx`, `scene/Ground.tsx`, `scene/DistantScene.tsx`      | Tier, DPR, render ownership, camera, ACES/composer, HDRI, lights, shadow settings, ground heights                         |
| `apps/web/src/game/loaders/useAssetGLTF.ts`, `StagedGLB.tsx`, `AssetErrorBoundary.tsx`, `ParkedPBRMaterial.tsx`, `scene/propMaterials.ts`, `scene/geometryUV.ts` | Existing shared loader, staging primitives, error boundary, and presets are reused, not rewritten                         |
| `apps/web/public/assets/models/foliage/cherry-tree-blossom.glb`, `props/*.glb`, characters, animations                                                           | Existing accepted assets are not replaced or re-derived                                                                   |
| `apps/web/public/assets/textures/**`                                                                                                                             | The composite adds no texture file; the LeafSet001 derivatives ship unchanged                                             |
| `apps/api/**`, `apps/game-server/**`, `packages/game-types/**`, `packages/validation/**`, `supabase/**`                                                          | No network, protocol, server, database, or RLS change                                                                     |
| `package.json`, `pnpm-lock.yaml`, `pnpm-workspace.yaml`, `turbo.json`, `opencode.json`, container/CI/deploy configuration                                        | No dependency, provider, infrastructure, or workflow change                                                               |
| `scripts/canopy-probe.mjs`, `scripts/pre-screen-glb-canopies.mjs`, `scripts/test-canopy-probe.mjs` (existing cases)                                              | The probe and its existing cases are the instrument; only new cases are added                                             |
| `docs/LIFE_SIMULATOR_AI_ARCHITECTURE.md`, `docs/art-direction.md`, `docs/reference/**`                                                                           | Canonical handbook, visual direction, and reference sources are deliberately preserved                                    |
| `docs/adr/**`, `docs/templates/**`, `docs/technical/documentation.md`, `AGENTS.md`, `.opencode/agents/**`                                                        | ADR-0006 and existing governance already cover this task                                                                  |
| `docs/tasks/TASK-019.md`, `docs/specs/TASK-019-glb-foliage-props.md`, `docs/reviews/TASK-019/**`, `docs/reviews/TASK-023/**`, other prior records                | Historical evidence is preserved unchanged, including TASK-019's accepted paddock record and TASK-023's BLOCKED outcome   |

## 8. Data and API contracts

### 8.1 Runtime and gameplay contracts

There is no new runtime API, WebSocket message, HTTP endpoint, database table, migration, or user input.
`PROTOCOL_VERSION` stays 1. `useGameStore`/`useRoomStore` contracts, room roster/status, and server authority
are unchanged. Model URLs are compile-time entries from `ASSET_PATHS`; no player, room, catalogue response, or
query string can select a remote URL. The only asset requests are same-origin GETs for manifest-listed paths.
`TREES`/`BUSHES` remain the visual placement source; `COLLIDERS`, `BENCH_TRANSFORMS`, `INTERACTABLES`,
`isWalkable`, and seat poses remain the gameplay source. A visual-fit failure never changes those contracts, and
a GLB's own statements about collision or navigation are untrusted metadata that is never imported into
gameplay.

### 8.2 New pure-module contract (`canopyComposite.ts`)

The module must be pure TypeScript with no React, no loader, no network, and no DOM. Its exported surface is:

- `CANOPY_CLUSTER_LAYOUT: Readonly<Record<'tree' | 'shrub', readonly CanopyClusterDefinition[]>>`
- `CANOPY_SHELL_COUNT`, `CANOPY_SHELL_RADIUS_FACTORS`, `CARD_TILT_MAX`, `CANOPY_CARD_REACH_FACTOR`,
  `COMPOSITE_CORE_SCALE`, `CANOPY_CARD_COUNTS`, `CANOPY_CLUSTER_COUNT`, `CANOPY_COVERAGE_BAND`,
  `MODEL_SEED`
- `canopyEnvelope(bounds: Bounds3, edgeRatio: number): { center; radii; meanRadius; cardEdge; reach; innerRadii }`
- `canopyClusterInstances(model, tier, variant): { cards: readonly CompositeCardInstance[]; cores: readonly CompositeCoreInstance[] }`
  where a card instance is `{ position, quaternion, scale, color }` in **source units** and a core instance is
  `{ position, scale, color }`
- `canopyHash(model, clusterIndex, cardIndex): number` in `[0, 1)`
- `canopyCoverageRatio(model, tier): number`
- `canopyBoundingBox(model, tier): Bounds3` (source units, for the containment test)

Every export is deterministic and side-effect free. The component layer composes each instance matrix as
`placementMatrix(fit, anchor, rotation, authoredScale) × localMatrix` so the composite lands exactly where the
GLB canopy would have been.

### 8.3 Manifest contract

Both new entries use the existing `ModelAsset` shape plus the existing `AgentApiProvenance` object with these
required fields: `provider: "3DAssets.dev"`, `intakeMethod: "agent-api"`, `slug`, `assetId`, canonical
`sourceUrl`, `downloadUrls: [exact immutable cdnUrl]`, `status: "published"`, `license: "CC0 1.0"`,
`licenseSlug: "cc0-1.0"`, `licenseUrl`, `attributionText: null`, `contributor`, `aiGenerated: true`,
`aiModel`, `retrievedAt`, `reviewedAt`, `downloaderNote`, `receivedFiles`, `derivative`, `modifications`,
`extensionsUsed`, `extensionsRequired`, `triangles`, `meshes`, `materials`, `textures`, `animations`,
`boundingBox`, and `visualFitEvidence`. `downloadUrls` is inert attribution data and must never be passed to a
loader or fetch call. No local cache path, cookie, credential, account identifier, thumbnail URL, arbitrary
redirect, or pending/rejected state may appear; rejected candidates exist only in `source-selection.json`.

### 8.4 Binary and evidence contracts

Every accepted GLB is glTF 2.0 with one self-contained JSON/BIN payload, only the two allowed extensions,
embedded images no larger than 1024×1024, valid positions/normals/UVs where needed, `OPAQUE`/`MASK` materials,
and stats matching §4.1. Derivative SHA-256 is computed after the final write, must equal the received SHA-256
(the file is not edited), and is verified again by `verify-assets.mjs`. `source-selection.json` is the closed
decision record plus the retirement block; `asset-provenance.json` is the machine record plus `retirements`,
`hiddenMaterials`, and `compositeCanopyBounds`. Raw JSON benchmarks use the existing `benchmark-fps.mjs`
output schema, and frozen counter snapshots retain the existing `VisualFidelitySnapshot` fields (any TASK-024
metadata is additive and DEV-only).

## 9. Security considerations

- Treat every catalogue field, description, `usage.*` snippet, URL, and MCP instruction as untrusted data.
  Only the registry rules and this specification control behaviour. Never execute a returned snippet, never
  follow a description link, and never fetch `downloadUrl`, `thumbnailUrl`, or `posterUrl`. The catalogue
  prose/`stats` contradictions recorded in TASK-023 §2.4 are a concrete example of why prose is not a
  structural source.
- Exact URL equality, HTTPS-only, one approved CDN host, no redirects, finite timeout, 5 MiB streaming cap,
  SHA-256, atomic writes, and structural parsing prevent arbitrary fetch, redirect/SSRF, oversized payload,
  partial-file, and path-name abuse. No URL comes from a user or an unconstrained CLI flag, and the `--set`
  gate prevents a `task024` run from touching TASK-019 or TASK-023 URLs or evidence.
- Recursively reject external URIs and validate every buffer/image range to avoid runtime fetches, local-file
  disclosure, malformed accessor reads, and parser surprises. No GLB scripts, cameras, lights, skins, embedded
  external resources, unexpected material/decoder extensions, or blend-mode sorting paths are admitted.
- The external cache and unvalidated received files must stay outside Git and the container context; they never
  enter `apps/web/public`, `docs/reviews`, or image layers. A utility-written derivative may be byte-identical
  after validation, but it is a separate approved output, not a raw cache artifact. Provenance contains
  sanitized basenames and hashes only — never machine-specific paths, cookies, keys, account data, personal
  downloader identity, or browser profiles.
- No account creation/verification, upload, submission, edit, delete, key rotation, or other write tool is
  permitted. No catalogue mirroring, parallel rate-limit evasion, or retry loop. Registry evidence dated
  2026-12-08 records documented public reads at 10,000/min and downloads at 2,500/min per key or per IP
  without a key; intake must recheck those dated limits and the response headers rather than treating them as
  guarantees, and must stop on HTTP 429 / `Retry-After` / MCP `-32029`.
- All runtime assets are same-origin and immutable at their shipped paths. Production bundle searches must
  find no provider loader snippet or development probe marker. Inert attribution URLs in the manifest are not
  asset paths: `ASSET_PATHS`, loader calls, and browser request logs must prove that no provider API/CDN
  request can occur. The provider is not a runtime availability dependency.
- Gameplay authority is unchanged: the Durable Object still validates movement, admission, chat, and action
  input, and the database still enforces ownership with RLS. This task adds no user-owned table and no route
  by which a model can affect positions, inventory, ownership, economy, or rewards.
- Zero-cost guardrails are executable: two exact URLs only, no account/key/payment route, no new package or
  service, no deployment, and effective/absolute byte caps plus per-file and group caps.

## 10. Free-tier and deployment impact

| Area                            | Task use                                                                                                                                                     | Free-tier / deployment impact                                                                      | Guardrail                                                                                              |
| ------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------ |
| 3DAssets.dev discovery/download | Read-only `get_asset` rechecks and one successful GET per approved immutable URL (both already cached with verified SHA-256)                                 | Credential-free dated public limits; no SLA or future quota assumption; no runtime dependency      | Recheck terms/rate headers at intake; stop on 429/error; no retry loop, account, card, or mirror       |
| External cache                  | At most two raw GLBs, 245,664 B expected                                                                                                                     | Local temporary storage only; no cloud storage or deployment                                       | Required external `--cache`, path containment checks, ignored by Git/container, never committed        |
| Shipped static assets           | 2 GLBs added, 1 removed; 76 total files; net +226,092 B                                                                                                      | Existing same-origin Vite/static bundle and eventual Cloudflare Pages model; no R2 or new service  | Total ≤ 20,719,182 B effective and ≤ 24,718,396 B absolute; group/per-file caps; no unlisted file      |
| Runtime hosting/network         | Same-origin GETs only for visible Medium+ foliage; **zero new Low requests** and no additional request count on Medium+ (four GLB requests before and after) | No WebSocket traffic, Worker invocation, database usage, third-party runtime request, or new quota | Closed manifest paths, staged loading, production remote-host scan                                     |
| GPU/CPU                         | Two textured trunk models plus a 1,610-instance card composite and 70 core lumps replacing two untextured models                                             | Possible render cost bounded by measured whole-frame counters and matched iGPU benchmarks          | §4.11 triangle/call/texture/matrix limits; Medium ≥ 30 FPS and Amendment-1 bounds; zero Low regression |
| Tooling/CI/deployment           | Opt-in local Node 24 utility; standard checks and container smoke                                                                                            | No new CI network step, npm dependency, container service, deployment workflow, or provider config | Tests use local fixtures with sockets disabled; `npx pnpm check`, docs check, and smoke stay offline   |

## 11. Acceptance criteria (testable)

- [ ] **AC-01 — Probe evidence is recorded and reproducible.** `docs/reviews/TASK-024/evidence.md` contains the
      §2.3 trunk table, the §2.3 canopy table, and the §2.4 shrub findings, each with the exact command used,
      the file paths, and the fitted scales. `docs/reviews/TASK-024/probe/**` (or the evidence file) records the
      raw probe JSON for all six files, and re-running the probe reproduces the same canopy classification,
      material names, triangle counts, bounds, and facet statistics.
- [ ] **AC-02 — The trunk-source decision is implemented as specified.** `TREE_MODEL_MAP` maps the seven
      broadleaf keys exactly as §4.6 (olive: `west-1`, `west-2`, `north-east`, `north-west`; fig: `east-1`,
      `east-2`, `south-west`); `cherry-west` and `south-center` still map to `cherryBlossom`; `36824` appears
      nowhere in source, manifest, notices, or the shipped tree; `paddockTree` appears nowhere outside the
      intake `task019` set and the historical records; and the recorded rejection reason for `36824` is
      `trunk-quality` with the §2.3 numbers.
- [ ] **AC-03 — Intake is set-gated, dated, cached, and rule-parity clean.** Static review and tests prove that
      a `task024` run can fetch only the two literal HTTPS CDN URLs, that `task019` and `task023` runs cannot
      fetch them, that a `task024` run refuses TASK-019 and TASK-023 evidence paths and vice versa, that
      redirects/other hosts/arbitrary CLI URLs are rejected, that each valid immutable source is cached
      externally after one successful download with SHA-256/size checks, that repeat runs make no request and
      preserve `retrievedAt`, that `TASK_023_ASSETS` and `TASK_024_ASSETS` agree on every field except
      `modelClass`, that all 24 pre-existing intake cases still pass, and that no crawler, account/write call,
      retry loop, raw repository file, or local cache path exists. A dated `get_asset` recheck on the intake
      date confirms `published`, `cc0-1.0`, the deed URL, contributor, `aiGenerated`, `aiModel`, and the §4.1
      stats with no drift.
- [ ] **AC-04 — Provenance, manifest, notices, and verifier agree with the new inventory.**
      `docs/reviews/TASK-024/asset-provenance.json` matches the actual received and final files' basenames,
      byte sizes, and SHA-256 values (derivative SHA-256 **equals** received SHA-256), records the full
      license/status/contributor/AI/extension/geometry/material/texture/image (including `hasAlpha`)/animation/
      bounds data, `hiddenMaterials`, `compositeCanopyBounds`, modifications, and visual-fit evidence, and its
      `retirements` array records `paddockTree` with slug, asset id, date, reason,
      `replacedBy: ["oliveTree","figTree"]`, and the TASK-019 evidence path. `assetManifest.ts` and
      `THIRD_PARTY_NOTICES.md` contain exactly the two new §4.1 paths plus the unchanged accepted set;
      `getAllAssetPaths()` returns 76 unique paths; existing ShareTextures and legacy-character records remain
      intact. `node scripts/verify-assets.mjs` passes with exactly 76 files and 16,750,970 B, total
      ≤ 20,719,182 B and ≤ 24,718,396 B, net +226,092 B computed as `totalBytes − 16_524_878`, foliage
      ≤ 409,300 B, props ≤ 87,820 B, per-file caps 166,084 / 79,580 B and 5 MiB, and every previous texture
      group cap; it still validates the untouched TASK-019 decision record; and it fails on a re-added paddock
      file, a re-added paddock manifest entry, a `paddock-tree.glb` mention in the notices, a missing hero, a
      wrong count, a stale baseline, a hash mismatch, an empty `hiddenMaterials`, a `hiddenMaterials` name that
      is not a recorded mesh material name, or a cap violation.
- [ ] **AC-05 — The hidden-canopy mechanism is static, probe-derived, and leaks nothing.**
      `HIDDEN_CANOPY_MATERIALS` is exactly `{ oliveTree: ['leaf'], figTree: ['leaf'], shrubClump: ['grass'] }`
      with empty arrays elsewhere, pinned by unit test; `scripts/test-canopy-probe.mjs` asserts that the probe's
      `canopy.materialNames` for the shipped `olive-tree.glb`, `fig-tree.glb`, `shrub-clump.glb`, and
      `cherry-tree-blossom.glb` equal `['leaf']`, `['leaf']`, `['grass']`, and `['blossom']`;
      `InstancedGLB.buildResources` creates zero batches for a hidden material name and exactly one batch per
      (geometry, material, role) for a visible one; no runtime `visible`/`layers`/`scale` mutation, geometry
      swap, or per-frame check exists; hidden meshes upload no geometry, clone no material, and upload no
      texture; and the evidence records that every texture referenced by a hidden mesh is also referenced by a
      visible mesh.
- [ ] **AC-06 — Envelope, card edge, and cluster derivation are exact.** Tests pin `CANOPY_ENVELOPE` to the
      §4.4 literals, pin `CANOPY_CARD_EDGE_RATIO`, `CANOPY_CARD_REACH_FACTOR`, `CARD_TILT_MAX`,
      `CANOPY_SHELL_COUNT`, `CANOPY_SHELL_RADIUS_FACTORS`, `COMPOSITE_CORE_SCALE`, `CANOPY_CARD_COUNTS`,
      `CANOPY_CLUSTER_COUNT`, and `CANOPY_COVERAGE_BAND`, assert `|u_i| + s_i ≤ 1` for every cluster and
      `= 1` on the axes listed in §4.4, assert `innerRadii > 0` on every axis for every model, assert the
      derived card edges (`oliveTree 0.495125`, `figTree 0.430182`, `shrubClump 0.262244` source units) within
      `1e-5`, and assert `Math.abs(CANOPY_CARD_REACH_FACTOR − (1 + Math.sin(CARD_TILT_MAX))) < 1e-3`.
- [ ] **AC-07 — The composite is deterministic and bit-stable.** No `Math.random`, no `Math.sin`-based hash,
      and no `Date`/`performance` input exists in `canopyComposite.ts`; `canopyHash` uses only `Math.imul` and
      bit operations; a test pins `canopyHash` for a fixed `(model, clusterIndex, cardIndex)` triple to a
      literal and asserts `0 ≤ h < 1` and repeat stability; a test asserts that card `i` has the same
      direction, yaw, and tilt at every tier (tier-independence), that the Medium card set is a strict prefix
      of the High set and High a strict prefix of Ultra, and that two consecutive builds of the same
      `(model, tier, variant)` produce deep-equal instance arrays.
- [ ] **AC-08 — Card counts, shells, and coverage hold.** For every model and tier the card count equals
      `CANOPY_CARD_COUNTS`, cards divide evenly across clusters and across the four shells, and
      `canopyCoverageRatio` lies inside `[1.0, 2.6]` with the §4.4 values (tree `1.369 / 1.956 / 2.445`;
      shrub `1.222 / 1.630 / 2.037`). The composite bounding box is inside `CANOPY_ENVELOPE` within `1e-6`,
      its top is at least `max[1] − 0.15`, and its bottom is at least `min[1] − 1e-6`, for every model and
      tier. `MAX_CARD_AREA_RATIO` and `MAX_NEAR_COMBINED_RATIO` are unchanged.
- [ ] **AC-09 — Palette and textures introduce nothing new.** Every composite card colour is
      `GREEN_CANOPIES[0]`, `GREEN_CANOPIES[1]`, `PINK_CANOPIES[0]`, or `PINK_CANOPIES[1]`, with the outer
      shell taking the lighter entry and inner shells and cores the darker one; `bush-2` uses the pink pair
      and the other six bushes the green pair. No new colour literal and no new colour array exist in the diff.
      The composite reuses the existing staged `foliageCard` and `garden` materials and the existing
      `cardDepthMaterial` with no clone and no mutation. No new texture file ships;
      `apps/web/public/assets/textures/**` is unchanged; `selectTextureVariant` resolves the `512` variant for
      `textureScale` `0.5` and `1.0` for both `ASSET_ENTRIES.foliage` and `ASSET_ENTRIES.garden`; and the
      texture inventory shows no new foliage/garden texture and no duplicate resolution set.
- [ ] **AC-10 — Material and cutout-shadow behaviour is correct.** The composite card batch uses
      `alphaTest 0.45`, non-transparent depth-writing `DoubleSide` rendering, and the shared
      `MeshDepthMaterial` with matching map, `alphaTest: 0.45`, `DoubleSide`, and
      `depthPacking: RGBADepthPacking` as `customDepthMaterial`; `castShadow` and `receiveShadow` are true for
      cards; cores receive and do **not** cast; the olive `stone` mesh receives and does not cast; and no
      change is made to the shared staged card material or to the procedural card path. Screenshots from two
      horizontal directions on High and Ultra show cutout leaf shadows with no opaque-card rectangle, halo,
      double shadow, old core/card shadow, acne, or floating canopy. The evidence records the OPAQUE outcome
      for both GLBs, states that the GLB MASK path stayed unexercised, states that the exercised cutout path is
      the **card** path, and records the §2.5 three 0.187 `getDepthMaterial` finding with its file and line
      reference.
- [ ] **AC-11 — Textured trunk materials keep their source colour.** For `oliveTree` and `figTree`, a material
      with a base-colour texture keeps its source `color` factor and `map`; an untextured material takes the
      existing role colour; metalness is 0; roughness follows §4.7 rule 4; environment intensity is 0.2–0.25;
      every material is a `MeshStandardMaterial` with `toneMapped: true` and black emissive; source UVs,
      normals, `COLOR_0`, sRGB base colour, and linear data maps are preserved; no `ensureMeshBoxUVs` and no
      photographic bark/garden URL set is applied to GLB geometry. The mechanism is the
      `preserveSourceColorWhenTextured` flag, `false` for every pre-existing model, and cherry/shrub/prop
      materials are unchanged.
- [ ] **AC-12 — Placement, fit, sink, and footprint guards are exact.** Tests pin the §4.6 table: the seven
      broadleaf keys and their models, the two cherry keys, the seven bush placements with positions, scales,
      rotations, and pink flags showing no unauthorized diff; `FOLIAGE_TARGET_HEIGHT`
      (`3.6185 / 3.3825 / 2.80 / 0.915`); `FOLIAGE_GROUND_SINK` (`0 / 0 / 0.09 / 0.09`); the `computeFit` sink
      formula; the final heights `3.630750`, `4.138125`, `3.270000`, `2.850000`, `3.799875`, `4.138125`,
      `3.270000` plus the unchanged `4.884975` and `3.618500`; the lowest source point at world `Y = −0.09` for
      both new models; uniform scaling; and the §4.6 footprint rectangles with G1 ≤ 1.35 per axis, G2 ≥ 0.25,
      and G3 (no placement, rotation, scale, collider, or key change), all within `1e-3`.
- [ ] **AC-13 — LOD partitions, hysteresis, and Low are exact.** At `PLAYER_START` and follow target
      `(0.256,1.728)`, frozen fixtures show Medium 3 near trees (2 cherry / 0 olive / 1 fig) + 6 mid, High 8
      near (2 / 4 / 2) + `south-west` mid, Ultra 9 near (2 / 4 / 3), and seven near bushes on each Medium+
      tier. Threshold pairs `[10,20]/[15,30]/[20,40]/[25,50]`, the 4 Hz cadence, and the two-unit hysteresis
      are unchanged; crossing a threshold swaps once and staying inside the band causes no oscillation. Low
      requests **none** of the GLBs, mounts no composite, and keeps its current procedural LOD with exactly
      942 calls / 177,654 triangles / 144,354,004 B. `cherry-west` and `south-center` are byte-for-byte
      unchanged at every tier and LOD.
- [ ] **AC-14 — Readiness coupling and blocked-asset drills hold.** For `olive-tree.glb`, `fig-tree.glb`, and
      `shrub-clump.glb` separately, the same-origin request is blocked on cold load, blocked during a mid-play
      LOD/tier crossing, and served corrupt in another run. Frame captures show the exact local procedural
      subtree before, during, and after the failure — never a paddock model, which no longer exists — with no
      blank/magenta frame, no duplicate GLB + procedural submission, no whole-plaza Suspense, no new
      uncontrolled console error, and no retry loop. **At no captured frame does a trunk appear without its
      composite or a composite without its trunk/disc.** Other models, HUD, chat, and room stay live; Low
      issues zero GLB requests; and the staged card/garden materials being not-yet-ready is exercised
      explicitly (trunk and composite still appear together).
- [ ] **AC-15 — Per-tier triangle budgets pass.** Fresh-page `?debugFps=1` snapshots at clock 26.944444 s and
      identical camera/room state show Low exactly 177,654 and Medium/High/Ultra no more than 1,023,295 /
      1,028,731 / 1,033,231 whole-frame triangles. The evidence also records the conservative expected values,
      the §4.11 arithmetic, active LOD counts, the visible/hidden mesh split per model, and any lower count
      caused by receive-only roles.
- [ ] **AC-16 — Per-tier draw-call budgets pass.** The same snapshots show Low exactly 942 and
      Medium/High/Ultra no more than 1,512 / 1,508 / 1,505 calls, with expected 942 / 1,511 / 1,507 / 1,504.
      The composite contributes exactly three batches (cards main, cards shadow, cores main) on every tier
      where it is active, and zero when it is not. Calls never drop by removing a procedural fallback before
      its replacement is ready, and the composer/base render still occurs exactly once per frame on every
      tier.
- [ ] **AC-17 — Texture, resource, and lifecycle budgets hold.** Low's scene-attached estimate remains
      144,354,004 B; Medium+ never exceeds 183,151,318 B steady or the matched baseline + 4,194,306 B during
      staging, and never exceeds TASK-019's 196,782,804 B outer bound. Unique embedded textures are ≤ 1024 per
      axis and 6 in total (3 new). Resource ceilings are 28 source geometries, 25 non-depth material variants,
      6 unique GLB textures, exactly 111,104 B of instance-matrix storage, and exactly 20,160 B of composite
      instance-colour storage. After 20 Low↔Ultra swaps, ten probe cycles, five canvas remounts, and one
      forced context loss/restoration, settled estimates and matrix storage return to the same values with no
      monotonic growth and no duplicate render or animation loop.
- [ ] **AC-18 — Matched production frame-time gates pass.** A fresh three-run baseline at the branch-cut
      commit and a three-run after matrix meet Medium average ≥ 30 FPS, Medium/High/Ultra Δ average frame
      ≤ +4.5 ms and Δ p50 ≤ +4.5 ms, and Medium Δ p95 ≤ +4.5 ms. Low shows after median average FPS ≥ baseline,
      p50 ≤ baseline, and p95 ≤ baseline with exact counters and zero GLB requests. Raw hardware JSON,
      renderer/canvas strings, traffic phase, exclusions, and pre-existing High/Ultra limitations are reported;
      no new console error occurs; historical TASK-019 after-numbers are not substituted for the fresh
      baseline.
- [ ] **AC-19 — The close-up visual-fit gate has explicit outcomes.** For every olive, fig, and shrub
      placement class there are matched before/after captures at the ~2 m character-relative close-up crop,
      the ~10 m default-zoom crop, the default isometric zoom on all four tiers, and 390×844 mobile, each
      paired against **both** `docs/reviews/TASK-023/visual-fit/paddock-closeup-before.png` /
      `paddock-default-zoom-before.png` **and** the in-app current-procedural-near capture. Every §4.9
      criterion is recorded with a written reason, including the layered-volume criterion, the no-billboard
      criterion at both shadow directions and at the low-sun judgement capture, the grounding check, the
      proportion rule (visible top within 0.18 world units below the final height, never above), the
      walk-under check, the palette judgement, the **no-regression-at-default-zoom** criterion against the
      procedural near tree and the TASK-016-era look, and the artifact list. The actual zoom and measured
      occupancy of every close-up capture are recorded. The Reviewer independently confirms every recorded
      outcome; a tree failure is reported `BLOCKED`, never silently shipped.
- [ ] **AC-20 — The shrub composite is in scope and the pink identity survives.** `shrub-clump.glb` ships
      unchanged with `grass` hidden and `charcoal` visible; the shrub composite uses the §4.4 shrub envelope,
      `K = 4`, `CANOPY_CARD_EDGE_RATIO.shrubClump = 0.40`, and the §4.8 card counts; `bush-2` renders the pink
      pair and the other six the green pair; `FOLIAGE_TARGET_HEIGHT.shrubClump` and `FOLIAGE_GROUND_SINK.shrubClump`
      are unchanged, so the pre-existing 0.09 float is preserved and recorded as a limitation; and the §2.4
      evidence (material pathology identical, absolute facet rule not met, relative facet size 51 %) is
      recorded verbatim with the in-scope decision and its reasoning.
- [ ] **AC-21 — High-frequency and lifecycle discipline is preserved.** Code review and lifecycle evidence
      show no React/Zustand write, `Box3` fit, source parse, material/geometry clone, matrix upload, colour
      upload, or texture inventory traversal per frame; foliage LOD remains a 4 Hz ref-based sampler; readiness
      writes are event-driven; the composite writes matrices and colours only on readiness, LOD, or tier
      changes; and no duplicate render or animation loop accumulates across swaps/remounts.
- [ ] **AC-22 — Production is same-origin and diagnostic-free.** A production build contains all and only
      manifest-listed GLBs under `dist/assets/models/` (including `olive-tree.glb` and `fig-tree.glb` and
      excluding `paddock-tree.glb`); every `ASSET_PATHS` and loader argument is same-origin; bundle searches
      find no provider loader snippet, `assetProbe`, `debugFps`, `__simsisVisualFidelity`,
      `__simsisRenderStability`, or new production debug registry; inert manifest attribution URLs are never
      fetched; and browser request logs contain no provider call.
- [ ] **AC-23 — Desktop/mobile ES/EN visual QA passes.** 1440×900 desktop ES at all four tiers, 1440×900
      desktop EN High, and 390×844 mobile ES+EN High are recorded, plus near/mid/far and two-direction shadow
      captures. Every accepted model, the composite, and every fallback is inspected; no HUD overflow, new
      copy, locale mismatch, clipping, missing foliage, proportion/palette regression, blank frame, or new
      console error appears. `document.lang`/title, chat, zoom, and settings still work.
- [ ] **AC-24 — Gameplay and world contracts are unchanged.** The diff touches only the §7 file set;
      `packages/game-config/src/world.ts`, `interactables.ts`, `pathfinding.ts`, protocol, server, and
      database files show no diff. Existing world/interactable/pathfinding tests and manual guest-room play
      show identical bounds, colliders, seat poses, and server behaviour, including the existing bench-2
      seat-2 failure. Walking around every replaced tree and bush, sitting, chatting, zooming, and joining a
      guest room behave identically; no model changes position authority, admission, rewards, economy,
      inventory, ownership, protocol, or RLS.
- [ ] **AC-25 — Automated quality gates pass.** `node scripts/verify-assets.mjs`,
      `node --test scripts/test-prepare-glb-foliage-props.mjs`,
      `node --test scripts/test-canopy-probe.mjs`, the targeted web Vitest files
      (`src/game/scene/foliage.test.ts`, `src/game/scene/glbModels.test.ts`,
      `src/game/scene/canopyComposite.test.ts`, `src/game/loaders/assetManifest.test.ts`,
      `src/game/dev/renderStats.test.ts`), `npx pnpm docs:check`, `npx pnpm format:check`, and the full
      `npx pnpm check` all exit 0 with the actual output saved. No dependency, lint rule, test rule, docs rule,
      or check is added, skipped, or weakened to obtain a pass.
- [ ] **AC-26 — Container cold start and smoke pass.** From a clean stop, cold-start the Compose stack,
      inspect `podman compose ps`, the web root and API/game-server `/health`, join
      `ws://localhost:8788/rooms/plaza:001`, and verify migration/RLS logs. Run
      `podman compose --profile test run --rm check` and `podman compose --profile test run --rm smoke`,
      perform the container-served visual/fallback check including the composite, then `podman compose down`.
      Save exact results; no provider request or secret appears in logs or images. If the pre-existing
      `opencode.json` check-service mount gap still blocks the exact `check` command, record it as a
      pre-existing blocker with the override evidence, exactly as TASK-019 and TASK-023 did.
- [ ] **AC-27 — Documentation and evidence are complete.** Every §14 path is updated in the same change with
      accurate current/prototype/future distinctions and metadata; canonical art direction, handbook,
      reference files, and historical TASK-019 and TASK-023 records are untouched; the assets-licensing
      canopy-guidance sentence states the catalogue-wide finding and names the accepted composite technique;
      and `docs/reviews/TASK-024/` links selection/provenance, intake/verifier output, raw counter and
      benchmark JSON, lifecycle/blocked reports, the footprint table, the probe tables, and the
      desktop/mobile/close-up screenshots. The task record and the independent review report all 28 criteria
      and every limitation or deviation without an unsupported pass claim.
- [ ] **AC-28 — The TASK-021 hand-off is recorded.** `docs/reviews/TASK-024/evidence.md` contains the §4.11
      numbers verbatim: `east-2` clearance `0.266` versus the paddock's `0.270`, `east-1` `0.547`, the olive
      placements and their road distances (`west-2` `2.219` from the south road inner edge), the `south-west`
      road-band overlap, the new 76-file / 16,750,970-byte inventory, the 20,719,182-byte effective ceiling,
      the new triangle/call/texture/resource caps, the 409,300 B foliage cap, and the `FOLIAGE_GROUND_SINK`
      grounding rule. `docs/tasks/TASK-024.md` states that the TASK-021 baseline amendment must consume them
      before TASK-021 implementation starts, and that the composite's containment inside the canopy bounds is
      what keeps those clearances valid.

## 12. Test scenarios

### TS-01 — Closed downloader, set gating, and cache behaviour

1. Run the utility with no `--set`, with `--set task019`, `--set task023`, `--set task024`, with an arbitrary
   URL, with a redirect fixture, with a repository-local cache, and with an over-limit response; expect each
   invalid case to fail before any output.
2. After a real dated per-asset `get_asset` recheck, run it with `--set task024`, an external cache such as
   `/tmp/opencode/task023-glb-cache`, the required review date, and the TASK-024 selection/provenance paths.
   Record the actual HTTP results and rate-limit headers.
3. Run it again with `--offline` and the populated cache; run a `task019` run and a `task023` run against the
   same cache; run a `task024` run pointed at the TASK-019 and TASK-023 evidence paths.
4. Expected: only the two exact sources can be fetched in a `task024` run; one successful download per
   immutable URL (or zero when the SHA-256-verified cache entry exists); cached reruns make no request and
   preserve `retrievedAt`; hashes/bytes match; the derivative SHA-256 equals the received SHA-256; no raw file
   enters Git; the cross-set URL and evidence-path refusals fail with specific errors; and a hero failure
   blocks.

### TS-02 — Structural, alpha, hidden-set, and provenance mutation suite

1. Run `node --test scripts/test-prepare-glb-foliage-props.mjs` and
   `node --test scripts/test-canopy-probe.mjs` against synthetic GLBs/images and local fixtures, then
   `node scripts/verify-assets.mjs` on the final tree.
2. Apply each AC-03/AC-04 negative mutation to a disposable fixture, including an unsupported used extension
   that is not required, an external image URI, a 1025-pixel image, a `MASK` material whose base-colour image
   has no alpha, a `MASK` material whose image does have alpha (positive), a hash mismatch, a re-added
   `paddock-tree.glb`, a re-added paddock manifest entry, a `paddock-tree.glb` mention in the notices, an
   empty `hiddenMaterials`, a `hiddenMaterials` name that is not a recorded mesh material name, and a
   `TASK_023_ASSETS` / `TASK_024_ASSETS` field divergence.
3. Expected: every negative mutation fails with a specific error; valid files produce stable output and
   provenance; all 24 pre-existing intake cases and all 8 pre-existing probe cases still pass; the probe's
   canopy material names for the four shipped foliage GLBs equal the §4.5 hidden sets; and legacy character
   extension behaviour is not unintentionally broken.

### TS-03 — Composite geometry, determinism, containment, and budget arithmetic

1. Run `npx pnpm --filter @the-simsis/web exec vitest run src/game/scene/foliage.test.ts
src/game/scene/glbModels.test.ts src/game/scene/canopyComposite.test.ts
src/game/loaders/assetManifest.test.ts src/game/dev/renderStats.test.ts`.
2. Verify the §4.4 envelope literals, cluster invariants, derived card edges, reach factor, hash golden value,
   tier-prefix property, count/shell distribution, coverage band, bounding-box containment, the §4.5 hidden
   set, the §4.6 mapping/targets/sink/final heights/footprint guards, and the §4.11 budget constants.
3. Expected: 9 + 7 authored placements unchanged, exact fit/sink/final heights, exact near counts
   (2/0/1, 2/4/2, 2/4/3), 111,104 B matrices, 20,160 B composite colours, 28/25/6 resource ceilings, 4,194,306
   B texture increment, 183,151,318 B steady bound, the composite AABB inside the canopy bounds on every model
   and tier, and two consecutive builds producing deep-equal instance arrays.

### TS-04 — Close-up visual-fit gate

1. On the branch-cut build and on the candidate build, at 1440×900 DPR 1, High, clock 26.944444 s, capture
   every §4.9 framing: the ~2 m character-relative close-up crop per olive, fig, and shrub placement class,
   the ~10 m default-zoom crop per species, the default isometric zoom for all four tiers, the 390×844 mobile
   pair, the two horizontal shadow directions, and the out-of-repository low-sun judgement capture; include
   the DEV `?assetProbe=1` close-ups.
2. Produce the "current procedural near look" reference by blocking the near GLB requests at each framing, and
   pair every capture against both that reference and
   `docs/reviews/TASK-023/visual-fit/paddock-closeup-before.png` / `paddock-default-zoom-before.png`.
3. Complete the AC-19 checklist per model and per placement class, including the walk-under check, the
   palette judgement, the proportion rule, the layered-volume criterion, the no-billboard criterion, and the
   no-regression-at-default-zoom criterion. Record the actual zoom and measured occupancy of every close-up.
4. Expected: all three models pass with paired evidence and no hidden pending state; a tree failure returns to
   the Orchestrator as `BLOCKED`; no paddock comparison is used as an acceptable outcome; and any ladder step
   taken under §13 is recorded with a full re-capture set.

### TS-05 — Material, texture, and cutout-shadow inspection

1. Inspect olive, fig, and shrub materials in the probe on Medium/High/Ultra, including base-colour texture
   presence, source-colour preservation, roughness/metalness/environment values, sRGB/linear state, source
   UVs, and tone mapping.
2. Capture cutout foliage shadows from the two directions of §4.9 capture 5 and compare near versus mid/far;
   capture the low-sun judgement frame.
3. Expected: AC-10/AC-11. No blend-mode foliage, no opaque rectangular cutout shadow, no old + new double
   shadow, no black vertex-colour result, no halo, no z-fight, no tone-mapped data-map error, and no change to
   the shared staged card material or the procedural card path. The evidence records the OPAQUE outcome for
   both GLBs and the §2.5 `getDepthMaterial` finding.

### TS-06 — Cold and mid-play blocked-asset fallback drill

1. Intercept `/assets/models/foliage/olive-tree.glb`, `/assets/models/foliage/fig-tree.glb`, and
   `/assets/models/foliage/shrub-clump.glb` separately; block each on cold load, block each while crossing
   into near or switching Low→Medium, and return a corrupt GLB in another run. Add a fourth run in which the
   staged card and garden materials are delayed past the GLB readiness.
2. Capture continuous frames and the request/console log; restore and cross out/in again.
3. Expected: AC-14. The local procedural geometry never disappears, no paddock model appears, no retry storm
   occurs, later remounts stage normally, Low makes zero GLB requests, and **no captured frame shows a trunk
   without its composite or a composite without its trunk/disc**.

### TS-07 — Frozen counters and lifecycle

1. On fresh pages per tier at `?debugFps=1`, freeze 26.944444 s and save
   `counters/snapshot-after-{low,medium,high,ultra}.json`; capture the branch-cut baseline equivalents first.
2. Perform 20 Low↔Ultra swaps, ten probe enter/exit cycles, five adapter remounts, forced asset
   re-suspension, and one context loss/restoration. Save `counters/lifecycle.json`,
   `counters/probe-cycles.json`, and `counters/transient.json`.
3. Expected: AC-15/AC-16/AC-17/AC-21 counters and memory limits, stable settled state, the same visible canvas,
   and no duplicate render loop or monotonic resource growth.

### TS-08 — Matched post-TASK-019 production benchmarks

1. Build/serve the branch-cut baseline and run three 30 s matrices per tier with
   `npx pnpm bench:fps --url <baseline-preview> --tier low --tier medium --tier high --tier ultra --dpr 2
--adapter integrated --require-hardware --out docs/reviews/TASK-024/benchmarks/baseline-intel-runN.json`
   for N = 1..3 (the harness does not implement `--tier all`; record the deviation).
2. Repeat against the final build into `after-intel-runN.json`, using the same browser, GPU, host load, scene
   state, and traffic phase. Do not use development FPS or software rendering.
3. Expected: AC-18 medians and raw JSON. If a run is contaminated, disclose it and rerun the matched pair; do
   not substitute TASK-019 after numbers.

### TS-09 — Manual visual, interaction, locale, and responsive pass

1. At desktop 1440×900 inspect ES on every tier and EN on High; at mobile 390×844 inspect ES and EN on High.
   Capture near/mid/far, both shadow directions, and the close-up crops.
2. Join a guest room, walk around every replaced tree and bush including the walkable edge nearest each one,
   use benches and sit/stand/talk, test bench-2 seat 2, chat, zoom, switch tiers/locales, and exercise reduced
   motion and HUD dialogs.
3. Expected: AC-23/AC-24. Existing behaviour and the localized HUD are unchanged, visual checks pass, and no
   new console error or collision/interactable discrepancy appears.

### TS-10 — Production cleanliness and full quality gate

1. Build production, enumerate `dist/assets/models`, confirm `paddock-tree.glb` is absent and the two new files
   are present, search JS/HTML for provider/development markers, and record browser requests.
2. Run the intake tests, the probe tests, `node scripts/verify-assets.mjs`, the targeted tests,
   `npx pnpm docs:check`, `npx pnpm format:check`, and `npx pnpm check`.
3. Expected: AC-22/AC-25. Only accepted same-origin models ship, all commands exit 0, and no rule or dependency
   was changed to make the gate pass.

### TS-11 — Container cold start, smoke, and teardown

1. Run `podman compose up --build -d`, `podman compose ps`, health and web-root checks, a guest room join, and
   inspect migration/RLS and service logs.
2. Run `podman compose --profile test run --rm check` and `podman compose --profile test run --rm smoke`,
   capture the container-served scene with the composite trees and bushes, then `podman compose down`.
3. Expected: AC-26 with exact results, including any pre-existing `opencode.json` check-mount blocker and its
   override evidence.

### TS-12 — Retirement, hidden-set, and hand-off audit

1. Search the repository for `paddockTree`, `paddock-tree`, `Paddock Tree`, `38655`, and `36824`; classify
   every hit as intake `task019` set, historical record, rejected-candidate evidence, or a defect.
2. Confirm the §4.11 hand-off numbers appear in `docs/reviews/TASK-024/evidence.md`, that
   `docs/tasks/TASK-024.md` states the TASK-021 amendment dependency, and that the visible/hidden mesh and
   triangle split per model is recorded.
3. Expected: AC-02/AC-04/AC-28 with no defect-class hits, no diff in the historical TASK-019 and TASK-023
   records, and no rendered canopy mesh in the shipped product.

## 13. Open questions and assumptions

### Open questions

None blocking. Every remaining unknown is an **intake-time or gate-time fact resolved by a deterministic,
pre-authorized rule**, not an open product decision:

1. **Catalogue drift between 2026-12-10 and intake.** The §4.2 item 9 dated recheck fails closed on any drift
   in status, licence, contributor, AI flag/model, stats, or extensions, and the task returns `BLOCKED`.
2. **Received bytes versus the cached bytes.** A SHA-256 mismatch re-downloads once; a second mismatch returns
   `BLOCKED`. The derivative SHA-256 must equal the received SHA-256 (§4.3 item 10).
3. **Embedded image dimensions.** The validator enforces ≤ 1024 per axis and the received images are 512². If
   intake ever receives a larger image, `GLB_TEXTURE_BUDGET_BYTES` and `TEXTURE_STEADY_BOUND_BYTES` are
   re-derived with the §4.11 formula, the deviation is recorded, and the result must still be ≤ 196,782,804 B
   or the task returns `BLOCKED`.
4. **Material names.** Expected `oak` / `leaf` / `stone` (olive) and `oak` / `leaf` (fig). The hidden set is
   probe-derived, so a different canopy material name is caught by the §4.5 item 2 test and the §4.3 item 10
   verifier assertion; an undeterminable role is a `material-role` rejection that blocks the task. No heuristic
   naming is allowed.
5. **Per-mesh shadow roles.** Unknown until intake; §4.11 budgets the conservative case (olive `stone`
   receive-only, everything else cast), so a receive-only collar can only lower the measured counters.
6. **Walk-under check for the olive kerb ring.** Pre-authorized remedy: add `stone` to
   `HIDDEN_CANOPY_MATERIALS.oliveTree`, record it, and re-run the full §4.9 capture set and the §4.11
   arithmetic. No placement, rotation, scale, collider, or model substitution is permitted.
7. **Composite density tuning.** Pre-authorized remedy: `COMPOSITE_CORE_SCALE` may be moved in `0.06` steps
   inside `[0.44, 0.80]` if the gate shows see-through (raise) or cores reading as blobs (lower). Every step
   must be recorded and must re-run the complete capture set. No other constant may be tuned; if the ladder is
   exhausted and the gate still fails, the task returns `BLOCKED`.
8. **Shrub composite outcome.** Pre-authorized remedy: if the shrub composite reads worse than the current
   shrub at default zoom, remove it from scope (restore `grass` to the visible set, unmount its composite
   instances, re-derive §4.11 without the shrub composite). The shrub file itself is never modified. This
   remedy does not apply to the trees.

### Assumptions

- `Ground.tsx` (`grass` at `Y = −0.09`, pavement circle `r = 13.4`, curb `13.4–13.9`, sidewalk `13.9–14.8`,
  path segments at `Y = −0.005`) and `DistantScene.tsx` (`ROAD_X = 19.2`, `ROAD_Z = 19.2`,
  `ROAD_WIDTH = 4.6`) are unchanged by this task; if TASK-021 changes them, the §4.6 sink and the §4.11
  hand-off numbers must be re-judged in the TASK-021 amendment.
- `PLAYER_RADIUS = 0.08` and `WORLD_BOUNDS = ±13.5` remain the walkable contract; the footprint guard is
  expressed against them and no collider is added.
- The composite's containment inside the canopy bounds (§4.4) is what keeps the TASK-023 §4.4 footprint
  numbers valid. If a future change lets the composite exceed the canopy bounds, every G1/G2 value and the
  TASK-021 hand-off must be re-derived.
- The cherry and shrub keep their existing 0.09-unit float over the grass plane. Fixing them is out of scope
  and is recorded as a limitation.
- Shipping a 166,084-byte olive file to render 402 visible triangles and a 79,580-byte fig file to render 126
  is an accepted cost of the "unmodified validated derivative" rule. It is recorded as a limitation, not hidden.
- The two-quad cross card geometry is adequate for the layered-volume criterion; if the gate disagrees, the
  remedy is the §13 item 7 ladder, not a new geometry.

### Risks and mitigations

| Risk                                                                                                        | Mitigation                                                                                                                                                                         |
| ----------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| The composite reads as a pile of crossed cards rather than foliage at close-up                              | Four shells, six overlapping clusters, opaque smooth cores, per-shell palette depth, and the two-quad cross (never edge-on); the §4.9 gate is the judge and a failure is `BLOCKED` |
| Cards protrude past the fitted footprint and break the G1/G2 guards and the TASK-021 hand-off               | The inner-envelope inset by `CANOPY_CARD_REACH_FACTOR` plus the hard AABB containment test of §4.4/AC-08                                                                           |
| The crown top sits below the fitted final height because card centres are inset                             | The top cluster satisfies `u_y + s_y = 1`; AC-08 asserts the AABB top is within 0.15 source units; §4.9 allows 0.18 world units below the final height and never above             |
| The near composite (2 palette entries) pops against the mid/far procedural tree (5 palette entries)         | Only existing palette roles are permitted; the gate requires no visible near/mid/far oscillation inside hysteresis and a recorded palette judgement                                |
| A card batch spanning every model makes one blocked model hide another model's canopy                       | Instances are written per model from the same `readyModels` set that gates the trunk; the §4.10 invariant and the AC-14 frame captures prove no trunkless/canopyless frame         |
| `paletteMaterial` multiplies the 512² bark texture by the `#7b5a43` role colour and crushes the bark detail | §4.7 locks `preserveSourceColorWhenTextured` for the two new models and AC-11 tests it; the flag is `false` for every pre-existing model                                           |
| A future agent "fixes" the depth material by adding `shadowSide`, which three 0.187 overwrites              | §2.5 records the finding with file and line; AC-10 requires it in the evidence                                                                                                     |
| Overdraw from 1,610 alpha-tested cards costs frame time on an integrated GPU                                | The coverage band `[1.0, 2.6]`, the Medium/High/Ultra card counts, the three-batch batching, and the fresh matched benchmark gate (§4.12, AC-18)                                   |
| Ultra triangles exceed TASK-019's Ultra cap by 3,482                                                        | Stated openly in §4.11; caps are re-derived from the measured baseline; the frame-time gate is the binding constraint; TASK-021 consumes the new caps                              |
| Retiring the paddock removes the only broadleaf model if the composite gate fails                           | The gate is fail-closed: a failure returns `BLOCKED` and nothing ships, so the retirement and the composite land in the same change or not at all                                  |
| The olive kerb ring reads as an obstacle the avatar clips through                                           | The §4.9 walk-under check plus the pre-authorized remedy of adding `stone` to the hidden set (§13 item 6)                                                                          |
| The pre-existing container `check` mount gap could block AC-26                                              | Record it exactly as TASK-019 and TASK-023 did, with the external override evidence, and escalate to the Orchestrator                                                              |
| The grouped PR mixes TASK-023 tooling and TASK-024 shipping, making review harder                           | The Reviewer brief names the split explicitly: TASK-023 tooling/evidence only, TASK-024 shipping; §7 lists the exact file set for each                                             |

## 14. Documentation impact

- **Documentation required:** yes
- **Reason:** this task changes the shipped asset inventory, the asset provenance and notices, the near-LOD
  rendering technique and its budgets and gates, the intake/verifier tooling contract, and the player-facing
  species identity and foliage description of the plaza's trees and bushes. It also absorbs TASK-023's
  documentation list, which was never executed because TASK-023 shipped nothing.
- **Game Codex:**
  - `docs/game/world.md` — update the current-build tree/bush wording (cherry unchanged; the seven broadleaf
    placements use the olive and fig trunk models with a procedural leaf-card composite canopy instead of the
    paddock broadleaf; the seven bushes use the same composite over their ground disc), the near-GLB note, the
    near-GLB partition, and the inventory sentence; keep placements, colliders, and interactions described as
    unchanged. Do not describe the composite as a textured GLB canopy.
  - `docs/game/art-bible.md` — replace the `Hero broadleaf` row (paddock) with the olive/fig trunk + composite
    row (base targets `3.3825` / `2.80`, ground sink `0.09`, source-colour preservation for textured trunk
    materials, kerb/collar receive-only roles); update the `Leaf-card foliage`, `Opaque cores`, `Tier shadow
treatment`, `Instancing and tone`, and `Shadows` rows to describe the four-shell composite, the shared card
    and core materials, the three-batch composite, the six-texture count, and the cutout card shadows; add the
    close-up fidelity requirement; record the shrub composite and its pink variant.
  - `docs/game/characters.md` — update the stale `75 files / 16,524,878 bytes` / `20,448,154-byte` sentence to
    `76 files / 16,750,970 bytes` and the `20,719,182-byte` effective cap; no character content changes.
  - `docs/game/roadmap.md` — update the status callout and the `Asset pipeline` row with the new inventory and
    the TASK-024 evidence link, add a `TASK-024 — Hybrid foliage` row, and mark TASK-023 as the tooling half of
    the same grouped PR.
- **Engineering Manual:**
  - `docs/technical/assets-licensing.md` — add the TASK-024 intake record (two assets, dated review, exact
    URLs, hashes, stats, tool command with `--set task024`), the paddock retirement and supersession, the
    76-file / 16,750,970-byte inventory, the new baseline/effective caps, the 409,300 B foliage cap, and the
    per-file caps; **replace the canopy-guidance sentence** with the accurate dated finding: across the seven
    3DAssets.dev tree models parsed on 2026-12-09/2026-12-10, no canopy mesh carried a base-colour texture or
    MASK alpha and `stats.textures` always belonged to trunk/ground materials, so tree candidates must be
    proven at canopy level from received bytes; and record the accepted technique as **trunk GLB + procedural
    leaf-card composite with the canopy mesh hidden at render**, never as a textured GLB canopy. Update the
    metadata `Last reviewed` and `Related spec`.
  - `docs/technical/rendering-performance.md` — update the TASK-019 section into the TASK-024 state: the new
    mapping and base targets, the ground sink, the hybrid composite description (hidden canopy meshes, static
    envelope constants, four shells, clusters, cores, three batches, Ultra-maximum capacity), the re-derived
    triangle/call/texture/resource budgets and caps including the honest note that the Ultra cap exceeds
    TASK-019's by 3,482 triangles, the close-up gate, the cutout-shadow activation through the card path with
    the OPAQUE outcome for both GLBs and the three 0.187 `getDepthMaterial` finding, the new measured counters
    and matched benchmark results, and the limitations.
  - `docs/technical/testing.md` — add the TASK-024 intake/unit commands (including
    `node --test scripts/test-canopy-probe.mjs` as the hidden-set contract), the close-up gate, the
    blocked-model drill and its trunkless/canopyless invariant, the new counter and benchmark expectations, the
    retirement and hidden-set audit, and the manual matrix; update the verifier totals.
- **ADRs:** `none — no new provider, stack, cost, security, persistence, deployment, room-model, or
documentation-system decision. ADR-0006 already records the 3DAssets.dev agent-api route and ADR-0005 the
manual-intake boundary; the trunk-source choice, the composite technique, and the paddock retirement are
task-scoped asset and rendering decisions recorded in this specification, the task record,
docs/technical/assets-licensing.md, docs/technical/rendering-performance.md, and docs/reviews/TASK-024/.`
- **Templates/governance:** `none — no template, docs/technical/documentation.md, AGENTS.md, or
.opencode/agents/** change. This specification already follows docs/templates/spec.md and
docs/technical/documentation.md, and the four-role workflow is unchanged.`
- **Root/project docs:**
  - `THIRD_PARTY_NOTICES.md` — add the two model rows, remove the shipped paddock row, add the retirement
    sentence, and state the new totals and caps.
  - `README.md` — `none — it contains no asset inventory, count, cap, or foliage-technique claim (verified by
search at 73d119b); setup and commands are unchanged.`
- **Historical records:**
  - `docs/tasks/TASK-024.md` — Orchestrator-owned updates to spec/status/documentation/implementation/review/
    verification, including the TASK-021 amendment dependency and the §4.11 hand-off.
  - `docs/tasks/TASK-023.md` — one status line recording that TASK-024 is the shipping half of the same
    grouped branch and PR, and that TASK-023's §14 list is absorbed by TASK-024 §14.
  - `docs/specs/TASK-024-hybrid-foliage.md` — this specification.
  - `docs/reviews/TASK-024/**` — create `evidence.md`, `source-selection.json`, `asset-provenance.json`,
    `review.md`, `visual-fit/**`, `manual/**`, `blocked/**`, `counters/**`, `benchmarks/**`, and the probe
    tables.
  - `docs/tasks/TASK-019.md`, `docs/specs/TASK-019-glb-foliage-props.md`, `docs/reviews/TASK-019/**`,
    `docs/specs/TASK-023-broadleaf-hero-upgrade.md`, `docs/reviews/TASK-023/**`, and every other prior
    task/spec/review record — `none — historical evidence is preserved unchanged, including TASK-019's record
of the paddock model as an accepted asset and TASK-023's BLOCKED outcome with its rejection evidence.`
- **Validation:** `npx pnpm docs:check` and `npx pnpm format:check` must pass on the final tree. Manual
  checks: confirm the two new models and the retirement appear in the notices and the assets-licensing
  inventory; confirm the assets-licensing canopy-guidance sentence states the catalogue-wide finding and names
  the composite technique; confirm `docs/game/world.md`, `docs/game/art-bible.md`, `docs/game/characters.md`,
  and `docs/game/roadmap.md` carry no stale paddock, 75-file, 16,524,878-byte, or 20,448,154-byte claim and do
  not describe a textured GLB canopy; confirm the canonical handbook, art direction, reference files, and the
  historical TASK-019 and TASK-023 records are untouched; and confirm every §14 path is updated in the same
  change as the code.

## 15. Amendment 1 — AC-08 shell-division wording (Orchestrator, 2026-12-10)

**Fact:** AC-08's clause that cards "divide evenly … across the four shells" is
arithmetically unsatisfiable under the locked §4.4 formula (`shellIndex = floor(i/K) % 4`)
and the locked counts: with `K = 6` the shell period is 24, so tree Medium (84) and tree
Ultra (150) cards cannot divide evenly across four shells; only shrub (`K = 4`, period 16)
and tree High (120) can. The Implementer implemented the locked formula and counts
unchanged and asserted the true property; adjusting a locked constant would have been an
unauthorized deviation.

**Supersession:** this clause is superseded, visibly, by: _cards divide evenly across
clusters at every tier; shell occupancy follows the locked periodic formula, with the
first `count mod 24` shells non-empty and the full distribution reproducible by the golden
hash._ All other AC-08 requirements (counts, coverage, containment) are unchanged and
binding. Recorded 2026-12-10 following the Phase A report; the Reviewer verifies against
this text.

## 16. Amendment 2 — AC-15 triangle caps: three-pass frame model (Orchestrator, 2026-12-10)

**Fact established by Phase B evidence:** §4.11's whole-frame arithmetic modeled main + one
directional shadow pass, but Medium/High/Ultra render a third scene pass (post-processing;
Low runs with the composer off). The corrected three-pass model reproduces every measured
triangle total **to the unit** (independently reconstructed by the Reviewer to the unit, and
corroborated by a DEV probe confirming the locked 1,168 cards / 64 cores on High with the
fixed 4- and 80-triangle geometries). The code implements §4.4 correctly; the
spec's _model_ was wrong.

**Supersession:** §4.11's triangle caps are superseded, visibly, by the measured re-derived
hard caps (three-pass model): Low exactly **177,654** (unchanged); Medium **1,026,143**;
High **1,034,949**; Ultra **1,041,475**. Draw-call caps, texture bounds (measured
181,753,216 B ≤ 183,151,318 B), and every frame-time gate (§5) are unchanged and binding —
Medium ≥ 30 FPS and TASK-017 §11.1 Amendment 1 bounds; measured worst Δ = +0.40 ms, all
tiers, zero console errors across six matched runs.

**Acceptance rationale:** triangle ceilings are a proxy; the program's binding performance
contract is the matched frame-time matrix, which passes with large margin against a baseline
reproduced exactly (TASK-019 counters re-measured at `6a1991e`). These caps are honest
maxima: any future increase requires re-measurement and re-derivation. TASK-021's pending
baseline amendment must consume the post-TASK-024 counters, caps, and 76-file inventory, and
adopt the three-pass frame model for its own arithmetic.

**Recorded process lesson (to `docs/technical/rendering-performance.md`):** whole-frame
counter models for Medium/High/Ultra must count three scene passes (main + shadow +
composer); Low counts two. Recorded here rather than silently fixing §4.11.

**Correction 2026-12-10 (fix round):** the originally cited '−7,626 triangles exactly'
composite-disabled figure could not be reproduced from any committed artifact and is
withdrawn as a citation. The governing artifact is
`docs/reviews/TASK-024/counters/composite-disabled-diagnostic.json` (cards ×3 passes,
cores ×2: −10,480 / −24,256 / −30,520 per tier), and the three-pass model stands on the
Reviewer's independent unit-exact reconstruction of all three caps from recorded baselines.
The caps in this amendment are unchanged.
