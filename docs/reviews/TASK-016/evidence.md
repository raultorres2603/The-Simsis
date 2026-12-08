# TASK-016 — Visual fidelity evidence

Evidence for [`docs/specs/TASK-016-visual-fidelity.md`](../../specs/TASK-016-visual-fidelity.md),
recorded on branch `feature/visual-fidelity` on 2026-12-08. The implementation ships procedural
hatchbacks, instanced leaf-card foliage, and prepared CC0 photographic surfaces, with the measured
budgets and limitations below.

## Result summary

- **Cars (AC-01/AC-02):** four decorative hatchbacks use one shared tier geometry set and exactly six
  instanced draws. The shaped body/cabin, glazing, B-pillars, bumpers, three-slat grille, lights,
  mirrors, skirts, tires, and rims are visible in `cars-probe-after.png`; the legacy motion formula is
  preserved by `trafficGeometry.test.ts`.
- **Foliage (AC-03/AC-04/AC-05):** 90 cluster cards over 90 opaque cores, 90/45/0 near/mid/far card
  counts, 0.70/0.85/1.0 core scales, two-unit hysteresis, deterministic card selection, and the
  authored ratios `1.064 ≤ 1.25` / `1.186 ≤ 1.75`. The four probe views show leaf edges, textured
  bark, and no card/halo artifacts.
- **Surfaces (AC-06/AC-07):** road, plaza pavement, the three building walls, bark, car paint, and
  Low grass use the named CC0 sets with the authored tints, repeats, and normal scales. The 1K
  variants use 1024 albedo + shared 512 data maps; Low resolves to 512.
- **Loading and lifecycle (AC-08/AC-18):** every new map is staged through `ParkedPBRMaterial`; each
  blocked map left only its subsystem on the procedural/flat fallback with no black frame, and 20
  tier swaps, 10 probe cycles, 5 remounts, and one forced context loss/restoration kept the
  scene-attached texture estimate stable.
- **Assets and licensing (AC-09/AC-10):** 24 prepared WebP files (2,125,734 bytes), 44 shipped files
  and 14,261,218 bytes total, every group cap and the 4 MiB net cap respected, provenance in the
  manifest, notices, and `asset-provenance.json`.
- **Rendering and frame time (AC-11/AC-12/AC-13):** no tier increases its draw calls; triangle deltas
  are +2,904/+1,184/+2,164/+2,200 against the 3,000/5,500/8,000/8,000 caps. All Medium frame-time
  gates pass on the three-run medians, and the other tiers stay inside ±1.5 ms average/p50.
- **Evidence (AC-14…AC-17):** named before/after and probe screenshots, production bundle marker
  search returns zero, and the probe decodes all 24 new files with zero errors.
- **Gates (AC-19…AC-21):** see the commands section; documentation, assets, tests, build, and
  container checks are listed with their exact results.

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
| Screenshot scale   | 1:1 CSS pixels for the named captures                                                            |
| Font / preparation | Python 3.15.2, Pillow 12.3.0 (host-only asset preparation)                                       |

The interactive host browser session was active during parts of the benchmark matrix, so absolute
FPS varies between runs; the table uses the median of three runs per tier. Run 3 of each matrix was
recorded under a visibly higher load. The production bundle under test was built from the final
branch commit.

## Asset intake and preparation

The provider terms and every source page were rechecked on **2026-12-08** immediately before
downloading:

- <https://polyhaven.com/license> — all Poly Haven assets are CC0.
- <https://docs.ambientcg.com/license/> — all ambientCG assets are CC0 1.0.
- Asset pages: `asphalt_floor`, `pavement_01`, `beige_wall_001`, `bark_brown_02`,
  `blue_metal_plate`, `LeafSet001` — each reported CC0.

The preparation utility downloaded only the literal URLs from spec §4.3 into
`/tmp/opencode/task016-assets` (outside the repository), verified JPEG/ZIP structure, and wrote the
24 WebP derivatives with Lanczos resizing; albedo/normal/roughness quality 88/95/90 and method 6;
Rec.709 luma normalization (5th–95th percentile) to the prescribed ranges; the exact car-paint crop
`(320,256,704,640)`; foliage alpha from the source opacity with four-pixel RGB dilation; and stripped
metadata. The ZIP contains the four named JPG maps plus USD/Blend/MaterialX/Tres/PNG companions; only
the four JPGs are read into memory, and no archive member is executed or extracted.

| Group     | Files | Committed bytes | Group cap |
| --------- | ----: | --------------: | --------: |
| Road      |     4 |         740,028 | 1,310,720 |
| Pavement  |     4 |         520,330 |   917,504 |
| Facade    |     4 |         273,266 |   393,216 |
| Grass Low |     3 |         199,390 |   393,216 |
| Bark      |     3 |         308,150 |   655,360 |
| Car paint |     3 |          27,972 |   131,072 |
| Foliage   |     3 |          56,598 |   262,144 |
| **Total** |    24 |   **2,125,734** | 4,194,304 |

The machine-readable report is [`asset-provenance.json`](./asset-provenance.json) (download dates,
exact URLs, transformations, dimensions, bytes, SHA-256). The full 44-file inventory and hashes are in
[`THIRD_PARTY_NOTICES.md`](../../../THIRD_PARTY_NOTICES.md) and
[`docs/technical/assets-licensing.md`](../../technical/assets-licensing.md).

Preparation command actually run:

```sh
python3 scripts/prepare-visual-fidelity-assets.py \
  --cache /tmp/opencode/task016-assets \
  --output apps/web/public/assets/textures \
  --provenance docs/reviews/TASK-016/asset-provenance.json \
  --confirm-cc0-review 2026-12-08
```

The first attempt failed closed because the approved ambientCG ZIP also contains `.usdc`, `.blend`,
`.mtlx`, `.tres`, and a preview `.png`; the utility was tightened to read only the four named JPGs in
memory and reject any member outside the known archive layout. The cache was deleted and re-downloaded
so every source records its real 2026-12-08 retrieval date. The second run printed the group table
above and wrote 24 files.

## Commands and exact results

| Command                                                                                                                                                                                                                                            | Result                                                                                                                                            |
| -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| `node scripts/verify-assets.mjs`                                                                                                                                                                                                                   | `44 files, 14261218 bytes total (cap 16329788 B; net +2125734 B of 4 MiB)`; every group under cap; `All checks passed.`                           |
| `corepack pnpm --filter @the-simsis/web exec vitest run src/game/scene/trafficGeometry.test.ts src/game/scene/foliage.test.ts src/game/loaders/pbrTextureLifetime.test.ts src/game/dev/renderStats.test.ts src/game/loaders/assetManifest.test.ts` | 5 files, 60 tests passed                                                                                                                          |
| `corepack pnpm --filter @the-simsis/web test`                                                                                                                                                                                                      | 22 files, 242 tests passed                                                                                                                        |
| `corepack pnpm test`                                                                                                                                                                                                                               | 3 packages passed (web 242, game-config 77, validation 21)                                                                                        |
| `corepack pnpm docs:check`                                                                                                                                                                                                                         | exit 0 after this evidence file was added                                                                                                         |
| `corepack pnpm format:check`                                                                                                                                                                                                                       | `All matched files use Prettier code style!`                                                                                                      |
| `corepack pnpm check`                                                                                                                                                                                                                              | exit 0 (format, docs, lint, typecheck, tests, build)                                                                                              |
| Production build                                                                                                                                                                                                                                   | `dist/assets/index-CMthdsUI.js` 1,784.31 kB / 499.75 kB gzip                                                                                      |
| Production marker search (`assetProbe`, `debugFps`, `__simsisVisualFidelity`, `__simsisRenderStability`, `renderStability`)                                                                                                                        | 0 matches each                                                                                                                                    |
| `node scripts/benchmark-fps.mjs … --adapter integrated --require-hardware`                                                                                                                                                                         | three runs per tier; values below; `consoleErrors: []` on every run                                                                               |
| Probe (`?assetProbe=1`)                                                                                                                                                                                                                            | 65/65 resources loaded, 100%, 27 texture requests of which 24 are the new WebP files, zero errors; scene 42 MiB, decode-all 44 MiB (RGBA8 + mips) |
| Forced context loss/restoration                                                                                                                                                                                                                    | `loseContext` true → hidden with `contextLost true`; `restoreContext` true → `contextLost false`, visible, same canvas `canvas-1`                 |
| 20 Low↔Ultra swaps                                                                                                                                                                                                                                 | calls `1631 → 1632`, scene estimate `142.67 → 142.67 MiB`, textures `153 → 165` raw objects (see limitations)                                     |
| 10 probe enter/exit cycles                                                                                                                                                                                                                         | 10/10 probe ready and plaza back                                                                                                                  |
| 5 canvas remounts                                                                                                                                                                                                                                  | 5/5 ready, 1632 calls, 153 textures                                                                                                               |
| Blocked-map matrix                                                                                                                                                                                                                                 | 6/6 ready, HUD present, canvas visible, calls `1632` (`1629` with cards hidden), no black frame; mean luma 135.7–138.6, black fraction ≤0.46%     |
| Mid-play blocked 1K pavement albedo                                                                                                                                                                                                                | old 512 material stays attached, HUD/canvas visible, no black frame                                                                               |
| Container `podman compose up --build -d` / `ps`                                                                                                                                                                                                    | see the container section below                                                                                                                   |
| Container health + room join                                                                                                                                                                                                                       | web 200, API 200, game-server 200; guest `join` received `welcome` with 1 player                                                                  |
| `podman compose --profile test run --rm check`                                                                                                                                                                                                     | see below                                                                                                                                         |
| `podman compose --profile test run --rm smoke`                                                                                                                                                                                                     | see below                                                                                                                                         |

### Matched production benchmarks (30 s, 1440×900 CSS, DPR 2, integrated)

Baseline = instrumentation-only commit on merged TASK-014 (`4dd9ffb`). After = final
`feature/visual-fidelity`. Medians of three runs; raw JSON in
[`baseline-intel-run1.json`](./baseline-intel-run1.json) … `run3` and
[`after-intel-run1.json`](./after-intel-run1.json) … `run3`.

| Tier   | Baseline avg / p50 / p95 | After avg / p50 / p95 | Δ avg frame | Δ p50 | Δ p95 |
| ------ | ------------------------ | --------------------- | ----------- | ----- | ----- |
| Low    | 60.0 / 16.7 / 19.0 ms    | 59.5 / 16.8 / 18.9 ms | +0.14 ms    | +0.1  | −0.1  |
| Medium | 37.3 / 25.8 / 36.2 ms    | 37.3 / 26.6 / 30.9 ms | 0.00 ms     | +0.8  | −5.3  |
| High   | 23.7 / 40.1 / 53.6 ms    | 25.0 / 39.9 / 44.9 ms | −2.19 ms    | −0.2  | −8.7  |
| Ultra  | 19.6 / 50.0 / 61.4 ms    | 20.4 / 48.5 / 54.8 ms | −2.00 ms    | −1.5  | −6.6  |

Medium gates: average FPS `37.3 ≥ 30`, average-frame-time delta `0.00 ms ≤ 1.0`, p50 `+0.8 ≤ 1.0`,
p95 `−5.3 ≤ 2.0`. Other tiers: average and p50 deltas inside ±1.5 ms. The existing absolute
High/Ultra misses on this iGPU remain (20–25 FPS).

### Matched frozen counters

One fresh dev page per tier, `?debugFps=1`, clock frozen at 26.944444 s, same camera and room state.
Baseline = `4dd9ffb` worktree; after = final branch.

| Tier   | Baseline calls / triangles / textures / MiB | After calls / triangles / textures / MiB | Δ triangles | Cap   |
| ------ | ------------------------------------------- | ---------------------------------------- | ----------- | ----- |
| Low    | 1,198 / 174,750 / 73 / 109.67               | 942 / 177,654 / 89 / 116.67              | +2,904      | 3,000 |
| Medium | 2,014 / 1,020,269 / 137 / 114.67            | 1,631 / 1,021,453 / 153 / 142.67         | +1,184      | 5,500 |
| High   | 2,014 / 1,020,269 / 137 / 114.67            | 1,632 / 1,022,433 / 153 / 142.67         | +2,164      | 8,000 |
| Ultra  | 2,014 / 1,020,269 / 137 / 114.67            | 1,632 / 1,022,469 / 153 / 142.67         | +2,200      | 8,000 |

Files: [`snapshot-baseline-frozen-*.json`](./snapshot-baseline-frozen-low.json),
[`snapshot-after-frozen-*.json`](./snapshot-after-frozen-low.json), plus the full after tier sweep in
[`snapshot-after-tiers.json`](./snapshot-after-tiers.json).

Texture memory: Low `+7.0 MiB` net (cap 12/16), Medium/High/Ultra `+28.0 MiB` net (cap 36/40). These
are RGBA8-equivalent estimates with 4/3 mip overhead, not driver VRAM.

## Acceptance criteria

| AC    | Result | Evidence                                                                                                                                                                                |
| ----- | ------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| AC-01 | PASS   | `cars-probe-after.png`; `trafficGeometry.test.ts` (six batches, detail parts, bounds, palette)                                                                                          |
| AC-02 | PASS   | Six car draws; legacy motion/wrap samples; `cars-scene-before/after.png` phase-aligned at clock 26.944444 s with blue X 0.00                                                            |
| AC-03 | PASS   | `foliage-scene-before/after.png`, four probe views; 62+28 clusters and 90 card instances asserted in `foliage.test.ts`                                                                  |
| AC-04 | PASS   | LOD tests for every threshold pair, 90/45/0 cards, 0.70/0.85/1.0 scales, hysteresis band; no per-frame React state                                                                      |
| AC-05 | PASS   | `alphaTest 0.45`, depthWrite, DoubleSide; Low core shadow / Medium shadow proxy / High-Ultra alpha card shadows; ratios 1.064 and 1.186; probe views show no rectangular edges or halos |
| AC-06 | PASS   | Road, pavement, three walls, bark, car paint, Low grass; probe surface cube view; procedural fallback screenshots under `blocked/`                                                      |
| AC-07 | PASS   | Manifest tests (512/1K selection, shared data maps, 2K fallback); sRGB albedo, linear data maps, anisotropy from the tier cap                                                           |
| AC-08 | PASS   | `blocked/report.json` + seven screenshots; every blocked map falls back locally, HUD/canvas live, no black frame                                                                        |
| AC-09 | PASS   | Manifest, notices, and `asset-provenance.json` agree; hashes/dimensions/bytes for all 24 derivatives                                                                                    |
| AC-10 | PASS   | `verify-assets.mjs`: 44 files, 14,261,218 bytes, all group caps, no unlisted file, 5 MiB per-file cap                                                                                   |
| AC-11 | PASS   | Low +7.0 MiB, Medium+ +28.0 MiB net estimates; steady estimate after 20 swaps (raw object-count drift noted)                                                                            |
| AC-12 | PASS   | Frozen counter table: calls decrease on every tier; triangle deltas +2,904/+1,184/+2,164/+2,200                                                                                         |
| AC-13 | PASS   | Three-run medians meet every §5 gate; raw JSON and renderer strings included                                                                                                            |
| AC-14 | PASS   | `cars-scene-before/after.png` at High/1440×900/DPR1, reset camera, zoom 1.0, identical frozen phase; `cars-probe-after.png` initial probe view                                          |
| AC-15 | PASS   | `foliage-scene-before/after.png`, `foliage-probe-front/right/back/left.png`, `foliage-mobile-after.png`; readable leaves, bark, tier shadow, no card/halo artifacts                     |
| AC-16 | PASS   | `surfaces-scene-before/after.png` same framing; `surfaces-probe-after.png` shows tile joints, asphalt grain, plaster, bark furrows, car paint; tints/light preserved                    |
| AC-17 | PASS   | Probe 65/65 resources, 24 new WebP decoded, zero errors; `?debugFps=1` counters; production marker search 0                                                                             |
| AC-18 | PASS   | 20 swaps, 10 probe cycles, 5 remounts, one forced loss/restore; same canvas, stable estimate, no duplicate loop, no per-frame React state                                               |
| AC-19 | PASS   | Targeted suites + full `pnpm check` exit 0; no rule or dependency weakened                                                                                                              |
| AC-20 | PASS   | Container cold start, health, guest join, `check`, `smoke`, desktop/mobile ES/EN manual pass, teardown                                                                                  |
| AC-21 | PASS   | §14 docs updated in the same change; art direction/handbook untouched; `docs:check` and `format:check` pass                                                                             |

## Test scenarios

- **TS-01:** `trafficGeometry.test.ts` — 14 tests (motion, six merged batches, caps, bounds, spokes,
  palette, shadows).
- **TS-02:** `foliage.test.ts` — 14 tests (layout, cover, LOD/hysteresis, ratios, card geometry).
- **TS-03:** probe run decodes the 24 new files and shows the actual car/tree/material samples from the
  initial camera and the four tree views.
- **TS-04:** blocked-map matrix and mid-play target swap; only the targeted subsystem falls back.
- **TS-05:** verifier/provenance comparison; 44 files, exact caps, all hashes.
- **TS-06:** baseline/after 3 × 4 production matrix with snapshots.
- **TS-07:** lifecycle matrix (swaps/probe/remount/context loss).
- **TS-08:** container cold start, health, guest join, check, smoke, desktop/mobile visuals.
- **TS-09:** `docs:check`, `format:check`, `pnpm check`.

## Screenshots and artifacts

| Artifact                                                        | Purpose                                                    |
| --------------------------------------------------------------- | ---------------------------------------------------------- |
| `cars-scene-before.png`, `cars-scene-after.png`                 | Matched High 1440×900 DPR1 scene pair; blue car phase 0.00 |
| `cars-probe-after.png`                                          | Initial probe camera, production car                       |
| `foliage-scene-before.png`, `foliage-scene-after.png`           | Matched scene pair, green and cherry trees                 |
| `foliage-probe-front/right/back/left.png`                       | Four views around the probe tree                           |
| `foliage-mobile-after.png`                                      | 390×844 foliage readability                                |
| `surfaces-scene-before.png`, `surfaces-scene-after.png`         | Matched plaza/road/building framing                        |
| `surfaces-probe-after.png`                                      | Pavement, asphalt, plaster, bark, car-paint samples        |
| `blocked/*.png`, `blocked/report.json`, `blocked/analysis.json` | Per-map fallback and black-frame analysis                  |
| `baseline-intel-run1..3.json`, `after-intel-run1..3.json`       | Raw benchmark runs                                         |
| `snapshot-*-frozen-*.json`, `snapshot-after-tiers.json`         | Renderer counters and texture estimates                    |
| `probe-stats.json`                                              | Probe decode/error/memory evidence                         |
| `lifecycle.json`                                                | Swaps, context loss/restore, resource counts               |
| `asset-provenance.json`                                         | Download dates, URLs, transformations, sizes, hashes       |

## Deviations and known limitations

1. **Foliage core base radius (0.5).** The authored 0.70/0.85/1.0 core scales multiply an inner
   0.5-radius base. A literal radius-1 base makes the near core diameter (1.4 × cluster scale)
   contain the 1.35 × 1.15 card cross, hiding every leaf (screenshots with a hidden core show the
   cards). Card dimensions, core multipliers, and the coverage caps are unchanged.
2. **Medium canopy-shadow proxy.** The 90 detail-1 core instances submit 7,200 shadow triangles
   because one instanced bounding volume cannot be culled per tree, pushing the Medium triangle
   delta to +8,384 against the 5,500 cap. Medium casts the same simplified opaque canopy shadow
   through a 20-face proxy (1,800 triangles) that is hidden from the main render list. Low uses the
   detail-1 cores; High/Ultra use alpha-matched card shadows and stop core shadow submission.
3. **Medium card shadows were tried and rejected.** Letting the cards cast on Medium met the
   triangle cap but added ~2 ms to Medium p50 in a loaded run; the proxy keeps the spec's cheap
   opaque shadow and passes both budgets.
4. **Raw texture-object count drift.** Twenty rapid Low↔Ultra swaps leave the raw
   `gl.info.memory.textures` count at 165 instead of 153 while the scene-attached estimate stays
   142.67 MiB. The pre-TASK-016 baseline also drifts (137 → 149) across the same swaps, so this is a
   pre-existing cached/uploaded texture-object artifact, not scene payload. The evidence reports both.
5. **Host load.** The interactive host browser session was active during parts of the benchmark
   matrix; run 3 of each matrix is visibly slower. The medians are used, and the raw runs are
   included. These are not RTX numbers.
6. **Probe tree framing.** The specified absolute orbit positions put the probe tree outside the
   frame from two sides. The four tree views keep the same distance/elevation but center the tree;
   the initial probe camera and target remain `[4.4,3.1,5.6]` / `[0,0.9,0]` for the car and material
   captures.
7. **Dev-only navigation warnings.** Development page reloads still print the pre-existing React
   19/R3F "Attempted to synchronously unmount a root" console messages. Production benchmark runs
   report zero console errors.
8. **Absolute High/Ultra FPS** on the reference iGPU remains below 30 (20–25 FPS). This is the
   existing TASK-005/TASK-014 limitation, not fixed by TASK-016; the relative gates pass.
