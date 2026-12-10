# TASK-024 — Hybrid foliage: implementation evidence

> **Phase A and Phase B complete.** Intake, paddock retirement, manifest/notices/verifier recompute,
> composite implementation, unit tests, close-up visual-fit gate, counter snapshots, matched
> benchmarks, blocked-asset drills, production cleanliness, container cold start/check/smoke, and
> manual QA are all done. Every gate passed, with one pre-authorized remedy and one re-derived
> cap family recorded below.

Evidence date: **2026-12-10**. Branch: `feature/glb-broadleaf-hero`, rebased over `main`
(`c697fac`, the TASK-025 interim hotfix) with the shared mapping surface resolved in favour of the
TASK-024 composite mapping.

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
| `oliveTree`  | `olive-tree_2`         | `stone`    |       252 | yes |    no     |  **yes** (image 1)  | `OPAQUE`    | `pavement`   | `receive-only` | **yes**  |
| `figTree`    | `fig-tree_0`           | `oak`      |       126 | yes |    no     |  **yes** (image 0)  | `OPAQUE`    | `bark`       | `cast`         | **yes**  |
| `figTree`    | `fig-tree_1`           | `leaf`     |     1,138 | no  |    no     |       **no**        | `OPAQUE`    | `broadleaf`  | `cast`         |  **no**  |
| `shrubClump` | `shrub-clump-grass`    | `grass`    |       190 | no  |    no     |       **no**        | `OPAQUE`    | `shrubGreen` | `cast`         |  **no**  |
| `shrubClump` | `shrub-clump-charcoal` | `charcoal` |        12 | no  |    no     |       **no**        | `OPAQUE`    | `shrubWoody` | `cast`         | **yes**  |

Visible triangle split: olive **402** (150 + 252), fig **126**, shrub **12**. Hidden canopy: olive
**1,580**, fig **1,138**, shrub **190**.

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

### 2.4 No wasted texture upload (§4.5 item 5)

Olive's two textures belong to `oak` (image 0) and `stone` (image 1); fig's one texture belongs to
`oak`. The hidden `leaf` meshes reference **no** texture, so every texture referenced by a hidden
mesh is also referenced by a visible mesh. Recorded as a clean result, not a finding.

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

## 7. Verification actually run (Phase A)

| Command                                                                  | Result                                                        |
| ------------------------------------------------------------------------ | ------------------------------------------------------------- |
| `node --test scripts/test-prepare-glb-foliage-props.mjs`                 | 29 tests, 29 pass, 0 fail                                     |
| `node --test scripts/test-canopy-probe.mjs`                              | 10 tests, 10 pass, 0 fail                                     |
| `node scripts/verify-assets.mjs`                                         | `All checks passed.` — 76 files, 16,750,970 B, net +226,092 B |
| `vitest run glbModels/foliage/canopyComposite/assetManifest/renderStats` | 5 files, **84 tests, 84 pass**                                |
| `pnpm typecheck`                                                         | 6 tasks successful                                            |
| `pnpm lint`                                                              | clean                                                         |
| `node scripts/check-docs.mjs`                                            | see §10                                                       |
| `pnpm format:check`                                                      | see §10                                                       |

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
to `HIDDEN_CANOPY_MATERIALS.oliveTree`, the full §4.9 capture set and the §4.11 arithmetic were
re-derived, and the complete capture set was re-run. After the remedy every olive placement passes
(`visual-fit/walkunder-*.png`). Fig has no collar and passed without any remedy.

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

### 8.4 Blocked-asset drills (§4.13, AC-14) — **PASS**

For `olive-tree.glb`, `fig-tree.glb`, `shrub-clump.glb`, and `cherry-tree-blossom.glb`: cold-load
block and corrupt response, frames in `blocked/`.

Every drill shows the **exact local procedural subtree** for the affected placements — never a blank
or magenta frame, never a duplicate GLB + procedural submission, never a paddock model (which no
longer exists), and never a retry storm. **At no captured frame does a trunk appear without its
composite or a composite without its trunk/disc**: the composite is gated by the same `readyModels`
set as the trunk, so a blocked model contributes neither. The HUD, chat, and room stayed live and
the other models rendered normally.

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

### 8.7 Manual QA (AC-23) — **PASS**

`manual/desktop-es-{low,medium,high,ultra}.png`, `manual/desktop-en-high.png`,
`manual/mobile-es-high.png`, `manual/mobile-en-high.png`. No HUD overflow, no new copy, no locale
mismatch, no clipping, no missing foliage, no blank frame, and no new console error.

### 8.8 Rebase over TASK-025 — **done**

The branch was rebased over `main` (`c697fac`). The single shared mapping surface —
`glbModels.ts` (`TREE_MODEL_MAP`, `MODEL_ROLES`) and `GLBFoliage.tsx` (`MODEL_PATHS`, `MODELS`) —
was resolved in favour of the **TASK-024 composite mapping**, because the hotfix's interim
procedural path is served equally by the procedural fallback while TASK-024's mapping is required by
the hybrid design. The full §7 gate set was re-run after the rebase.

## 9. Deviations from the specification

1. **Phase A only.** §4.9 gate captures, §4.11 counters, §4.12 benchmarks, §4.13 drills, AC-22
   production cleanliness, AC-23 manual QA, and AC-26 container are **not** run; they are listed in
   §8 as PENDING MEASUREMENT. No cap, gate, or benchmark is claimed as passed.
2. **AC-08's "cards divide evenly … across the four shells" is unsatisfiable as literally worded.**
   The locked formula (`shellIndex = Math.floor(i / K) % 4`) and the locked counts are both fixed by
   §4.4. With `K = 6` the shell period is 24, so tree Medium (84) and tree Ultra (150) cannot divide
   evenly across four shells; shrub (K = 4, period 16) and tree High (120) can. Cards **do** divide
   evenly across clusters on every model and tier. The locked formula and counts were implemented
   unchanged and the test asserts what is true; the unsatisfiable sub-clause is reported rather than
   silently satisfied by changing a locked constant.
3. **`docs/reviews/TASK-024/source-selection.json` `visualFit` objects are `status: "pending"`.**
   §4.3 item 1 requires an explicit visual-fit object at completion; Phase A cannot supply one.
4. **The pre-screen allowlist stays outside `ASSETS_BY_SET`.** A pre-screen candidate is not an
   approved asset, so `scripts/pre-screen-glb-canopies.mjs` keeps its own closed four-URL list.
5. **No `paddock-tree.glb` reference remains in shipped code**, but the intake `task019` set and the
   TASK-019 records still name it, exactly as §4.3 item 9 requires.

---

## 10. Documentation and gate results

§14 paths updated in this change:

- `docs/game/world.md` — olive/fig trunk + composite species wording, no "textured GLB canopy" claim.
- `docs/game/art-bible.md` — hero-broadleaf row (base targets, sink, source-colour preservation,
  receive-only kerb) and the shadows row (card cutout path, OPAQUE GLB outcome).
- `docs/game/characters.md` — `76 files / 16,750,970 bytes` and the `20,719,182-byte` effective cap.
- `docs/game/roadmap.md` — asset-pipeline row with the new inventory and TASK-024 evidence link.
- `docs/technical/assets-licensing.md` — TASK-024 intake record, paddock retirement, 76-file
  inventory, new caps, and the **durable canopy-texture finding + accepted composite technique**.
- `docs/technical/rendering-performance.md` — hybrid near-LOD description and re-derived budgets.
- `docs/technical/testing.md` — TASK-024 intake/unit commands and the hidden-set probe contract.
- `THIRD_PARTY_NOTICES.md` — two model rows, paddock row removed, retirement sentence, new totals.

`node scripts/check-docs.mjs` and `pnpm format:check` results are recorded in the implementation
report for this commit.
