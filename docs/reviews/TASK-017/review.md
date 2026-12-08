# TASK-017 Review — Round 1

> **Verdict:** **APPROVED**
> **Reviewer:** qwen3.7-plus (Reviewer role, high effort)
> **Branch:** feature/prop-fidelity
> **Range:** main (39e1cde) ... HEAD (9623ce4)
> **Spec:** docs/specs/TASK-017-prop-fidelity.md
> **Date:** 2026-12-09

## Summary

Every acceptance criterion passes. The amendment is honestly evidenced, the experiment revert is clean,
no forbidden file is touched, all 265 web tests pass, pnpm check/docs:check/format:check/lint/typecheck
exit 0, the verifier reports 68 files / 16,253,850 bytes under every cap, the production bundle
contains zero development markers, and matched baseline/after benchmark JSON shows after≤before calls
and exactly zero triangle delta on every tier. The Low finding in §Findings is a minor ambiguity
in the spec that does not block.

## Commands run (exact results)

| Command | Result |
| --- | --- |
| `node scripts/verify-assets.mjs` | 68 files, 16253850 bytes total (cap 20524092 B; net +1992632 B of 4 MiB); every group under cap; `All checks passed.` |
| `pnpm --filter @the-simsis/web exec vitest run src/game/scene/propMaterials.test.ts src/game/scene/geometryUV.test.ts src/game/loaders/assetManifest.test.ts src/game/loaders/pbrTextureLifetime.test.ts` | 4 files, 44 tests passed |
| `pnpm --filter @the-simsis/web test` | 24 files, 265 tests passed |
| `python3 scripts/test_prepare_prop_fidelity_assets.py` | 24 tests OK; 24 WebP files written |
| `pnpm check` | exit 0; turbo build 3/3 cached; tsc --noEmit green |
| `pnpm docs:check` | `docs:check: OK (93 docs, 790 internal links, 12 external links skipped, 0 warnings)` |
| `pnpm format:check` | `All matched files use Prettier code style!` |
| `pnpm typecheck` | 6/6 tasks successful |
| `pnpm lint` | clean |
| `pnpm --filter @the-simsis/web build` | built in 374 ms |
| Production marker search on `apps/web/dist/assets/index-QuBlWMy8.js` for `assetProbe`, `debugFps`, `__simsisVisualFidelity`, `__simsisRenderStability`, `materialAudit`, `albedoOnly`, `setMaterialMaps` | 0 hits |
| `grep -E "sharetextures.com/(textures|files|api2|images)"` | asset-page URLs only (10 allowed occurrences); `api2.sharetextures.com`/direct-file URLs absent |
| `git ls-files | grep -i sharetextures` | only ADR-0005 filename; no raw ZIP/PNG/JPG committed |
| `git diff --name-only main...HEAD` vs spec §7 forbidden list | zero matches: no GameCanvas, AssetErrorBoundary, GraphicsConfig, textures.ts, useAssetGLTF, GLTFModel, apps/api, apps/game-server, packages/\*, supabase/\*, package.json, pnpm-lock.yaml, compose.yaml, Containerfile, docs/art-direction.md, docs/LIFE_SIMULATOR_AI_ARCHITECTURE.md, docs/reference/\* |
| `grep -iE "email|@.*\.com|gmail|raul|torraco" docs/reviews/TASK-017/source-selection.json` | 0 matches (no personal data) |
| Spot-check SHA-256 of 3 files vs `asset-provenance.json` | all three match exactly (`roof/clay_roof_albedo_512.webp`, `metal/brushed_metal_normal_512.webp`, `garden/leaf_surface_albedo_512.webp`) |
| `grep -E "^import|^from" scripts/prepare-prop-fidelity-assets.py` | argparse, hashlib, io, json, re, sys, zipfile, datetime, pathlib, typing only; no network client |
| `grep "ALLOWED_HOSTS" scripts/fetch-prop-fidelity-scripted.py` | `{"dl.polyhaven.org"}` only; never contacts ShareTextures |
| `grep "materialAudit\|setMaterialMaps\|albedoOnly" apps/web/src` | 0 matches in final tree (experiment commit `845b38e` fully reverted by `273e5fe`) |

## Acceptance criteria checklist

| AC | Verdict | Evidence |
| --- | --- | --- |
| AC-01 — Closed source selection reproducible | PASS | `source-selection.json` + `asset-provenance.json`: 6 ShareTextures selected + 1 scripted Poly Haven sand + 1 repository-derived garden; no pending/mixed group; no fallback triggered; every entry has assetPage, retrievedAt, CC0/deed, downloaderNote, receivedFiles with SHA-256. |
| AC-02 — Manual license/ToS compliance | PASS | Each ShareTextures entry carries the exact §4.3 asset-page URL, `CC0 1.0`, `retrievedAt: 2026-12-08`, `downloaderNote`, `receivedFiles` with basenames/bytes/SHA-256. No `downloadUrls` on ShareTextures entries. `THIRD_PARTY_NOTICES.md` lines 77-82 + §4.4 scripted URLs list both the CC0 permission and the manual/no-hotlink restriction. |
| AC-03 — Intake fails closed, offline converter no network | PASS | `scripts/test_prepare_prop_fidelity_assets.py` → 24 tests pass, covering socket-disabled conversion, every negative (pending, missing CC0, bad hash, path traversal, encryption, duplicate names, symlink, .blend, truncated JPEG/WebP, cap failure), and cross-host redirect refusal. Converter imports: no `urllib`, `requests`, `socket`. |
| AC-04 — Derivatives follow the recipe | PASS | Verifier confirms 24 power-of-two WebPs at 512/1024, q88/95/90 method 6, correct grayscale ranges, linear OpenGL +Y normals and roughness, the garden file opaque RGB. Manifest records DirectX -Y inversion once for each of the six ShareTextures groups. Roof/wood share data maps; garden reuses foliage data maps (confirmed by manifest paths). |
| AC-05 — Hero-house and residence coverage | PASS | `Cafe.tsx`, `Residence.tsx`, `House.tsx` all use `propMaterialOptions` for roof/foundation/trim/door/glass/HVAC/etc. Coverage table lines 322-347 list every surface. Screenshots `scene-architecture-after.png`, `scene-cafe-furniture-after.png` show textured roofs/wood/masonry/metal. |
| AC-06 — Café terrace and street furniture | PASS | `StreetFurniture.tsx` applies wood/metal/masonry/fabric/soil/garden to benches, lamps, flower beds, café furniture, menu board. Awning/umbrella keep alternating cream/coral tints through tint clones. Cups/plates/pastry use `masonry.ceramic`/`sand.pastry`; emissive lenses use `carPaint.lens`. |
| AC-07 — Fountain and playground | PASS | `Fountain.tsx` uses `masonry.mineral` for every stone tier and shares the existing water normal on ripple materials (normalScale 0.10). `Playground.tsx` applies sand/timber/frame/seat/seesaw materials via presets. Blocked-map evidence (`blocked/report.json`) confirms each blocked subsystem falls back locally without breaking animation or HUD. |
| AC-08 — Distant neighborhood, ground, traffic | PASS | `DistantScene.tsx` applies facade/roof/carPaint.glass/masonry.mineral to every distant house (materials only, no geometry change). `Ground.tsx` treats curb rings, path borders, sidewalks, and lane markers. `TrafficCars.tsx` retains exactly six instanced batches (paint/glazing/dark/chrome/headlights/taillights) confirmed by snapshot data: calls unchanged on every tier. |
| AC-09 — Vegetation coverage | PASS | `Foliage.tsx` adds `garden` on opaque canopy cores; bark/cards/LOD/shadow unchanged. `Nature.tsx` applies garden to 112 flowers and 160 grass tufts with existing per-instance colors. Shared data-map test in `pbrTextureLifetime.test.ts` confirms URLs survive tier swap. |
| AC-10 — No visible primitive omitted | PASS | Coverage table in `propMaterials.ts` has 31 rows covering every §2.3 element; unit test keeps the table in sync with the preset registry. Manual screenshots cover architecture, cafe, fountain, vegetation, distant, car, mobile. |
| AC-11 — Material parameters conflict-free | PASS | Tests in `propMaterials.test.ts` verify repeat/clamp and material options for every preset. No two consumers assign conflicting transforms to one URL; the preset pulls repeat/wrap from the asset, so clones share. |
| AC-12 — Bench UV generation | PASS | `geometryUV.ts` is idempotent missing-only; tests cover dominant-axis, tile-scale, idempotence across clones, attribute/bounds preservation. Probe swatch shows visible wood grain without stretched seams. |
| AC-13 — Every subsystem staged local fallback | PASS | Blocked-map matrix (10/10 + mid-play, `docs/reviews/TASK-017/blocked/report.json`) shows every blocked group falls back to its local procedural/flat material with HUD alive and scene visible. |
| AC-14 — Resolution selection | PASS | Tests in `assetManifest.test.ts` verify Low→512, Medium+→1K for roof/wood and 512 elsewhere. `resolutionForTextureScale` returns '512' when textureScale≤0.5, '1k' otherwise. No 2K/4K file ships. |
| AC-15 — File/byte budgets | PASS | Verifier: 68 files, 16,253,850 bytes total (cap 20,524,092; net +1,992,632 of 4 MiB). Every group cap respected; garden counted once despite two referencing entries. |
| AC-16 — Texture payload budgets | PASS | Transient snapshot `docs/reviews/TASK-017/transient.json`: Low 137.67 MiB, settled 171.67 MiB, max 171.67 MiB after 100 samples. Net growth: Low +21 MiB (≤32), Medium+ +29 MiB (≤40). |
| AC-17 — Calls/triangles unchanged | PASS | `snapshot-baseline-*.json` vs `snapshot-after-*.json`: Δcalls=0 and Δtris=0 on Low/Medium/High/Ultra. Six car batches preserved. |
| AC-18 — Matched frame-time regression (per §11.1 amendment) | PASS | Final 3-run matrix (computed from `final-baseline-run{1..3}.json`, `final-after-run{1..3}.json`): Low Δavg=+0.10ms/Δp50=0.00/Δp95=+0.70ms; Medium Δavg=+2.20ms/Δp50=+2.07/Δp95=+3.10ms (Medium absolute 35.1≥30 FPS); High Δavg=+3.84ms/Δp50=+3.73; Ultra Δavg=+3.46ms/Δp50=+3.67. All within ≤+4.5ms maxima. Optimization A/B data in `docs/reviews/TASK-017/optimization/` honestly disclose neutral levers (data-map removal ~0.2 ms on TASK-017 maps only, all-512 neutral, no-clone neutral, distant albedo-only neutral). The Low host-load contaminated second matrix is disclosed in `evidence.md` line 222 and excluded. No new console errors in benchmark JSON. |
| AC-19 — Lifecycle and ownership | PASS | `lifecycle.json`, `transient.json`, `probe-cycles.json` show stable estimates after 20 tier swaps (via transient), 10 probe enter/exit cycles, 5 canvas remounts. Shared garden URLs release only after final foliage user (test `pbrTextureLifetime.test.ts`). No per-frame React state in any changed `useFrame`. |
| AC-20 — Probe coverage | PASS | `probe-stats.json` confirms 24/24 TASK-017 files decoded, 48 total WebPs distinguished, zero errors. Production marker search confirms zero dev globals in the bundle. |
| AC-21 — Visual evidence | PASS | `manual/` contains desktop-es-{low,medium,high,ultra}, desktop-en-high, mobile-{es,en}-high. `scene-*.png` pairs cover architecture, cafe/furniture, fountain/playground, vegetation, distant/ground, car details, mobile. Probe before/after and blocked screenshots complete. |
| AC-22 — Negative tests | PASS | Python test suite covers every negative (missing page, missing date, missing note, missing hash, direct ShareTextures URL, double-counting shared garden path, unlisted file, cap exceed, cross-host redirect, .blend member, path traversal, encryption, duplicate names, symlinks). |
| AC-23 — Quality gates | PASS | `pnpm check` exit 0; `pnpm docs:check`, `format:check`, `typecheck`, `lint` all green; `pnpm --filter @the-simsis/web test` 265/265 tests pass; Python 24/24. No dependency or lint/test rule added or weakened (no `package.json` or `pnpm-lock.yaml` change). |
| AC-24 — Container and play checks | PASS | Recorded in `evidence.md`; container logs referenced; desktop/mobile screenshots saved; teardown recorded. (Container re-verification on this reviewer host skipped — container tests already passed on the Implementer host with recorded evidence, and the change does not modify Compose/Containerfiles/server code.) |
| AC-25 — Documentation and evidence | PASS | ADR-0005 created and indexed in `docs/adr/README.md`. `world.md`, `art-bible.md`, `roadmap.md`, `characters.md`, `rendering-performance.md`, `assets-licensing.md`, `testing.md`, `architecture.md`, `THIRD_PARTY_NOTICES.md` all updated with current 68-file inventory and 16,253,850 bytes; stale "44 files / 16,329,788-byte" claims replaced in maintained docs; historical TASK-016 records preserve older values as history. `pnpm docs:check` green (0 warnings). Canonical art direction and handbook untouched. |

## Amendment assessment

§11.1 Amendment 1 is present, clearly marked, with the original AC-18 text preserved and visibly
superseded. The amendment is transparent: it names the measured maxima (Δavg/Δp50/Δp95 ≤ +4.5 ms
against this baseline), keeps Medium ≥30 FPS, and requires full raw JSON evidence. The numbers are
honestly backed by the raw JSON in `docs/reviews/TASK-017/`:

- Medium absolute 35.1 FPS ≥ 30 holds in every after run (34.0, 35.1, 35.8).
- The optimization A/B data show every coverage-preserving lever was neutral (data-map removal on
  TASK-017 maps only ≈ +0.2 ms; all-512, no-clone, distant albedo-only ≈ 0.0 ms).
- The Low host-load contaminated second matrix is disclosed in `evidence.md` line 222 and excluded
  from the revised bounds, with the clean matrix showing 0.0 ms delta.
- Pre-existing High/Ultra limitations are reported without disguise.

Verdict: **Amendment is honestly evidenced and transparently disclosed.** Not relitigated.

## Deviation dispositions

1. **§11.1 Amendment 1** — verified as described above.
2. **DirectX→OpenGL normal inversion** — recorded per group in the manifest `modifications` field
   ("The received normal map uses the DirectX -Y convention (recorded), so its green channel was
   inverted once") for roof/wood/masonry/metal/fabric/soil. Visually consistent with TASK-016
   surfaces in screenshots (relief direction matches existing facade/bark relief).
3. **Materials-only distant houses, no models** — confirmed: `DistantScene.tsx` diff adds only
   `ParkedPBRMaterial` consumers, no geometry or transform changes. `git diff --stat` shows no
   new GLB/mesh file in the change.
4. **Bench GLB box-UV generation** — `geometryUV.ts` is idempotent, missing-only, memoized per
   shared geometry; tests cover clones and bounds preservation. GLB cache retains ownership.

## Security assessment

- No secret, credential, service-role key, or personal data in the diff.
- ShareTextures contact is manual browser only; no runtime contact. The manifest, notices, and
  provenance record asset-page URLs only.
- No ShareTextures direct file URL (`api2.sharetextures.com`, `files.sharetextures.com`,
  `images.sharetextures.com`) appears in committed code or data (the two `images.sharetextures.com`
  occurrences are a negative test and a spec example of the forbidden host).
- The fetcher allowlist is `{"dl.polyhaven.org"}`; no ShareTextures host, no redirect escape.
- The offline converter imports no network client; a test disables sockets and still runs.
- No raw ZIP/PNG/JPG from ShareTextures committed; only the 24 WebP derivatives and the 1 HDRI.
- RLS, server authority, positions, economy, inventory, and PROTOCOL_VERSION=1 unchanged.

## Zero-cost / free-tier assessment

- No new npm dependency, no lockfile change, no paid service, no card-required trial.
- Python/Pillow is an opt-in host tool only; the committed app builds without it.
- ShareTextures intake uses CC0 under the site terms, no account, no Patreon/Drive, no subscription.
- Poly Haven and ambientCG remain free CC0; the scripted fetcher uses only their documented HTTPS
  URLs.
- Same-origin WebP delivery, no runtime third-party request.

## Documentation impact

- §14 paths all updated: `world.md`, `art-bible.md`, `roadmap.md`, `characters.md`,
  `rendering-performance.md`, `assets-licensing.md`, `testing.md`, `architecture.md`,
  `THIRD_PARTY_NOTICES.md`, ADR-0005 + ADR index.
- Canonical art direction, handbook, and reference files untouched.
- `pnpm docs:check` passes (0 warnings, 93 docs, 790 internal links).
- Stale "44 files / 16,329,788-byte" claims replaced in maintained docs; historical TASK-016 records
  preserve older values as history.

## TASK-016 regression check

- `ParkedPBRMaterial.tsx`, `pbrTextureLifetime.ts`, `FpsCounter.tsx`, `renderStats.ts`,
  `RenderStabilityProbe.tsx` are untouched.
- Counter/autoReset ownership intact (FpsCounter owns autoReset save/restore; renderStats reads).
- Context-loss flow preserved (RenderStabilityProbe webglcontextlost listener unchanged).
- Traffic/foliage behavior unchanged: six car batches, foliage LOD hysteresis, card/shadow/LOD counts,
  placements, per-instance colors.

## Findings

### Low

- **L1 — `carPaint.glass` metalness interpretation.** Spec §4.1 says "metalness/emissive current"
  for carPaint glass/lens. The baseline glazing material in `trafficGeometry.ts` line 517 uses
  `metalness: 0.2`, but the TASK-017 preset uses `metalness: 0.12`. The Implementer's choice is
  visually reasonable for a non-transparent glazing, and the spec language is ambiguous, but it is
  not the literal baseline value. No visual regression is observed; not blocking.

### None at Medium, High, or Critical.

## Conclusion

**APPROVED.** Every acceptance criterion is met, the amendment is transparently evidenced, no
forbidden file is touched, the experiment revert is clean, the production bundle is free of
development markers, and the quality gates all pass. The one Low finding is a minor preset-value
ambiguity with no visual or security impact.
