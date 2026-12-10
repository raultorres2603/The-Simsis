# TASK-023 — Broadleaf hero upgrade: implementation evidence

> **Task outcome: `BLOCKED`.** The structural intake of both approved hero candidates succeeded.
> The §4.6 character-relative close-up visual-fit gate **failed for both models**, which is a
> hero-class stop condition (§1, §2.3, §4.6). No shipped asset, manifest entry, notice, verifier
> constant, scene mapping, or documentation claim was changed. The shipped inventory is unchanged
> at **75 files / 16,524,878 bytes** and `node scripts/verify-assets.mjs` still passes.

Evidence date: **2026-12-10**. Branch: `feature/glb-broadleaf-hero`, cut from `main` @ `6a1991e`.

---

## 1. Dated catalogue recheck (read-only `get_asset`, 2026-12-10)

Both records were re-read with the read-only 3DAssets.dev MCP `get_asset` tool on 2026-12-10, as
required by §4.2. Every §2.4 planning fact was confirmed with no drift.

| Field                   | Olive Tree                                                   | Fig Tree                                             |
| ----------------------- | ------------------------------------------------------------ | ---------------------------------------------------- |
| Slug                    | `greek-island-village-and-harbour-olive-tree-b7baf3c7`       | `greek-island-village-and-harbour-fig-tree-15e48fe1` |
| Asset id                | `37095`                                                      | `37096`                                              |
| `status`                | `published`                                                  | `published`                                          |
| `license.slug`          | `cc0-1.0`                                                    | `cc0-1.0`                                            |
| `license.name`          | `CC0 1.0 Universal`                                          | `CC0 1.0 Universal`                                  |
| `license.url`           | `https://creativecommons.org/publicdomain/zero/1.0/`         | `https://creativecommons.org/publicdomain/zero/1.0/` |
| `attributionRequired`   | `false`                                                      | `false`                                              |
| `attributionText`       | **absent** (recorded `null`, never invented)                 | **absent** (recorded `null`, never invented)         |
| Contributor             | `3dassets` / `3D Assets` / `https://3dassets.dev/u/3dassets` | identical                                            |
| `aiGenerated`           | `true`                                                       | `true`                                               |
| `aiModel`               | `Claude Opus 5`                                              | `Claude Opus 5`                                      |
| Category / tags         | `nature`; `modern`, `realistic`, `exterior`                  | identical                                            |
| `fileSize`              | 166,084 B                                                    | 79,580 B                                             |
| `triangles`             | 1,982                                                        | 1,264                                                |
| `vertices`              | 5,260                                                        | 3,299                                                |
| `meshes`                | 3                                                            | 2                                                    |
| `materials`             | 3                                                            | 2                                                    |
| `textures`              | 2                                                            | 1                                                    |
| `animations`            | `[]`                                                         | `[]`                                                 |
| `sizeMeters`            | `[3.454, 3.6, 3.886]`                                        | `[3.03, 2.904, 3.331]`                               |
| `extensionsUsed`        | `["KHR_mesh_quantization","EXT_texture_webp"]`               | identical                                            |
| `hasDraco/Meshopt/KTX2` | `false` / `false` / `false`                                  | identical                                            |
| Immutable CDN URL       | `https://cdn.3dassets.dev/assets/37095/v1/model.glb`         | `https://cdn.3dassets.dev/assets/37096/v1/model.glb` |

The catalogue `description` prose contradicts `stats` for both records (olive prose claims "3.40 m
overall" against a 3.6004 m bound; fig prose claims "2.70 m overall" against a 2.9037 m bound).
Per §2.4 and §9 only `stats` and the received bytes governed. No `downloadUrl`, `thumbnailUrl`,
`posterUrl`, or `usage.*` snippet was fetched, executed, or pasted.

---

## 2. Intake run (set-gated, external cache, one download per URL)

```sh
node scripts/prepare-glb-foliage-props.mjs --set task023 \
  --cache /tmp/opencode/task023-glb-cache --confirm-cc0-review 2026-12-10 \
  --selection docs/reviews/TASK-023/source-selection.json \
  --provenance docs/reviews/TASK-023/asset-provenance.json
```

Result: `2 accepted, 0 rejected`. Both HTTP responses carried no `RateLimit-*` headers (recorded
as `null`); no 429, no `Retry-After`, one attempt per URL, no redirects.

### 2.1 Received structure, exactly as received

| Model       |   Bytes | SHA-256                                                            | `extensionsUsed` / `extensionsRequired`            | Images (mime, size, `hasAlpha`)             |
| ----------- | ------: | ------------------------------------------------------------------ | -------------------------------------------------- | ------------------------------------------- |
| `oliveTree` | 166,084 | `98e313be40c11e2b419845cd4a1ddd2b6708fae2ab8108c17a3b049d03111d76` | `EXT_texture_webp`, `KHR_mesh_quantization` / same | 2 × `image/webp` 512×512, `hasAlpha: false` |
| `figTree`   |  79,580 | `054c6922106287be47ee8ec653704c2895b6a81c4b5eff0d384c049e70fc575d` | `EXT_texture_webp`, `KHR_mesh_quantization` / same | 1 × `image/webp` 512×512, `hasAlpha: false` |

Retrieved (UTC): `2026-12-09T23:03:57.039Z` (olive) and `2026-12-09T23:03:57.181Z` (fig) — the actual
download instants; the local review date is 2026-12-10 (UTC+1 host).

### 2.2 Per-mesh material facts as received

| Model       | Mesh           | Material | Triangles | `TEXCOORD_0` | `COLOR_0` | Base-colour texture | `alphaMode` | `doubleSided` | Intended §4.5 role |
| ----------- | -------------- | -------- | --------: | :----------: | :-------: | :-----------------: | ----------- | ------------- | ------------------ |
| `oliveTree` | `olive-tree_0` | `oak`    |       150 |     yes      |    no     |  **yes** (image 0)  | `OPAQUE`    | `false`       | `bark`             |
| `oliveTree` | `olive-tree_1` | `leaf`   |     1,580 |    **no**    |  **no**   |       **no**        | `OPAQUE`    | `false`       | `broadleaf`        |
| `oliveTree` | `olive-tree_2` | `stone`  |       252 |     yes      |    no     |  **yes** (image 1)  | `OPAQUE`    | `false`       | `pavement`         |
| `figTree`   | `fig-tree_0`   | `oak`    |       126 |     yes      |    no     |  **yes** (image 0)  | `OPAQUE`    | `false`       | `bark`             |
| `figTree`   | `fig-tree_1`   | `leaf`   |     1,138 |    **no**    |  **no**   |       **no**        | `OPAQUE`    | `false`       | `broadleaf`        |

Received bounds equal the §2.4 catalogue bounds exactly (validator tolerance 0.01 on `sizeMeters`
was not needed).

### 2.3 Alpha outcome

Every material of both models is **`OPAQUE`**; both embedded WebP images report `hasAlpha: false`.
This is the §4.5 **OPAQUE branch**: the MASK cutout path stays implemented-but-unexercised, and no
`customDepthMaterial` is required for either model. The §4.5 `InstancedGLB` `preserve`-branch
depth-material fix was therefore **not applied** — it belongs to a completed swap, and this change
ships no swap.

---

## 3. Close-up visual-fit gate (§4.6) — **FAIL for both models**

### 3.1 Capture protocol actually used

A throwaway viewer outside the repository (`/tmp/opencode/task023-gate/`) rendered the received GLBs
through the production rules that §4.5 locks: uniform `computeFit` + `placementMatrix`, the
`FOLIAGE_GROUND_SINK` grounding, source-colour preservation for textured materials, role colours
(`bark` `#7b5a43`, `broadleaf` `#6fa564`, `pavement` `#d8c5aa`) for untextured ones, metalness 0,
ACES tone mapping, the production orthographic isometric direction `(23, 27, 23)` from
`GameCanvas.tsx`, a grass plane at the production `Y = -0.09`, and a 1.75-unit character proxy
2.0 units from the trunk on the plaza side. Canvas 1440×900, DPR 1. The zoom was set so the fitted
tree height occupies **exactly 60 %** of the 900 px viewport height, as §4.6 requires.

| Capture                                 | Model   | Fit scale | Final height | Zoom (px/unit) | Tree height on screen |
| --------------------------------------- | ------- | --------: | -----------: | -------------: | --------------------: |
| `visual-fit/olive-closeup-after.png`    | olive   |  0.939469 |     3.630750 |         193.29 |       540 px (60.0 %) |
| `visual-fit/fig-closeup-after.png`      | fig     |  0.964302 |     3.270000 |         214.62 |       540 px (60.0 %) |
| `visual-fit/paddock-closeup-before.png` | paddock |  0.722755 |     3.720750 |         188.62 |       540 px (60.0 %) |

Default-zoom counterparts (production `zoom: 48`, 13.4–15.3 % occupancy) are stored as
`visual-fit/{olive,fig,paddock}-default-zoom-{after,before}.png`.

### 3.2 Measured canopy facet geometry (the decisive evidence)

Decoded from the received GLB bytes with the real accessor strides, node transforms, and the §4.4
fit scale applied:

| Model | Canopy mesh | Triangles | Flat-shaded | Welded verts | Connected lumps | Median longest edge | p90 longest edge | Max longest edge | Triangles with longest edge > 0.5 units |
| ----- | ----------- | --------: | ----------: | -----------: | --------------: | ------------------: | ---------------: | ---------------: | --------------------------------------: |
| olive | `leaf`      |     1,580 |   **1,580** |          860 |              35 |             0.504 u |          0.705 u |          0.796 u |                         **828 / 1,580** |
| fig   | `leaf`      |     1,138 |   **1,138** |          619 |              25 |             0.512 u |          0.631 u |          0.713 u |                         **598 / 1,138** |

At the mandated crop these facets are **97–154 px** (olive, 193.29 px/unit) and **107–153 px**
(fig, 214.62 px/unit) on screen.

### 3.3 Per-criterion outcome

| §4.6 criterion                                                          | Olive                 | Fig                   |
| ----------------------------------------------------------------------- | --------------------- | --------------------- |
| Canopy reads as leaves or twigs, not flat facets                        | **FAIL**              | **FAIL**              |
| No flat-shaded polygon larger than roughly 0.5 units readable in canopy | **FAIL** (828/1,580)  | **FAIL** (598/1,138)  |
| Paddock faceted silhouette must not reappear                            | **FAIL** (same class) | **FAIL** (same class) |
| Trunk grounded                                                          | pass (sink 0.09)      | pass (sink 0.09)      |
| Proportions within ±0.02 of the §4.4 final heights                      | pass (3.630750)       | pass (3.270000)       |
| Palette judgement (olive silver-green / fig deep green)                 | not reached           | not reached           |
| Walk-under check                                                        | not reached           | not reached           |
| "A model that only looks acceptable at the default zoom fails"          | **FAIL**              | **FAIL**              |

**Reason.** Both candidates are, in the exact sense the task exists to fix, still textureless green
blobs. The catalogue `stats` expose only aggregate `textures` counts, so the spec's §13 open question
1 could not have predicted this: the olive's two textures and the fig's one texture belong to the
**trunk** (`oak`) and, for the olive, the **kerb stones** (`stone`). The canopy mesh that carries
79 % (olive) and 90 % (fig) of the triangles has **no base-colour texture, no `TEXCOORD_0`, no
`COLOR_0`, and 100 % flat-shaded triangles**. Under §4.5 rule 2 that untextured canopy would take
`PALETTE_MATERIALS.broadleaf` — the same flat `#6fa564` the retired paddock model used. The result is
the reported defect at higher tessellation (1,580 / 1,138 triangles instead of 348), not a fix.

Per §1, §2.3 and §4.6 a hero close-up gate failure returns `BLOCKED`. The only pre-authorized remedy
(§4.4) is the base-target ladder for the numeric footprint guards and the walk-under check; it is not
a remedy for the visual gate. No other species, slug, or model is pre-authorized, and the retired
paddock model may not be reintroduced.

---

## 4. Numeric footprint guards (§4.4) — computed for the hand-off, **not applied**

Computed from the intake-validated `SOURCE_BOUNDS` and the §4.4 fit constants. G1 uses
`max(0, halfExtent − ||anchor| − 13.5|)`; G2 uses `16.9 − (x + halfX)`.

| key          | model       | fit scale | total scale | halfX | halfZ |  G1 x |  G1 z | G2 east road |
| ------------ | ----------- | --------: | ----------: | ----: | ----: | ----: | ----: | -----------: |
| `west-1`     | `oliveTree` |  0.939469 |    1.033416 | 1.785 | 2.008 | 0.000 | 0.000 |       30.515 |
| `west-2`     | `oliveTree` |  0.939469 |    1.174336 | 2.028 | 2.281 | 0.928 | 1.181 |       29.472 |
| `east-1`     | `figTree`   |  0.964302 |    1.157163 | 1.753 | 1.927 | 0.653 | 0.000 |        0.547 |
| `east-2`     | `figTree`   |  0.964302 |    1.012518 | 1.534 | 1.686 | 0.000 | 0.386 |        0.266 |
| `north-east` | `oliveTree` |  0.939469 |    1.080389 | 1.866 | 2.099 | 0.000 | 1.299 |        9.834 |
| `north-west` | `oliveTree` |  0.939469 |    1.174336 | 2.028 | 2.281 | 0.000 | 1.181 |       19.372 |
| `south-west` | `figTree`   |  0.964302 |    1.157163 | 1.753 | 1.927 | 0.053 | 0.000 |       30.347 |

- Worst G1 = **1.299** (cap 1.35) — margin 0.051.
- Minimum G2 = **0.266** (floor 0.25) at `east-2`.
- Olive `west-2` to the south road inner edge `z = 16.9` = **2.219**.
- **No remedy step was fired**: every guard passes at the locked base targets (olive 3.3825, fig
  2.80), so the §4.4 ladder was never needed.

Every explicitly locked §4.4 value reproduces exactly: `west-1` 0; `west-2` x 0.928 / z 1.181;
`north-east` z 1.299; `north-west` z 1.181; `east-1` x 0.653 and G2 0.547; `east-2` x 0 and G2
0.266; `south-west` x 0.053; `west-2` south-road distance 2.219. One axis is not stated in the
locked list — `east-2` **z computes to 0.386**, which is inside the 1.35 cap; it is reported here
rather than silently rounded to the spec's `east-2 0`.

**The guards are not the blocker.** The block is the close-up visual-fit gate.

---

## 5. Amendment 1 — structural canopy pre-screen (2026-12-10)

> **Outcome: `BLOCKED` again.** The bounded §15.2 pre-screen produced **zero passers**, and the
> §15.2 calibration control is factually invalid for the shipped bytes. §15.5 therefore requires
> STOP. The hybrid GLB-trunk + procedural leaf-card composite is a **new spec slice requiring its
> own approval** and was **not built**.

### 5.1 Canopy probe (`scripts/canopy-probe.mjs`)

A pure, network-free module beside the intake validator. It emits the per-material canopy report
that the aggregate catalogue `stats.textures` count cannot provide: mesh name, triangles,
`baseColorTexture` presence with image dimensions and `hasAlpha`, `alphaMode`, `alphaCutoff`,
`doubleSided`, UV presence, `COLOR_0` presence, flat-shaded fraction, mean centroid height, and
per-mesh plus model bounds.

Canopy classification is **geometric, never name-based** (material names are untrusted):

> `CANOPY_RULE` — a mesh is canopy-classified when the mean height of its triangle centroids is
> above the mean height of every triangle centroid in the model.

Pass criterion (exactly §15.3): `>= 50 %` of canopy triangles sit on a base-colour-textured or
MASK-alpha material.

`node --test scripts/test-canopy-probe.mjs` → **8 tests, 8 pass, 0 fail** (offline synthetic
fixtures: textured canopy passes; untextured canopy fails; MASK-with-alpha vs MASK-without-alpha;
flat vs smooth detection; name-independent classification; `COLOR_0`/UV/`doubleSided`/image
dimensions/bounds recording; degenerate fallback; and a regression guard on the shipped cherry
control).

### 5.2 Calibration control — **the §15.2 premise does not hold**

§15.2 states the probe "must classify its canopy as textured" for the already-received,
gate-accepted `cherry-tree-blossom.glb`. The shipped bytes say otherwise:

| Mesh                    | Material   | Triangles | `baseColorTexture` | `TEXCOORD_0` | `COLOR_0` | Flat-shaded |
| ----------------------- | ---------- | --------: | :----------------: | :----------: | :-------: | ----------: |
| `cherry-tree-blossom_0` | `timber`   |       222 | **yes** (image 0)  |     yes      |    no     |        1.00 |
| `cherry-tree-blossom_1` | `blossom`  |     2,000 |       **no**       |    **no**    |  **no**   |    **0.00** |
| `cherry-tree-blossom_2` | `concrete` |        72 | **yes** (image 1)  |     yes      |    no     |        0.18 |

The cherry canopy is **untextured**. Its two textures are `wood` (trunk) and `concrete` (base slab).
**The probe cannot be "fixed" to classify it as textured without falsifying evidence.** What
actually distinguishes the gate-accepted cherry from the gate-rejected olive/fig is **shading**:
the cherry canopy is 100 % **smooth**-shaded (`flatShadedFraction 0.00`), while the olive and fig
canopies are 100 % **flat**-shaded. The §15.3 texture criterion is therefore not the discriminator
the amendment assumes.

### 5.3 Pre-screen table — all four §15.2 candidates (raw evidence)

Licence recheck via the read-only `get_asset` tool on **2026-12-10**: all four are `published`,
`license.slug: cc0-1.0`, `attributionRequired: false`, **no `attributionText` field**, contributor
`3dassets` / `3D Assets`, `aiGenerated: true`. One-time GET per immutable URL into
`/tmp/opencode/task023-glb-cache`; full `validateGlb` structural validation passed for all four.

| #   | Candidate                                            | id    |  Bytes | SHA-256 (first 16)  | Extensions                                  |  Tris | Canopy mesh(es) / material                                              | Canopy tris | Textured | MASK-α | Coverage | Flat | **§15.3** |
| --- | ---------------------------------------------------- | ----- | -----: | ------------------- | ------------------------------------------- | ----: | ----------------------------------------------------------------------- | ----------: | -------: | -----: | -------: | ---: | --------- |
| P1  | Olive Tree (Vineyard and Winery)                     | 36824 | 98,276 | `31e40e2158ff23fd…` | `EXT_texture_webp`, `KHR_mesh_quantization` |   672 | `olive-tree-leaf` / `leaf`                                              |         520 |        0 |      0 |  **0 %** | 1.00 | **FAIL**  |
| P2  | Flowering Park Tree (Theme Park Rides and Coasters)  | 28703 | 68,020 | `38957069a75f5a1d…` | same                                        | 1,132 | `…flowering-tree_3` / `red`                                             |         504 |        0 |      0 |  **0 %** | 1.00 | **FAIL**  |
| P3  | Orchard Apple Tree (Allotments and Community Garden) | 35167 | 34,320 | `984b5ac07d6a7e1d…` | same                                        |   516 | `orchard-tree-leaf` / `leaf` + `orchard-tree-terracotta` / `terracotta` |         412 |        0 |      0 |  **0 %** | 1.00 | **FAIL**  |
| P4  | Broadleaf Park Tree (City Park and Playground)       | 33684 | 21,424 | `1de43b04552d8c6c…` | same                                        |   278 | `park-tree-broadleaf-grass` / `grass`                                   |         190 |        0 |      0 |  **0 %** | 1.00 | **FAIL**  |

Every candidate's embedded images are `image/webp` with `hasAlpha: false` (P1 2 × 512², P2 1 × 512²,
P3 1 × 256², P4 1 × 256²), and every material is `OPAQUE`. In every file the only textured material
is the trunk (`oak` / `timber`, image `wood`) plus P1's `soil` (image `concrete`).

**Zero passers.** §15.4 selection was therefore **not applied**: it operates on passers, and there
are none. No asset replaced the §4.1 rows, no supersession was recorded, and `paddock-tree.glb`
was **not** retired — the retirement is only true once a real replacement ships.

### 5.4 The pattern this reveals

Across six independent 3DAssets.dev tree models received and parsed in this task (cherry 30082,
olive 37095, fig 37096, and pre-screen 36824 / 28703 / 35167 / 33684), **no canopy mesh has ever
carried a base-colour texture**. Textures are consistently applied to `wood`/`timber`/`oak` and
`concrete`/`soil` only; the foliage materials (`leaf`, `green`, `blossom`, `grass`, `red`,
`terracotta`) are always flat `baseColorFactor` with no UVs and no `COLOR_0`.

The catalogue `stats.textures` count therefore cannot distinguish a usable tree from an unusable
one — which is precisely the durable lesson §15 was written to apply, and it applies to the whole
catalogue rather than to two assets.

### 5.5 Pre-screen evidence

`docs/reviews/TASK-023/pre-screen.json` holds the full raw parse evidence per candidate: received
bytes and SHA-256, extensions, dated licence recheck, per-mesh canopy facts, canopy classification,
coverage, pass/fail, and the control result with its failure reason. `docs/reviews/TASK-023/source-selection.json`
records the five metadata-only rejects (36195 plum, 38135 courtyard, 2108 autumn orchard with
`catalogue stats.textures == 0`; 37095 and 37096 from the prior rejection) plus the pre-screen
outcome block.

---

## 6. What changed on this branch

### 6.1 Implemented (spec §4.2 and §15.3, additive, ships no asset)

| File                                         | Change                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| -------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `scripts/prepare-glb-foliage-props.mjs`      | `TASK_023_ASSETS` (two hero records, §4.1 table order), `ASSETS_BY_SET`, `--set task019\|task023` gating in `parseArgs`, `isAllowlistedUrl(value, set)` and `fetchExact(url, fetchImpl, set)` compared against the selected set only, `assertEvidencePathForSet` evidence-path protection in `runIntake({ set })`, set-specific selection `note` and provenance `task`, additive per-image `hasAlpha` derived from the actual bytes, and the TASK-023 MASK/alpha gate (`material-role` rejection). |
| `scripts/canopy-probe.mjs`                   | New pure canopy probe (§15.3): per-mesh canopy report, geometric canopy classification, coverage, pass/fail. No network, no filesystem.                                                                                                                                                                                                                                                                                                                                                            |
| `scripts/pre-screen-glb-canopies.mjs`        | New bounded pre-screen driver: closed four-URL §15.2 allowlist (deliberately **not** in the shipping `ASSETS_BY_SET`), one GET per URL, structural validation, canopy probe, `pre-screen.json` only. Writes no derivative and touches no manifest.                                                                                                                                                                                                                                                 |
| `scripts/test-canopy-probe.mjs`              | Eight offline probe cases.                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| `scripts/test-prepare-glb-foliage-props.mjs` | Nine new offline cases: two-record allowlist, cross-set URL refusal both ways, `--set` gating, evidence-path refusal both ways, `hasAlpha` for PNG/WebP/JPEG, TASK-019 rule parity under the new gate, MASK accepted/rejected, no paddock download in a `task023` run, and the `material-role` rejection reason. All **15 pre-existing cases still pass**.                                                                                                                                         |

`node --test scripts/test-prepare-glb-foliage-props.mjs` → **24 tests, 24 pass, 0 fail**.
`node --test scripts/test-canopy-probe.mjs` → **8 tests, 8 pass, 0 fail**.

### 6.2 Deliberately **not** implemented (blocked by the gate)

Nothing from §4.3–§4.9 shipped: no paddock retirement, no `assetManifest.ts` / `glbModels.ts` /
`GLBFoliage.tsx` / `InstancedGLB.tsx` / `AssetProbe.tsx` change, no `verify-assets.mjs` constant
change, no `THIRD_PARTY_NOTICES.md` change, no §14 documentation change. Both received GLBs were
removed from `apps/web/public/assets/models/foliage/` after validation; they exist only in the
external cache `/tmp/opencode/task023-glb-cache`, never in Git.

`docs/game/world.md`, `docs/game/art-bible.md`, `docs/game/characters.md`, `docs/game/roadmap.md`,
`docs/technical/assets-licensing.md`, `docs/technical/rendering-performance.md`, and
`docs/technical/testing.md` were **not** updated, because every §14 change describes a shipped
inventory, species identity, budget, and cap that does not exist. Writing them would have asserted
a false current state.

### 6.3 Verification actually run

| Command                                                                                                            | Result                                                                                                               |
| ------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------- |
| `node --test scripts/test-prepare-glb-foliage-props.mjs`                                                           | 24 tests, 24 pass, 0 fail                                                                                            |
| `node --test scripts/test-canopy-probe.mjs`                                                                        | 8 tests, 8 pass, 0 fail                                                                                              |
| `node scripts/pre-screen-glb-canopies.mjs --cache /tmp/opencode/task023-glb-cache --confirm-cc0-review 2026-12-10` | 4 candidates downloaded once and parsed; `control cherry-tree-blossom.glb: INVALID`; 4 × FAIL; exit 1                |
| `node scripts/verify-assets.mjs`                                                                                   | `All checks passed.` — 75 files, 16,524,878 B, TASK-019 foliage 183,208 B / cap 183,208, props 87,820 B / cap 87,820 |
| `pnpm docs:check`                                                                                                  | `OK (112 docs, 906 internal links, 27 external links skipped, 0 warnings)`                                           |
| `pnpm format:check`                                                                                                | `All matched files use Prettier code style!`                                                                         |
| `pnpm lint` / `pnpm typecheck` / `pnpm test` / `pnpm build` / `pnpm check`                                         | all exit 0; 283 web tests pass                                                                                       |

---

## 7. Deviations from the specification

1. **The task is not completed.** §4.6's close-up gate failed for both hero models; §1/§2.3/§4.6
   require `BLOCKED`. Everything downstream of the gate (§4.3–§4.9, §14) is unexecuted by design.
2. **`docs/reviews/TASK-023/asset-provenance.json` carries no `retirements` array.** §4.3.2 requires
   one, but no retirement happened; recording `paddockTree` as retired would be false. The file
   records `taskOutcome: "BLOCKED"` and a `retirementNote` instead.
3. **`docs/reviews/TASK-023/source-selection.json` records `outcome: "rejected"` with
   `rejectionReason: "visual-fit"`.** The structural intake accepted both records; the visual gate
   rejected them. The utility preserves `visualFit` across deterministic reruns but recomputes
   `outcome`, so a rerun would restore `outcome: "accepted"` while keeping
   `visualFit.status: "rejected"`.
4. **No retirement tooling was added to the intake utility.** An earlier draft injected a
   `retirements` block into the TASK-023 artifacts; it was removed because the utility must never
   write a retirement record for a retirement that did not happen.
5. **Default-zoom and close-up captures use a purpose-built viewer, not the plaza scene.** The
   plaza never received the models, so the §4.6 "identical room and camera state" pair could not be
   produced inside the app. The viewer reproduces the production fit, palette, sink, isometric
   direction, ground height, character proxy, and the 60 % occupancy requirement, and it reports the
   exact measured values in `§3.1`. It is a judgement harness, not a production screenshot.
6. **Mobile 390×844 captures, per-tier counters, blocked-asset drills, matched benchmarks, and the
   container cold start were not run.** They belong to a completed swap; running them against an
   unchanged tree would produce evidence for a change that does not exist.
7. **The §15.2 calibration control was not made to pass.** The amendment requires the probe to
   classify the cherry canopy as textured; the shipped bytes prove it is not. The probe was
   corrected only where it was genuinely wrong (the fixture index encoding in its own tests); the
   pass criterion was **not** adjusted to manufacture a control pass, because that would have
   destroyed the instrument's purpose.
8. **The pre-screen allowlist lives outside `ASSETS_BY_SET`.** A pre-screen candidate is not an
   approved asset, so the four §15.2 URLs are a separate closed list in
   `scripts/pre-screen-glb-canopies.mjs`. The shipping allowlist still contains exactly the two
   approved sets, and `parseArgs` still rejects anything else.
9. **No slugs were fetched for the three metadata-only rejects.** §15.2 supplies ids and short
   names only (36195 plum, 38135 courtyard, 2108 autumn orchard). Recording them needed no
   catalogue read, and §15.1 bounds this cycle to four downloads, so no `search_assets` or
   `get_asset` call was made for them and no slug was invented.

---

## 8. TASK-021 hand-off facts

TASK-021 has **no new hand-off numbers from this task**, because nothing shipped. The facts it must
consume are unchanged from the merged TASK-019 baseline and remain:

- shipped inventory **75 files / 16,524,878 bytes**; effective ceiling 20,448,154 B; absolute cap
  24,718,396 B;
- TASK-019 foliage group 183,208 B (cap 183,208) and props group 87,820 B (cap 87,820);
- the broadleaf near-LOD placements still use the retired-candidate paddock model, so `east-2`
  clearance against the east road inner edge is still the **paddock** value, not a new one;
- the `FOLIAGE_GROUND_SINK` grounding rule was **not** introduced, because no new model ships.

The §4.9 hand-off numbers computed for the original olive/fig candidates (`east-2` 0.266 versus the
paddock's 0.270, `east-1` 0.547, olive `west-2` 2.219 from the south road inner edge, worst G1
1.299) are recorded in `§4` for reference only. They are **not** current: they describe a swap that
did not happen. Any future TASK-021 amendment must re-derive them from whatever model is eventually
approved.

---

## 9. Known limitations

- The blocker is a **catalogue-metadata gap**: 3DAssets.dev `stats` expose aggregate `textures`,
  `materials`, and `meshes` counts but no per-material texture, UV, or alpha facts. A candidate can
  advertise "2 textures" while its canopy is completely untextured. Any future broadleaf candidate
  must be checked for a **canopy** base-colour texture (or a `MASK` cutout) before it is proposed.
- The olive model does ship a loose ring of `stone` kerb blocks around the trunk (252 triangles,
  textured); the fig has no collar at all. Both facts are recorded for a future task.
- The close-up viewer is not part of the repository and is not reproducible from a clean checkout.
  Its inputs (the two cached GLBs, the fit constants, the palette, and the isometric direction) are
  all recorded above.

---

## 10. Evidence index

| Path                                                               | Content                                                                                                          |
| ------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------- |
| `docs/reviews/TASK-023/source-selection.json`                      | Two closed candidates, dated catalogue facts, `visualFit` rejection, `taskOutcome: BLOCKED`                      |
| `docs/reviews/TASK-023/asset-provenance.json`                      | Received/derivative hashes, extensions, geometry, per-mesh material and `hasAlpha` facts, `taskOutcome: BLOCKED` |
| `docs/reviews/TASK-023/visual-fit/olive-closeup-after.png`         | Olive at the mandated close-up crop (60 % occupancy) — **FAIL**                                                  |
| `docs/reviews/TASK-023/visual-fit/fig-closeup-after.png`           | Fig at the mandated close-up crop (60 % occupancy) — **FAIL**                                                    |
| `docs/reviews/TASK-023/visual-fit/paddock-closeup-before.png`      | Retired paddock model at the same crop — the reported defect                                                     |
| `docs/reviews/TASK-023/visual-fit/olive-default-zoom-after.png`    | Olive at production zoom 48 — acceptable only here                                                               |
| `docs/reviews/TASK-023/visual-fit/fig-default-zoom-after.png`      | Fig at production zoom 48 — acceptable only here                                                                 |
| `docs/reviews/TASK-023/visual-fit/paddock-default-zoom-before.png` | Paddock at production zoom 48                                                                                    |
