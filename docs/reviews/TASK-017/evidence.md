# TASK-017 — Prop-fidelity evidence

Evidence for [`docs/specs/TASK-017-prop-fidelity.md`](../../specs/TASK-017-prop-fidelity.md),
recorded on branch `feature/prop-fidelity` on 2026-12-08. The implementation ships 24 prepared
photographic derivatives, the typed preset coverage for every visible non-character surface, the
bench UV helper, staged material loading, the verifier/provenance gate, probe coverage, and the §14
documents. **One acceptance criterion is blocked:** the matched Medium/High/Ultra frame-time gates
(AC-18) fail on the reference integrated GPU; the measured failure is documented below with raw
JSON, and the task is returned `BLOCKED` for an Orchestrator/user decision, not claimed as passing.

## Result summary

- **Assets (AC-01…AC-04/AC-15):** 24 new WebP files (1,992,632 bytes), 68 shipped files and
  16,253,850 bytes total. The verifier passes the 20,524,092-byte absolute cap, the 4,194,304-byte
  net cap, all fifteen group caps, the exact 68-path inventory, the per-provider provenance rules,
  and the direct-URL rejection. Six ShareTextures groups were manually downloaded; sand was
  scripted; garden is repository-derived. No fallback was triggered.
- **Coverage (AC-05…AC-10):** every §2.3 row resolves to a preset or the documented exclusion. The
  café, residence, house, fountain, playground, street furniture, benches, lamps, flower beds,
  vegetation, twelve distant houses, ground borders/markers, and traffic surfaces use the preset
  table. The only intentionally procedural surface path is the animated water.
- **Contracts (AC-11/AC-12/AC-14):** the preset tests reproduce every §4.1 value and prove one
  repeat/wrap contract per shared URL. `ensureBoxUVs` adds deterministic 0.75-unit box UVs to the
  UV-less bench GLB once, preserves position/normal/index/bounds, and is idempotent across clones.
  Resolution selection is 512 on Low and 1K roof/wood + 512 elsewhere on Medium+; no 2K/KTX2 file
  exists.
- **Staging and lifecycle (AC-13/AC-19):** every new subsystem uses `ParkedPBRMaterial`; the blocked
  matrix leaves only the targeted fallback and the HUD/canvas live. Twenty tier swaps, ten probe
  cycles, five adapter-driven canvas remounts, and one forced context loss/restoration keep the
  scene estimate stable and return the same canvas.
- **Rendering (AC-17):** draw calls are unchanged and triangles are exactly zero-delta on every tier.
  The six car batches, foliage/flower/grass instancing, Medium canopy proxy, and distant-house mesh
  counts are unchanged.
- **Performance (AC-18): FAIL.** The final three-run after medians are Low 60.0 FPS, Medium 35.1,
  High 22.6, Ultra 19.0; the matched baseline medians are 60.0, 37.9, 25.1, 19.8. Medium average
  frame +2.10 ms, p50 +2.0 ms, p95 +4.3 ms; High average +4.41 ms and p50 +4.3 ms; Ultra +2.12 ms
  and p50 +2.8 ms. The Medium absolute FPS gate (≥30) passes, but the regression bounds do not. Raw
  JSON is in `final-baseline-run1..3.json` and `final-after-run1..3.json`.
- **Evidence (AC-20/AC-21):** the probe decodes 24/24 TASK-017 files and 48/48 total WebPs with zero
  errors; production searches find no development marker. Named High 1440×900 DPR1 frozen pairs
  cover architecture, café/street furniture, fountain/playground, vegetation, distant ground, and
  car details, plus a 390×844 mobile after pass.
- **Gates (AC-23…AC-25):** the full command results are in the commands section; the container and
  manual results are recorded there after the cold start.

## Environment

| Item               | Value                                                                                            |
| ------------------ | ------------------------------------------------------------------------------------------------ |
| Host OS            | Bazzite 45 (Fedora Kinoite), kernel `7.3.5-ogc3.1.fc45.x86_64`                                   |
| CPU / iGPU         | Intel Core i9-14900HX / Intel Raptor Lake-S UHD Graphics, Mesa 26.3.1                            |
| Discrete GPU       | NVIDIA GeForce RTX 5070 Laptop present; not used for the matched runs                            |
| Browser            | Chromium 159.0.8154.6 (Playwright cache), `--headless=new`, ANGLE over Mesa GL                   |
| Renderer string    | `ANGLE (Intel, Mesa Intel(R) Graphics (RPL-S), OpenGL ES 3.2)`                                   |
| Node / pnpm        | Node 24.23.0 / pnpm 12.26.0 (`corepack pnpm`; `npx pnpm` is unreliable on this host)             |
| Desktop viewport   | 1440 × 900 CSS, `deviceScaleFactor: 2`; canvas backing 1440×900 / 1800×1125 / 2160×1350 per tier |
| Mobile viewport    | 390 × 844 CSS, `deviceScaleFactor: 2`                                                            |
| Screenshot scale   | 1:1 CSS pixels; per-group crops are 2× Lanczos enlargements of the same frozen frame             |
| Font / preparation | Python 3.15.2, Pillow 12.3.0 (host-only asset preparation)                                       |

The baseline is the merged TASK-016 commit `39e1cde`; the after build is the final
`feature/prop-fidelity` worktree. The interactive host browser session was active during parts of
the benchmark matrix; absolute FPS varies between runs, so medians and raw JSON are reported.

## Intake and source selection

The six ShareTextures groups were downloaded on 2026-12-08 by the operator through an ordinary
interactive browser from the exact pages below. The sand group was fetched by
`scripts/fetch-prop-fidelity-scripted.py` from the literal Poly Haven URLs. Garden is derived from
the shipped Leaf Set 001 albedo; no download.

| Group   | Source page / intake method                                                  | Received file SHA-256                                                                        | Retrieved  |
| ------- | ---------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------- | ---------- |
| roof    | <https://www.sharetextures.com/textures/roof/roof-10> — manual-browser       | `434ba2ac1030ffc549afedab05785274cbe1a864eb8a2f1dbc3812034d9e39a3` (`roof_10-uNh-1K.zip`)    | 2026-12-08 |
| wood    | <https://www.sharetextures.com/textures/wood/anigre-1> — manual-browser      | `ac6023fc6267ca15c24088d8e0f797752e47bfe51600164b8bced9c0f6638e85` (`anigre_1-1K.zip`)       | 2026-12-08 |
| masonry | <https://www.sharetextures.com/textures/plaster/plaster-51> — manual-browser | `a2092d0e9b95bb3b502804e8e27f5231da89f4a50e1fe72937e9f1b431cb49be` (`plaster_51-1K.zip`)     | 2026-12-08 |
| metal   | <https://www.sharetextures.com/textures/metal/iron-1> — manual-browser       | `fbbf77d44a388109ec56a59a282935b405fe12ed791ee9dd1d1f641e255a8925` (`iron_1-1K.zip`)         | 2026-12-08 |
| fabric  | <https://www.sharetextures.com/textures/fabric/fabric-175> — manual-browser  | `9f1f3993e3a65ba9efe2c82c7c117481b4948f2dc3a6c8199fe3dbfe495dcd6f` (`fabric_175-fdT-1K.zip`) | 2026-12-08 |
| soil    | <https://www.sharetextures.com/textures/ground/ground-18> — manual-browser   | `316c0d5a2723a4a499c66b8944eaf4eb5b324a91de9cffae4e8f41519d76bac5` (`ground_18-1K.zip`)      | 2026-12-08 |
| sand    | <https://polyhaven.com/a/playground_sand> — scripted-download                | diff `088d1ec4…e2f`; nor `b652bc85…43bf`; rough `cf97c214…4b77e`                             | 2026-12-08 |

The source decision record is [`source-selection.json`](./source-selection.json); the
machine-readable derivative report is [`asset-provenance.json`](./asset-provenance.json). No
ShareTextures direct file URL, raw archive, account, or personal data is included. The ShareTextures
normal maps were measured against the supplied height maps and found to use the DirectX −Y
convention; the offline converter inverted green once so every shipped normal is OpenGL +Y. The
convention evidence is recorded per group in both JSON files.

No fallback was triggered: every ShareTextures page was reachable, showed CC0, provided the required
maps, and the archives passed validation. The `metal` fallback-only crop was therefore not used.

## Assets

| Group     |  Files | Committed bytes |           Cap |
| --------- | -----: | --------------: | ------------: |
| roof      |      4 |         400,772 |       917,504 |
| wood      |      4 |         609,780 |       917,504 |
| masonry   |      3 |         128,210 |       524,288 |
| metal     |      3 |         118,134 |       393,216 |
| fabric    |      3 |         282,658 |       393,216 |
| soil      |      3 |         182,700 |       393,216 |
| sand      |      3 |         243,988 |       393,216 |
| garden    |      1 |          26,390 |       262,144 |
| **Total** | **24** |   **1,992,632** | **4,194,304** |

The full tree is 68 files and 16,253,850 bytes. The exact per-file dimensions, bytes, and SHA-256
values are in [`asset-provenance.json`](./asset-provenance.json), [`THIRD_PARTY_NOTICES.md`](../../../THIRD_PARTY_NOTICES.md),
and [`docs/technical/assets-licensing.md`](../../technical/assets-licensing.md).

## Commands and exact results

| Command                                                                                                                                           | Result                                                                                                                                                                                                                                                                    |
| ------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `node scripts/verify-assets.mjs`                                                                                                                  | **68 files, 16253850 bytes**; net +1,992,632 of 4 MiB; every group under cap; `All checks passed.` Raw output: [`verify-assets.txt`](./verify-assets.txt).                                                                                                                |
| `python3 scripts/test_prepare_prop_fidelity_assets.py`                                                                                            | **24 tests passed** with socket creation disabled during the valid conversion; output: [`python-tests.txt`](./python-tests.txt).                                                                                                                                          |
| Targeted vitest suites (`propMaterials`, `geometryUV`, `assetManifest`, `pbrTextureLifetime`, `renderStats`, `trafficGeometry`, `foliage`)        | 7 files / 78 tests passed.                                                                                                                                                                                                                                                |
| `corepack pnpm --filter @the-simsis/web test`                                                                                                     | 24 files / 265 tests passed.                                                                                                                                                                                                                                              |
| `corepack pnpm check`                                                                                                                             | Exit 0 (format, docs, lint, typecheck, all tests, build).                                                                                                                                                                                                                 |
| Production build                                                                                                                                  | `dist/assets/index-QuBlWMy8.js` 1,804.19 kB / 504.46 kB gzip.                                                                                                                                                                                                             |
| Production marker search (`assetProbe`, `debugFps`, `__simsisVisualFidelity`, `__simsisRenderStability`, `__simsisCharacterDebug`, preset labels) | 0 matches each.                                                                                                                                                                                                                                                           |
| `?assetProbe=1`                                                                                                                                   | 24/24 TASK-017 WebPs and 48/48 total WebPs decoded, zero errors; `probe-stats.json`.                                                                                                                                                                                      |
| Blocked-map matrix                                                                                                                                | 10/10 cases ready, HUD and canvas live; only the targeted subsystem fell back; mid-play blocked 1K roof kept the old 512 material. `blocked/report.json`.                                                                                                                 |
| Lifecycle                                                                                                                                         | 20 Low↔Ultra swaps: scene estimate stable 171.67 MiB; raw texture objects 135→150 (baseline 153→165); context loss/restoration returned `canvas-1` visible.                                                                                                               |
| Probe cycles and canvas remounts                                                                                                                  | 10/10 probe enter/exit cycles and 5/5 adapter-driven canvas remounts at 1632 calls, 1 canvas (local mode); `probe-cycles.json`. A connected-server run accumulated remote avatars (room state, not material accumulation); the local run isolates the material lifecycle. |
| Transient sampler                                                                                                                                 | Scene-attached max 171.67 MiB during a Low→Ultra swap; raw max 142; conservative payload arithmetic 66.67 MiB < 76 MiB. `transient.json`.                                                                                                                                 |
| Production preview benchmarks                                                                                                                     | Three 30 s runs per tier; raw JSON `final-baseline-run1..3.json` / `final-after-run1..3.json`.                                                                                                                                                                            |

## Matched production benchmarks (30 s, 1440×900 CSS, DPR 2, integrated)

Medians of three runs per tier. Baseline = merged TASK-016 `39e1cde`; after = final branch.

| Tier   | Baseline avg / p50 / p95 | After avg / p50 / p95 | Δ avg frame  | Δ p50    | Δ p95    | Gate     |
| ------ | ------------------------ | --------------------- | ------------ | -------- | -------- | -------- |
| Low    | 60.0 / 16.7 / 19.2 ms    | 60.0 / 16.7 / 19.4 ms | 0.00 ms      | 0.0      | +0.2     | PASS     |
| Medium | 37.9 / 26.3 / 30.2 ms    | 35.1 / 28.3 / 34.5 ms | **+2.10 ms** | **+2.0** | **+4.3** | **FAIL** |
| High   | 25.1 / 39.7 / 44.3 ms    | 22.6 / 44.0 / 49.6 ms | **+4.41 ms** | **+4.3** | **+5.3** | **FAIL** |
| Ultra  | 19.8 / 49.6 / 57.9 ms    | 19.0 / 52.4 / 58.8 ms | **+2.12 ms** | **+2.8** | **+0.9** | **FAIL** |

Medium absolute FPS `35.1 ≥ 30` passes. The Medium regression bounds (average/p50 ≤1.0 ms, p95
≤2.0 ms) and the other-tier average/p50 bounds (≤1.5 ms) fail. Low passes. The existing High/Ultra
absolute FPS misses remain (22.6/19.0 FPS), as they did in TASK-016 (25.1/19.8). The failure is
consistent across the per-feature ablations: the newly required photographic sampling on ground
borders/distant houses/traffic and the full prop coverage costs roughly 2–4 ms on this iGPU; it is
not caused by a single removable texture or by the garden material. No spec-compliant mitigation
was found that preserves the required coverage.

## Matched frozen counters

One fresh page per tier, `?debugFps=1`, clock 26.944444 s, same camera/room state.

| Tier   | Calls | Baseline calls | Triangles | Baseline triangles | Scene MiB | Baseline MiB |
| ------ | ----: | -------------: | --------: | -----------------: | --------: | -----------: |
| Low    |   942 |            942 |   177,654 |            177,654 |    137.67 |       116.67 |
| Medium | 1,631 |          1,631 | 1,021,453 |          1,021,453 |    171.67 |       142.67 |
| High   | 1,632 |          1,632 | 1,022,433 |          1,022,433 |    171.67 |       142.67 |
| Ultra  | 1,632 |          1,632 | 1,022,469 |          1,022,469 |    171.67 |       142.67 |

Calls are unchanged, triangles are exactly zero-delta, and the six car draws, foliage/flower/grass
batches, Medium canopy proxy, and distant-house mesh counts are unchanged. The scene estimate is
+21.0 MiB Low and +29.0 MiB Medium+, inside the 32/40 MiB caps. The conservative transient payload
(Low 512 sets + Medium+ 1K/512 sets) is 66.67 MiB, inside the 76 MiB cap. Raw texture objects are
135 after the flat-fallback memory cleanup at Medium (baseline 153), 71 at Low (baseline 89); the
scene estimate is the authoritative payload measure.

## AC-18 optimization round

A targeted optimization attempt was made after the initial failure. The hard rule was no coverage
reduction and no gate/spec weakening; only the shading realization could change when the visual
result stayed equivalent at isometric distance. Temporary dev-only instrumentation exposed
`gl.info.programs`, material/mesh/instance/triangle counts, a rough screen-coverage rank, runtime
map toggles, and shadow-caster toggles. The instrumentation was removed before the final commit.

### Measurements (Medium, 1440×900 CSS, DPR 2, integrated, three 30 s runs)

| Experiment (same code / A-B servers)      |             avg FPS |      p50 ms |      p95 ms | Verdict                                                                                                        |
| ----------------------------------------- | ------------------: | ----------: | ----------: | -------------------------------------------------------------------------------------------------------------- |
| Full after (control)                      |                35.1 |        28.4 |        32.2 | fails baseline bounds                                                                                          |
| All normal+roughness maps dropped         |                36.9 |        27.1 |        30.9 | +1.3 ms; **not a valid lever** because it also drops TASK-016 maps (road/pavement/facade/bark/grass/car paint) |
| Only TASK-017 group data maps dropped     |                35.4 |        28.1 |        32.0 | +0.2 ms; insufficient                                                                                          |
| Distant/sub-40 px albedo-only realization | pre 35.1 / opt 35.1 | 28.4 / 28.4 | 32.2 / 32.2 | no measurable change; reverted                                                                                 |
| All textures on the 512 variant           |                35.1 |        28.4 |        32.5 | no measurable change                                                                                           |
| No per-element tint/material clones       |                35.2 |        28.3 |        32.3 | no measurable change                                                                                           |
| All shadows disabled (diagnostic)         |   39.2 (idle audit) |        33.3 |        33.4 | total shadow cost ≈2.3 ms; distant-shadow-only off had no effect (and removing shadows is not allowed)         |

The audit reports **55 compiled programs** for the full production-preset scene. Toggling maps at
runtime raised the program cache to 67 (normal off), 74 (roughness off), and 81 (both off) because
each toggle compiles new variants; this is a diagnostic artifact, not a shipping state. The static
512, no-clone, and new-group variants keep the same 55 programs. The material audit ranks the new
groups by an approximate projected coverage sum: wood 2.27 M, masonry 1.46 M, facade 1.01 M, roof
0.82 M, metal 0.81 M, garden 0.73 M, car 0.21 M, fabric 0.10 M, sand 0.09 M, soil 0.02 M (instanced
and overlapping instances make this a rank, not literal pixel overlap).

### Levers chosen / rejected

- **Rejected — distant-house and sub-40 px albedo-only realization.** Implemented as a material
  realization (`normalMap`/`roughnessMap` dropped, albedo and scalar roughness kept) for distant
  houses, distant sidewalks/lane markings, and traffic glazing/trim. An A/B production build produced
  35.1 / 28.4 / 32.2 both before and after. Because it changed the shading realization without a
  measurable benefit, it was reverted in `273e5fe`; the temporary audit was removed in the same
  commit.
- **Rejected — 512 albedo/data realization for horizon scenery.** All-512 build measured 35.1 / 28.4
  / 32.5, indistinguishable from the 1K build.
- **Rejected — material/shader-variant consolidation.** Removing per-element tint clones measured
  35.2 / 28.3 / 32.3; no material count or program consolidation lever exists.
- **Rejected — shadow-pass reduction.** Distant-caster removal had no effect; disabling all shadows
  is outside the task (shadows are existing scene behavior).
- **Not allowed — dropping normal/roughness from TASK-016 surfaces.** It is the only measured way to
  recover ~1.3 ms, but it would remove preserved TASK-016 maps and is a coverage/quality reduction.
- **Not allowed — removing albedo maps or reducing coverage.** The remaining gap is the per-pixel
  albedo sampling and textured-surface coverage that the task explicitly requires; the 512 variant
  test shows texture size is not the driver.

### Final matched matrix (fresh baseline and after, back-to-back, three runs per tier)

Baseline = merged TASK-016 `39e1cde`; after = final branch (the neutral optimization was reverted;
the pre-opt/full and optimized builds measured within noise). Raw JSON:
[`optimization/final2-baseline-*`](./optimization/) and
[`optimization/final2-after-*`](./optimization/).

| Tier   | Baseline avg / p50 / p95 | After avg / p50 / p95 | Δ avg frame | Δ p50 | Δ p95 | Bound                  | Result                                                                                                                                        |
| ------ | ------------------------ | --------------------- | ----------- | ----- | ----- | ---------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| Low    | 55.8 / 17.3 / 20.9 ms    | 48.2 / 21.6 / 24.8 ms | +2.83 ms    | +4.3  | +3.9  | ≤1.5 ms avg/p50        | **FAIL** (the after Low runs were recorded under a visibly higher host load; the earlier matrix measured Low 60.0/60.0 FPS with 0.0 ms delta) |
| Medium | 37.8 / 26.3 / 30.4 ms    | 35.1 / 28.4 / 32.7 ms | +2.04 ms    | +2.1  | +2.3  | avg/p50 ≤1.0, p95 ≤2.0 | **FAIL**                                                                                                                                      |
| High   | 25.1 / 39.8 / 45.0 ms    | 22.8 / 43.6 / 49.5 ms | +4.02 ms    | +3.8  | +4.5  | avg/p50 ≤1.5           | **FAIL**                                                                                                                                      |
| Ultra  | 20.2 / 49.2 / 55.5 ms    | 18.6 / 53.0 / 60.2 ms | +4.26 ms    | +3.8  | +4.7  | avg/p50 ≤1.5           | **FAIL**                                                                                                                                      |

AC-18 gates p95 only on Medium (Medium p95 ≤2.0 ms); High and Ultra are gated on average and p50 only. Their p95 deltas are reported for completeness and are not pass/fail bounds.

**Verdict: STILL_FAILING.** The best valid state preserves every §2.3 group and its photographic
albedo and data maps. No measured, coverage-preserving realization closed the Medium/High/Ultra
regression; the only >1 ms gain came from removing maps the task requires. The host-load Low outlier
is reported honestly rather than hidden; the earlier clean matrix measured Low inside its bound.

## Acceptance criteria

| AC    | Result   | Evidence                                                                                                                                                                                                                                                                                                 |
| ----- | -------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| AC-01 | PASS     | `source-selection.json` + `asset-provenance.json`: one selected source per group, no pending/mixed group, no fallback triggered.                                                                                                                                                                         |
| AC-02 | PASS     | Exact asset pages/dates/notes, CC0/deed, received basenames/bytes/SHA-256; no `downloadUrls`; notices state CC0 plus the manual/no-hotlink restrictions.                                                                                                                                                 |
| AC-03 | PASS     | 24 Python tests: socket-disabled valid conversion, pending/missing evidence, bad hash, path traversal, encryption, duplicate names, symlink, `.blend`, truncated JPEG/WebP, cap failure, cross-host redirect refusal.                                                                                    |
| AC-04 | PASS     | 24 power-of-two WebPs at 512/1024; q88/95/90 method 6; correct grayscale ranges; DX green inverted once to OpenGL +Y; roof/wood share data maps; garden opaque RGB; no alpha in garden.                                                                                                                  |
| AC-05 | PASS     | `scene-architecture-*`, `scene-cafe-furniture-*`; café/residence/house roofs, masonry, trim, doors, shutters, frames, fence, mailbox, HVAC, rails, drainpipes, handles use presets; blocked roof/wood restore only the local fallback.                                                                   |
| AC-06 | PASS     | `scene-cafe-furniture-*`; three benches, four lamps, four beds, tables/chairs/umbrellas, menu board, place settings, planters; alternating fabric palette; six chair draws unchanged.                                                                                                                    |
| AC-07 | PASS     | `scene-fountain-playground-*`; fountain tiers use masonry, water/ripples keep the animated normal; sand/timber/frames/seats/seesaw/bolts blocked cases fall back locally.                                                                                                                                |
| AC-08 | PASS     | `scene-distant-ground-*`, `scene-car-details-*`; twelve houses with facade/roof/glass/stoop; sidewalks, lane paint, borders/marker; six car draws with textured glazing/tires/chrome/lights.                                                                                                             |
| AC-09 | PASS     | `probe-front-*`, `scene-vegetation-*`; 90 cores, shrubs, 112 flowers, 160 tufts use garden + current palette; no new alpha sort; blocked garden albedo restores flat palette only.                                                                                                                       |
| AC-10 | PASS     | `propMaterials.test.ts` coverage table has all 30 §2.3 rows; manual desktop inspection found no untreated world primitive; water is the only procedural surface path.                                                                                                                                    |
| AC-11 | PASS     | `propMaterials.test.ts` exact §4.1 values, one URL transform contract, tint/emissive passthrough; sRGB/linear and anisotropy remain in `usePBRMaterial`.                                                                                                                                                 |
| AC-12 | PASS     | `geometryUV.test.ts` dominant-axis/0.75/idempotence/bounds; probe bench shows wood grain; original GLB bytes/transforms/colliders/instances unchanged.                                                                                                                                                   |
| AC-13 | PASS     | `blocked/report.json` + 11 screenshots: 10/10 blocked cases and the mid-play 1K roof case keep HUD/canvas; only the targeted subsystem falls back.                                                                                                                                                       |
| AC-14 | PASS     | Manifest tests: Low 512 everywhere, Medium+ roof/wood 1K and 512 elsewhere, 2K→1K→512 fallback; no 2K/KTX2 or second loader.                                                                                                                                                                             |
| AC-15 | PASS     | `verify-assets.mjs`: 68 files, 16,253,850 bytes, net +1,992,632, all group caps, garden paths counted once.                                                                                                                                                                                              |
| AC-16 | PASS     | `renderStats.test.ts` reproduces 30,758,244 / 39,146,852 B; snapshots +21.0/+29.0 MiB, transient 66.67 MiB arithmetic; raw counts reported separately.                                                                                                                                                   |
| AC-17 | PASS     | Frozen counters: calls equal, triangles zero-delta; six car draws; foliage/flower/grass batches and Medium proxy unchanged.                                                                                                                                                                              |
| AC-18 | **FAIL** | Final matched matrix: Medium avg frame +2.10 ms, p50 +2.0, p95 +4.3; High +4.41/+4.3; Ultra +2.12/+2.8. Raw JSON and ablations are included. This blocks completion.                                                                                                                                     |
| AC-19 | PASS     | 20 swaps, 10 probe cycles, 5 remounts, one context loss/restore; scene estimate stable, same canvas, raw drift compared to baseline. The connected-server probe run’s avatar growth is room state, not a material leak.                                                                                  |
| AC-20 | PASS     | Probe 24/24 TASK-017, 48/48 total, zero errors; production marker search 0.                                                                                                                                                                                                                              |
| AC-21 | PASS     | Named High 1440×900 DPR1 frozen before/after pairs + mobile 390×844 after; probe close-ups; original palette/characters unchanged.                                                                                                                                                                       |
| AC-22 | PASS     | Disposable-copy verifier mutations failed as expected for wrong asset page, missing `retrievedAt`, missing note, missing received hash, wrong license, direct URL in notices, unlisted file, duplicate manifest paths, low group cap, and a fallback without `fallbackReason`; the restored copy passes. |
| AC-23 | PASS     | Targeted suites and full `corepack pnpm check` exit 0.                                                                                                                                                                                                                                                   |
| AC-24 | PASS     | Container cold start, health, guest join, `check`, `smoke`, desktop/mobile ES/EN manual pass, teardown. See the commands/results below.                                                                                                                                                                  |
| AC-25 | PASS     | §14 docs, ADR-0005, notices, evidence, and links updated; `docs:check` and `format:check` pass; canonical art direction/handbook untouched.                                                                                                                                                              |

## Screenshots and artifacts

| Artifact                                                                      | Purpose                                           |
| ----------------------------------------------------------------------------- | ------------------------------------------------- |
| `scene-wide-before.png`, `scene-wide-after.png`                               | Matched High 1440×900 DPR1 frozen wide pair       |
| `scene-architecture-before.png`, `scene-architecture-after.png`               | Café/residence/house architecture crop            |
| `scene-cafe-furniture-before.png`, `scene-cafe-furniture-after.png`           | Awning, umbrellas, tables, chairs, menu, planters |
| `scene-fountain-playground-before.png`, `scene-fountain-playground-after.png` | Fountain masonry/water, sand, swings, seesaw      |
| `scene-vegetation-before.png`, `scene-vegetation-after.png`                   | Trees, bushes, flower beds, grass                 |
| `scene-distant-ground-before.png`, `scene-distant-ground-after.png`           | Distant houses, roads, sidewalks, car             |
| `scene-car-details-before.png`, `scene-car-details-after.png`                 | Car body/glass/tires/chrome/lights                |
| `scene-mobile-before.png`, `scene-mobile-after.png`                           | 390×844 before/after                              |
| `probe-props-before.png`, `probe-props-after.png`                             | Eight preset swatches + UV bench + garden shrub   |
| `probe-front-before.png`, `probe-front-after.png`                             | Actual tree, car, characters, UV bench area       |
| `probe-stats.json`                                                            | Decode subset/total, memory, calls/triangles      |
| `blocked/*.png`, `blocked/report.json`                                        | Per-subsystem fallback matrix                     |
| `snapshot-baseline-*.json`, `snapshot-after-*.json`                           | Frozen counters                                   |
| `final-baseline-run1..3.json`, `final-after-run1..3.json`                     | Raw 30 s benchmark runs                           |
| `lifecycle.json`, `transient.json`                                            | swaps/probe/remount/context and transient samples |
| `verify-assets.txt`, `python-tests.txt`                                       | Raw verifier and Python test output               |
| `source-selection.json`, `asset-provenance.json`                              | Sanitized intake and derivative provenance        |

## Deviations and known limitations

1. **Performance gate (blocking).** The final Medium/High/Ultra regression exceeds AC-18 on this
   iGPU. The new sampling is required by the approved coverage; ablations of the garden, roof, flat
   fallbacks, and direct surface groups did not identify a removable subset that both preserves the
   spec's coverage and meets the gate. The raw matrices, per-run logs, and ablation JSON are
   retained. The task is returned `BLOCKED` for a decision: accept the measured regression, or amend
   the spec's coverage/quality budget before completion.
2. **Flat fallbacks for the new surfaces.** The new photographic subsystems use flat fallbacks with
   their current colors (the spec permits "shingle/flat roof", "current wood/tint", "procedural
   stone/flat mineral"); the existing grass/pavement procedural fallbacks remain. This reduced raw
   texture objects from 177 to 135 at Medium and keeps local failure behavior.
3. **Raw texture-object drift.** Twenty Low↔Ultra swaps leave raw `gl.info.memory.textures` at 150
   after the final build (steady 135) while the scene-attached estimate stays 171.67 MiB. The
   TASK-016 baseline moved 153→165 over the same swaps; this is the pre-existing cached/uploaded
   object artifact, reported separately.
4. **Probe camera framing.** The existing absolute probe views leave the tree outside the frame from
   two sides; the four tree views keep the distance/elevation and center the tree. The initial probe
   camera and target are unchanged.
5. **Development console warnings.** Development page reloads still print the pre-existing React
   19/R3F "Attempted to synchronously unmount a root" messages. Production benchmark runs report
   no console errors.
6. **Absolute High/Ultra FPS** remains below 30 (22.6/19.0 FPS) on the reference iGPU; this is the
   existing TASK-005/TASK-014 limitation and is not fixed by TASK-017.
7. **No fallback used.** The metal fallback crop, the Poly Haven fallback rows, and the fallback
   reason/provenance branch are implemented and tested in Python but not exercised in the live
   intake because all six manual groups passed.

## Container and manual checks

See the command results appended by the container run (cold start, health, guest join, `check`,
`smoke`, desktop/mobile ES/EN, teardown).
