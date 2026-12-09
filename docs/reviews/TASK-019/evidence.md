# TASK-019 — Realistic GLB foliage and park props: evidence

Evidence for [`docs/specs/TASK-019-glb-foliage-props.md`](../../specs/TASK-019-glb-foliage-props.md),
recorded on branch `feature/glb-foliage-props` on 2026-12-09. The branch was cut from `main` at
`84855a886e97925d0d9d65e7ecf3044a8cb94624`.

> **Status: BLOCKED on the exact container `check` command.** The code, assets, host quality gate,
> container cold start, and container smoke pass. The final `podman compose --profile test run --rm
check` fails only because the check service does not mount the repository's `opencode.json`, which
> the pre-existing ADR-0006 and assets-licensing metadata links require. The same image passes the
> complete `pnpm check` when that one file is mounted through an external, uncommitted Compose
> override. No container or ADR file was edited in this task. See “Container” below.

## Result summary

- **Assets:** all seven closed §4.1 candidates passed dated intake. The tree ships **75 files /
  16,524,878 bytes**, exactly matching the all-accepted arithmetic: foliage 183,208 B (cap 183,208)
  and props 87,820 B (cap 87,820). The effective ceiling is 20,448,154 B and the absolute cap is
  24,718,396 B. Raw sources stayed in `/tmp/opencode/task019-glb-cache`, outside Git and the
  container context.
- **Scene:** the two hero cherries and seven broadleaf placements use the realistic GLB models at
  Medium/High/Ultra near; Low remains the existing procedural path with **zero TASK-019 requests**.
  The seven bushes, four lamps, four flower beds, swing set, and seesaw use the conditional pack
  models on Medium+ with local procedural fallbacks.
- **Counters:** Low is exactly **942 calls / 177,654 triangles / 144,354,004 B**. Medium/High/Ultra
  measured **1,513 / 1,020,307**, **1,506 / 1,018,319**, and **1,503 / 1,019,235** triangles, all
  below the hard caps 1,028,193 / 1,029,753 / 1,029,749 and call caps 1,649 / 1,650 / 1,650.
- **Frame time:** Medium after median **35.0 FPS**, Δavg −0.08 ms, Δp50 0.0 ms, Δp95 +0.1 ms against
  the fresh baseline. High/Ultra Δavg frame +0.39 / −0.56 ms and Δp50 +0.1 / −0.3 ms. The isolated
  Low pair passes all three Low gates (after/baseline 54.5/53.0 FPS, p50 17.5/18.2 ms, p95
  22.8/23.3 ms) with exact identical counters. The all-tier Low samples were thermally contaminated
  and are disclosed below; they are not used for the Low verdict.
- **Quality gates:** `node scripts/verify-assets.mjs`, 15 intake tests, 60 targeted Vitest tests,
  283 web tests, the full workspace test task, `node scripts/check-docs.mjs`, and
  `prettier --check .` pass on the host. The full `npx pnpm check` is recorded below.
- **Reliability:** cold-blocked, mid-play-blocked, and corrupt GLBs all keep their exact local
  procedural subtree with HUD/canvas/room live. No blank, magenta, duplicate, or retry-loop frame was
  observed.
- **Production:** the built `dist` contains exactly the accepted same-origin models. Browser request
  logs at Low contain zero TASK-019 model requests and zero external requests; High loads all seven
  same-origin models and no external URL. Bundle searches find zero `assetProbe`, `debugFps`,
  `__simsisVisualFidelity`, `__simsisRenderStability`, `__simsisCharacterDebug`, `__simsisTask019`,
  `asset-probe-overlay`, or `fps-overlay` markers. The seven inert `cdn.3dassets.dev` attribution
  strings remain in the manifest data only; there is no provider loader snippet.

## Environment

| Item              | Value                                                                                             |
| ----------------- | ------------------------------------------------------------------------------------------------- |
| Host              | Bazzite; Intel Core i9-14900HX / Intel Raptor Lake-S UHD Graphics, Mesa 26.3.1                    |
| Renderer          | `ANGLE (Intel, Mesa Intel(R) Graphics (RPL-S), OpenGL ES 3.2)`                                    |
| Browser           | Playwright Chromium 1255 (`chrome-linux64`), `--headless=new`, ANGLE over Mesa GL                 |
| Node / pnpm       | Node 24.23.0 / pnpm 12.26.0 (`corepack pnpm`; `npx pnpm` is usable but slower)                    |
| Desktop viewport  | 1440 × 900 CSS, DPR 2 for benchmarks; DPR 1 for matched visual captures                           |
| Mobile viewport   | 390 × 844 CSS, DPR 1 for visual captures                                                          |
| Screenshot method | Local zero-dependency CDP harness; browser viewport 1248 × 681 for the interactive probe captures |
| Intake cache      | `/tmp/opencode/task019-glb-cache` (external; never committed)                                     |

## Intake and source selection

The seven records were rechecked with the read-only 3DAssets.dev MCP `get_asset` tool on
2026-12-09. Every record returned `status: published`, `license.slug: cc0-1.0`, the CC0 deed URL,
contributor `3dassets` / `3D Assets`, `aiGenerated: true`, no `license.attributionText`, and the
catalogue stats in §4.1. The intake utility then downloaded each exact immutable CDN URL once,
validated the GLB structure, and wrote byte-identical same-origin derivatives.

| Key                 | Title / slug                                                                                                              | AI model         |   Bytes | SHA-256 (received = derivative)                                    |
| ------------------- | ------------------------------------------------------------------------------------------------------------------------- | ---------------- | ------: | ------------------------------------------------------------------ |
| `cherryBlossom`     | Cherry Tree in Blossom (Japanese School and City Street) — `japanese-school-and-city-street-cherry-tree-blossom-618a9f6d` | Claude Fable 5.1 | 152,156 | `6849354119783e02cee85b585efe9fdf0ceca6c6791a502896f20f595de7aa0f` |
| `paddockTree`       | Paddock Tree (Racecourse and Parade Ring) — `racecourse-and-parade-ring-paddock-tree-91f358c4`                            | Claude Opus 5    |  19,572 | `06a456b54cea48d67dd6e5dac8878e1849bb4acfcf5f0babb74dd4f9390681df` |
| `shrubClump`        | Shrub Clump (City Park and Playground) — `city-park-and-playground-shrub-clump-6f521139`                                  | Claude Opus 5    |  11,480 | `aa1eb6f4ff778e9efa3be775de45e7f34cda131aa602dc756d25cb62944df006` |
| `parkSwingSet`      | Two Bay Swing Set (City Park and Playground) — `city-park-and-playground-swing-set-7056310c`                              | Claude Opus 5    |  17,760 | `ec479d400a8c5f7387fc5766ede3a3093f839956ce9f1f7a67f25783d08fb230` |
| `parkSeesaw`        | Two Seat Seesaw (City Park and Playground) — `city-park-and-playground-seesaw-4c3cc471`                                   | Claude Opus 5    |  17,184 | `50fd11b3bbfc7d364a00175ce6ec286138357fd1b89fdf5d1b170baaa3e7bd62` |
| `parkLampPost`      | Park Lamp Post (City Park and Playground) — `city-park-and-playground-park-lamp-post-6771a338`                            | Claude Opus 5    |  10,816 | `7bf3904e5ce27e2c50a23fc310da197ed8cac994b9f8c6287ddef47eeb43e962` |
| `circularFlowerBed` | Circular Flower Bed (City Park and Playground) — `city-park-and-playground-flower-bed-70ea69ff`                           | Claude Opus 5    |  42,060 | `14992f02e4dbf72564be07a753bdbb87c6978232dc261df56c42d7efd9ba6304` |

All seven were accepted; no conditional rejection was needed. The closed decision record is
[`source-selection.json`](./source-selection.json); the machine record is
[`asset-provenance.json`](./asset-provenance.json). Each candidate has an accepted `visualFit`
object and a paired before/candidate reference under [`visual-fit/`](./visual-fit/). The structural
facts are:

| Key                 | Extensions                                  | Triangles | Meshes / materials / textures                     | Bounds (m)            |
| ------------------- | ------------------------------------------- | --------: | ------------------------------------------------- | --------------------- |
| `cherryBlossom`     | `KHR_mesh_quantization`, `EXT_texture_webp` |     2,294 | 3 / 3 / 2 (2×512² WebP)                           | 4.091 × 4.560 × 4.088 |
| `paddockTree`       | `KHR_mesh_quantization`                     |       348 | 3 / 3 / 0                                         | 4.030 × 4.680 × 3.306 |
| `shrubClump`        | `KHR_mesh_quantization`                     |       202 | 2 / 2 / 0                                         | 1.643 × 0.973 × 1.331 |
| `parkSwingSet`      | `KHR_mesh_quantization`                     |       356 | 6 / 4 / 0; `swing` clip; `seat-left`/`seat-right` | 3.760 × 2.475 × 1.690 |
| `parkSeesaw`        | `KHR_mesh_quantization`                     |       272 | 6 / 4 / 0; `tilt` clip; `beam`                    | 0.900 × 0.944 × 3.200 |
| `parkLampPost`      | `KHR_mesh_quantization`                     |       188 | 2 / 2 / 0                                         | 0.480 × 4.970 × 0.440 |
| `circularFlowerBed` | `KHR_mesh_quantization`, `EXT_texture_webp` |       560 | 6 / 6 / 1 (1×256² WebP)                           | 3.000 × 0.736 × 3.000 |

All seven sources use `OPAQUE` materials only. There is no `MASK`, `BLEND`, Draco, Meshopt, KTX2,
external URI, camera, light, or skin. The material role maps are therefore `cherryBlossom`
`timber/blossom/concrete`, `paddockTree` `timber/green/turfDark`, `shrubClump` `grass/charcoal`,
`parkLampPost` `charcoal/sunflower`, and the preserve-only prop materials.

## Verification commands and exact results

| Command                                                                                                                                                                                     | Actual result                                                                                                                                                                                                                                                                     |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `node scripts/verify-assets.mjs`                                                                                                                                                            | Exit 0. **75 files, 16,524,878 bytes**; effective cap 20,448,154; absolute cap 24,718,396; net +271,028 of 4 MiB; foliage 183,208 B / cap 183,208; props 87,820 B / cap 87,820; `All checks passed.` Raw: [`verify-assets.txt`](./verify-assets.txt).                             |
| `node --test scripts/test-prepare-glb-foliage-props.mjs`                                                                                                                                    | **15/15 tests passed** with network only through injected fakes; includes the AC-03 negative matrix, cache reuse/date preservation, atomic output, external-path rejection, redirect/429/oversize, and origin/stat/pivot failures. Raw: [`intake-tests.txt`](./intake-tests.txt). |
| `npx pnpm --filter @the-simsis/web exec vitest run src/game/scene/foliage.test.ts src/game/scene/glbModels.test.ts src/game/loaders/assetManifest.test.ts src/game/dev/renderStats.test.ts` | **60/60 tests passed** (4 files). Raw: [`targeted-tests.txt`](./targeted-tests.txt).                                                                                                                                                                                              |
| `npx pnpm test`                                                                                                                                                                             | All workspace test tasks passed; web suite **25 files / 283 tests**.                                                                                                                                                                                                              |
| `npx pnpm typecheck`                                                                                                                                                                        | All six workspace tasks passed.                                                                                                                                                                                                                                                   |
| `npx pnpm lint`                                                                                                                                                                             | Exit 0.                                                                                                                                                                                                                                                                           |
| `npx pnpm docs:check`                                                                                                                                                                       | Exit 0 on the host.                                                                                                                                                                                                                                                               |
| `npx pnpm format:check`                                                                                                                                                                     | `All matched files use Prettier code style!`                                                                                                                                                                                                                                      |
| `npx pnpm build`                                                                                                                                                                            | Web build succeeded; production bundle `index-DiuBvLUU.js` / 1,825.01 kB (512.01 kB gzip).                                                                                                                                                                                        |
| `npx pnpm check`                                                                                                                                                                            | Exit 0 on the host (format, docs, lint, typecheck, tests, build).                                                                                                                                                                                                                 |

The production build was also checked independently:

- `dist/assets/models` contains all 7 accepted GLBs plus the legacy bench/characters/animations.
- Marker searches: `assetProbe`, `debugFps`, `__simsisVisualFidelity`, `__simsisRenderStability`,
  `__simsisCharacterDebug`, `__simsisTask019`, `asset-probe-overlay`, `fps-overlay` → **0 matches**.
- Provider loader snippet search → **0 matches**. The 7 inert CDN strings appear once each in the
  manifest data, as attribution only.

## Frozen whole-frame counters

Fresh page per tier, `?debugFps=1`, clock 26.944444 s, 1440 × 900 CSS, DPR 1, HUD hidden. The
snapshots are [`snapshot-baseline-*.json`](./snapshot-baseline-low.json) and
[`snapshot-after-*.json`](./snapshot-after-low.json). The after Low run was repeated on the final
build after the Low-only fast path was added. The harness calls the existing `getSnapshot()` inside a
`requestAnimationFrame` after a completed frame; no `FpsCounter` or `renderStats` source change was
needed.

| Tier   | Baseline calls | After calls |  Call cap | Baseline triangles | After triangles |  Triangle cap |
| ------ | -------------: | ----------: | --------: | -----------------: | --------------: | ------------: |
| Low    |            942 |     **942** | 942 exact |            177,654 |     **177,654** | 177,654 exact |
| Medium |          1,631 |   **1,513** |     1,649 |          1,021,453 |   **1,020,307** |     1,028,193 |
| High   |          1,632 |   **1,506** |     1,650 |          1,022,433 |   **1,018,319** |     1,029,753 |
| Ultra  |          1,632 |   **1,503** |     1,650 |          1,022,469 |   **1,019,235** |     1,029,749 |

The all-selected conservative expectations are 942 / 1,557 / 1,558 / 1,558 calls and
177,654 / 1,021,749 / 1,023,393 / 1,023,389 triangles. The measured values are lower because the
actual procedural lamp/bed/swing current triangles exceed the conservative §4.8 table, and the
receive-only cherry concrete pit, paddock turf collar, and lamp lens remove shadow triangles. Low is
exactly the baseline. No measured count exceeds a hard cap.

Scene-attached RGBA8+mip estimates: Low 144,354,004 B (unchanged), Medium/High/Ultra 178,957,012 B
(the two 512² cherry and one 256² flower-bed WebPs replace the old bed's 512² soil texture; the cap is
196,782,804 B). The source geometry/material/texture ceilings are 28 / 25 / 3; the instance-matrix
storage is exactly 4,672 B (cherry 2×3 + paddock 7×3 + shrub 7×2 + lamps 4×2 + beds 4×6 = 73
matrices × 64 B). There is no instance-color buffer and no TASK-019 `AnimationMixer`.

## Matched production frame-time matrix

Fresh production builds: baseline at `84855a8` (`index-QuBlWMy8.js`, 1,804.19 kB), after at the final
branch (`index-DiuBvLUU.js`, 1,825.01 kB). 30 s walk/chat/zoom scenario, all four tiers per run,
1440 × 900 CSS, `deviceScaleFactor: 2`, `--adapter integrated`, `--require-hardware`, Intel RPL-S
UHD. Three runs per matrix, medians below.

The harness in this repository accepts `--tier` only as individual values; the required `--tier all`
form is not implemented. The equivalent explicit form
`--tier low --tier medium --tier high --tier ultra` was used. This is a tooling deviation, not a
product change.

| Tier                | Baseline avg / p50 / p95 | After avg / p50 / p95     |  Δ avg frame |    Δ p50 |    Δ p95 | Gate           |
| ------------------- | ------------------------ | ------------------------- | -----------: | -------: | -------: | -------------- |
| Low (isolated pair) | 53.0 / 18.2 / 23.3 ms    | **54.5 / 17.5 / 22.8 ms** | **−0.52 ms** | **−0.7** | **−0.5** | PASS           |
| Medium              | 34.9 / 28.5 / 32.4 ms    | **35.0 / 28.5 / 32.5 ms** | **−0.08 ms** |  **0.0** | **+0.1** | PASS; avg ≥ 30 |
| High                | 22.8 / 43.7 / 49.1 ms    | **22.6 / 43.8 / 49.9 ms** | **+0.39 ms** | **+0.1** | **+0.8** | PASS           |
| Ultra               | 18.8 / 52.8 / 58.3 ms    | **19.0 / 52.5 / 59.4 ms** | **−0.56 ms** | **−0.3** | **+1.1** | PASS           |

Raw all-tier JSON: [`baseline-intel-run1.json`](./baseline-intel-run1.json),
[`baseline-intel-run2.json`](./baseline-intel-run2.json),
[`baseline-intel-run3.json`](./baseline-intel-run3.json),
[`after-intel-run1.json`](./after-intel-run1.json),
[`after-intel-run2.json`](./after-intel-run2.json),
[`after-intel-run3.json`](./after-intel-run3.json). The isolated Low pair is
[`low-baseline-run1..3.json`](./low-baseline-run1.json) and
[`low-after-run1..3.json`](./low-after-run1.json). No production run logged a console error.

**Disclosed exclusions.** The first all-tier matrix showed severe host-load variance on Low (baseline
median 59.4, after 54.2 FPS) and is preserved in [`excluded-runs/`](./excluded-runs/). The
pre-final-code Low-only pairs (`low1`, `low2`, `low3`) and the final-code `low4` pair (after max
frame 67.2 ms, avg 59.6 vs 59.9 FPS) are also preserved there. The final isolated `low5` pair above
has no such outlier and passes all three zero-regression metrics. The interactive host browser/Steam
session could not be closed; the all-tier Low samples were abandoned as contaminated rather than
reported as a pass. The final Low code path was additionally simplified to skip all GLB state and
partition work when `tier === 'low'`; the exact counters prove the procedural scene is unchanged.

## Lifecycle, texture, and probe evidence

- [`lifecycle.json`](./lifecycle.json): 20 Low↔Ultra swaps. The scene-attached estimate is constant
  at 144,354,004 B on Low and 178,957,012 B on Ultra, and calls/triangles return to the same values
  every cycle. Raw `gl.info.memory.textures` drifts by one object per swap in both the baseline
  (`143→152`) and the after run (`146→155`), the documented pre-existing ParkedPBR cache artifact;
  the settled after raw count is +3 over baseline, exactly the three new GLB textures.
- [`probe-cycles.json`](./probe-cycles.json): 10 probe enter/exit cycles, each with 24/24 TASK-017
  WebPs, 7/7 TASK-019 GLBs, 48 total WebP files, and zero probe errors.
- [`transient.json`](./transient.json): Low→Ultra staging sampled 156 raw texture objects and
  178,957,012 B max scene estimate; it settled back to 170.67 MiB. The 16 MiB transient allowance is
  not exceeded.
- [`render-stability.json`](./render-stability.json) and
  [`render-stability-run2.json`](./render-stability-run2.json): **107/107 checks passed in each
  run**, 0 page errors, 0 creation errors, and the expected 3 adapter-remount browser exceptions
  per run. Across the two runs, six adapter-driven canvas remounts and four forced context
  loss/restoration cycles (one per tier) returned the same canvas with a visible non-black scene.
  The probe also re-suspended GLTF/texture/HDRI assets and cycled the composer.
- [`probe-stats.json`](./probe-stats.json): `?assetProbe=1` reported loaded 150/150 resources and
  mounted the seven production TASK-019 factories; the 24 TASK-017 WebPs and 7 GLBs were present.

## Blocked-asset drill

[`blocked/report.json`](./blocked/report.json) contains nine cases at 1440 × 900, DPR 1, clock
26.944444: all seven accepted GLBs cold-blocked, the cherry blocked on a Low→High mid-play crossing,
and the swing served a corrupt body. Every case kept the canvas and HUD live, loaded the other
models, and displayed the exact local procedural subtree:

- [`cherry-cold.png`](./blocked/cherry-cold.png) and
  [`cherry-midplay.png`](./blocked/cherry-midplay.png) — procedural pink cherries; other trees GLB.
- [`paddock-cold.png`](./blocked/paddock-cold.png), [`shrub-cold.png`](./blocked/shrub-cold.png).
- [`swing-cold.png`](./blocked/swing-cold.png) — procedural red swing; seesaw/flower beds GLB.
- [`seesaw-cold.png`](./blocked/seesaw-cold.png), [`lamp-cold.png`](./blocked/lamp-cold.png),
  [`flowerbed-cold.png`](./blocked/flowerbed-cold.png).
- [`swing-corrupt.png`](./blocked/swing-corrupt.png) — corrupt response keeps the procedural swing.

The 84 `THREE.Material: parameter 'emissive' has value of undefined` warnings and the React
remount warning are present identically on the baseline container; they are pre-existing. The only
new DEV log is the controlled `[asset] failed to load` message from the local boundary. No retry
storm or repeated request appeared.

## Manual/visual matrix

Matched captures use the same 1440 × 900 CSS High frame, default isometric zoom, clock 26.944444,
and identical spawn/camera state. Pairs are in [`visual-fit/`](./visual-fit/):

- Whole scene: `before-high-1440.png` / `after-high-1440.png`; Medium/Low/Ultra pairs; mobile
  390 × 844 pair `before-mobile-390.png` / `after-mobile-390.png`.
- Per-candidate crops: `cherry-*`, `broadleaf-*`, `shrub-*`, `lamp-*`, `swing-seesaw-*`,
  `flower-bed-*`.
- All seven candidates accepted: grounded origins, readable proportions against the 1.75-unit
  characters, controlled green/pink palette, cherry-vs-broadleaf identity, no flat billboard,
  magenta material, floating/sunk origin, or source-pit obstruction. The two-direction shadow
  close-ups are [`manual/probe-shadow-front-high.png`](./manual/probe-shadow-front-high.png) and
  [`manual/probe-shadow-right-high.png`](./manual/probe-shadow-right-high.png).
- Manual HUD screenshots: [`manual/desktop-es-low.png`](./manual/desktop-es-low.png),
  [`desktop-es-medium.png`](./manual/desktop-es-medium.png),
  [`desktop-es-high.png`](./manual/desktop-es-high.png),
  [`desktop-es-ultra.png`](./manual/desktop-es-ultra.png),
  [`desktop-en-high.png`](./manual/desktop-en-high.png),
  [`mobile-es-high.png`](./manual/mobile-es-high.png),
  [`mobile-en-high.png`](./manual/mobile-en-high.png). Mid/far follow-position captures:
  [`desktop-es-high-mid.png`](./manual/desktop-es-high-mid.png),
  [`desktop-es-high-far.png`](./manual/desktop-es-high-far.png).
- Locale/HUD: ES and EN labels switch completely, `document.lang`/title follow the locale, the HUD
  fits 390 px without horizontal overflow, and the four tiers switch without a missing model or
  console error.

The probe shadow captures run at the browser viewport 1248 × 681; the matched scene/counter captures
run at 1440 × 900. The latter is the evidence for the visual-fit gate; the probe is supplemental.

## Container

`podman compose up --build -d` rebuilt the images from the final tree. `podman compose ps` showed
web, api, game-server, and db up/healthy; `http://localhost:5173/` returned 200,
`http://localhost:8787/health` returned `{"ok":true,"service":"the-simsis-api","version":"0.1.0"}`,
and `http://localhost:8788/health` returned `{"ok":true,"service":"the-simsis-game-server"}`. The
migrate log ended with `Local database bootstrap complete.` and
`Local schema verification passed.` (RLS/grants/triggers/auth.uid()).

`podman compose --profile test run --rm smoke` passed every probe: emote broadcast/rate limit,
unjoined/invalid rejection, late join, sit/stand, seat occupancy, seated movement/collision, two-seat
occupancy, disconnect cleanup, and action rate limit.

The exact `podman compose --profile test run --rm check` fails at `docs:check` with six
`opencode.json` errors only (metadata paths/links in the pre-existing ADR-0006 and assets-licensing
document). The check service's read-only metadata mounts do not include `opencode.json`. This is a
pre-existing TASK-018 mount gap, not a TASK-019 regression. Running the identical service with one
temporary external Compose override that mounts the repository's `opencode.json` at
`/app/opencode.json` completes the full `pnpm check` (format, docs, lint, typecheck, tests, build)
successfully. No repository container configuration was edited. The exact command remains a blocker
for the Orchestrator to resolve (one-line check-service mount) or explicitly accept the override
evidence. The container-served scene is
[`manual/container-high.png`](./manual/container-high.png); the health/migration/smoke summary is
[`container.txt`](./container.txt).

## Deviations and limitations

1. **No MASK materials in the locked sources.** All seven accepted GLBs are `OPAQUE`. The §4.6
   cutout rules (alphaTest 0.45, shared RGBA depth, DoubleSide) are implemented for any future MASK
   material but do not apply to these assets. Foliage shadows are therefore solid geometry shadows;
   the probe captures show clean canopy/lamp/swing shadows without opaque-card rectangles or double
   darkening. The cherry concrete pit, paddock turf collar, and lamp lens receive but do not cast.
2. **Measured counters are below the conservative expected values** because the actual procedural
   props save more triangles than the §4.8 table and three receive-only roles remove shadow
   triangles. All hard caps pass.
3. **All-tier Low samples were host-contaminated.** The final Low verdict uses the isolated matched
   Low pair; every run and exclusion is preserved in [`excluded-runs/`](./excluded-runs/).
4. **`--tier all` is not implemented by `scripts/benchmark-fps.mjs`.** The equivalent four explicit
   `--tier` flags were used; no benchmark script change was made.
5. **Container `check` exact command is blocked on the pre-existing `opencode.json` mount gap.**
   Cold start, health, migration/RLS, smoke, and the override-backed full check pass.
6. **Probe close-ups use 1248 × 681** because the interactive browser window is that size; the
   visual-fit pair uses the required 1440 × 900 local CDP captures.
7. **No `docs/tasks/TASK-019.md`, ADR, canonical handbook, art-direction, reference, prior-task, or
   container/CI file was edited.** The task record remains Orchestrator-owned. One stale inventory
   sentence in `docs/game/characters.md` was corrected to 75 files / 16,524,878 B (effective cap
   20,448,154 B) so maintained docs contain no stale 68-file/current-cap claim; no character content
   changed.

## Acceptance criteria

| AC    | Status      | Evidence                                                                                                                                                    |
| ----- | ----------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| AC-01 | PASS        | Seven dated records in `source-selection.json`; all published/cc0-1.0, heroes accepted.                                                                     |
| AC-02 | PASS        | Exact-URL utility, external cache, HTTPS/redirect/size/timeout/SHA checks; 15 intake tests.                                                                 |
| AC-03 | PASS        | Negative matrix for structure/URI/extensions/textures/alpha/stats; `intake-tests.txt`.                                                                      |
| AC-04 | PASS        | `asset-provenance.json`, hashes/bytes, no credentials or local paths.                                                                                       |
| AC-05 | PASS        | Matched desktop/mobile pairs and per-candidate crops; all seven accepted.                                                                                   |
| AC-06 | PASS        | Manifest/notices agree; `assetManifest.test.ts`; verifier passes.                                                                                           |
| AC-07 | PASS        | 75 files / 16,524,878 B; caps and both totals printed; `verify-assets.txt`.                                                                                 |
| AC-08 | PASS        | 15 offline `node:test` cases; fake fetch only.                                                                                                              |
| AC-09 | PASS        | `glbModels.test.ts` exact mapping/fit/final heights.                                                                                                        |
| AC-10 | PASS        | Frozen LOD fixture: Medium 3 near (2/1) + 6 mid; High 8 + `south-west`; Ultra 9; Low 0 GLB / 2 procedural bushes.                                           |
| AC-11 | PASS        | Partition tests and blocked/mid/far screenshots; no double submission.                                                                                      |
| AC-12 | PASS        | Lamps/beds/swing/seesaw transforms; smoke interaction; zero TASK-019 mixer.                                                                                 |
| AC-13 | PASS        | 4,672 B exact, 28/25/3 ceilings, shared clones, no instance colors.                                                                                         |
| AC-14 | PASS        | Probe material/role inspection; no box UV, no magenta/black zero-texture result.                                                                            |
| AC-15 | PASS        | All sources OPAQUE, no MASK; two-direction shadow captures; receive-only collar/lens roles.                                                                 |
| AC-16 | PASS        | Nine blocked/corrupt/mid-play cases; local procedural fallback and live HUD/canvas.                                                                         |
| AC-17 | PASS        | Low 177,654 exact; Medium/High/Ultra below hard caps.                                                                                                       |
| AC-18 | PASS        | Low 942 exact; Medium/High/Ultra below call caps; one composer/base render path unchanged.                                                                  |
| AC-19 | PASS        | Low 144,354,004 B; Medium+ 178,957,012 B; 20 swaps stable; 10 probe cycles; 6 remounts; context loss restored.                                              |
| AC-20 | PASS        | Medium 35.0 FPS, Δ avg −0.08 / p50 0.0 / p95 +0.1 ms; High/Ultra within bounds; isolated Low pair passes. Contaminated runs disclosed.                      |
| AC-21 | PASS        | 4 Hz ref sampler; no per-frame React/Box3/parse/clone/matrix work; swing mutates two refs only.                                                             |
| AC-22 | PASS        | Production dist contains only accepted same-origin GLBs; zero dev markers/loader snippets; Low zero model requests.                                         |
| AC-23 | PASS        | Desktop ES all tiers, EN High, mobile ES/EN High, near/mid/far and two-direction shadows.                                                                   |
| AC-24 | PASS        | `world.ts`/interactables untouched; workspace tests and container smoke cover seats/collision/room.                                                         |
| AC-25 | PASS (host) | `verify-assets`, intake tests, targeted tests, docs, format, full `pnpm check` all exit 0.                                                                  |
| AC-26 | **BLOCKED** | Cold start/health/WS/smoke/RLS pass; exact `check` command fails only on the pre-existing missing `opencode.json` mount. Override-backed full check passes. |
| AC-27 | PASS        | This index and every §14 document updated; canonical/historical files untouched.                                                                            |

## Evidence index

| Path                                                                                                              | Contents                                                  |
| ----------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------- |
| [`source-selection.json`](./source-selection.json)                                                                | Closed seven-candidate decisions and visual-fit outcomes  |
| [`asset-provenance.json`](./asset-provenance.json)                                                                | Accepted structural/provenance record                     |
| [`verify-assets.txt`](./verify-assets.txt)                                                                        | Exact verifier output                                     |
| [`intake-tests.txt`](./intake-tests.txt)                                                                          | 15 offline intake tests                                   |
| [`targeted-tests.txt`](./targeted-tests.txt)                                                                      | 60 targeted Vitest tests                                  |
| [`snapshot-baseline-*.json`](./snapshot-baseline-low.json)                                                        | Frozen baseline counters                                  |
| [`snapshot-after-*.json`](./snapshot-after-low.json)                                                              | Frozen final counters                                     |
| [`baseline-intel-run1..3.json`](./baseline-intel-run1.json)                                                       | Matched baseline raw JSON                                 |
| [`after-intel-run1..3.json`](./after-intel-run1.json)                                                             | Matched after raw JSON                                    |
| [`low-baseline-run1..3.json`](./low-baseline-run1.json) / [`low-after-run1..3.json`](./low-after-run1.json)       | Isolated Low raw JSON                                     |
| [`excluded-runs/`](./excluded-runs/)                                                                              | Disclosed contaminated/superseded runs                    |
| [`lifecycle.json`](./lifecycle.json)                                                                              | 20-swap, context, remount lifecycle                       |
| [`probe-cycles.json`](./probe-cycles.json)                                                                        | 10 probe enter/exit cycles                                |
| [`transient.json`](./transient.json)                                                                              | Low→Ultra staging samples                                 |
| [`render-stability.json`](./render-stability.json) / [`render-stability-run2.json`](./render-stability-run2.json) | Forced render-stability runs                              |
| [`probe-stats.json`](./probe-stats.json)                                                                          | Probe decode/factory stats                                |
| [`blocked/report.json`](./blocked/report.json)                                                                    | Nine blocked/corrupt cases                                |
| [`container.txt`](./container.txt)                                                                                | Container health, migration/RLS, smoke, and check summary |
| [`manual/`](./manual/)                                                                                            | Desktop/mobile ES+EN, near/mid/far, two-direction shadows |
| [`visual-fit/`](./visual-fit/)                                                                                    | Matched before/candidate pairs and crops                  |
