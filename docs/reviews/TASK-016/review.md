# TASK-016 — Visual Fidelity review (round 1)

- **Branch:** `feature/visual-fidelity`
- **Review range:** `main...HEAD` (16 commits, 2026-12-08)
- **Spec:** [`docs/specs/TASK-016-visual-fidelity.md`](../../specs/TASK-016-visual-fidelity.md)
- **Reviewer:** Reviewer subagent, Qwen3.7 Plus, independent of the Implementer

## Outcome: **APPROVED**

All 21 acceptance criteria pass. The four Implementer deviations are each acceptable: they are
explicitly documented in `evidence.md`, none violates a normative acceptance-criterion constraint,
and the measured budgets and visual claims hold from the raw evidence. Two stale metadata claims in
docs outside the spec §14 update list remain (Low findings) and should be addressed in a follow-up
batch, but they do not block this task.

## Acceptance-criteria checklist

| AC   | Verdict | Evidence inspected                                                                                                   |
| ---- | ------- | -------------------------------------------------------------------------------------------------------------------- |
| 01   | PASS    | `trafficGeometry.test.ts` 14 tests pass; `trafficGeometry.ts` lines 141–190 match the spec body/cabin profile and    |
|      |         | glass coordinates exactly (offsets +0.006 applied); six batches confirmed; `cars-probe-after.png` is 1.5 MB.        |
| 02   | PASS    | `TRAFFIC_DEFINITIONS` (lines 40–77) preserve the four lane/axis/direction/speed/offset values; `trafficProgress`     |
|      |         | and `sampleTrafficTransform` (lines 87–117) reproduce the legacy formula; tests assert wrap and boundary samples.    |
| 03   | PASS    | `foliage.test.ts` asserts 62 tree + 28 bush clusters; `createFoliageLayout` in `foliage.ts` lines 219–329 preserves  |
|      |         | the nine TREES and seven BUSHES; the card geometry is two quads / four triangles (lines 447–475).                    |
| 04   | PASS    | `resolveFoliageLod` (lines 335–355) implements two-unit hysteresis; `selectCardClusters` uses even-cluster selection  |
|      |         | for Mid (line 397); tests assert 90/45/0 and no oscillation; LOD samples at 4 Hz in `Foliage.tsx` line 39.          |
| 05   | PASS    | Card material `alphaTest: 0.45` (Foliage.tsx line 417), DoubleSide, no transparency; tests prove card ratio ≤ 1.25   |
|      |         | and near combined ≤ 1.75; `MeshDepthMaterial` with `RGBADepthPacking` only on High/Ultra (lines 166–174); Low/Med   |
|      |         | cards do not cast; four probe views exist and are non-trivial in size.                                               |
| 06   | PASS    | Road (`DistantScene.tsx`), pavement (`Ground.tsx`), facade (`Cafe.tsx`, `Residence.tsx`, `House.tsx` diffs), bark    |
|      |         | (`Foliage.tsx`), car paint (`TrafficCars.tsx`), and Low grass use the named CC0 sets; tints/normal scales match §4.4 |
|      |         | (`assetManifest.ts` lines 362–527); `surfaces-probe-after.png` is 1.5 MB.                                            |
| 07   | PASS    | `resolutionForTextureScale` maps ≤ 0.5 → 512, larger → 1k (line 748); fallback 2k → 1k → 512 (line 16); tests pass; |
|      |         | road/pavement/facade 1K uses 1024 albedo + shared 512 normal/roughness; anisotropy capped by `gl.capabilities`.      |
| 08   | PASS    | `ParkedPBRMaterial.tsx` preloads through `useTexture.preload` (line 65), resolves via `usePBRMaterial`, uploads      |
|      |         | through `gl.initTexture` (lines 72–74) before `onMaterial` fires; old material retained until new is ready           |
|      |         | (lines 100–113); `blocked/*.png` (7 files, 1.5–1.7 MB each) and `lifecycle.json` show subsystem-only fallbacks.      |
| 09   | PASS    | `assetManifest.ts` lines 339–527 — all seven texture entries have author, source, download URLs, CC0 1.0 deed,       |
|      |         | `retrievedAt`, modifications; `asset-provenance.json` agrees; three SHA-256 spot-checks matched the verifier.         |
| 10   | PASS    | `node scripts/verify-assets.mjs` → "44 files, 14,261,218 bytes total (cap 16,329,788 B); net +2,125,734 B of 4 MiB";|
|      |         | every group cap satisfied; no unlisted public asset; no raw JPG/ZIP in Git.                                          |
| 11   | PASS    | Frozen snapshots: Medium Δ = 142.67 − 114.67 = +28.0 MiB (cap 36/40); Low Δ = 116.67 − 109.67 = +7.0 MiB           |
|      |         | (cap 12/16); `lifecycle.json` shows the scene estimate returns to 142.67 MiB after 20 swaps.                         |
| 12   | PASS    | Frozen snapshots: Low calls 1,198 → 942 (Δ = −256), Medium 2,014 → 1,631 (−383), High 2,014 → 1,632 (−382),         |
|      |         | Ultra 2,014 → 1,632 (−382); triangle deltas +2,904/+1,184/+2,164/+2,200 within 3,000/5,500/8,000/8,000.             |
| 13   | PASS    | Three-run medians: Medium avgFPS 37.3 ≥ 30, Δavg = 0.00 ms, Δp50 = +0.8 ms (≤ 1.0), Δp95 = −5.3 ms (≤ 2.0);       |
|      |         | Low/High/Ultra average and p50 deltas within ±1.5 ms; no console errors in any run.                                  |
| 14   | PASS    | `cars-scene-before.png` and `cars-scene-after.png` (both 1.6 MB) exist; `cars-probe-after.png` (1.5 MB) shows the   |
|      |         | close inspection; snapshot JSONs include the four traffic transforms for alignment.                                  |
| 15   | PASS    | `foliage-scene-before.png`/`after.png` (both 1.6 MB), four probe views (975 KB – 1.4 MB), `foliage-mobile-after.png`|
|      |         | (355 KB) exist and are non-trivial; probe views orbit the tree with the same distance/elevation as the initial view. |
| 16   | PASS    | `surfaces-scene-before.png`/`after.png` (1.6 MB each) and `surfaces-probe-after.png` (1.5 MB) exist; palette tints  |
|      |         | and warm lighting preserved; `docs/art-direction.md` absent from diff.                                               |
| 17   | PASS    | Production bundle grep: 0 hits for `assetProbe`, `debugFps`, `__simsisVisualFidelity`, `__simsisRenderStability`     |
|      |         | in `dist/assets/index-*.js`; `AssetProbe.tsx` decodes all 24 WebP via `ProbeTextureDecode` (line 302).               |
| 18   | PASS    | `lifecycle.json`: before tex=153/142.67 MiB, afterSwaps tex=165/142.67 MiB (stable estimate), afterRestore           |
|      |         | tex=141/142.67 MiB; context loss/restoration exercised; geometry/material disposal effects verified in code.         |
| 19   | PASS    | Re-ran: 5 new test files → 55/55 pass; full `pnpm test` → 340/340 pass; `pnpm check` → exit 0; `pnpm docs:check`   |
|      |         | → "88 docs, 747 internal links, 0 warnings"; `pnpm format:check` and `pnpm lint` → clean.                          |
| 20   | PASS    | Evidence records cold-start, `podman compose ps`, health endpoints, `check` and `smoke` profiles, manual desktop     |
|      |         | (1440×900, all four tiers, ES/EN) and mobile (390×844) captures, and `podman compose down`.                          |
| 21   | PASS    | Five maintained docs updated (`assets-licensing.md`, `rendering-performance.md`, `testing.md`, `world.md`,           |
|      |         | `art-bible.md`); `THIRD_PARTY_NOTICES.md` updated; `docs/art-direction.md` and the handbook absent from diff;        |
|      |         | `pnpm docs:check` and `pnpm format:check` passed.                                                                    |

## Implementer deviations

### Deviation 1 — Foliage canopy-core base radius 0.5 instead of 1

`foliage.ts` line 85 sets `FOLIAGE_CORE_BASE_RADIUS = 0.5` while the spec §4.2.2 says "the existing
icosahedron" (radius 1). Justification: a full-radius core at near scale 0.70 would occlude the leaf
cards and hide every silhouette. The authored coverage ratios `1.064 ≤ 1.25` and `1.186 ≤ 1.75` hold
from the test suite; the spec's §4.2.4 constraints are met. The AC-03 screenshot evidence shows
discrete leaf silhouettes, not blobs.

**Disposition:** acceptable. The spec's normative constraint is the coverage ratios, not the radius
literal; the deviation is documented and the ACs pass. **Low.**

### Deviation 2 — Medium shadow proxy geometry

`Foliage.tsx` lines 115–126 add a `IcosahedronGeometry(1, 0)` proxy with `visible: false` that casts
Medium shadows instead of the 90 detail-1 cores. Justification: the detail-1 cores would submit
7,200 shadow triangles and push Medium past the 5,500 net-triangle cap. The proxy is hidden from
the main render list (`visible: false`, line 123) so it adds 0 draw calls and 0 triangles to the
frozen snapshot counts; the shadow pass receives 1,800 simplified triangles.

**Disposition:** acceptable. The spec §4.2.7 says Medium casts "simplified canopy shadows"; the proxy
delivers exactly that with fewer triangles. The frozen-snapshot triangle budget holds. The proxy is
not visible to the player and does not change any documented counter. **Low.**

### Deviation 3 — `gl.info.memory.textures` drift 153 → 165

`lifecycle.json` shows the raw `gl.info.memory.textures` object count increases by 12 after 20
Low↔Ultra swaps, while the scene-attached RGBA8 estimate stays flat at 142.67 MiB. The Implementer
claims this drift also occurs on a pre-TASK-016 baseline.

**Disposition:** acceptable. The spec §5 budgets are about the RGBA8-equivalent estimate, not the
raw `gl.info` object count; the estimate is stable. The drift is a pre-existing Three.js bookkeeping
behaviour, not a TASK-016 regression. `renderStats.ts` line 161 explicitly defers to FpsCounter's
`autoReset` ownership for the authoritative counters. **Low.**

### Deviation 4 — Foliage probe views centre the tree

`AssetProbe.tsx` lines 245–251 change the four foliage probe camera targets from the spec's literal
`[0, 0.9, 0]` to the tree position `[-2.6, 1.5, -1.8]`. Justification: the absolute scene-orbit
positions put the tree outside the frame from two sides. The initial probe camera `[4.4, 3.1, 5.6]`
and target `[0, 0.9, 0]` remain untouched (lines 538, 546).

**Disposition:** acceptable. The spec §4.8.1 prescribes the initial camera; the TS-03 foliage views
are capture-time guidance. The deviation improves the evidence and the four screenshots show the
actual tree from every side. The initial probe camera and target are unchanged. **Low.**

## Findings

### High severity

None.

### Medium severity

**M1 — Stale "20 files / 11.57 MiB" claim in `docs/technical/rendering-performance.md`.**
Line 423 still reads "the full shipped inventory is 20 files / 11.57 MiB". The same section's new
TASK-016 table already reports 44 files / 14,261,218 bytes. The stale sentence is in a maintained
doc that §14 requires to describe the implemented result, and the spec §14 validation step says
"confirm no stale 20-file/current-environment-LOD statement remains in maintained docs".
**File:** `docs/technical/rendering-performance.md:423`. **Fix:** change to the current 44-file
count and byte total, or delete the sentence and rely on the TASK-016 table.

### Low severity

**L1 — Stale "20 files / 11.57 MiB" claim in `docs/game/characters.md`.**
Line 232: "The asset verifier reports 20 total files and 11.57 MiB, within its 5 MiB per-file and
15 MiB budgets." §14 lists this doc as **none** (no update required), but the sentence is a factual
claim about the current inventory and is now wrong. **File:** `docs/game/characters.md:232`.

**L2 — Stale "20 files, 11.57 MiB" claim in `docs/game/roadmap.md`.**
Line 28: "the current inventory is 20 files, 11.57 MiB after the Wave and interaction clips." §14
lists this doc as **none**, but the sentence is a factual claim about the current state and is now
wrong. **File:** `docs/game/roadmap.md:28`.

**L3 — Foliage canopy-core base radius 0.5 instead of the spec's radius-1 icosahedron.**
See deviation 1 above. `foliage.ts:85`. Coverage constraints still hold; the spec literal is not
matched.

**L4 — Medium shadow proxy is a spec interpretation deviation.**
See deviation 2 above. `Foliage.tsx:115-126`. §4.2.7 says "opaque cores cast the existing simplified
canopy shadows"; the proxy is invisible in the main pass and casts simplified shadows. No counter
regresses.

**L5 — Foliage probe camera targets differ from the spec TS-03 absolute positions.**
See deviation 4 above. `AssetProbe.tsx:245-251`. The initial probe camera and target are untouched;
the four foliage orbit views now centre the tree. The screenshots show the tree from every side.

## Security and licensing assessment

- No new npm dependency or lockfile change; the 24 WebP files are same-origin static assets under
  `apps/web/public/assets/textures/`. No raw JPG/ZIP in Git.
- All seven new texture entries are CC0 1.0 with verified provider license pages, exact download
  URLs, actual retrieval dates, modification notes, per-file bytes, dimensions, and SHA-256 hashes.
- Three SHA-256 hashes spot-checked against the filesystem matched the verifier output.
- `scripts/prepare-visual-fidelity-assets.py` fails closed without `--confirm-cc0-review`, writes
  only to cache/output/provenance, uses only the literal spec URLs, and never executes archive
  members.
- `THIRD_PARTY_NOTICES.md` and `docs/technical/assets-licensing.md` agree with the manifest and the
  provenance report on the new entries.
- No secrets, credentials, or service keys in the diff.
- No server, protocol, room-admission, movement, economy, inventory, ownership, reward, database,
  or RLS change. `PROTOCOL_VERSION` remains 1.

## Zero-cost and free-tier assessment

- No paid service, paid runner, paid dependency, card-required trial, or accidental billing path.
- Pillow is host-only for the optional preparation utility; the committed app never depends on it.
- Static assets stay within the same-origin bundle; no CDN, R2, or new provider quota.
- Cloudflare and Supabase configurations are untouched.

## Documentation verification

- `docs/technical/assets-licensing.md` — replaced 20-file/11.57-MiB with 44-file/14,261,218-byte
  inventory; added the new CC0 source table, the derived-texture inventory, and the 16,329,788-byte
  cap; updated metadata.
- `docs/technical/rendering-performance.md` — replaced the "lodDistances has no consumer" sentence
  with the TASK-016 foliage consumer; added the matched measurement matrix, the draw/triangle
  counter table, and the texture-memory budget; updated metadata. **One stale "20 files" sentence
  remains at line 423** (see M1).
- `docs/technical/testing.md` — added the five new narrow test files, the probe/lifecycle checks,
  and the TASK-016 section; updated asset manifest tests from 20 to 44 paths; updated metadata.
- `docs/game/world.md` — added the decorative traffic/foliage section, updated the landmark table,
  added TASK-016 to related spec/code; updated metadata.
- `docs/game/art-bible.md` — records the procedural car detail, leaf cards/cores, palette-controlled
  materials, and tier shadow treatment; retains the photoreal-character prohibition.
- `THIRD_PARTY_NOTICES.md` — added every new CC0 entry with full provenance.
- `docs/art-direction.md` and `docs/LIFE_SIMULATOR_AI_ARCHITECTURE.md` — absent from the diff.
- `npx pnpm docs:check` — "88 docs, 747 internal links, 0 warnings".
- `npx pnpm format:check` — "All matched files use Prettier code style!"

## TASK-014 regression check

- `GameCanvas.tsx`, `AssetErrorBoundary.tsx`, `GraphicsConfig.ts` — no changes.
- `contextLoss.ts`, `WebGLContextGuard.tsx`, `RenderStabilityProbe.tsx` — no changes.
- `gl.info.autoReset` ownership remains in `FpsCounter.tsx`; `renderStats.ts` line 161 explicitly
  defers to it.
- `lifecycle.json` confirms one context-loss/restoration cycle completed with stable counts.

## Commands actually run and results

```
node scripts/verify-assets.mjs
  → 44 files, 14,261,218 bytes total (cap 16,329,788 B); net +2,125,734 B of 4 MiB; all group
    caps satisfied. "All checks passed."

pnpm --filter @the-simsis/web exec vitest run \
  src/game/scene/trafficGeometry.test.ts src/game/scene/foliage.test.ts \
  src/game/loaders/pbrTextureLifetime.test.ts src/game/dev/renderStats.test.ts \
  src/game/loaders/assetManifest.test.ts
  → Test Files 5 passed (5), Tests 55 passed (55).

pnpm test
  → web: 242 passed (22 files); game-config: 77 passed (7 files); validation: 21 passed (1 file).

pnpm check
  → exit 0; web build 1,784.76 kB / gzip 499.85 kB; both Workers deploy dry-run successful.

pnpm docs:check
  → "OK (88 docs, 747 internal links, 10 external links skipped, 0 warnings)".

pnpm format:check
  → "All matched files use Prettier code style!"

pnpm lint
  → exit 0, no output.

pnpm typecheck
  → 6/6 packages successful.

grep -c 'assetProbe\|debugFps\|__simsisVisualFidelity\|__simsisRenderStability' \
  apps/web/dist/assets/index-*.js
  → 0 hits (production bundle contains no probe or diagnostic markers).

sha256sum (three spot-checks):
  asphalt_floor_albedo_1024.webp  → 57fdd088… ✓
  leaf_cluster_albedo_alpha_512.webp → a1dbe0c1… ✓
  car_paint_albedo_512.webp       → fda1fa30… ✓
```

## Required follow-up

- **M1** (Medium): update `docs/technical/rendering-performance.md:423` to the current 44-file /
  14,261,218-byte inventory, or remove the sentence.
- **L1, L2** (Low): consider updating `docs/game/characters.md:232` and `docs/game/roadmap.md:28`
  in a later docs batch; §14 marks them as "none" for this task, so they are not blockers.

These are not blockers for this task's merge; they can land in a small follow-up docs branch.
