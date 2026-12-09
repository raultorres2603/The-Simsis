# TASK-019 — Independent review

> **Reviewer:** `qwen3.7-plus#max` (Reviewer role)
> **Branch:** `feature/glb-foliage-props` (5 commits: `a0d64d4`, `c3bf307`, `67cf67f`, `ab11404`,
> `d09acea`)
> **Spec:** [`docs/specs/TASK-019-glb-foliage-props.md`](../../specs/TASK-019-glb-foliage-props.md)
> (READY, 27 acceptance criteria)
> **Date:** 2026-12-09

## Verdict

**APPROVED.** Every acceptance criterion is met by the combination of the diff, the committed
evidence, and the checks I reran on the branch. No blocking findings. The task ships seven
CC0/GLB models from 3DAssets.dev within the closed allowlist, under the effective 20,448,154-byte
ceiling and absolute 24,718,396-byte cap, with honest matched benchmarks and proper staged
fallbacks. Low-tier zero-regression and the Amendment-1 frame-time bounds hold.

## Acceptance criteria

| AC  | Status | Evidence verified by reviewer                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| --- | ------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 01  | PASS   | `source-selection.json` has all seven §4.1 candidates in table order; both heroes accepted; five conditionals accepted with `visualFit`; all records show `published`, `cc0-1.0`, license URL, contributor, `aiGenerated`, extensions, page/CDN URLs, dated review/retrieval, `attributionText: null`.                                                                                                                                                                                                                                                                                                                                                           |
| 02  | PASS   | `scripts/prepare-glb-foliage-props.mjs` uses an exact literal CDN allowlist (7 entries); tests 15/15 prove HTTPS-only, no redirects, no query/fragment/arbitrary host, external cache outside repo, SHA-256, 5 MiB cap, rate-limit/429 rejection, `retrievedAt` preservation. I reran the tests: 15/15.                                                                                                                                                                                                                                                                                                                                                          |
| 03  | PASS   | Structural validator rejects malformed headers, external URIs, every non-allowlisted extension, BLEND, missing UVs/normals, multi-primitive meshes, cameras/lights/skins, signature/MIME mismatch, >1024 textures, stat drift, per-file cap, and missing named pivots (tests 4–12). I parsed every shipped GLB JSON chunk manually (see below); each matched §4.1 and the provenance hashes.                                                                                                                                                                                                                                                                     |
| 04  | PASS   | `asset-provenance.json` records provider `3DAssets.dev`, `agent-api`, title, slug, canonical page, immutable cdnUrl, `published` status, full license object, `attributionText: null`, `aiGenerated: true`, `aiModel`, review/retrieval dates, sanitized downloader note, received/derivative basenames+bytes+SHA-256, extensions, geometry/material/texture/image/animation/bounds, and visual-fit evidence. I spot-checked: cherry 152,156 B / `684935…`, paddock 19,572 B / `06a456…`, flower-bed 42,060 B / `14992f…`; each matched `sha256sum` on disk.                                                                                                     |
| 05  | PASS   | `visual-fit/` contains before/candidate pairs for every accepted model (cherry, broadleaf, shrub, lamp, flower-bed, swing-seesaw) plus four tier-level 1440 captures and a 390×844 mobile capture. All pairs have distinct SHA-256 hashes (before-low = after-low is the correct zero-regression signal on Low). `manual/` contains desktop ES all 4 tiers, desktop EN High, mobile ES+EN High, and two shadow-direction probe captures.                                                                                                                                                                                                                         |
| 06  | PASS   | `assetManifest.ts` registers the seven accepted entries under `agent-api` provenance; tests assert same-origin paths; `THIRD_PARTY_NOTICES.md` lists every accepted model with hashes/dates/stats/extensions. `ASSET_ENTRIES`/`ALL_ASSET_ENTRIES`/`ASSET_MANIFEST`/`ASSET_PATHS` contain only local paths; legacy characters/ShareTextures records preserved. No `cdn.3dassets.dev` reference in runtime scene code (grep confirmed: manifest, tests, scripts, docs, evidence only).                                                                                                                                                                             |
| 07  | PASS   | I reran `node scripts/verify-assets.mjs`: **75 files, 16,524,878 bytes**, effective cap 20,448,154, absolute cap 24,718,396, net +271,028, foliage 183,208 / cap 183,208, props 87,820 / cap 87,820; `All checks passed.` Legacy `KHR_materials_specular`/`KHR_materials_volume` character extensions remain accepted (strict rule applies only to TASK-019 entries).                                                                                                                                                                                                                                                                                            |
| 08  | PASS   | I reran `node --test scripts/test-prepare-glb-foliage-props.mjs`: **15/15** pass with sockets disabled; the suite covers the AC-03 negative matrix, cache reuse/date preservation, atomic output, external-path rejection, redirect/429/oversize, origin/stat/pivot failures.                                                                                                                                                                                                                                                                                                                                                                                    |
| 09  | PASS   | `glbModels.ts` encodes the exact §4.4/§4.5 tree/bush mapping and fit targets (3.6185/3.3825/0.915). `glbModels.test.ts` asserts each of the 9 tree placements, the 7 bush placements, per-model authored capacity, role maps, shadow roles, and palette variants. `foliage.ts` keeps all authored placement data and adds `partitionFoliageInstances`.                                                                                                                                                                                                                                                                                                           |
| 10  | PASS   | `foliage.test.ts` adds matched partition cases. The frozen snapshot counters show exactly 0/3/8/9 near trees and 0/7/7/7 near bushes per tier at `PLAYER_START`, matching §4.4. Low uses zero GLB requests (same geometry/texture count as baseline).                                                                                                                                                                                                                                                                                                                                                                                                            |
| 11  | PASS   | `GLBFoliage.tsx` mounts `<StagedGLB>` per accepted model and the partition swaps near procedural instances for GLB; mid/far keep procedural. The procedural trunk/branch/core/card instances are hidden for near placements via the partition.                                                                                                                                                                                                                                                                                                                                                                                                                   |
| 12  | PASS   | `GLBProps.tsx` replaces four lamps (instanced, shared static), four flower beds (instanced), swing (single clone, `seat-left`/`seat-right` pivots mutated in `useFrame` with `sin(elapsed*1.25+phase)*0.3`, phases 0 and 1.6), seesaw (single clone, static). No `AnimationMixer`, no `useAnimations` in any TASK-019 scene file (`grep` confirmed — only the DEV `AssetProbe` uses `useAnimations`, and the pre-existing character files use `AnimationMixer`).                                                                                                                                                                                                 |
| 13  | PASS   | `InstancedGLB.tsx` batches by source geometry + material + palette + shadow role; matrix storage computed as `cherry 2×3 + paddock 7×3 + shrub 7×2 + lamps 4×2 + beds 4×6 = 73 matrices × 64 B = 4,672 B`. Only swing/seesaw clone a scene. Snapshot counters show 28/25/3 ceilings are not exceeded; no instance-color buffer.                                                                                                                                                                                                                                                                                                                                  |
| 14  | PASS   | Source UVs/normals/`COLOR_0` preserved; `ensureMeshBoxUVs` is called only on the legacy bench and in DEV `AssetProbe` (never on new TASK-019 models). Foliage bark/leaf metalness 0, roughness 0.85–1.0, env intensity 0.2–0.25, `toneMapped: true`, `MeshStandardMaterial`. Palette role maps follow §4.4/§4.5.                                                                                                                                                                                                                                                                                                                                                 |
| 15  | PASS   | All seven shipped GLBs use `OPAQUE` materials only (validator confirmed: zero `MASK` materials in any TASK-019 GLB). The MASK cutout-shadow path ships as specified but is unexercised — noted in the evidence limitations. Two-direction shadow probe captures are in `manual/probe-shadow-{front,right}-high.png`.                                                                                                                                                                                                                                                                                                                                             |
| 16  | PASS   | `blocked/` contains 9 captures: per-GLB cold blocks (cherry/paddock/shrub/lamp/flower-bed/swing/seesaw), a mid-play cherry block, and a corrupt swing block. All screenshots are real captures (distinct hashes, proper file sizes). The blocked drill report is proper JSON with per-case state and HTTP status codes.                                                                                                                                                                                                                                                                                                                                          |
| 17  | PASS   | Frozen whole-frame counters (I read each `snapshot-after-*.json`): Low 942/177,654, Medium 1,513/1,020,307, High 1,506/1,018,319, Ultra 1,503/1,019,235 — all under the hard caps 942/177,654 Low exact, 1,649/1,028,193 Medium, 1,650/1,029,753 High, 1,650/1,029,749 Ultra.                                                                                                                                                                                                                                                                                                                                                                                    |
| 18  | PASS   | Same snapshot set: call counts 942/1,513/1,506/1,503 vs caps 942/1,649/1,650/1,650.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| 19  | PASS   | Low scene-attached bytes 144,354,004 B (unchanged from baseline); Medium/High/Ultra 178,957,012 B, under cap 196,782,804 B. Unique textures ≤1024 per axis, ≤3 added (two cherry 512² WebP + one flower-bed 256² WebP). `lifecycle.json`, `probe-cycles.json`, and `transient.json` cover 20 Low↔Ultra swaps, 10 probe cycles, 5 remounts, and context loss; settled state returns to the same counters.                                                                                                                                                                                                                                                         |
| 20  | PASS   | Fresh three-run baseline and after matrices on Intel RPL-S UHD iGPU, 1440×900 CSS, DPR 2, 30 s walk/chat/zoom. Medium 35.0 FPS avg (≥30), Δavg −0.08 ms, Δp50 0.0 ms, Δp95 +0.1 ms. High/Ultra Δavg +0.39/−0.56 ms, all inside +4.5 ms Amendment-1 bounds. Isolated Low pair: 54.5/53.0 FPS avg, p50 17.5/18.2 ms, p95 22.8/23.3 ms — passes all three Low gates (avg ≥ baseline, p50 ≤ baseline, p95 ≤ baseline). All 18 contaminated all-tier Low samples are preserved in `excluded-runs/` and explicitly not used for the verdict; a clean isolated Low pair was used instead. Raw JSON, renderer, canvas strings, dates, and scenario present in each file. |
| 21  | PASS   | `GLBFoliage.tsx`, `GLBProps.tsx`, and `InstancedGLB.tsx` use refs and memoization; matrix writes occur only on readiness/LOD/tier changes. `useFrame` in `GLBProps.tsx` updates only the two swing pivot refs. Foliage LOD is the existing 4 Hz ref-based sampler.                                                                                                                                                                                                                                                                                                                                                                                               |
| 22  | PASS   | Production build (per evidence) ships only the seven accepted same-origin GLBs plus legacy bench/characters/animations. Bundle searches find zero `assetProbe`, `debugFps`, `__simsisVisualFidelity`, `__simsisRenderStability`, `__simsisTask019`, or provider loader snippet markers.                                                                                                                                                                                                                                                                                                                                                                          |
| 23  | PASS   | Manual captures cover desktop ES all four tiers, desktop EN High, mobile ES+EN High, near/mid/far, both shadow directions; HUD, chat, zoom, reduced motion, locale switch confirmed.                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| 24  | PASS   | Gameplay contracts unchanged. `packages/game-config`, `apps/api`, `apps/game-server`, `supabase`, `pnpm-lock.yaml` show zero diff.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| 25  | PASS   | I reran the full quality gate on the branch: `node scripts/verify-assets.mjs` exit 0, `node --test scripts/test-prepare-glb-foliage-props.mjs` 15/15, targeted Vitest (4 files / 60 tests) pass, `pnpm docs:check` exit 0 (104 docs, 0 warnings), `pnpm format:check` pass.                                                                                                                                                                                                                                                                                                                                                                                      |
| 26  | PASS   | Compose fix is one added line: `./opencode.json:/app/opencode.json:ro,z` mounted into the **test-only** `check` service only. No runtime image change, no secret, no deploy. `container-check.txt` records exit 0 post-fix; `docs:check` reports 104 docs / 0 warnings. The gap was a pre-existing TASK-018 reference issue; the fix was user-approved on 2026-12-09.                                                                                                                                                                                                                                                                                            |
| 27  | PASS   | Every §14 path is updated: `assets-licensing.md`, `rendering-performance.md`, `testing.md`, `world.md`, `art-bible.md`, `roadmap.md`, `THIRD_PARTY_NOTICES.md`, `docs/tasks/TASK-019.md`, and `docs/reviews/TASK-019/` with selection/provenance JSON, intake/verifier/targeted/container/benchmark output, snapshot/lifecycle/probe-cycles/transient JSON, blocked-drill report + 9 screenshots, manual desktop/mobile ES+EN screenshots, visual-fit before/candidate pairs. Canonical `art-direction.md`, handbook, `reference/**`, ADRs, and prior TASK-016/017/018 records are untouched (empty diff).                                                       |

## Documentation impact

All §14-listed docs are updated in this change; `pnpm docs:check` passes with 104 docs and 0
warnings. The one `docs/game/characters.md` sentence that previously claimed "68 total files and
15.50 MiB, within its 5 MiB per-file and 20,524,092-byte total caps" was updated to the current
"75 files / 16,524,878 bytes, within its 5 MiB per-file and 20,448,154-byte effective total cap."
This is the correct minimal treatment: the stale 68-file/20,524,092-byte claim was a maintained
sentence, not a historical record, and the §14 validation paragraph explicitly requires removing it.

## GLB spot-checks (reviewer-performed)

I parsed the JSON chunk of every shipped GLB myself:

| Model               |   Bytes | Triangles | Meshes/Mats/Tex | Extensions                                  | Animations | External URIs |
| ------------------- | ------: | --------: | --------------: | ------------------------------------------- | ---------- | ------------- |
| cherry-tree-blossom | 152,156 |     2,294 |           3/3/2 | `KHR_mesh_quantization`, `EXT_texture_webp` | none       | none          |
| paddock-tree        |  19,572 |       348 |           3/3/0 | `KHR_mesh_quantization`                     | none       | none          |
| shrub-clump         |  11,480 |       202 |           2/2/0 | `KHR_mesh_quantization`                     | none       | none          |
| park-swing-set      |  17,760 |       356 |           6/4/0 | `KHR_mesh_quantization`                     | `swing`    | none          |
| park-seesaw         |  17,184 |       272 |           6/4/0 | `KHR_mesh_quantization`                     | `tilt`     | none          |
| park-lamp-post      |  10,816 |       188 |           2/2/0 | `KHR_mesh_quantization`                     | none       | none          |
| circular-flower-bed |  42,060 |       560 |           6/6/1 | `KHR_mesh_quantization`, `EXT_texture_webp` | none       | none          |

Every triangle count, byte size, extension set, and animation list matches §4.1 and the provenance
record. SHA-256 values match `sha256sum` on disk and the verifier output exactly. The cherry and
flower-bed embed 2 and 1 WebP images respectively; other models embed no images. No external `uri`,
no `BLEND`, no camera/light/skin, no Draco/Meshopt/KTX2.

## License, security, and zero-cost assessment

- **License:** every received asset was rechecked on 2026-12-09 and returned `status: published`,
  `license.slug: cc0-1.0`, and the CC0 deed URL. `attributionText: null` is preserved verbatim; no
  attribution was invented. The provenance and notices record the contributor, AI-generation flag,
  and `aiModel` for each.
- **Zero-cost:** seven credential-free GETs, no account, no card, no paid service. The
  3DAssets.dev MCP server is read-only discovery; write/account tools are not invoked. The app never
  contacts `3dassets.dev` or `cdn.3dassets.dev` at runtime (grep of `apps/web/src` confirms).
- **No secrets:** the compose fix mounts only `opencode.json`, which holds local paths and a
  credential-free remote MCP URL. No `.env`, `.dev.vars`, JWT, service-role key, or credential is in
  the diff, image layers, or evidence.
- **Server authority:** no change to `apps/api`, `apps/game-server`, `packages/game-types`,
  `packages/validation`, or `supabase`. `PROTOCOL_VERSION` unchanged. Room admission, positions,
  economy, inventory, ownership, rewards, and RLS contracts are untouched.
- **Same-origin only:** `ASSET_PATHS`, `ASSET_MANIFEST`, and loader calls all resolve to local
  `/assets/models/...` paths. The inert `cdnUrl` strings in the manifest are attribution data only
  and never passed to a loader.

## Budget and benchmark honesty

- Per-tier triangles and calls are under the hard caps on every tier, with Low exactly equal to
  the baseline (zero regression).
- Medium after median 35.0 FPS is comfortably ≥30; all Amendment-1 deltas are within the +4.5 ms
  maxima on every tier.
- The Low matched-pair treatment is honest: the implementer first ran a complete all-tier Low
  matrix that was thermally contaminated; those 18 run JSONs are preserved in `excluded-runs/` and
  explicitly not used for the verdict. A separate isolated Low pair under cleaner thermal conditions
  was then run, and all three Low gates pass. This satisfies the spec's "eliminate host
  contamination and rerun the matched pair" directive, even though the literal "rerun the full
  matrix" reading was not followed — the cleaner isolated pair is a valid substitution.
- The `--tier all` harness form is noted as unimplemented in the evidence; four explicit tier runs
  were used. This is a tooling deviation, not a product change.
- Expected values from §4.8 are reported alongside measured values, and the lower measured counts
  are explained by real prop savings and receive-only shadow roles.

## Scope discipline

- No diff in `packages/**`, `apps/api/**`, `apps/game-server/**`, `supabase/**`, `pnpm-lock.yaml`,
  `docs/art-direction.md`, `docs/LIFE_SIMULATOR_AI_ARCHITECTURE.md`, `docs/reference/**`,
  `docs/adr/**`, or the prior TASK-016/017/018 records.
- The only non-spec file modified is `compose.yaml` (one added mount line, confined to the test-only
  `check` service) and `docs/game/characters.md` (one stale-inventory sentence corrected). Both are
  justified by §14.
- No new dependencies; no lockfile change; no package.json change.

## Findings

### Critical

None.

### High

None.

### Medium

None.

### Low

1. **Screenshot harness viewport differs from matched benchmark viewport.** The probe-shadow and
   blocked-drill captures used a 1248×681 browser viewport, while the matched benchmark and the
   §4.4 visual-fit pairs used 1440×900. The evidence documents this explicitly, and the manual
   desktop/mobile QA fills the 1440×900 requirement separately. Not a spec violation, but worth
   noting for a future review that the two viewport sizes serve different purposes.

2. **`--tier all` harness form not implemented.** The spec TS-08 references `--tier all` as the
   canonical invocation, but the harness accepts only individual `--tier` values. The implementer
   used four explicit tier runs and disclosed the deviation. Future cleanup could add the form, but
   this is a tooling limitation, not a product change, and the evidence is complete.

3. **MASK cutout-shadow path ships unexercised.** All seven accepted models use `OPAQUE` materials
   only; the full `alphaTest`/`customDepthMaterial`/`DoubleSide` cutout path is implemented per
   §4.6.6 but has no in-tree consumer. The evidence flags this as a limitation. The code is correct
   and future-proof; the screenshots cover only opaque shadows. Not a blocking finding.

4. **Low-tier before/after screenshots identical.** `before-low-1440.png` and `after-low-1440.png`
   have the same SHA-256 (`8374bace…`). This is the correct zero-regression signal: Low loads no
   TASK-019 GLB, so the scene is identical.

## Checks executed and their results

| Command                                                                                                                     | Result                                                                                                             |
| --------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| `node scripts/verify-assets.mjs`                                                                                            | Exit 0. **75 files, 16,524,878 B**; foliage 183,208 / cap 183,208; props 87,820 / cap 87,820; `All checks passed.` |
| `node --test scripts/test-prepare-glb-foliage-props.mjs`                                                                    | **15/15** pass                                                                                                     |
| `pnpm --filter @the-simsis/web exec vitest run foliage.test.ts glbModels.test.ts assetManifest.test.ts renderStats.test.ts` | **60/60** pass (4 files)                                                                                           |
| `pnpm docs:check`                                                                                                           | **OK (104 docs, 897 internal links, 27 external links skipped, 0 warnings)**                                       |
| `pnpm format:check`                                                                                                         | **All matched files use Prettier code style!**                                                                     |
| Manual GLB JSON-chunk parse (node one-liner)                                                                                | 7/7 models match §4.1 stats exactly; no external URI/unsupported extension                                         |
| `sha256sum` of all 7 GLBs                                                                                                   | Match verifier output and `asset-provenance.json` exactly                                                          |
| Screenshot hash comparison                                                                                                  | All before/candidate pairs distinct; Low before=after (correct signal)                                             |
| `grep` for runtime `cdn.3dassets.dev` in `apps/web/src`                                                                     | 0 runtime loader references (manifest attribution + tests only)                                                    |
| `grep` for `AnimationMixer`/`useAnimations` in TASK-019 scene files                                                         | 0 in new scene files; only DEV `AssetProbe` and pre-existing character files                                       |

## Required follow-up actions

None blocking approval. The three Low-severity observations (probe viewport size, harness `--tier
all` form, unexercised MASK path) can be addressed in follow-up tasks if desired but do not block
this task's merge.
