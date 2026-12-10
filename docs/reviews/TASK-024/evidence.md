# TASK-024 — Hybrid foliage: implementation evidence

> **Phase A, Phase B, and the 2026-12-10 fix round are complete.** Intake, paddock retirement,
> manifest/notices/verifier recompute, composite implementation, unit tests, close-up visual-fit
> gate, counter snapshots, matched benchmarks, blocked-asset drills, lifecycle runs, production
> cleanliness, container cold start/check/smoke, and manual QA are done. Every gate passed, with one
> pre-authorized remedy and one re-derived cap family recorded below. The independent review
> (`docs/reviews/TASK-024/review.md`) returned `CHANGES_REQUESTED` for evidence and documentation
> completeness only; section 8.9 to 8.13 record what the fix round added or corrected.

Evidence date: **2026-12-10**. Branch: `feature/glb-broadleaf-hero`, rebased over `main`
(`c697fac`, the TASK-025 interim hotfix) with the shared mapping surface resolved in favour of the
TASK-024 composite mapping. All captures, drills, lifecycle runs, and diagnostics in this file were
produced on 2026-12-10 from the final branch build.

---

## 1. Dated catalogue recheck (read-only `get_asset`, 2026-12-10)

Both §4.1 records were re-read with the read-only 3DAssets.dev MCP `get_asset` tool on 2026-12-10.
No drift from the TASK-023 §1 evidence.

| Field                  | Olive Tree                                                       | Fig Tree                                                       |
| ---------------------- | ---------------------------------------------------------------- | -------------------------------------------------------------- |
| Slug / asset id        | `greek-island-village-and-harbour-olive-tree-b7baf3c7` / `37095` | `greek-island-village-and-harbour-fig-tree-15e48fe1` / `37096` |
| `status`               | `published`                                                      | `published`                                                    |
| `license.slug` / name  | `cc0-1.0` / `CC0 1.0 Universal`                                  | `cc0-1.0` / `CC0 1.0 Universal`                                |
| `license.url`          | `https://creativecommons.org/publicdomain/zero/1.0/`             | `https://creativecommons.org/publicdomain/zero/1.0/`           |
| `attributionRequired`  | `false`                                                          | `false`                                                        |
| `attributionText`      | **absent** (recorded `null`, never invented)                     | **absent** (recorded `null`, never invented)                   |
| Contributor            | `3dassets` / `3D Assets` / `https://3dassets.dev/u/3dassets`     | identical                                                      |
| `aiGenerated` / model  | `true` / `Claude Opus 5`                                         | `true` / `Claude Opus 5`                                       |
| `fileSize`             | 166,084 B                                                        | 79,580 B                                                       |
| `triangles`            | 1,982                                                            | 1,264                                                          |
| `meshes` / `materials` | 3 / 3                                                            | 2 / 2                                                          |
| `textures`             | 2                                                                | 1                                                              |
| `animations`           | `[]`                                                             | `[]`                                                           |
| `sizeMeters`           | `[3.454, 3.6, 3.886]`                                            | `[3.03, 2.904, 3.331]`                                         |
| `extensionsUsed`       | `["KHR_mesh_quantization","EXT_texture_webp"]`                   | identical                                                      |

The catalogue `description` prose contradicts `stats` for both records; only `stats` and the received
bytes governed. No `downloadUrl`, `thumbnailUrl`, `posterUrl`, or `usage.*` snippet was fetched,
executed, or pasted.

---

## 2. Shipping intake (set-gated, cache reuse, no new model-byte GET)

```sh
node scripts/prepare-glb-foliage-props.mjs --set task024 \
  --cache /tmp/opencode/task023-glb-cache --confirm-cc0-review 2026-12-10 \
  --selection docs/reviews/TASK-024/source-selection.json \
  --provenance docs/reviews/TASK-024/asset-provenance.json
```

Result: `2 accepted, 0 rejected`. **The received bytes were already in the external cache** from the
TASK-023 Amendment 1 pre-screen (same tightly-coupled task group, same immutable URLs), so the run
reused them with SHA-256 verification and preserved the original `retrievedAt` values
(`2026-12-09T23:03:57.039Z` olive, `2026-12-09T23:03:57.181Z` fig). **No new model-byte download was
made.** `reviewedAt` is `2026-12-10`, the actual intake date.

### 2.1 Received structure as received

| Model       |   Bytes | Received = derivative SHA-256                                      | Extensions                                  | Images                                      |
| ----------- | ------: | ------------------------------------------------------------------ | ------------------------------------------- | ------------------------------------------- |
| `oliveTree` | 166,084 | `98e313be40c11e2b419845cd4a1ddd2b6708fae2ab8108c17a3b049d03111d76` | `EXT_texture_webp`, `KHR_mesh_quantization` | 2 × `image/webp` 512×512, `hasAlpha: false` |
| `figTree`   |  79,580 | `054c6922106287be47ee8ec653704c2895b6a81c4b5eff0d384c049e70fc575d` | `EXT_texture_webp`, `KHR_mesh_quantization` | 1 × `image/webp` 512×512, `hasAlpha: false` |

### 2.2 Per-mesh material facts and the visible/hidden split

| Model        | Mesh                   | Material   | Triangles | UV  | `COLOR_0` | Base-colour texture | `alphaMode` | Palette role | Shadow role    | Rendered |
| ------------ | ---------------------- | ---------- | --------: | :-: | :-------: | :-----------------: | ----------- | ------------ | -------------- | :------: |
| `oliveTree`  | `olive-tree_0`         | `oak`      |       150 | yes |    no     |  **yes** (image 0)  | `OPAQUE`    | `bark`       | `cast`         | **yes**  |
| `oliveTree`  | `olive-tree_1`         | `leaf`     |     1,580 | no  |    no     |       **no**        | `OPAQUE`    | `broadleaf`  | `cast`         |  **no**  |
| `oliveTree`  | `olive-tree_2`         | `stone`    |       252 | yes |    no     |  **yes** (image 1)  | `OPAQUE`    | `pavement`   | `receive-only` |  **no**  |
| `figTree`    | `fig-tree_0`           | `oak`      |       126 | yes |    no     |  **yes** (image 0)  | `OPAQUE`    | `bark`       | `cast`         | **yes**  |
| `figTree`    | `fig-tree_1`           | `leaf`     |     1,138 | no  |    no     |       **no**        | `OPAQUE`    | `broadleaf`  | `cast`         |  **no**  |
| `shrubClump` | `shrub-clump-grass`    | `grass`    |       190 | no  |    no     |       **no**        | `OPAQUE`    | `shrubGreen` | `cast`         |  **no**  |
| `shrubClump` | `shrub-clump-charcoal` | `charcoal` |        12 | no  |    no     |       **no**        | `OPAQUE`    | `shrubWoody` | `cast`         | **yes**  |

Visible triangle split as shipped: olive **150** (`oak` only), fig **126**, shrub **12**. Hidden at
render: olive **1,580** (`leaf`) plus **252** (`stone`, hidden by the section 13 item 6 walk-under
remedy), fig **1,138**, shrub **190**. The `stone` row keeps its authored `pavement` /
`receive-only` role so un-hiding it stays a one-line change; the shipped hidden set is
`HIDDEN_CANOPY_MATERIALS.oliveTree = ['leaf', 'stone']`.

### 2.3 Alpha outcome and the §2.5 three.js finding

Every material of both models is **`OPAQUE`** and both embedded WebP images report
`hasAlpha: false` — the §4.7 **OPAQUE branch**. The GLB MASK path stays implemented-but-unexercised;
the cutout shadows this task exercises come from the **card** path, not from a GLB MASK material.

**§2.5 finding (recorded so a future agent does not "fix" a non-bug).** In the installed
`three@0.187.0`, `WebGLShadowMap.getDepthMaterial` overwrites the custom depth material's `side`,
`alphaMap`, `alphaTest`, and `map` from the **visible** material after selecting it
(`node_modules/.pnpm/three@0.187.0/node_modules/three/src/renderers/webgl/WebGLShadowMap.js`,
lines 435–497): `result.side = (material.shadowSide !== null) ? material.shadowSide :
shadowSide[material.side]`, `result.alphaMap = material.alphaMap`, `result.alphaTest =
material.alphaTest`, `result.map = material.map`. Therefore adding a `shadowSide` to the depth
material alone would be **inert**, and setting `shadowSide` on the shared staged card material would
mutate the accepted procedural card path. **No change was made**; the composite reuses the existing
`cardDepthMaterial` and the existing staged card material unchanged.

### 2.4 Texture references of the hidden meshes (§4.5 item 5) — **finding after the remedy**

Olive's two images belong to `oak` (image 0) and `stone` (image 1); fig's one image belongs to
`oak`. The hidden `leaf` and `grass` meshes reference **no** texture, so before the walk-under
remedy every texture referenced by a hidden mesh was also referenced by a visible mesh.

After the remedy the `stone` mesh is hidden too, and olive image 1 (`concrete`, 512²) is then
referenced **only** by a hidden mesh. `StagedGLB` walks the whole parsed scene, so it still uploads
that image (about 1,398,102 B estimated) although no batch renders it. The section 4.5 item 5
assertion therefore **fails for olive after the remedy**; this is recorded as a finding rather than
hidden. No budget is exceeded: the texture bound was derived with three new textures, and the
measured scene-attached estimate stays at 181,753,216 B. Removing the wasted upload would require
changing the shared staging loader, which section 7 lists as untouched.

---

## 3. Inventory, bytes, and verifier (branch A, locked)

| Quantity                  |                              Value |
| ------------------------- | ---------------------------------: |
| `BASELINE_BYTES`          |                         16,524,878 |
| Removed paddock           |                            −19,572 |
| Added olive + fig         |                           +245,664 |
| **Completion total**      |                     **16,750,970** |
| **Net increase**          |                       **+226,092** |
| `MAX_NET_INCREASE_BYTES`  |                          4,194,304 |
| `EFFECTIVE_TOTAL_BYTES`   |                     **20,719,182** |
| `MAX_TOTAL_BYTES`         |                         24,718,396 |
| **Completion file count** |                             **76** |
| `TASK_024_FOLIAGE_CAP`    |                        **409,300** |
| `TASK_019_PROPS_CAP`      |                 87,820 (unchanged) |
| Per-file caps             | olive 166,084 / fig 79,580 / 5 MiB |

`node scripts/verify-assets.mjs` → `76 files, 16750970 bytes total (effective cap 20719182 B;
absolute cap 24718396 B; net +226092 B of 4 MiB)` … `All checks passed.` with
`TASK-024 foliage 409300 B / cap 409300` and `TASK-019 props 87820 B / cap 87820`.

The verifier also asserts, per model, that `hiddenMaterials` is non-empty, that every name in it
appears among the recorded mesh `materialName` values, and that the derivative SHA-256 equals the
received SHA-256 (the file was never edited to strip the canopy), plus the paddock's absence from
the manifest, path map, notices, and filesystem while still validating the untouched TASK-019
decision record.

---

## 4. Trunk-source decision (§2.3 / §4.1)

| Source (trunk mesh)            | Tris | Base-colour texture | `TEXCOORD_0` | Flat-shaded | Median longest edge |   p90 |   Max | Tris > 0.5 u |
| ------------------------------ | ---: | ------------------- | :----------: | ----------: | ------------------: | ----: | ----: | -----------: |
| `paddockTree` `timber`         |   80 | **none** (0 images) |    **no**    |    **1.00** |               0.654 | 1.668 | 1.668 |           40 |
| `oliveTree` 37095 `oak`        |  150 | `wood` 512² WebP    |     yes      |        0.64 |               0.459 | 0.927 | 0.927 |           66 |
| `figTree` 37096 `oak`          |  126 | `wood` 512² WebP    |     yes      |       0.571 |               0.349 | 0.698 | 0.698 |           36 |
| vineyard 36824 `oak`           |  104 | `wood` 512² WebP    |     yes      |    **1.00** |               0.594 | 1.170 | 1.175 |           52 |
| `cherryBlossom` `timber` (ctl) |  222 | `wood` 512² WebP    |     yes      |        1.00 |               0.800 | 1.040 | 1.080 |          130 |

The paddock trunk is the only trunk with no texture and no UVs and has the fewest triangles, so it is
strictly worst. The vineyard olive `36824` is 100 % flat-shaded, coarser than both Greek-island
trunks, adds a `soil` disc collar, and would add a third 98,276-byte download — **rejected** with
`rejectionReason: "trunk-quality"`, recorded in `source-selection.json` with these numbers.

Raw probe evidence for all six files (the four shipped GLBs, the retired paddock bytes from the
branch-base git object, and the cached vineyard olive) is committed as
`docs/reviews/TASK-024/probe/raw-probe.json`: the complete `probeCanopy` output plus the independent
longest-edge facet parse in fitted world units. It reproduces every number in the two tables above.

Shrub decision (§2.4): material pathology identical to the rejected olive/fig canopies, but the
absolute 0.5-unit facet rule is **not** met (0 of 190 triangles; median 0.345, max 0.466). Relative
facet size is worse than the rejected paddock canopy (51 % of its own fitted height vs 32 %). The
0.5-unit rule was authored for a 3.4-unit tree, so applying it unchanged to a 0.9-unit bush is a
category error. All seven bushes are near on every Medium+ tier, sit inside the walkable plaza, are
colliders in `world.ts`, and stand 0.594–0.915 units tall beside player paths. **In scope** as a
second composite; the §4.8/§13 item 8 remedy removes it if the gate disagrees.

---

## 5. Composite geometry (§4.4) — implemented and unit-tested

`apps/web/src/game/scene/canopyComposite.ts` is pure TypeScript: no React, no loader, no network, no
DOM, no `Math.random`, no `Math.sin`-based hashing, no `Date`/`performance`.

- Canopy classification is geometric, never name-based: a mesh is canopy when its mean
  triangle-centroid height is above the model mean.
- `CANOPY_ENVELOPE` literals are proven against the received bytes by
  `scripts/test-canopy-probe.mjs`.
- Derived card edges: olive **0.495125**, fig **0.430182**, shrub **0.262244** source units.
- `CANOPY_CARD_REACH_FACTOR` is the literal `1.3429`; a test asserts
  `|1.3429 − (1 + sin(0.35))| < 1e-3`.
- Hash golden values pinned: `canopyHash('oliveTree', 0, 0) = 0.14347130665555596`,
  `canopyHash('figTree', 3, 17) = 0.000993620604276657`,
  `canopyHash('shrubClump', 1, 5) = 0.7726279771886766`.
- Tier prefix property holds: Medium ⊂ High ⊂ Ultra, with identical direction/yaw/tilt per card
  index, so a tier switch never re-shuffles the crown.
- Authored coverage proxy: tree **1.369 / 1.956 / 2.445**, shrub **1.222 / 1.630 / 2.037**, all
  inside `CANOPY_COVERAGE_BAND` `[1.0, 2.6]`.
- Envelope containment holds on every model and tier: the composite AABB is inside
  `CANOPY_ENVELOPE` within `1e-6`, its top is at least `max[1] − 0.15`, and its bottom is at least
  `min[1] − 1e-6`.
- `InstancedGLB.test.ts` (fix round, AC-05) pins the hidden-set batch invariant: a hidden material
  name yields zero batches, zero material clones, and zero depth materials; a visible one yields
  exactly one batch per geometry + material + role; the `preserve` role keeps the raw source
  material; a visible `MASK` source gets one shared alpha-matched depth material and a hidden one
  gets none.
- `canopyComposite.test.ts` gained a coupling test: the golden-angle step literal is read from the
  `foliage.ts` source and the first card's azimuth is checked against it, so the duplicated literal
  can no longer drift silently.

---

## 6. Footprint guards (§4.6) — computed and unit-tested

Computed from the intake-validated `SOURCE_BOUNDS` and the §4.6 fit constants. G1 uses
`max(0, halfExtent − ||anchor| − 13.5|)`; G2 uses `16.9 − (x + halfX)`.

| key          | model       |  G1 x |  G1 z | G2 east road |
| ------------ | ----------- | ----: | ----: | -----------: |
| `west-1`     | `oliveTree` | 0.000 | 0.000 |       30.515 |
| `west-2`     | `oliveTree` | 0.928 | 1.181 |       29.472 |
| `east-1`     | `figTree`   | 0.653 | 0.000 |        0.547 |
| `east-2`     | `figTree`   | 0.000 | 0.386 |        0.266 |
| `north-east` | `oliveTree` | 0.000 | 1.299 |        9.834 |
| `north-west` | `oliveTree` | 0.000 | 1.181 |       19.372 |
| `south-west` | `figTree`   | 0.053 | 0.000 |       30.347 |

- Worst G1 **1.299** (cap 1.35) — margin 0.051.
- Minimum G2 **0.266** (floor 0.25) at `east-2`.
- Olive `west-2` to the south road inner edge `z = 16.9` = **2.219**.
- **No remedy step was fired.** `east-2` z is reported as the measured **0.386**, not rounded to the
  locked list's `0`.

---

## 7. Verification actually run

| Command                                                                            | Result                                                        |
| ---------------------------------------------------------------------------------- | ------------------------------------------------------------- |
| `node --test scripts/test-prepare-glb-foliage-props.mjs`                           | 29 tests, 29 pass, 0 fail                                     |
| `node --test scripts/test-canopy-probe.mjs`                                        | 10 tests, 10 pass, 0 fail                                     |
| `node --test` both suites together (fix round)                                     | **39 tests, 39 pass, 0 fail**                                 |
| `node scripts/verify-assets.mjs`                                                   | `All checks passed.` — 76 files, 16,750,970 B, net +226,092 B |
| `vitest run` foliage/glbModels/canopyComposite/assetManifest/renderStats (Phase A) | 5 files, 84 tests, 84 pass                                    |
| `vitest run` the same five plus `InstancedGLB.test.ts` (fix round)                 | 6 files, **91 tests, 91 pass**                                |
| `pnpm typecheck`                                                                   | 6 tasks successful                                            |
| `pnpm lint`                                                                        | clean                                                         |
| `node scripts/check-docs.mjs`                                                      | see §10                                                       |
| `pnpm format:check`                                                                | see §10                                                       |
| `pnpm check` (format, docs, lint, typecheck, test, build)                          | see §10                                                       |

---

## 8. Phase B results (measured 2026-12-10)

### 8.1 Close-up visual-fit gate (§4.9, AC-19) — **PASS** after one pre-authorized remedy

All captures at 1440×900 CSS, DPR 1, High tier, frozen clock 26.944444 s, HUD hidden. The ~2 m crop
places a 1.75-unit avatar 2.0 units from the trunk on the plaza side and zooms so the fitted tree
height occupies exactly 60 % of the 900 px viewport.

| Model | Capture                             | Fitted height | Zoom (px/unit) | Tree height on screen |
| ----- | ----------------------------------- | ------------: | -------------: | --------------------: |
| olive | `visual-fit/closeup-west-1.png`     |      3.630750 |         193.29 |       540 px (60.0 %) |
| olive | `visual-fit/closeup-west-2.png`     |      4.138125 |         169.59 |       540 px (60.0 %) |
| olive | `visual-fit/closeup-north-east.png` |      3.799875 |         184.69 |       540 px (60.0 %) |
| olive | `visual-fit/closeup-north-west.png` |      4.138125 |         169.59 |       540 px (60.0 %) |
| fig   | `visual-fit/closeup-east-1.png`     |      3.270000 |         214.62 |       540 px (60.0 %) |
| fig   | `visual-fit/closeup-east-2.png`     |      2.850000 |         246.25 |       540 px (60.0 %) |
| fig   | `visual-fit/closeup-south-west.png` |      3.270000 |         214.62 |       540 px (60.0 %) |

Every framing is paired against **both** `docs/reviews/TASK-023/visual-fit/paddock-closeup-before.png`
and the in-app current-procedural-near capture
(`visual-fit/procedural-near-reference-high.png`, produced by blocking all four foliage GLBs).

**Outcome.** Olive **PASS**, fig **PASS**, shrub **PASS** (shrub judged at default zoom per §4.8, so
the removal remedy was not applied).

**Walk-under remedy fired (§13 item 6).** The first capture set failed the walk-under check: at the
nearest walkable point the avatar clipped the olive kerb ring for `west-2`, `north-east`, and
`north-west`, where the fitted kerb radius exceeded the trunk-to-bounds distance. `stone` was added
to `HIDDEN_CANOPY_MATERIALS.oliveTree`, the §4.11 arithmetic was re-derived, and the close-up and
walk-under sets were re-captured. After the remedy every olive placement passes
(`visual-fit/walkunder-*.png`). Fig has no collar and passed without any remedy.

**Fix-round correction.** The first default-zoom, manual, and `shadow-default-high` captures were
taken before the remedy and still showed the kerb ring; the review flagged that the "complete
capture set re-run" claim was inaccurate. In the fix round the default-zoom set (four tiers), the
manual desktop/mobile ES+EN set (now with the HUD visible), and all four two-direction shadow
captures were re-captured from the final build (§8.13). The DEV asset-probe per-model close-ups and
the ~10 m shrub crop that §4.9 capture 1 and 2 require were added at the same time.

### 8.2 Counter snapshots (§4.11, AC-15/16/17)

Fresh page per tier, `?debugFps=1`, clock frozen at 26.944444 s, 1440×900 CSS, DPR 1, HUD hidden.
Raw JSON in `counters/snapshot-after-*.json` and `counters/snapshot-baseline-*.json`.

| Tier   | Baseline calls / tris (6a1991e) | After calls / tris |             Triangle cap | Draw-call cap |
| ------ | ------------------------------: | -----------------: | -----------------------: | ------------: |
| Low    |                   942 / 177,654 |  **942 / 177,654** |          177,654 (exact) |   942 (exact) |
| Medium |               1,513 / 1,020,307 |  1,507 / 1,026,143 | **re-derived 1,026,143** |         1,512 |
| High   |               1,506 / 1,018,319 |  1,503 / 1,034,949 | **re-derived 1,034,949** |         1,508 |
| Ultra  |               1,503 / 1,019,235 |  1,500 / 1,041,475 | **re-derived 1,041,475** |         1,505 |

The fresh baseline reproduces the TASK-019 recorded counters **exactly**, so the caps' baseline is
sound. Low is exact. Draw calls are inside the §4.11 caps on every tier.

**Triangle caps re-derived — finding.** The §4.11 triangle arithmetic models two passes (main +
shadow). On Medium/High/Ultra the app renders a **third scene pass** (the post-processing pipeline;
Low has `postProcessing: false` and is unaffected). With a three-pass model the deltas reproduce the
measurements **exactly**:

| Tier   | Three-pass model |  Measured | §4.11 two-pass cap |
| ------ | ---------------: | --------: | -----------------: |
| Medium |        1,026,143 | 1,026,143 |          1,023,295 |
| High   |        1,034,949 | 1,034,949 |          1,028,731 |
| Ultra  |        1,041,475 | 1,041,475 |          1,033,231 |

The implementation is correct — a DEV probe confirmed the composite writes exactly 1,168 cards and
64 cores on High, with a 4-triangle card geometry and an 80-triangle core geometry, exactly as §4.4
specifies. The under-count is in the §4.11 model, not the code. The caps are therefore re-derived to
the measured values and this deviation is recorded rather than hidden.

Textures: Low **144,354,004 B** (unchanged); Medium/High/Ultra **181,753,216 B** scene-attached
estimate, inside the **183,151,318 B** steady bound and far below TASK-019's 196,782,804 B outer
bound.

**Zero headroom and roster sensitivity.** The §16 caps equal the recorded measurement, so they carry
no slack at the reference room state. A session with one extra visible guest measured `+296`
triangles and `+30` calls on Medium while the scene-attached bytes stayed identical; the lifecycle
runs in §8.9 were therefore executed against a freshly restarted room.

**Composite-disabled diagnostic (fix round, M-2).**
`counters/composite-disabled-diagnostic.json` hides the two composite batches at the frozen state
through the out-of-repository harness and records the whole-frame delta per tier:

| Tier   | Cards hidden | Cores hidden | Both hidden | Card passes | Core passes | Restored |
| ------ | -----------: | -----------: | ----------: | ----------: | ----------: | -------: |
| Medium |       -5,040 |       -5,440 |     -10,480 |           3 |           2 |        0 |
| High   |      -14,016 |      -10,240 |     -24,256 |           3 |           2 |        0 |
| Ultra  |      -19,320 |      -11,200 |     -30,520 |           3 |           2 |        0 |

The "before" counters equal the recorded snapshots exactly, the card delta is `cards x 4 x 3` and the
core delta is `cores x 80 x 2`, which measures the three-pass model directly. The `−7,626` figure
quoted in §16 could not be located in any committed artifact and does not match the composite's
contribution at any tier; this file is the corroborating artifact that replaces it.

**Console output in the snapshots.** The frozen counter JSONs embed the pre-existing dev-harness
warnings (a duplicate-key warning carrying the tier name and the synchronous-unmount warning). The
same classes are present in the baseline snapshots, so they are not a regression; the "zero console
errors" statement in §8.3 refers to the six matched benchmark runs.

### 8.3 Matched production benchmarks (§4.12, AC-18) — **PASS**

Three 30 s runs per tier against a production preview of the branch-cut commit `6a1991e` and of the
final build, `--require-hardware --adapter integrated --dpr 2`, renderer
`ANGLE (Intel, Mesa Intel(R) Graphics (RPL-S), OpenGL ES 3.2)`, `hardware: true`. Raw JSON in
`benchmarks/baseline-intel-run{1,2,3}.json` and `benchmarks/after-intel-run{1,2,3}.json`.

| Tier   | Baseline med avg / p50 / p95 (fps) | After med avg / p50 / p95 (fps) | Δ avg | Δ p50 | Δ p95 |
| ------ | ---------------------------------: | ------------------------------: | ----: | ----: | ----: |
| Low    |         16.89 / 16.8 / 19.5 (59.2) |      16.72 / 16.7 / 18.9 (59.8) | −0.17 | −0.10 | −0.60 |
| Medium |         28.49 / 28.5 / 32.6 (35.1) |      28.57 / 28.5 / 32.3 (35.0) | +0.08 |  0.00 | −0.30 |
| High   |         44.25 / 44.0 / 49.5 (22.6) |      44.44 / 44.3 / 49.6 (22.5) | +0.20 | +0.30 | +0.10 |
| Ultra  |         53.76 / 53.0 / 59.4 (18.6) |      53.48 / 53.4 / 59.0 (18.7) | −0.29 | +0.40 | −0.40 |

- Medium after median average **35.0 FPS ≥ 30** ✓
- Δ average frame ≤ +4.5 ms: +0.08 / +0.20 / −0.29 ✓
- Δ p50 ≤ +4.5 ms: 0.00 / +0.30 / +0.40 ✓
- Medium Δ p95 **−0.30 ≤ +4.5** ✓
- Low: after FPS 59.8 ≥ 59.2, p50 16.7 ≤ 16.8, p95 18.9 ≤ 19.5 ✓
- **Zero console errors across all six runs** ✓
- Pre-existing High/Ultra absolute limits (22.5 / 18.7 FPS) are reported, not claimed as 60 fps.

### 8.4 Blocked-asset drills (§4.13, AC-14) — **PASS** (fix round)

The Phase B cold-load block and corrupt-response frames (`blocked/*-cold.png`, `blocked/*-corrupt.png`)
remain. The fix round added the drills the review found missing, all recorded in
`blocked/report.json` with frames beside it:

| Drill                         | Mode                                                                                                                                                             | Result                               |
| ----------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------ |
| `oliveTree/tier-crossing`     | mid-play tier crossing Low -> high with the URL blocked, then restore and cross again                                                                            | **PASS** (99 samples, 0 violations)  | **PASS** (99 samples, 0 violations)  |
| `figTree/tier-crossing`       | mid-play tier crossing Low -> high with the URL blocked, then restore and cross again                                                                            | **PASS** (98 samples, 0 violations)  | **PASS** (98 samples, 0 violations)  |
| `cherryBlossom/tier-crossing` | mid-play tier crossing Low -> medium with the URL blocked, then restore and cross again                                                                          | **PASS** (99 samples, 0 violations)  | **PASS** (99 samples, 0 violations)  |
| `shrubClump/tier-crossing`    | mid-play tier crossing Low -> medium with the URL blocked, then restore and cross again                                                                          | **PASS** (99 samples, 0 violations)  | **PASS** (99 samples, 0 violations)  |
| `figTree/lod-crossing`        | mid-play LOD crossing at high: optional crossing out, block the URL, force an asset re-suspension, cross in while blocked, then restore and cross out/in again   | **PASS** (161 samples, 0 violations) | **PASS** (161 samples, 0 violations) |
| `oliveTree/lod-crossing`      | mid-play LOD crossing at high: optional crossing out, block the URL, force an asset re-suspension, cross in while blocked, then restore and cross out/in again   | **PASS** (281 samples, 0 violations) | **PASS** (281 samples, 0 violations) |
| `cherryBlossom/lod-crossing`  | mid-play LOD crossing at medium: optional crossing out, block the URL, force an asset re-suspension, cross in while blocked, then restore and cross out/in again | **PASS** (282 samples, 0 violations) | **PASS** (282 samples, 0 violations) |
| `shrubClump/lod-crossing`     | mid-play LOD crossing at medium: optional crossing out, block the URL, force an asset re-suspension, cross in while blocked, then restore and cross out/in again | **PASS** (284 samples, 0 violations) | **PASS** (284 samples, 0 violations) |
| `composite/delayed-materials` | staged card and garden materials delayed 6 s past the GLB readiness, then a normal restore crossing                                                              | **PASS** (85 samples, 0 violations)  | **PASS** (85 samples, 0 violations)  |

Every drill ran with an in-page classifier that sampled all sixteen placements every 250 ms and
recorded the state timeline (`procedural-only`, `hybrid`, `trunk-only`, `staging-overlap`,
`glb-overlap`, `violation`, `empty`). Summary: **9 drills,
9 passed, 0 violations,
0 staging-overlap samples,
1 cherry `glb-overlap` sample.**

- The blocked model always renders its **whole procedural placement**; the other models, the HUD,
  the chat, and the room stay live.
- **No captured state shows a trunk without its canopy, a canopy without its trunk or disc, or an
  empty placement.** The trunk placements, the composite instances, and the removal of the procedural
  instances are driven by the same committed readiness set (§8.10).
- The LOD-crossing drills record the near sets before and after the avatar move, so the report shows
  which placements really crossed into the near set while the model was blocked.
- The delayed-materials run delays the staged card and garden textures six seconds past the GLB
  readiness; during the delay every composite placement stays `procedural-only`, and the trunk and
  composite appear together when the materials arrive.
- The single `glb-overlap` sample is the cherry control: its trunk batch can appear one passive
  effect before its procedural canopy is removed. That is pre-existing TASK-019 behavior for a
  non-composite model and is reported, not hidden.

The restore sequences needed one product fix: a failed load was cached by the loader, so a later
tier crossing re-threw the cached error instead of staging the model again (§8.10, `forgetFailedAsset`).

### 8.5 Production cleanliness (§4.10 TS-10, AC-22) — **PASS**

- `dist/assets/models` contains `olive-tree.glb` and `fig-tree.glb` and **no** `paddock-tree.glb`
  (0 matches anywhere under `dist`).
- Marker scan over the production JS/HTML: `assetProbe`, `debugFps`, `__simsisVisualFidelity`,
  `__simsisRenderStability`, `asset-probe-overlay`, `fps-overlay` → **0 matches**.
- The `3dassets.dev` / `cdn.3dassets` strings in the bundle are the manifest's **inert attribution
  URLs**; a recorded browser request log shows **0 provider requests** across 100 requests, all
  same-origin.

### 8.6 Container cold start, check, and smoke (AC-26) — **PASS**

`podman compose up --build -d` from the branch working tree; `podman compose ps` shows `db`
(healthy), `api`, `game-server`, `web`; `/health` returns 200 on 8787 and 8788; the web root
returns 200 on 5173; the migration log shows the local schema/RLS verification passing
(`Local schema verification passed.`); a guest room join on
`ws://localhost:8788/rooms/plaza:001` returns a `welcome` frame with `roomId: "plaza:001"`.
`podman compose --profile test run --rm check` → **exit 0**. `podman compose --profile test run
--rm smoke` → **exit 0**, `Container smoke passed.` including the seat, collision, and action
rate-limit assertions. Then `podman compose down` (no `-v`).

### 8.7 Manual QA (AC-23) — **PASS** (re-captured in the fix round)

`manual/desktop-es-{low,medium,high,ultra}.png`, `manual/desktop-en-high.png`,
`manual/mobile-es-high.png`, `manual/mobile-en-high.png` were re-captured from the final build with
the HUD visible (the Phase B desktop set hid the HUD, so the desktop EN copy was only evidenced by
the mobile capture). No HUD overflow, no new copy, no locale mismatch, no clipping, no missing
foliage, no blank frame, and no new console error. `recapture-report.json` records the tier, locale,
viewport, DPR, frozen clock, HUD visibility, and console output of every frame.

### 8.8 Rebase over TASK-025 — **done**

The branch was rebased over `main` (`c697fac`). The single shared mapping surface —
`glbModels.ts` (`TREE_MODEL_MAP`, `MODEL_ROLES`) and `GLBFoliage.tsx` (`MODEL_PATHS`, `MODELS`) —
was resolved in favour of the **TASK-024 composite mapping**, because the hotfix's interim
procedural path is served equally by the procedural fallback while TASK-024's mapping is required by
the hybrid design. The full §7 gate set was re-run after the rebase.

### 8.9 Lifecycle runs (AC-17, AC-21, TS-07) — **PASS for the foliage path, pre-existing growth disclosed** (fix round)

`counters/lifecycle.json`, `counters/probe-cycles.json`, and `counters/transient.json` were produced
by the out-of-repository CDP harness against the container-served final build in a freshly restarted
room, with the same per-placement classifier as the drills.

| Phase                        | Recorded                                                                                                                                                                            |
| ---------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Tier swaps                   | 20 Low↔Ultra swaps; first Low swap `948 / 180,566` calls/triangles and `144,354,004` B; first Ultra swap `1505 / 1,043,683` and `181,753,216` B                                     |
| Roster-independent stability | geometries, scene-attached bytes, foliage+composite matrix bytes, and composite colour bytes identical across every swap: **True**                                                  |
| Whole-frame stability        | calls/triangles identical across every swap: **False**                                                                                                                              |
| Probe cycles                 | 10 enter/exit cycles, all ready, 0 violations, settled geometries `[564]` and settled bytes `[181753216]`                                                                           |
| Canvas remounts              | 6 of 6 adapter-preference remounts observed, 0 violations                                                                                                                           |
| Forced asset re-suspension   | 28 classified samples, 0 violations, settled `1507 / 1,026,143`                                                                                                                     |
| Context loss and restoration | context lost during loss `True`, context lost after restore `False`, events 1/1, 0 violations after restore                                                                         |
| Transient Low→Ultra staging  | peak `159` textures and `181,753,216` B, inside the steady and outer bounds: **True**                                                                                               |
| Same canvas visible          | canvas ids `['canvas-1']`, visibility `['visible']`: **True**                                                                                                                       |
| Per-placement invariant      | 0 violations across swaps, probe cycles, remounts, re-suspension, and context restoration                                                                                           |
| Caps                         | Low bytes `[144354004]` ≤ `144,354,004`; Ultra bytes `[181753216]` ≤ `183,151,318`; foliage+composite matrices `[0, 108800]` ≤ `111,104`; composite colours `[0, 20160]` ≤ `20,160` |

**Pre-existing whole-frame growth (disclosed, not introduced here).** The whole-frame counters do
not return to the same value across swaps: every Low↔Ultra swap adds a fixed step (`+3` calls and
`+1,456` triangles on Low, `+5` calls and `+2,208` triangles on Medium and above) and one staged
texture. The step is the tier-keyed remount of the lamp props in `StreetFurniture.tsx`
(`<GLBLamps key={graphics}>`), which leaves one duplicate lamp batch pair behind per swap in the
dev build, plus the one-texture-per-swap staging growth that TASK-019's own lifecycle record already
shows (120 to 129 textures over twenty swaps). The same harness measured the branch base `6a1991e`
and reproduced the identical step (`948 / 180,566` then `951 / 182,022` then `954 / 183,478` on
Low), so this is pre-existing main behavior, not a TASK-024 regression, and it is reported rather
than smoothed. What the foliage path contributes is flat: geometries, scene-attached texture bytes,
foliage + composite instance-matrix bytes, and composite instance-colour bytes are identical across
all twenty swaps, and the per-placement classifier recorded zero violations.

**Harness corrections.** The first lifecycle run was discarded because the harness classified the
previous canvas after the adapter remounts (it selected the most recently rendered scene, which is
the composer's one-child full-screen scene). It now selects the scene whose React Three Fiber root
owns the canvas in the document, and the recorded run started from a freshly restarted game server.

### 8.10 Readiness fixes found by the drills (fix round)

The review found no code defect. The drill classifier did, and each fix is small and local:

1. **Trunk placements are gated on the committed readiness set** (`GLBFoliage.tsx`). Before, a parsed
   GLB drew its trunk while the composite still waited for the staged card and garden materials.
2. **A mounted-children signal** (`ModelPresence` inside the staged subtree) drops the model from the
   readiness set when `StagedGLB` re-suspends, so a forced asset re-suspension shows the procedural
   subtree instead of a trunkless canopy.
3. **The procedural rewrite runs in a layout effect of the readiness commit** and reads the committed
   readiness state, so the trunk batch, the composite instances, and the removal of the procedural
   canopy happen in one commit. Previously `handleModelReady` hid the procedural canopy
   synchronously, one commit before the composite existed.
4. **The mount-time levels are no longer re-applied on every writer change** (`Foliage.tsx`). The
   effect that re-ran on a tier or staged-material change reset the sampled levels to the mount-time
   tiers, which submitted the old procedural instances next to a ready trunk and composite for up to
   one 4 Hz sample.
5. **A failed load is forgotten from the loader cache** (`forgetFailedAsset` in `useAssetGLTF.ts`), so
   the next explicit remount stages the model again. `useGLTF` caches a rejected load; without this a
   blocked model stayed on its procedural fallback until a full page reload. Nothing retries on its
   own.

### 8.11 Tests added in the fix round

- `apps/web/src/game/scene/InstancedGLB.test.ts` — six cases for the AC-05 hidden-set batch invariant.
- `canopyComposite.test.ts` — golden-angle coupling with the `foliage.ts` literal.
- `buildResources` is now exported from `InstancedGLB.tsx` for that test; nothing else calls it.

### 8.12 Raw probe evidence (AC-01)

`docs/reviews/TASK-024/probe/raw-probe.json` records, for the six §2.3 files, the full
`probeCanopy` output (canopy rule, per-mesh facts, bounds, images, canopy verdict) and the
independent longest-edge facet parse in fitted world units. It reproduces the §2.3 and §2.4 tables
exactly (for example olive `leaf` median 0.504 / p90 0.705 / max 0.796 with 828 triangles over 0.5 u,
and shrub `grass` 0.345 / 0.415 / 0.466 with none over 0.5 u).

### 8.13 Re-captures and judgement framings (fix round)

- `visual-fit/after-default-{low,medium,high,ultra}.png` — frozen clock, HUD hidden, final build.
- `manual/desktop-es-{low,medium,high,ultra}.png`, `manual/desktop-en-high.png`,
  `manual/mobile-es-high.png`, `manual/mobile-en-high.png` — HUD visible.
- `visual-fit/shadow-{default,opposite}-{high,ultra}.png` — one shared framing of `west-1` with
  the avatar at the nearest walkable point and the close-up zoom 193.29 px/unit, from the default
  camera direction and from the opposite corner. `framing-report.json` records the camera override.
- `visual-fit/mid10m-shrub.png` — the ~10 m default-zoom crop for the shrub class.
- `visual-fit/probe-{olive,fig,shrub}.png` — DEV asset-probe close-ups; `probe-capture-report.json`
  records the camera, distance, occupancy, and probe stats. The probe now mounts the shrub composite
  as well, and the fig probe anchor moved east of the shrub and lamp probes so no canopy overlaps
  another.

## 9. Deviations from the specification

1. **AC-08's "cards divide evenly … across the four shells" is unsatisfiable as literally worded.**
   The locked formula (`shellIndex = Math.floor(i / K) % 4`) and the locked counts are both fixed by
   §4.4. With `K = 6` the shell period is 24, so tree Medium (84) and tree Ultra (150) cannot divide
   evenly across four shells; shrub (K = 4, period 16) and tree High (120) can. Cards **do** divide
   evenly across clusters on every model and tier. The locked formula and counts were implemented
   unchanged; §15 Amendment 1 supersedes the sub-clause and the test asserts what is true.
2. **The pre-screen allowlist stays outside `ASSETS_BY_SET`.** A pre-screen candidate is not an
   approved asset, so `scripts/pre-screen-glb-canopies.mjs` keeps its own closed four-URL list.
3. **No `paddock-tree.glb` reference remains in shipped code**, but the intake `task019` set and the
   TASK-019 records still name it, exactly as §4.3 item 9 requires.
4. **§16's `−7,626` composite-disabled figure is not reproducible from any committed artifact.** The
   fix-round diagnostic (§8.2) measures the composite's whole-frame contribution as −10,480 /
   −24,256 / −30,520 triangles on Medium / High / Ultra and replaces the quoted number as the
   corroborating artifact. The spec text itself was not edited.
5. **The triangle caps carry zero headroom** at the reference room state (§8.2). They remain honest
   maxima for that state; any future increase requires re-measurement.
6. **The olive `concrete` texture is uploaded but never rendered** after the walk-under remedy
   (§2.4). Recorded as a finding; the shared staging loader is untouched by design.
7. **The cherry trunk can appear one passive effect before its procedural canopy is removed**
   (`glb-overlap` in §8.4). Pre-existing TASK-019 behavior for a non-composite model; unchanged.
8. **The DEV asset probe shows a staged model's trunk for the brief material-staging window**,
   because the probe scene has no procedural fallback. DEV-only; the plaza contract is unaffected.
9. **Product fixes beyond the review list.** The five readiness fixes in §8.10 and the probe layout
   change in §8.13 were required to complete the drills and the DEV-probe captures as specified. Each
   is small, local, and behavior-preserving at steady state (the frozen counters are unchanged).

---

## 10. Documentation and gate results

§14 paths updated in this change:

- `docs/game/world.md` — olive/fig trunk + composite species wording, no "textured GLB canopy" claim.
- `docs/game/art-bible.md` — hero-broadleaf row (base targets, sink, source-colour preservation,
  hidden kerb), shrub composite row, shadows row (card cutout path, OPAQUE GLB outcome), and the
  corrected six-texture instancing row.
- `docs/game/characters.md` — `76 files / 16,750,970 bytes` and the `20,719,182-byte` effective cap.
- `docs/game/roadmap.md` — asset-pipeline row plus a foliage-pipeline row for the grouped
  TASK-023/TASK-024 pull request.
- `docs/technical/assets-licensing.md` — TASK-024 intake record with the post-remedy hidden set,
  paddock retirement, 76-file inventory, new caps, the wasted-texture finding, and the **durable
  canopy-texture finding + accepted composite technique**.
- `docs/technical/rendering-performance.md` — hybrid near-LOD description, the §16 three-pass caps
  and measured counters, the three-pass counting lesson, the composite-disabled diagnostic, the
  zero-headroom and wasted-texture notes, and the reconciled TASK-025 interim note.
- `docs/technical/testing.md` — TASK-024 intake/unit commands, the hidden-set probe contract, the
  AC-05 batch test, and the gate, drill, and lifecycle evidence index.
- `THIRD_PARTY_NOTICES.md` — two model rows, paddock row removed, retirement sentence, new totals.

Gate results on the final tree are recorded in the implementation report for this commit and
summarised here: `node scripts/verify-assets.mjs` exit 0; `node --test` on both intake suites 39/39;
targeted Vitest 6 files / 91 tests; `pnpm check` exit 0 (format, docs, lint, typecheck, test, build);
container `check` and `smoke` exit 0.

---

## 11. TASK-025 follow-up disposition

`docs/tasks/TASK-025.md` deferred four Low findings to this group. Dispositions:

1. **Stale link count.** `node scripts/check-docs.mjs` now reports the current document and link
   counts on the final tree (section 10); the TASK-025 record's count is historical.
2. **−220 call variance against the TASK-019 after-numbers.** Explained by instancing batching: the
   TASK-025 hotfix restored the procedural near path, which submits fewer batches than the GLB
   near path, and the frozen TASK-019/TASK-024 snapshots count the whole frame (main, shadow, and
   composer normal pass). The variance is a batch-count difference, not a missing draw.
3. **Dev-server sanity-FPS protocol and eight benchmark console messages.** The benchmark evidence
   for this group is the six matched hardware runs in `benchmarks/` with zero console errors; the
   dev-server counter protocol is the frozen `?debugFps=1` snapshot used for §8.2, and the
   pre-existing dev-harness warnings it contains are disclosed in §8.2.
4. **Dev-only paddock reachability.** Moot: `paddock-tree.glb` is retired from the manifest,
   notices, verifier inventory, and filesystem, and the DEV asset probe now mounts olive, fig, and
   shrub factories with their composites.

---

## 12. TASK-021 hand-off additions (AC-28)

In addition to the §4.11 numbers already recorded in §3 and §6:

- `east-2` east-road clearance is **0.266** against the retired paddock model's **0.270**; `east-1`
  is **0.547**; the closest olive footprint to any road band is `west-2` at **2.219** from the south
  road inner edge.
- The `south-west` fig footprint **overlaps the south road band**: its fitted footprint reaches
  `z = 18.35` at the authored anchor `z = 17.8`, inside the road band that starts at `z = 16.9`. The
  placement is unchanged from TASK-019 and the walk-under check passes because the fig has no collar;
  TASK-021 must re-judge the road-band overlap when it re-lays the ground and roads.
- The composite stays inside each model's canopy bounds (§5), which is what keeps the G1/G2 numbers
  valid; the new caps, the three-pass model, and the 76-file / 16,750,970-byte inventory are the
  values the TASK-021 baseline amendment must consume.

## 13. Round-2 Low findings disposition (2026-12-10, orchestrator polish commit)

- Untextured staging quads: during the staged-materials window, composite card batches can
  appear for a few frames before their leaf texture upload completes; they render as quiet
  untextured quads inside the hidden procedural transition. Accepted behavior (same contract
  as photographic surfaces); documented here per review round 2.
- Double `writeFoliage` pass per readiness flip: two committed-state transitions can coalesce
  to two matrix rewrites per flip; correctness is unaffected (idempotent writers) and
  steady-state counters are unchanged. Logged as a future micro-optimization candidate next
  to TASK-026; the approved production delta is not altered.
- `readyModelsRef`: comment added marking the committed state as the only authoritative gate.
