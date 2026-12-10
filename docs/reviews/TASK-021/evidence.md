# TASK-021 evidence record — realistic ground and road modules

> **Status:** implementation complete, **AC-23 visual-fit rejected, task BLOCKED** for the
> Orchestrator on `feature/glb-ground-modules` (branch cut `e6c3285` + spec amendment `d9b5bf4`).
> This file accumulates the actual commands, results, measured deviations, and limitations. No claim
> in this file is made without the recorded command output.

## 1. Intake (§4.1–§4.3, AC-01..AC-04)

Catalogue record recheck (2026-12-10, read-only, credential-free):

- `https://3dassets.dev/api/v1/assets/japanese-school-and-city-street-street-road-section-d126bf32`
  — `status: published`, `license cc0-1.0` (deed URL present, `attributionRequired: false`, no
  `attributionText` field), contributor `3D Assets (@3dassets)`, `aiGenerated: true`, model
  `Claude Fable 5.1`, stats match §4.1 (120,200 B; 512 tri; 3 meshes/materials; 2 textures;
  4.001 × 0.37 × 8 m).
- `https://3dassets.dev/api/v1/assets/japanese-school-and-city-street-street-road-drain-sect-571c8fed`
  — same shape; 132,796 B; 768 tri; 5 meshes/materials.

Negative CLI check (before any download):

```sh
$ node scripts/prepare-glb-ground-modules.mjs --cache /tmp/opencode/task021-glb-cache
--confirm-cc0-review YYYY-MM-DD is required for a live download.
```

Live intake (one HTTPS request per approved immutable URL, external cache
`/tmp/opencode/task021-glb-cache` outside the repository):

```sh
$ node scripts/prepare-glb-ground-modules.mjs --cache /tmp/opencode/task021-glb-cache \
    --confirm-cc0-review 2026-12-10
REJECT streetRoadSection: material-role (Hero intake failure: ... no flat carriageway mesh ...)
```

That first live run exposed a measurement defect in the gate classifier (it classified on the
source X axis and treated the module underside as the "lowest surface"). The classifier was corrected
to measure the exposed surface levels on the cross-section axis before any further network request;
both files were already in the cache, so the corrected run downloaded nothing:

```sh
$ node scripts/prepare-glb-ground-modules.mjs --cache /tmp/opencode/task021-glb-cache \
    --confirm-cc0-review 2026-12-10
OK  streetRoadSection 120200 B sha256 ee30dbf256b365bc1dc6c08526e9acf2c9d515afa0c75b57cfd2e90b0da54b73 scale 0.92
OK  streetRoadGully 132796 B sha256 bffefde2877aa64c9d3b0bdec0e850f1b87c6cd2b325dda2017b71b08d318449 scale 0.92
accepted 2, rejected 0
```

Offline cache-reuse rerun (no network):

```sh
$ node scripts/prepare-glb-ground-modules.mjs --cache /tmp/opencode/task021-glb-cache --offline
OK  streetRoadSection ... scale 0.92
OK  streetRoadGully ... scale 0.92
accepted 2, rejected 0
```

`retrievedAt` stayed `2026-12-10T15:44:11.349Z` / `2026-12-10T15:44:11.561Z` across reruns; no
additional request was made. The received bytes equal the derivatives byte-identically (the
downloader writes validated source bytes under the approved output names).

### Gate evidence (§4.4.4, AC-10) — measured, recorded in `source-selection.json`

Both models measure identically:

- Cross-section axis: source **Z** (8 m street width; the street runs along source X).
- Module lowest surface (underside): y = −0.00005; exposed carriageway surface: y = **0.10005**
  (flat, 19.93 m² top face).
- Measured carriageway half-width: **2.5** → `2.5 × 0.92 = 2.30` satisfies gate 1 exactly (≥ 2.30),
  so no scale adjustment inside the `[0.92, 0.9325]` window was needed.
- Tree-clearance gate 2: `19.2 − 4 × 0.92 = 15.52 ≥ 15.47` (and ≥ 15.3835). Envelope gate 3:
  `4 × 0.92 = 3.68 ≥ 3.525`. Flat-carriageway gate 4: the `tarmac` mesh separates cleanly from the
  kerb/pavement meshes (`concrete`, top 0.37) with the buried `render` band excluded as a covered
  surface.
- Shadow roles (§4.6.4): `tarmac` receive-only; `render`, `concrete` (and for the gully variant
  `tile`, `steel`) cast.

### Measured deviations from the planning assumptions (§15 discipline, recorded not substituted)

1. **Carriageway top and offsets.** Planning expected `offsetY ≈ 0` and a pavement top of
   `0.3404`. The received bytes put the carriageway surface at source y = 0.10005, so the locked
   formula `offsetY = −carriagewayTopY_source × s` yields **−0.092046**; the kerb top lands at world
   y = **0.24839** and the pavement top at **0.11048**.
2. **Buried markings.** The `render` mesh (y 0.056–0.068) is inside the closed tarmac slab; the
   module road shows plain asphalt with no painted markings, matching the provider's own product
   render. The corridor's visible markings end where the retained lane dashes end (the junction).
3. **Pavement-band tufts.** With the measured pavement height the §4.9.5 claim "grass tufts inside
   the pavement/kerb bands are fully buried" does not hold: pavement-band tuft tops (≤ 0.29) stand
   above 0.11048. Placement sweep: 5 tufts in the horizontal-road envelope, 26 in the vertical-road
   envelope, none in the kerb band. No module edge cuts through any tuft, pit, or collar; the
   visual-fit captures that record the actual look are still pending (section 5).
4. **Texture uploads.** Both models embed the same two 512² WebP images, but each GLB carries its own
   copy, so the browser uploads **four** unique 512² textures, not two. Measured scene-attached growth
   is **+5,592,408 B** (`4 × 1,398,102`), not the planning estimate `2,796,204 B`. Medium/High/Ultra
   settle at **187,345,624 B**, inside the §15.4 enforced ceiling of **195,734,228 B** with
   **8,388,604 B** headroom. The TASK-024 code constant `TEXTURE_STEADY_BOUND_BYTES` (183,151,318 B,
   derived from the pre-TASK-024 measured baseline) is superseded for TASK-021 verification by the
   amendment's 195,734,228 B ceiling; the deviation is recorded here per §15.

## 2. Offline intake test suite (AC-07)

```sh
$ node --test scripts/test-prepare-glb-ground-modules.mjs
ℹ tests 19
ℹ pass 19
ℹ fail 0
```

Rule parity against the TASK-019 embedded constants (5 MiB cap, 1024 texture axis, 30 s timeout,
`cdn.3dassets.dev`, `{KHR_mesh_quantization, EXT_texture_webp}`) passes, and
`git diff scripts/prepare-glb-foliage-props.mjs scripts/test-prepare-glb-foliage-props.mjs` is
empty.

## 3. Verifier (AC-06)

```sh
$ node scripts/verify-assets.mjs
...
78 files, 17003966 bytes total (effective cap 20945274 B; absolute cap 24718396 B; net +252996 B of 4 MiB)
    TASK-024 foliage 409300 B / cap 409300
    TASK-019 props   87820 B / cap 87820
    TASK-021 ground  252996 B / cap 252996
```

The remaining verifier failures at this checkpoint are the two pending visual-fit decisions
(`accepted model needs an explicit accepted visual-fit decision`), which §4.3.6 and AC-05 require
before the record is complete; they are resolved after the visual gate below.

## 4. Frozen counters (AC-16/17/18) — PASS under re-derived caps

Method is the TASK-024 protocol: freshly restarted game server/room, a fresh page per tier,
`?debugFps=1`, clock frozen at `26.944444 s`, 1440 × 900 CSS, DPR 1, HUD hidden. Harness:
`/tmp/opencode/task024-harness/counters.mjs` (the same out-of-repository script that produced the
TASK-024 snapshots).

```sh
$ CHROMIUM_BIN=.../chromium-1255/chrome-linux64/chrome node /tmp/opencode/task024-harness/counters.mjs \
    --base=http://localhost:5173/ --tier=<tier> \
    --out=docs/reviews/TASK-021/counters/snapshot-after-<tier>.json --wait=16000
```

Renderer in every snapshot: `ANGLE (Intel, Mesa Intel(R) Graphics (RPL-S), OpenGL ES 3.2)`.

| Tier   | Calls | Triangles | Scene-attached bytes | Re-derived call cap | Re-derived triangle cap |
| ------ | ----: | --------: | -------------------: | ------------------: | ----------------------: |
| Low    |   942 |   177,654 |          144,354,004 |         942 (exact) |         177,654 (exact) |
| Medium | 1,529 | 1,102,815 |          187,345,624 |               1,529 |               1,102,815 |
| High   | 1,525 | 1,111,621 |          187,345,624 |               1,525 |               1,111,621 |
| Ultra  | 1,522 | 1,118,147 |          187,345,624 |               1,522 |               1,118,147 |

Raw snapshots: `counters/snapshot-after-{low,medium,high,ultra}.json`.

**Caps re-derived to the unit — recorded deviation (per §15.2).** The §15.3 caps applied the §4.8
two-pass delta (`+16` calls, `+53,248` triangles) to the three-pass baseline. The modules actually
participate as 6 cast batches and 2 receive-only `tarmac` batches:

- Calls: `6 cast × 3 passes + 2 receive-only × 2 passes = 18 + 4 = 22`.
- Triangles: `23,424 cast triangles × 3 + 3,200 tarmac triangles × 2 = 70,272 + 6,400 = 76,672`
  (the `tarmac` mesh is 64 triangles; `50 × 64 = 3,200`; total main-pass geometry is 26,624).

Applied to the TASK-024 measured baseline:

| Tier   | Baseline calls |   +22 | Baseline triangles |   +76,672 |
| ------ | -------------: | ----: | -----------------: | --------: |
| Medium |          1,507 | 1,529 |          1,026,143 | 1,102,815 |
| High   |          1,503 | 1,525 |          1,034,949 | 1,111,621 |
| Ultra  |          1,500 | 1,522 |          1,041,475 | 1,118,147 |

Every measured value equals its re-derived cap exactly, so the caps carry zero headroom at the
reference room state, exactly like TASK-024. The superseded §15.3 numbers (`1,523 / 1,519 / 1,516`
calls and `1,079,391 / 1,088,197 / 1,094,723` triangles) are not used.

**Texture budget.** Measured growth is `+5,592,408 B` (four 512² uploads, two per model), so
Medium/High/Ultra settle at `187,345,624 B`, below the §15.4 ceiling `195,734,228 B` with
`8,388,604 B` headroom. Low is exactly `144,354,004 B`. Unique new GLB textures: 4, each 512².

**AC-16 request check (CDP network log, fresh page per tier).**

| Tier   | Ground GLB requests                                    | Requests recorded |
| ------ | ------------------------------------------------------ | ----------------: |
| Low    | **none**                                               |               225 |
| Medium | 2 (`street-road-section.glb`, `street-road-gully.glb`) |               246 |
| Ultra  | 2 (same two)                                           |               246 |

**Console notes.** The snapshots embed the pre-existing duplicate-key and synchronous-unmount
warnings TASK-024 also recorded; no new error class appeared.

## 5. Visual-fit gate (§4.10, AC-23) — HERO REJECTED, task BLOCKED

Captured 2026-12-10 from the running dev app: candidate `http://127.0.0.1:5173/`, baseline
`e6c3285` at `http://127.0.0.1:5198/`, High, 1440 × 900 CSS DPR 1 and 390 × 844 mobile, frozen clock
`26.944444 s`, player `[0.8, 5.4]`, HUD hidden. The close framings use the out-of-repository harness
camera override; the default-zoom crops are image crops of the default frame. Every frame, camera,
and console-error list is in `screenshots/capture-report.json`.

### Verdicts

- **`streetRoadSection` (hero): REJECTED.** The kerb/level-break and no-intersection checks pass, but
  the seam, junction-cut-end, artifact, palette, and markings checks fail as recorded below. A hero
  rejection returns the task to the Orchestrator; there is no discretionary substitute and no
  ship-anyway path.
- **`streetRoadGully` (conditional): REJECTED (conditional).** Its drain cover and level break read
  correctly, but it shares the hero pavement/kerb seams, junction-corner gap, lost markings, and
  cool palette and cannot ship without the rejected hero.

### Checklist (actual screenshots)

| Check                    | `streetRoadSection`                                                                                                                                              | `streetRoadGully`         |
| ------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------- |
| Kerb/level break         | **pass**: raised kerb and pavement readable on desktop and mobile                                                                                                | **pass**                  |
| Junction cut end         | **fail**: green corner gap where the two module pavements meet (`close-junction-after.png`)                                                                      | **fail**: same corner gap |
| Seam                     | **fail**: hairline seam visible on carriageway and pavement at close crop (`close-seam-after.png`) and in the default-zoom crop (`crop-gully-after-default.png`) | **fail**: same seam       |
| Artifact                 | **fail**: corner gap; no magenta, z-fight, missing texture, or double shadow observed                                                                            | **fail**: same corner gap |
| Palette                  | **fail**: cool light-gray pavement reads against the warm `#d8c5aa` plaza paving                                                                                 | **fail**: same palette    |
| No intersection          | **pass**: no module edge cuts a tree pit, tuft, flower, prop, or building                                                                                        | **pass**                  |
| Markings                 | **fail**: the retained lane dashes are absent on the module carriageway (desktop/mobile before vs after; `close-seam-before.png` vs `close-seam-after.png`)      | **fail**: same            |
| Default-zoom readability | **pass**: the raised kerb is readable at the default isometric zoom                                                                                              | **pass**                  |

The run-end cut end matches the existing world edge (`close-runend-before.png` vs
`close-runend-after.png`) and is acceptable as a prototype edge.

### Captures

`docs/reviews/TASK-021/screenshots/`:

- Default desktop: `desktop-high-before-default.png`, `desktop-high-after-default.png`.
- Default mobile 390 × 844: `mobile-high-before-default.png`, `mobile-high-after-default.png`.
- Default-zoom crops: `crop-kerb-before-default.png`, `crop-kerb-after-default.png`,
  `crop-gully-before-default.png`, `crop-gully-after-default.png`.
- Close crops: `close-kerb-{before,after}.png`, `close-junction-{before,after}.png`,
  `close-seam-{before,after}.png`, `close-gully-{before,after}.png`,
  `close-runend-{before,after}.png`.
- Method and per-frame state: `capture-report.json`.

The rejection is recorded in `source-selection.json` and `asset-provenance.json`
(`visualFit.status: "rejected"` with the checklist and evidence paths). Because the hero is
mandatory, `node scripts/verify-assets.mjs` now reports the two visual-fit failures instead of
passing; that is the recorded blocker, not a condition to paper over.

## 6. Matched benchmarks (AC-20) — PASS on the recorded matched matrix

Method: production previews of the branch-cut build (`e6c3285`, port 4199) and the TASK-021 build
(port 4189), `scripts/benchmark-fps.mjs --dpr 2 --adapter integrated --require-hardware`, 30 s
walk/chat/zoom scenario per run. The matrix interleaves one baseline and one after run inside each
run number and alternates the side order, so a machine-wide drift cannot look like a tier
regression. Script: `benchmarks/run-matrix.sh`.

```sh
$ docs/reviews/TASK-021/benchmarks/run-matrix.sh        # TIERS="low medium high ultra" RUNS=3
$ TIERS=medium RUNS=3 docs/reviews/TASK-021/benchmarks/run-matrix.sh   # idle median re-run
```

Environment: `ANGLE (Intel, Mesa Intel(R) Graphics (RPL-S), OpenGL ES 3.2)`, `hardware: true`,
Chrome 159.0.8154.6, CSS 1440 × 900, DPR 2. Canvas backing: Low 1440 × 900 (DPR cap 1.0), Medium
1800 × 1125, High/Ultra 2160 × 1350.

| Tier   | Baseline fps / p50 / p95 / frame | After fps / p50 / p95 / frame | Δ frame | Δ p50 | Δ p95 |
| ------ | -------------------------------: | ----------------------------: | ------: | ----: | ----: |
| Low    |       60.0 / 16.7 / 18.8 / 16.67 |    60.0 / 16.7 / 18.8 / 16.67 |    0.00 |  0.00 |  0.00 |
| Medium |       35.0 / 28.6 / 32.2 / 28.57 |    34.2 / 29.2 / 32.8 / 29.24 |   +0.67 | +0.60 | +0.60 |
| High   |       19.1 / 52.3 / 58.6 / 52.36 |    18.6 / 53.2 / 62.0 / 53.76 |   +1.41 | +0.90 | +3.40 |
| Ultra  |       18.7 / 53.4 / 59.8 / 53.48 |    18.1 / 54.8 / 61.5 / 55.25 |   +1.77 | +1.40 | +1.70 |

Per-run values and raw JSON:

| Tier   | Baseline runs (fps) | After runs (fps)   | JSON                                                       |
| ------ | ------------------- | ------------------ | ---------------------------------------------------------- |
| Low    | 60 / 60 / 60        | 60 / 60 / 60       | `benchmarks/{baseline,after}-low-intel-run{1,2,3}.json`    |
| Medium | 35.0 / 34.8 / 35.0  | 34.2 / 34.4 / 34.1 | `benchmarks/{baseline,after}-medium-intel-run{1,2,3}.json` |
| High   | 18.2 / 19.1 / 20.9  | 16.6 / 18.6 / 21.1 | `benchmarks/{baseline,after}-high-intel-run{1,2,3}.json`   |
| Ultra  | 18.5 / 18.7 / 18.7  | 18.1 / 18.3 / 18.1 | `benchmarks/{baseline,after}-ultra-intel-run{1,2,3}.json`  |

**Low finding — the earlier regression was measurement drift, not a code path.** The first,
non-interleaved matrix ran all baseline tiers before all after tiers; after Low medians read 57.8 FPS
while baseline read 59.9. In the interleaved matrix both sides are exactly 60.0 FPS with p50 16.7 ms
and p95 18.8 ms, and Low's counters are exact (942 / 177,654 / 144,354,004 B) with zero ground-GLB
requests. No Low regression exists.

**Ultra finding — the earlier +5.46 ms was phase drift, not module cost.** In the first matrix the
after Ultra block ran six minutes after the baseline block during a machine-wide slowdown (the same
window produced the 53.3 FPS Low outlier). Interleaved Ultra is baseline 18.7 / after 18.1 FPS, a
median Δ frame of **+1.77 ms** and Δ p50 **+1.40 ms**, inside the +4.5 ms bound. The proposed
"ultra-only shadow map size" cause is false: High and Ultra both use `shadowMapSize: 2048`
(`apps/web/src/game/settings/GraphicsConfig.ts` lines 111 and 134); Ultra differs in SSAO/bloom/fog/LOD,
not shadow-map size.

**Medium finding — one full-matrix block was host-contended and is excluded.** During the second full
matrix the iGPU throughput fell machine-wide: the matched baseline itself measured 29.1 FPS (below the
30 FPS reference) and after tracked at 27.5 FPS (`+2.00 ms`, still inside the +4.5 ms regression
bound). Those six files are preserved under `benchmarks/contended/` as an excluded host-session block,
following the TASK-024 practice. Re-run on the idle machine, Medium reproduced the TASK-024 baseline:
35.0 FPS baseline, 34.2 FPS after, `+0.67 ms`.

**Verdicts, one per gate:**

- AC-20 Medium average FPS ≥ 30: **PASS** — 34.2 FPS after median.
- AC-20 Medium Δ average frame ≤ +4.5 ms: **PASS** — +0.67 ms.
- AC-20 High Δ average frame ≤ +4.5 ms: **PASS** — +1.41 ms.
- AC-20 Ultra Δ average frame ≤ +4.5 ms: **PASS** — +1.77 ms.
- AC-20 Medium Δ p50 ≤ +4.5 ms: **PASS** — +0.60 ms.
- AC-20 High Δ p50 ≤ +4.5 ms: **PASS** — +0.90 ms.
- AC-20 Ultra Δ p50 ≤ +4.5 ms: **PASS** — +1.40 ms.
- AC-20 Medium Δ p95 ≤ +4.5 ms: **PASS** — +0.60 ms.
- AC-20 Low after-median FPS ≥ baseline: **PASS** — 60.0 = 60.0.
- AC-20 Low p50 ≤ baseline: **PASS** — 16.7 = 16.7.
- AC-20 Low p95 ≤ baseline: **PASS** — 18.8 = 18.8.
- AC-20 Low exact counters and zero ground-GLB requests: **PASS** — 942 / 177,654 / 144,354,004 B,
  zero requests.
- AC-20 High/Ultra absolute FPS: reported, not a gate — 18.6 / 18.1 FPS, the pre-existing iGPU limit.

The High after median includes one run with a 152.5 ms host hitch; the median is used, and the block
is recorded rather than discarded.

## 7. Blocked fallback (AC-15), container (AC-27), lifecycle (AC-19) — NOT RUN, blocked by AC-23

- AC-15 blocked/corrupt cold and mid-play fallback captures and `blocked/report.json`: not run. The
  hero is rejected, so this evidence would describe a configuration that cannot ship.
- AC-27 container cold start, `podman compose` check, and smoke: DevOps owns the container run in
  parallel; it is not duplicated here.
- AC-19 lifecycle (20 Low↔Ultra swaps, ten probe cycles, five canvas remounts, one forced context
  loss/restoration, 10,112 B matrix return): not run for the same reason. Only the steady-state byte
  and unique-texture bounds in section 4 are measured.

## 8. Limitations

- **Visual-fit rejection.** The hero fails AC-23 on visible seams, the junction-corner gap, lost
  lane markings, and the cool pavement palette. The task is blocked on an Orchestrator decision:
  fix those checks, replace the model, or restore the flat roads. No acceptance was recorded.
- **Host performance swings.** The same iGPU moved from 35.0 to 29.1 FPS on Medium and 18.7 to 15.0
  FPS on Ultra within one session while OpenBot/Chrome hosted the runs. The interleaved matrix and
  the excluded contended block make the comparison honest; absolute numbers are only meaningful with
  the renderer and adapter strings recorded above.
- **Texture copies.** The two models ship their two shared images separately, so four uploads and
  `+5,592,408 B` are the measured cost, not the two-upload planning estimate.
- **Matrix allocation.** Active instance matrices are `158 × 64 = 10,112 B`; the allocated capacity
  is `170 × 64 = 10,880 B`, because the 50-slot plain model must absorb the four gully slots when the
  gully is not ready. The 768 B difference is recorded, not hidden.
- **Prototype edges.** The run-end cut end matches the existing world edge; the junction corner gap
  is the failing artefact recorded in section 5.
- **High/Ultra absolute FPS.** 18.6 and 18.1 FPS are the existing integrated-GPU limits, reported,
  never claimed as 60 fps.

## 9. Evidence index (AC-28)

| Artifact                         | Path                                                                                                                             | Status                                             |
| -------------------------------- | -------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------- |
| Intake selection + gate evidence | `source-selection.json`                                                                                                          | complete; visualFit rejected                       |
| Asset provenance                 | `asset-provenance.json`                                                                                                          | complete; visualFit rejected                       |
| Intake tests                     | section 2                                                                                                                        | 19/19 pass                                         |
| Verifier                         | section 3                                                                                                                        | fails the two visual-fit checks (recorded blocker) |
| Frozen counters                  | `counters/snapshot-after-{low,medium,high,ultra}.json`                                                                           | complete                                           |
| Matched benchmarks               | `benchmarks/{baseline,after}-{low,medium,high,ultra}-intel-run{1,2,3}.json`, `benchmarks/run-matrix.sh`, `benchmarks/contended/` | complete                                           |
| Visual-fit captures              | `screenshots/**`, `screenshots/capture-report.json`                                                                              | complete; verdict rejected                         |
| Blocked fallback                 | `blocked/`                                                                                                                       | not run (AC-23 blocker)                            |
| Lifecycle                        | `lifecycle.md`, raw snapshots                                                                                                    | not run (AC-23 blocker)                            |
| Task record                      | `docs/tasks/TASK-021.md`                                                                                                         | verification updated                               |
