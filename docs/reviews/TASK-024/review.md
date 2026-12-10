# TASK-024 / TASK-023 — Grouped independent review

> **Reviewer:** `qwen3.8-flash#xhigh` (Reviewer role)
> **Branch:** `feature/glb-broadleaf-hero` @ `ce1bd33` (11 commits `c697fac..HEAD`), worktree
> `/tmp/opencode/task024`
> **Specs:** [`TASK-024`](../../specs/TASK-024-hybrid-foliage.md) (28 ACs, §15 Amendment 1, §16
> Amendment 2) and [`TASK-023`](../../specs/TASK-023-broadleaf-hero-upgrade.md) (§11, §15 incl.
> §15.6)
> **Date:** 2026-12-10
> **Scope of this review:** TASK-024 AC-01…AC-28 (AC-15 judged against §16) plus the retained
> TASK-023 tooling/evidence, per the grouped-PR contract in TASK-024 §1.

## Verdict

**CHANGES_REQUESTED.**

The shipped implementation is correct, honest at the structural level, and resolves the
user-reported defect: near broadleaf trees now read as layered leaf canopies over textured GLB
trunks instead of flat faceted blobs (reviewer-confirmed in the gate images **and** in a live
screenshot of the container-served app). Intake, retirement, verifier, budgets, composite geometry,
readiness coupling, benchmarks, and all automated gates were independently re-run and pass. My
independent re-derivation of the §16 three-pass triangle model reproduces every measured Medium,
High, and Ultra total **to the unit** using only the spec's locked geometry and the post-remedy
hidden sets, which is strong evidence the counter snapshots are genuine.

What blocks approval is **evidence and documentation completeness**, not product behaviour:
several acceptance criteria have no committed evidence (AC-14 mid-play/material-delay drills,
AC-17/AC-21 lifecycle artifacts, AC-05 batch test, AC-01 raw probe JSON, AC-28 two hand-off
values), and a cluster of committed records still carry Phase-A-era "pending"/"deferred" text and
pre-remedy claims that now contradict the shipped state (High D-1). None of this requires code
changes to the composite itself.

## Acceptance criteria — TASK-024 (AC-01…AC-28; AC-08 judged against §15, AC-15 against §16)

| AC  | Verdict            | Evidence verified by the reviewer                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| --- | ------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 01  | PARTIAL (Medium)   | `evidence.md` §4 reproduces the §2.3 trunk/canopy tables and §2.4 shrub findings with commands and fitted scales; `scripts/canopy-probe.mjs` re-runs against the shipped files (`test-canopy-probe.mjs` 10/10, I reran). But no raw probe JSON for all six files is recorded: olive/fig/paddock per-mesh facet statistics are absent from `docs/reviews/TASK-024/` (no `probe/**`; provenance has per-mesh material facts but no median/p90/max edge stats).                                                                                                                                                                                                                                                                                                                                            |
| 02  | PASS               | `glbModels.ts:192-202` maps west-1/west-2/north-east/north-west → `oliveTree`, east-1/east-2/south-west → `figTree`, cherry keys unchanged. `36824/28703/35167/33684` appear nowhere in apps/packages/notices/technical docs (grep clean); pre-screen GLBs never entered Git or `public/` (history audit + `verify-assets` unlisted-file check). `paddockTree` survives only in the intake `task019` set, the verifier's retirement assertions, historical records, and absence tests. `36824` rejection recorded with `trunk-quality` and §2.3 numbers.                                                                                                                                                                                                                                                |
| 03  | PASS               | I ran `node --test scripts/test-prepare-glb-foliage-props.mjs scripts/test-canopy-probe.mjs`: **39/39 pass**, offline. The suite proves cross-set URL refusal in all three directions, evidence-path refusal both ways, field parity of `TASK_023_ASSETS`/`TASK_024_ASSETS` except `modelClass`, cache reuse preserving `retrievedAt`, no paddock download in a task024 run, and the MASK-without-alpha gate. Provenance/cache metadata shows `retrievedAt 2026-12-09T23:03:57Z` with `reviewedAt 2026-12-10`: dated recheck done, **zero new model-byte GETs** — consistent with registry "cache an approved immutable cdnUrl download once" guidance. HTTPS-only, exact-URL equality, no redirects, external cache, atomic writes confirmed by static read of `fetchExact`/`assertExternalCachePath`. |
| 04  | PARTIAL (High D-1) | Hashes/bytes on disk match manifest, notices, and provenance exactly (`sha256sum` verified for both GLBs). Derivative = received SHA-256 (file never edited). Verifier asserts hidden-material rules (I mutated copies in `/tmp/revmut`: empty `hiddenMaterials`, non-recorded name, hash tamper, re-added paddock file, paddock mention in notices — **every mutation failed closed**; clean copy exits 0). `retirements` complete. **But** `asset-provenance.json:178,337` still record `visualFit.status: "pending"` with `evidence: null` and a Phase-A reason string — AC-04 requires the visual-fit decision to be recorded, and §4.3 forbids pending state at completion.                                                                                                                        |
| 05  | PARTIAL (Medium)   | Mechanism verified statically: `InstancedGLB.tsx:118` skips hidden materials before any batch/clone/depth material; skip evaluated once in memoized `buildResources`; no runtime `visible`/`layers`/`scale` mutation anywhere; `HIDDEN_CANOPY_MATERIALS` = `{oliveTree:['leaf','stone'], figTree:['leaf'], shrubClump:['grass']}` pinned by test; probe test asserts shipped-file classifications incl. the unchanged cherry control. Texture-sharing assertion (§4.5 item 5) recorded in evidence §2.4. **Missing:** the required unit test that a hidden material name yields zero batches and a visible one exactly one per (geometry, material, role) — no test file references `InstancedGLB.buildResources`.                                                                                      |
| 06  | PASS               | `canopyComposite.test.ts` pins every envelope literal, cluster invariant (`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             | u   | +s≤1`, reach equalities), positive inner radii, derived card edges (0.495125 / 0.430182 / 0.262244), and the reach-factor identity; matches the literals in `glbModels.ts:112-125,373-419`. Verified numerically myself (olive mean radius × 0.32 = 0.49512). |
| 07  | PASS               | Golden hash values pinned to literals (e.g. `canopyHash('oliveTree',0,0) = 0.14347130665555596`), repeat stability, tier-independence, Medium⊂High⊂Ultra prefix, deep-equal consecutive builds, and a source scan forbidding `Math.random`/`Math.sin` hashing (`canopyComposite.ts:141-157` uses only `Math.imul` + bit ops). All pass.                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| 08  | PASS (vs §15.1)    | Judged against the Amendment-1 wording: cards divide evenly across clusters at every tier; shell occupancy follows the locked periodic formula; coverage values 1.369/1.956/2.445 and 1.222/1.630/2.037 inside `[1.0,2.6]` (I recomputed them); AABB containment/top/bottom rules hold on every model and tier. Implementer correctly refused to alter locked constants to fake the falsified sub-clause.                                                                                                                                                                                                                                                                                                                                                                                               |
| 09  | PASS               | Card/core colours come only from `GREEN_CANOPIES[0..1]`/`PINK_CANOPIES[0..1]` via `outerColor`/`innerColor`; palette test enforces it; bush-2 pink honoured through `bushLeafVariant`. No new colour arrays; the only added literals are two neutral `#ffffff` staging base colours matching the existing pattern. `textures/**` untouched; `assetManifest.test.ts` asserts the `512` variant resolves at texture scale 0.5 **and** 1.0.                                                                                                                                                                                                                                                                                                                                                                |
| 10  | PASS (Low L-1)     | Cards use the staged `foliageCard` material and the shared `cardDepthMaterial` (`alphaTest 0.45`, `DoubleSide`, `RGBADepthPacking`) as `customDepthMaterial` (`Foliage.tsx:190-198`, `CompositeCanopy.tsx:193-200`); cores receive, never cast; olive `stone` is hidden entirely (post-remedy). Two-direction shadow captures exist for Ultra and the opposite direction for High; the High default-direction file is byte-identical to `closeup-west-1.png` (duplicate hygiene issue L-1, not a missing criterion — the close-up does show cutout ground shadows). §2.5 three.js finding recorded with file/lines; OPAQUE branch documented.                                                                                                                                                           |
| 11  | PASS               | `MODEL_ROLES.oliveTree/figTree.preserveSourceColorWhenTextured = true`, false elsewhere (`glbModels.ts:542-609`); consumed in `paletteMaterial` (`InstancedGLB.tsx:66-72`): textured keeps source colour/map, untextured takes role colour, metalness forced, roughness/envMap per rule, tone mapping preserved. Tests pin the flag matrix; cherry/shrub/prop behaviour unchanged.                                                                                                                                                                                                                                                                                                                                                                                                                      |
| 12  | PASS               | Tests pin the §4.6 table, targets `3.6185/3.3825/2.80/0.915`, sinks `0/0.09/0.09/0`, final heights, `Y = −0.09` lowest point, uniform scaling, G1 ≤ 1.35 (worst 1.299), G2 ≥ 0.25 (`east-2` 0.266), G3 (no placement diff — authored data untouched). `computeFit` sink formula matches spec exactly (`glbModels.ts:219-239`).                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| 13  | PASS               | Frozen fixtures prove 3/8/9 near trees (2/0/1, 2/4/2, 2/4/3) + 7 bushes; thresholds/hysteresis/cadence untouched (`GraphicsConfig.ts`, `foliage.ts` not modified). Low: I loaded a fresh page persisted to Low on the running container app and observed **zero foliage/prop GLB requests** and scene-attached bytes exactly 144,354,004 B; counters matched the snapshot within character-roster variance (see M-3).                                                                                                                                                                                                                                                                                                                                                                                   |
| 14  | PARTIAL (High E-1) | `blocked/` contains cold-block and corrupt frames for all four models; all inspected frames show the full procedural subtree — no blank/magenta/trunkless/canopyless frame (the readiness coupling makes that structurally impossible: `GLBFoliage.tsx:132-137` gates `onModelReady` on parsed **and** `compositeMaterialsReady`; `Foliage.tsx:528-539` mounts the composite only when materials exist; instances only for ready models). **Missing:** mid-play LOD/tier-crossing blocks, the fourth delayed-materials run, restore + cross-out/in sequences, and request/console logs that AC-14/TS-06 explicitly require.                                                                                                                                                                             |
| 15  | PASS (vs §16)      | Snapshots: Low exactly 942/177,654; Medium/High/Ultra 1,026,143/1,034,949/1,041,475 = the §16 caps. I independently reconstructed the three-pass model (main + shadow + SSAO normal pass; casters ×3, receive-only ×2; olive `stone` hidden post-remedy; Medium baseline 1,020,307 etc.) and reproduced all three totals **exactly**. Frame-time gates were passed before acceptance (§16 records worst Δ +0.40 ms; verified below). The binding-constraint logic holds. Caveat M-2: the caps equal the single recorded measurement with zero headroom, and the cited "−7,626 composite-disabled diagnostic" appears nowhere in the committed evidence.                                                                                                                                                 |
| 16  | PASS               | Calls 942/1,507/1,503/1,500 ≤ caps 942/1,512/1,508/1,505; expected values explained; composite contributes exactly three batches; olive batches invisible on Medium (no active placement) — matches the −2 drop. My live re-measurement showed the same call structure ±roster offset. Composer/base single-render contract additionally covered by my rerun of `render-stability-check.mjs` (104/104, exit 0).                                                                                                                                                                                                                                                                                                                                                                                         |
| 17  | FAIL (High E-2)    | Texture/resource half passes: Low 144,354,004 B exact; Medium+ 181,753,216 B ≤ 183,151,318 B (both in the snapshots and in my own live measurement); ≤6 unique embedded textures ≤1024²; ceilings 28/25/6 and 111,104 B / 20,160 B pinned by tests. **The lifecycle half has no evidence at all:** no `counters/lifecycle.json`, `probe-cycles.json`, or `transient.json` (TS-07 named them; TASK-019 shipped equivalents), and `evidence.md` contains no swaps/probe-cycles/remounts/context-loss section — yet `docs/tasks/TASK-024.md:5` claims "lifecycle … all PASS". My independent `render-stability-check.mjs` run (tier cycles, re-suspension, context loss, 104 checks) supports the claim, so this is fixable by recording evidence, not by fixing code.                                     |
| 18  | PASS               | Raw JSON present (6 runs, `hardware:true`, Intel RPL-S adapter string, Chrome 159, flags, 30 s durations, scenario, dates, `consoleErrors: []`). I recomputed medians from the six files: Medium after 35.0 FPS ≥ 30; Δavg +0.08/+0.20/−0.29 ms; Δp50 0.00/+0.30/+0.40 ms; Medium Δp95 −0.30 ms; Low 59.8 ≥ 59.2 avg, p50 16.7 ≤ 16.8, p95 18.9 ≤ 19.5 — all identical to the claimed table. Baseline was taken at the branch-cut commit, not substituted from TASK-019.                                                                                                                                                                                                                                                                                                                                |
| 19  | PARTIAL (M)        | Close-up pairs per placement class with recorded zoom and 60 % occupancy; paired against the paddock before-images and the in-app procedural reference; default zoom all tiers; mobile ES/EN; two shadow directions; low-sun judgement capture; walk-under re-captures. I inspected many images myself — see Visual-fit assessment. **Gaps:** the DEV asset-probe per-model close-ups required by §4.9 capture 1 are absent; the default-zoom/manual/shadow-High-default captures still show the olive kerb ring, i.e. they predate the §13 remedy despite "the complete capture set was re-run" (evidence.md §8.1) — contradicted by my live screenshot where no ring renders.                                                                                                                         |
| 20  | PASS               | Shrub ships unchanged with `grass` hidden, `charcoal` visible; K=4, ratio 0.40, counts 48/64/80; pink pair on bush-2 (image confirms pink identity survives); target/sink unchanged; §2.4 numbers (flat fraction 1.00, 0/190 over 0.5 u, 51 % relative, category-error reasoning) recorded verbatim in `source-selection.json.shrubDecision`; removal remedy not fired.                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| 21  | FAIL (High E-2)    | Code review fully supports the discipline: LOD sampler ref-based 4 Hz; composite matrices/colours/count written only in `useLayoutEffect` keyed on readiness/near/tier; no `Box3`, clone, parse, or inventory walk in any `useFrame`; `frustumCulled={false}` avoids per-frame bounds work. As with AC-17, the committed lifecycle _evidence_ is missing, so the criterion cannot be signed off from the record alone.                                                                                                                                                                                                                                                                                                                                                                                  |
| 22  | PASS               | My own production build (`dist` in the worktree): exactly the four foliage GLBs (olive + fig present, paddock absent everywhere under `dist`); zero `assetProbe`/`debugFps`/`__simsisVisualFidelity`/`__simsisRenderStability` markers in JS/HTML; the eight `cdn.3dassets.dev` strings are inert manifest attribution fields; my network logs during live runs show only same-origin requests.                                                                                                                                                                                                                                                                                                                                                                                                         |
| 23  | PASS (Low L-2)     | Desktop ES at four tiers, desktop EN High, mobile ES+EN High present; mobile screenshots show intact localized HUD (ES/EN), no overflow, real characters, composite trees. Minor: `desktop-en-high.png` hides the HUD, so EN text itself is evidenced only by the mobile capture.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| 24  | PASS               | Diff touches none of `packages/game-config`, api, game-server, supabase, protocol, or lockfiles; world/interactables/pathfinding suites green in my `pnpm check` rerun; container smoke (seat, collision, action rate-limit) passes; guest room join returns `welcome` with `roomId plaza:001`. Static decoration changes no server authority surface.                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| 25  | PASS               | I reran everything: `verify-assets` exit 0 (76 files / 16,750,970 B); node suites 39/39; targeted vitest 84/84 (5 files); `npx pnpm check` exit 0 (format, lint, typecheck, full test suites 307 web + 77 config + 21 validation, build, `docs:check` 118 docs / 0 warnings). No rule was skipped or weakened — the verifier changes are exactly the permitted constant/loader/assertion set.                                                                                                                                                                                                                                                                                                                                                                                                           |
| 26  | PASS               | From this worktree: `podman compose up --build -d` cold start; `ps` shows db healthy + api/game-server/web; `/health` 200 ×2; web root 200; migrate log "Local schema verification passed"; room WS welcome; `--profile test run --rm check` exit 0 (full gate inside the container); `smoke` exit 0 ("Container smoke passed"); teardown `podman compose down`. No provider request or secret in logs; the opencode.json mount gap did not block here.                                                                                                                                                                                                                                                                                                                                                 |
| 27  | FAIL (High D-1)    | See the documentation cluster below. Every §14 path received some update and the Game Codex sentences are current, but multiple committed records still assert a non-shipped state.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| 28  | PARTIAL (Low L-3)  | Evidence §6/§8 carry `east-2 0.266`, `east-1 0.547`, west-2 south-road distance 2.219, 76-file/16,750,970-B inventory, 20,719,182 ceiling, caps, 409,300 foliage cap, and the sink rule; the task record states the TASK-021 amendment dependency and the containment rationale. Missing vs AC-28's list: the explicit "`east-2` 0.266 versus the paddock's 0.270" comparison and the `south-west` road-band overlap statement.                                                                                                                                                                                                                                                                                                                                                                         |

## Acceptance criteria — TASK-023 (retained scope)

TASK-023 shipped tooling + evidence only and ended `BLOCKED` twice; §15.4 item 5 mandates exactly
that outcome. Its §11 shipping-dependent ACs (05–15, 17–22, 24–30) are therefore **N/A-by-design**,
not failures, and their substance transferred to TASK-024 (judged above). What must hold:

| Area                                              | Status    | Verification                                                                                                                                                                                                                                                                  |
| ------------------------------------------------- | --------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Closed allowlist discipline (§4.1/§4.2, AC-02/03) | PASS      | Set gating, rule parity, dated rechecks, cache semantics — same machinery as TASK-024 AC-03; 39/39 offline tests.                                                                                                                                                             |
| Hero-gate honesty (AC-01/04, §15.5)               | PASS      | `source-selection.json` records both heroes `rejected` with detailed visual-fit failure reasons and `taskOutcome: BLOCKED`; no pending state; no asset shipped, retired, or falsely documented.                                                                               |
| Canopy probe integrity (§15.3, AC-08)             | PASS      | Geometric centroid-height rule, never name-based (`canopy-probe.mjs:284-291`); degenerate fallback disclosed in its own rule string; control reported `valid: false` honestly — the falsified §15.2 premise is documented rather than force-passed, matching §15.6.           |
| Pre-screen containment (§15.1)                    | PASS      | Four bounded GETs into the external cache only; `pre-screen.json` carries raw parse evidence incl. per-mesh facet stats; driver writes no derivative; nothing from the pre-screen set reached Git/public/manifest (history + tree audits).                                    |
| Historical preservation (AC-05)                   | PASS      | `docs/reviews/TASK-019/**`, TASK-019 spec/record show zero diff; canonical docs untouched.                                                                                                                                                                                    |
| Record staleness                                  | LOW (L-4) | `docs/tasks/TASK-023.md:122-130` still says "In progress", "Docs updated/verified: pending implementation", "Reviewer result: pending" although the status line above records the grouped outcome; the §14 absorption note exists in spirit but the record was not finalized. |

## Findings by severity

### Critical

None. No security, licensing, data-integrity, cost, or system-failure defect found.

### High

- **D-1 — Committed records still assert a non-shipped state (contradict code/spec).** One change should finalize all of these:
  - `docs/reviews/TASK-024/asset-provenance.json:178,337` — `visualFit.status: "pending"`, `evidence: null`, Phase-A reason; the gate has since passed (`source-selection.json` records `accepted` + reasons). Violates §4.3 item 2 and AC-04's "no pending state at completion".
  - `docs/reviews/TASK-024/evidence.md:361-372` — Deviations 1 and 3 are stale Phase-A text ("listed in §8 as PENDING MEASUREMENT", "visualFit objects are pending") directly contradicting §8 and the header; deviation 3 also names the wrong file (the pending fields live in `asset-provenance.json`, not `source-selection.json`).
  - `docs/reviews/TASK-024/evidence.md:70-79` — §2.2 table lists olive `stone` as Rendered "**yes**" and "Visible triangle split: olive 402 (150 + 252)" — pre-remedy state; shipped `HIDDEN_CANOPY_MATERIALS.oliveTree = ['leaf','stone']`. §4.5 item 6 requires the split as actually rendered.
  - `docs/technical/assets-licensing.md:230` — intake table "Visible meshes … `stone` 252 (receive-only)" — same contradiction; the remedy belongs in this row.
  - `docs/technical/rendering-performance.md:922-933,945` — the appended TASK-024 section presents the superseded §4.11 two-pass caps (1,023,295/1,028,731/1,033,231) as the hard maxima even though the measured counters exceed them and §16 replaced them; ends with "**Measured counters, close-up gate captures, and matched benchmark results are PENDING Phase B**" (false); and lacks the §16 process lesson (three scene passes on Medium+, two on Low) which §16 says belongs in this document.
  - `docs/technical/rendering-performance.md:508-515` — the TASK-025 interim note ("seven broadleaf placements keep the procedural path… `paddock-tree.glb` stays authored in the manifest, notices, and verifier inventory (75 files / 16,524,878 B)") was left unreconciled and is now false; §14 required updating the TASK-019 section into the TASK-024 state.
  - `docs/technical/testing.md:591-596` — "**Phase B (deferred):**" although Phase B shipped; `testing.md:421` and `rendering-performance.md:618` still print 75-file/183,208-B verifier expectations in present tense without a supersession pointer.
  - `docs/game/art-bible.md:96` — "Textures are two 512² cherry WebPs and one 256² bed WebP, within the 3-texture/16 MiB bound" (now six textures; §14 required the six-texture count and the shrub-composite/pink row updates); the Shrub row omits the composite.
  - `docs/tasks/TASK-024.md:86-88` — doc-status fields still "pending".
- **E-1 — AC-14 drill coverage incomplete.** No mid-play LOD/tier-crossing block, no delayed-staged-materials run, no restore/cross-out-in sequence, no saved request/console logs. The invariant itself is code-safe and the delivered cold/corrupt frames are genuine, but the spec's drills were not executed as written.
- **E-2 — AC-17/AC-21 lifecycle evidence absent while the record claims PASS.** No `counters/lifecycle.json` / `probe-cycles.json` / `transient.json`; `evidence.md` has no lifecycle section; `docs/tasks/TASK-024.md:5` nevertheless asserts "lifecycle … all PASS". (My own rerun of `render-stability-check.mjs` against the container-served app: 104/104 checks, 0 exceptions, exit 0 — the claim is likely true; the artifact simply isn't there. TASK-019 precedent shipped these files.)

### Medium

- **M-1 — AC-05 test gap.** No test proving hidden material names produce zero batches / visible ones exactly one batch per (geometry, material, role) in `InstancedGLB.buildResources` (§4.5 item 4, AC-05).
- **M-2 — Zero-headroom caps + unverifiable corroboration (§16).** The re-derived caps equal the single measured value; my fresh-page re-measurements land +296 tris / +30 calls (Medium) and +148/+15 (Low) above the recorded snapshots purely because the DO-room roster/character state differed (scene-attached bytes matched to the byte). Caps remain honest maxima for the reference state, but the evidence should say so and the "−7,626 triangles exactly" composite-disabled diagnostic cited by §16 appears nowhere in `docs/reviews/TASK-024/` — record it (with its tier/state) or drop it. TASK-021 consumes these numbers; the protocol fragility must be noted.
- **M-3 — AC-19 image set partially predates the §13 remedy.** `after-default-{high,ultra}.png`, `manual/desktop-*` and `shadow-default-high.png` visibly show the olive kerb ring that the shipped code hides (confirmed against my live capture of the same framing, which shows no ring). Either re-capture or label those images as pre-remedy; the claim "the complete capture set was re-run" is currently inaccurate.
- **M-4 — AC-01 raw probe JSON** for the six probed files not committed (see table).
- **M-5 — TASK-025 follow-ups undispositioned.** `docs/tasks/TASK-025.md:6-8` defers four Low items to TASK-024 (stale link count, −220-call Medium variance, dev-server sanity-FPS protocol + 8 benchmark console messages, dev-only paddock reachability). None is addressed in the evidence/records; paddock reachability is now moot (file retired) and the call-variance explanation (instancing batching) plus the retirement note deserve one line each.

### Low

- **L-1** `visual-fit/shadow-default-high.png` is byte-identical to `closeup-west-1.png` (only duplicate among 43 gate/manual/blocked images; every other image is distinct, including vs the TASK-023 paddock before-images).
- **L-2** `manual/desktop-en-high.png` hides the HUD, so EN desktop copy is evidenced only via mobile EN.
- **L-3** AC-28 misses the `0.270` paddock comparison and the `south-west` road-band sentence.
- **L-4** Stale status prose in `docs/tasks/TASK-023.md` (record section above); similar spacing artifacts in both task records' status lines (missing spaces before parentheses, e.g. "insideTASK-024").
- **L-5** `roadmap.md` has no dedicated "TASK-024 — Hybrid foliage" row and no explicit "TASK-023 = tooling half" marking (asset-pipeline row covers the substance).
- **L-6** `canopyComposite.ts:45` duplicates the private `CARD_ROTATION_STEP` literal from `foliage.ts:95` instead of sharing it (documented as intentional; a comment-level coupling risk).
- **L-7** §4.9 capture 2 per-species mid-distance set lacks a shrub (~10 m) crop; §4.9 capture 1's DEV-probe per-model close-ups are absent (see AC-19).
- **L-8** Counter snapshots embed pre-existing dev-harness console errors (duplicate-key warning with tier names, synchronous-unmount warning) — identical classes present in the baseline snapshots, so not a regression, but §8.2 should disclose them next to "zero console errors" (which is true for the six benchmark runs specifically).

## Checks executed by the reviewer (all on this worktree)

- `git diff c697fac..HEAD --stat` + path audits: scope == §7 file set; `packages/**`, `apps/api`, `apps/game-server`, `supabase`, lockfiles, `compose.yaml`, `.github`, `wrangler.jsonc`, canonical docs, ADRs, and all prior `docs/reviews/**` except TASK-023/024 show **zero diff**; `docs/tasks/TASK-021.md` untouched by the branch (its main-vs-branch delta equals `c697fac..9ce64e0`).
- `sha256sum` on both new GLBs = manifest/provenance/notices/spec; file sizes 166,084 / 79,580.
- `node scripts/verify-assets.mjs` → exit 0: 76 files, 16,750,970 B, effective 20,719,182, absolute 24,718,396, net +226,092, foliage 409,300/409,300, props 87,820/87,820.
- Negative mutations on a disposable copy: re-added paddock file (4 specific FAILs), notices mention (FAIL), hash tamper (FAIL), empty/unrecorded `hiddenMaterials` (FAIL ×2); clean copy passes.
- `node --test scripts/test-prepare-glb-foliage-props.mjs scripts/test-canopy-probe.mjs` → **39/39**.
- Targeted vitest (foliage/glbModels/canopyComposite/assetManifest/renderStats) → **84/84**.
- `npx pnpm check` → **exit 0** (format, lint, typecheck, tests, build; `docs:check` 118 docs / 920 links / 0 warnings).
- Container: cold `podman compose up --build -d`; health/web 200s; room WS welcome; migrate "Local schema verification passed"; `--profile test run --rm check` exit 0; `smoke` exit 0; `down`.
- Headless CDP re-measurement (Playwright Chromium, 1440×900 DPR 1, frozen clock 26.944444): fresh pages per tier → Low zero foliage/prop GLB requests, estBytes 144,354,004 exact; Medium+/Ultra estBytes 181,753,216 exact; counters within roster-driven offsets (M-2).
- `node scripts/render-stability-check.mjs --soak-minutes 0 --require-hardware` against the container app → **104/104 checks, 0 exceptions, exit 0**.
- Independent arithmetic: §4.4 coverage/card-edge/reach values; §4.11 draw-call and resource tables; §16 three-pass reconstruction of all four tiers (exact); benchmark medians recomputed from raw JSON (exact); hash-seeded golden values (test-pinned); `HIDDEN_CANOPY_MATERIALS`, envelope literals, capacities, budgets read line-by-line.
- Image inspection: paddock before, olive/fig/shrub close-ups (green + pink), procedural-near reference, default zoom High/Medium/Low/Ultra, walk-under set, opposite-direction shadow, low-sun judgement, mobile ES/EN, desktop EN; md5 uniqueness sweep; live screenshots (High + Low) of the container-served app.

## Security assessment

Clean. No auth, session, database, RLS, protocol, or server-authority surface is touched (diff excludes all of them); `PROTOCOL_VERSION` unchanged. Catalogue interaction stayed credential-free, read-only, HTTPS, exact-URL, redirect-refusing, externally cached, and bounded (two hero URLs + four authorized pre-screen URLs, one attempt each, dated rate-limit recording; stop-on-429 logic intact). No account/write/upload tool used; no secrets, tokens, machine paths, or personal downloader data in provenance/notices/logs (scanned); `downloadUrls` are inert manifest data never fetched (live network logs show only same-origin requests); production bundle free of debug markers and provider calls. Client-supplied identity/positions/economy: untouched.

## Licensing / intake assessment

Both shipped models are CC0-1.0 Universal, `published`, AI-generated (`Claude Opus 5`), contributor `3dassets`, `attributionText: null` handled exactly (never invented), canonical pages + immutable CDN URLs recorded, dated 2026-12-10 per-asset rechecks, byte-identical derivatives with matching SHA-256, notices complete with retirement sentence naming the paddock slug, TASK-019 historical record preserved. Registry `agent-api` rules satisfied including the "prove canopies from received bytes" finding now durably recorded. No license claim exceeds what the records support.

## Performance assessment

Whole-frame counters verified authentic (to-the-unit three-pass reconstruction) and inside §16 caps; draw calls inside caps; textures/resources inside bounds and stable; Low tier untouched (procedural-only, zero foliage/prop GLB requests, baseline-exact in the reference state); matched hardware benchmarks show worst regression +0.40 ms against a +4.5 ms allowance with Medium at 35.0 FPS; zero console errors across the six benchmark runs; no per-frame React state, Box3, clone, or upload in the composite path. Residual concern is bookkeeping, not behaviour: caps have zero headroom and depend on the reference room state (M-2).

## Visual-fit assessment (user-reported defect)

**Resolved.** At the ~2 m character-relative crop the olive and fig crowns read as layered leaves: thousands of alpha-tested leaf cards across four shells around smooth opaque cores, over genuinely textured trunks grounded on the grass plane; the flat-faceted paddock silhouette is gone and the close-up images are clearly distinct from `paddock-closeup-before.png` (blob) and richer than the procedural-near reference at the same framing. Cutout shadows dapple the ground from both camera directions with no rectangle/halo/double-shadow; low-sun shows no billboard dominance; walk-under passes with the kerb hidden (live-verified); the shrub composite preserves the pink identity; default-zoom and mobile views show no regression. The gate outcomes (PASS/PASS/PASS after the single pre-authorized §13.6 remedy) are ones I confirm. Caveats: several wide-shot captures predate the remedy (M-3) and the DEV-probe close-ups are missing (L-7) — evidence hygiene, not look quality.

## Documentation impact assessment

§14 was largely honored: every listed technical/game/root doc received substantive TASK-024 content, the durable canopy-texture + composite-technique guidance is correct in `assets-licensing.md`, species wording in `world.md`/`art-bible.md` matches the hybrid technique (no "textured GLB canopy" claim), and the inventory sentences are current. However the same documents retain the stale/contradictory passages enumerated in D-1, the §16 three-pass lesson is missing from `rendering-performance.md`, and the task records were not finalized. `docs:check` passing (118 docs, 0 warnings) does not catch content staleness.

## Required actions before approval

1. Finalize all pending/stale records (D-1): provenance `visualFit` blocks, evidence §2.2/§9, assets-licensing visible-mesh cell, rendering-performance caps table + PENDING line + reconciled TASK-025 interim note + the §16 three-pass counting lesson, testing.md deferred line/supersession pointers, art-bible Instancing/Shrub rows, task-record doc-status fields.
2. Run and commit the AC-14 missing drills (mid-play crossing block per model, delayed-materials run, restore sequences) with frames + request/console logs in `docs/reviews/TASK-024/blocked/`.
3. Run and commit lifecycle evidence (`counters/lifecycle.json`, `probe-cycles.json`, `transient.json` or equivalent) covering 20 swaps / 10 probe cycles / 5 remounts / context loss, then align the task record's claims (E-2).
4. Add the `InstancedGLB` zero-batch/one-batch test for the hidden mechanism (M-1).
5. Re-capture (or explicitly label) the default-zoom/manual/shadow-default images post-remedy; add the DEV-probe per-model close-ups; replace the duplicated `shadow-default-high.png` (M-3, L-1, L-7).
6. Record raw probe JSON for the six §2.3 files (or amend AC-01 acceptance with a pointer to equivalent committed data) (M-4).
7. Note the −7,626 diagnostic state in evidence, add the two missing AC-28 hand-off values, disposition the four TASK-025 follow-ups, and add roadmap row/marking per §14 (M-2, L-3, M-5, L-5).
8. Re-run `npx pnpm check` (docs/format included) after the record fixes; no product-code change is expected to be needed.

## Explicit defect statement

The user-reported defect — broadleaf near-LOD trees rendering as flat faceted green blobs at close
zoom — **is resolved by this branch**: the blobby paddock model is retired from the shipped product,
the seven broadleaf placements render textured olive/fig trunks with deterministic four-shell
LeafSet001 leaf-card composites, and the reviewer confirmed the leaf read in committed close-up
captures and in a live capture of the container-served app. Approval is withheld solely for the
evidence/documentation gaps above.

---

# Re-review round 2 — fix round and production-code delta

> **Reviewer:** `qwen3.8-flash#xhigh` (independent re-review)
> **Head reviewed:** `7d85545` (branch `feature/glb-broadleaf-hero`, worktree `/tmp/opencode/task024`)
> **Range:** `ce1bd33..7d85545` (review commit `2f295d0`, `318bdee` tests, `5eacd5a` production
> fixes, `c2e78c5` evidence, `9766398` records, `7d85545` §16 correction + TASK-026 record)
> **Date:** 2026-12-10

## Verdict

**APPROVED.** The round-1 blocking items are genuinely closed, and — the actual gate — **the
production-code delta is safe to ship**. The delta is small, local, and strictly improves the
section 4.10 readiness semantics that TASK-014/TASK-019 established; I verified it by reading the
code, by re-running the TASK-014 render-stability harness with `--adapter-cycle` on the final build,
and by re-measuring the frozen counters myself. No new findings at High or Medium. Three Low
observations and two Orchestrator-owned follow-ups are listed at the end; none blocks.

## A. Production-code delta (`ce1bd33..7d85545`, 8 files)

### A.1 Trunk gating, committed-state readiness, no synchronous hide — **verified**

- `GLBFoliage.tsx:105` gates tree trunk placements with
  `nearTrees.has(key) && (!isCompositeModel(model) || readyModels.has(model))`; bushes with
  `nearBushes.has(index) && readyModels.has(BUSH_MODEL_KEY)` (`:124`). The cherry keeps its
  pre-existing `near`-only semantics (`isCompositeModel` is false for it), so mid/far, the two
  cherry placements, and every procedural path behave exactly as before.
- `Foliage.tsx:333-355` now reads the **committed** `readyModels` state inside `writeFoliage`
  (dependency added at `:355`) instead of the mutable ref, and `handleModelReady`
  (`Foliage.tsx:363-374`) no longer rewrites the procedural batches synchronously — the removal
  happens in the `readyModels` layout effect (`:427-432`) in the same commit that activates the
  trunk placements and writes the composite instances. That closes the round-1 gap: previously the
  procedural canopy could be hidden one commit before its replacement existed (a canopyless-trunk
  window), and before the gating a trunk could be painted one passive effect before its canopy.
- **Hot path:** `useFrame` (`Foliage.tsx:419-443`) is unchanged in shape — 4 Hz sampling,
  `levelsRef` write, guarded `setNearSelection` (identity-preserving when unchanged), and instance
  writes only. No state write was added to the render loop; `writeFoliage` identity changes only on
  readiness/tier/material changes, and the new layout effect (`:418-421`) fires at that rate, not
  per frame. Each readiness flip now performs at most two bounded batch rewrites (the
  `[writeFoliage]` effect and the `[readyModels, writeFoliage]` effect) — a few hundred matrix
  writes, no allocation growth.
- The `readyModelsRef` remains only for the `handleModelReady` dedupe and the effect's sync, and is
  no longer read for any render decision (see L-2).

### A.2 Mounted-children signal, no mount-time level reset, TASK-014 contract — **verified**

- `ModelPresence` (`GLBFoliage.tsx:52-77`) is a null-rendering child inside the staged subtree; its
  effect publishes mount/unmount into a separate `mounted` set, and readiness requires
  `parsed && mounted && (!composite || materialsReady)` (`:194-203`). This is the correct
  StrictMode-safe design: two `useState` sets (`parsed`, `mounted`) with idempotent
  has-guarded updaters mean the dev double-invoke converges to mounted, and there is **no
  infinite-suspense path** — nothing in the mount/unmount chain re-arms a fetch or re-suspends;
  unmount only demotes readiness (procedural restored, trunk inactive, composite cleared).
- `Foliage.tsx:410-421` splits the old combined effect: mount-only assignment of
  `initialLevels` (guarded by the stable `initialLevels` identity, using `writeFoliageRef`) versus
  a rewrite on writer change using the **current** `levelsRef`. This removes the real defect the
  drills exposed: re-running the old effect on a `writeFoliage` identity change reset sampled LOD
  to the mount-time tier for up to one 4 Hz sample, submitting stale procedural instances alongside
  ready trunks and composites. No new oscillation is introduced — the 4 Hz sampler and the
  two-unit hysteresis are untouched and `glbModels.test.ts`/`foliage.test.ts` still pin
  `[10,20]/[15,30]/[20,40]/[25,50]`, the cadence, and the no-oscillation property.
- **TASK-014 contract re-run by me on the final build:**
  `node scripts/render-stability-check.mjs --url http://localhost:5173/ --soak-minutes 0
--require-hardware --adapter-cycle` → **107/107 checks passed, 0 failed, 0 page errors**,
  exit 1 solely because the harness fails on any browser exception. The 3 exceptions are the
  documented pre-existing React 19/R3F `removeChild` exception on the deliberate adapter remount
  path (`docs/technical/rendering-performance.md:762`; TASK-019's own committed
  `docs/reviews/TASK-019/lifecycle.json` records the identical signature — 107 checks, 107 passed,
  3 browser exceptions). Per-tier context loss/restore checks (`loss-hidden`,
  `loss-non-black`, `loss-sky-fallback`, `loss-hud-live`, `context-restore-available`), the three
  adapter remount checks, and the re-suspension checks all passed with canvas identity advancing
  `check-canvas-1 → 2 → 3 → 4`. The committed lifecycle run additionally records
  6/6 remounts, 28 re-suspension samples, and context restoration with **zero** per-placement
  invariant violations, and its `consoleErrors` list contains the same `removeChild` exception, so
  the pre-existing condition is disclosed in the evidence rather than hidden.

### A.3 `forgetFailedAsset` — **verified, cannot create a retry storm**

- `useAssetGLTF.ts:189-198` clears only the suspense-cache entry for the failed path; it is called
  exclusively from `handleError` (`GLBFoliage.tsx:127-140`), which is `AssetBoundary`'s
  `onError`/`componentDidCatch` — i.e. after the boundary has already caught and rendered its
  `null` fallback. No timer, no per-frame call, no effect that re-arms a fetch: the entry is
  merely no longer poisoned, so the **next explicit remount** (tier crossing, `resetKey` change,
  page reload) fetches once.
- Blocked-asset guarantees preserved: the committed drill report records exactly
  `requests.total = 2` with one failed/blocked attempt per model per drill (initial success plus
  the blocked attempt) and no further requests during restore crossings; the corrupt-response
  frames remain; the LOD/tier drills show the placement on its whole procedural subtree for the
  entire blocked window, then re-staging after the explicit remount. My own live measurement on the
  final build confirms the Low contract: zero foliage/prop GLB requests (`glbRequests` at Low =
  bench/characters/animations only).

### A.4 DEV probe changes — **DEV-only, no production impact**

`AssetProbe.tsx` adds `shrubCompositePlacement` and moves `PROBE_FIG_ANCHOR` to `[6.6, -0.4]` so the
fig no longer overlaps the shrub and lamp probes, and the probe readiness set now includes
`shrubClump`. The file is reachable only through `App.tsx`'s
`import.meta.env.DEV && ?assetProbe=1` lazy branch; the production bundle scan in the container gate
shows no `assetProbe`/`debugFps`/registry markers. One DEV-only nuance (documented in evidence §9
item 8): the probe scene has no procedural fallback, so during the material-staging window a probe
trunk can appear without its canopy; it does not touch the plaza contract.

### A.5 "Steady-state counters unchanged" — **verified by my own fresh-page measurement**

Final container build, fresh page per tier, `?debugFps=1`, clock frozen at 26.944444 s, 1440×900
CSS, DPR 1, renderer `ANGLE (Intel, Mesa Intel(R) Graphics (RPL-S), OpenGL ES 3.2)`, `1 en línea`:

| Tier   | calls | triangles | geometries | textures | scene-attached bytes | Recorded snapshot      | Match |
| ------ | ----: | --------: | ---------: | -------: | -------------------: | ---------------------- | ----- |
| Low    |   942 |   177,654 |        627 |       71 |          144,354,004 | 942 / 177,654 / same B | exact |
| Medium | 1,507 | 1,026,143 |        564 |      141 |          181,753,216 | 1,507 / 1,026,143      | exact |
| High   | 1,503 | 1,034,949 |        564 |      141 |          181,753,216 | 1,503 / 1,034,949      | exact |
| Ultra  | 1,500 | 1,041,475 |        564 |      141 |          181,753,216 | 1,500 / 1,041,475      | exact |

Console during measurement: only the two pre-existing dev-harness warnings (duplicate-key with the
tier name, synchronous-unmount) that the baseline snapshots already contain. No new error class.

## B. Round-1 blocking items — closure check

| Item      | Round-1 finding                                          | Round-2 status                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| --------- | -------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| D-1       | Shipped-state records contradicted the build             | **Closed.** No `PENDING Phase B`/`deferred` prose remains in the touched docs; `evidence.md` §2.2 shows olive visible 150 / hidden `leaf` 1,580 + `stone` 252; §2.4 now records the wasted `concrete` upload as a **finding**; `asset-provenance.json` `visualFit` blocks are `accepted` with captures/references/remedy copied from the selection; `rendering-performance.md:508` reconciles the TASK-025 interim note to the shipped state, `:938-940` carries the §16 three-pass caps **with** measured counters, `:948` marks the two-pass table superseded, `:953` states the durable three-pass counting lesson, `:969-974` the TASK-019 delta and zero-headroom notes; `assets-licensing.md:230` lists `stone` as hidden; `art-bible.md:93` records the shrub composite and `:96` the six-texture reality; `roadmap.md:34` adds the grouped PR row; `grep -rn 7,626 docs` now yields only withdrawal contexts (spec §16 Correction, evidence §8.2, §9). |
| E-1       | AC-14 drills incomplete                                  | **Closed.** `blocked/report.json`: 9 drills — per model a mid-play **tier** crossing (Low→tier with the URL blocked) and a mid-play **LOD** crossing (real crossing recorded via `nearAtOut`/`nearAtIn`/`crossedIn`, e.g. fig `south-west`, olive `west-2`/`east-2`), plus a delayed-staged-materials run, each with restore sequences; **9/9 PASS, 0 violations, 0 staging-overlap**, 1 cherry `glb-overlap` sample; 26 frames committed (my round-1 note said 21 — the JSON records 26, immaterial). I viewed `oliveTree-tiercross-block-2.png` (blocked olives procedural while fig/cherry/bushes stay GLB+composite) and `delayed-materials-staging.png` (all composite placements procedural, no trunk ahead of canopy).                                                                                                                                                                                                                                  |
| E-2       | Lifecycle evidence missing while the record claimed PASS | **Closed.** `counters/lifecycle.json` (20 swaps, 6/6 remounts, re-suspension, context loss/restore; **0 violations**, `rosterIndependentStable: true`, `sameCanvasVisible: true`, caps table), `probe-cycles.json` (10 cycles, 0 violations), `transient.json` (peak 181,753,216 B within bounds). Whole-frame per-swap growth is disclosed rather than smoothed (see the TASK-026 judgment below).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| M-1       | AC-05 batch test absent                                  | **Closed.** `InstancedGLB.test.ts` has the 6 claimed cases (zero batches/clones/depth for hidden, the fig/shrub rule, non-composite models have no hidden set, exactly one batch per geometry+material+role with the shadow-role and dedupe checks, preserve role keeps the raw source, MASK gets one shared depth material); `buildResources` export is documented as test-only. Targeted Vitest: 6 files / **91 tests pass**.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| M-2       | Zero-headroom caps + uncited −7,626                      | **Closed.** `counters/composite-disabled-diagnostic.json` measures cards ×3 / cores ×2 passes with −10,480 / −24,256 / −30,520 per tier and "before" values equal to the recorded snapshots; spec §16 now carries a dated Correction withdrawing the −7,626 citation and pointing at that artifact; evidence §9 item 4 states the same. The zero-headroom rationale is in evidence §8.2 and rendering-performance's honest notes.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| M-3       | Post-remedy re-captures                                  | **Closed.** `recapture-report.json` records the four default-zoom frames (HUD hidden, frozen 26.944444) and seven manual frames **with `hudVisible: true`**; I inspected `desktop-en-high.png` (English copy, no kerb rings) and cropped `after-default-high.png` (no stones at the north-east trunk base); md5 uniqueness sweep shows no duplicate among `after-default-high` / `shadow-default-high` / `closeup-west-1` (the round-1 duplicate is gone). `framing-report.json` records the camera override (framing, zoom, avatar position) for the four shadow captures and `mid10m-shrub`.                                                                                                                                                                                                                                                                                                                                                                 |
| M-4       | Raw probe JSON                                           | **Closed.** `probe/raw-probe.json`: I compared all six files against §2.3/§2.4 — every median/p90/max/over-0.5 value matches exactly (e.g. olive `leaf` 0.504/0.705/0.796/828; paddock `green` 0.706/0.961/1.073/240; shrub `grass` 0.345/0.415/0.466/0), with honest `pass: false` canopy verdicts for all six.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| M-5       | TASK-025 follow-ups                                      | **Closed.** evidence §11 dispositions all four, including the paddock-reachability item now moot by retirement.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| L-1 … L-8 | Hygiene items                                            | **Closed** as reported (duplicate replaced; AC-28 values in §12; TASK-023 record prose now "Complete"; roadmap row; golden-angle coupling test guarding the duplicated literal; probe close-ups + shrub 10 m crop; console-error disclosure in §8.2).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |

## C. Gates re-run on the final tree

- `node scripts/verify-assets.mjs` → exit 0, **76 files / 16,750,970 B**, net +226,092 B, foliage
  409,300/409,300, props 87,820/87,820.
- `node --test scripts/test-prepare-glb-foliage-props.mjs scripts/test-canopy-probe.mjs` →
  **39/39**.
- Targeted Vitest (foliage, glbModels, canopyComposite, **InstancedGLB**, assetManifest,
  renderStats) → **6 files / 91 tests** pass; full web suite 27 files pass.
- `npx pnpm check` → **exit 0**; `docs:check` **OK (120 docs, 934 internal links, 27 external links
  skipped, 0 warnings)**; Prettier "All matched files use Prettier code style!".
- `node scripts/check-docs.mjs` directly → same 120/0.
- Container: `up --build -d` (web 200, API/game-server health 200) → `--profile test run --rm
check` **exit 0** → `--profile test run --rm smoke` **exit 0** (seat, collision, action
  rate-limits) → `podman compose down` (no `-v`), exit 0.
- Render-stability harness with `--adapter-cycle` → 107/107 checks (exit 1 only on the documented
  pre-existing 3 `removeChild` exceptions, same signature as TASK-019's committed record).
- My own live counter measurement (§A.5) and swap attribution run (§D).

## D. Disclosed non-blocking items — judgment

- **Pre-existing per-swap growth → TASK-026.** Record exists (`docs/tasks/TASK-026.md`, draft,
  queued) and is honestly scoped: it names the measured steps (+3/+5 calls, +1,456/+2,208 triangles,
  +1 texture), attributes them to the tier-keyed lamp remount, keeps foliage behavior out of scope,
  and openly asks whether TASK-019's flat numbers were measured differently. I re-verified the
  attribution independently with my own plain driver (no monkeypatch): branch HEAD and base
  `6a1991e` produce **identical** steps (`948/180,566 → 951/182,022 → 954/183,478` on Low, +1
  texture per swap), while each build's idle High equals its own recorded snapshot
  (branch 1,503/1,034,949/181,753,216; base 1,506/1,018,319/178,957,012). So the growth is
  genuinely not a TASK-024 regression, and TASK-024's evidence reports rather than smooths it.
- **Olive `concrete` wasted upload after the remedy.** Correctly recorded as a finding (evidence
  §2.4, §9 item 6; rendering-performance honest notes; assets-licensing pointer). Fixing it needs
  shared-loader work that §7 explicitly keeps untouched; deferral is the right call.
- **Cherry `glb-overlap`.** 1 sample across the drill matrix; pre-existing non-composite behavior,
  correctly classified separately rather than as a violation.

## Findings (all Low; none blocks)

- **L-1** `Foliage.tsx:418-421` + `:427-432`: a readiness flip now triggers two bounded
  `writeFoliage` passes (the writer-identity effect and the readiness effect). Correct and cheap,
  but the duplication is invisible to a future reader; a comment noting the intended double-write
  (or dropping the writer-identity effect's write when `readyModels` changed in the same commit)
  would be tidier.
- **L-2** `readyModelsRef` (`Foliage.tsx:226`) is now bookkeeping only for the dedupe guard. Since
  it is updated ahead of committed state, a future edit that reads it for a render decision would
  silently reintroduce the round-1 window. Consider a comment marking it as non-authoritative.
- **L-3** During the staged-material delay the procedural cards render with the fallback opaque
  material (visible as pale cross quads in `delayed-materials-staging.png`), a pre-existing
  TASK-019 staging appearance that the drill frames now expose. Worth one sentence in evidence §8.4
  so a later reader does not misread it as a composite defect.
- **O-1 (Orchestrator)** `docs/tasks/TASK-024.md:124` and `docs/tasks/TASK-023.md:142` still say
  "Pending" in the `## Review` sections; round 2 is now complete (APPROVED) and those
  Orchestrator-owned sections need finalizing, together with the PR body.
- **O-2 (Orchestrator)** TASK-021's baseline amendment must consume the §16 three-pass caps, the
  measured counters, and the 76-file inventory; `docs/specs/TASK-024-hybrid-foliage.md:1813-1818`
  and evidence §12 are the hand-off source.

## Round-1 blocking items — explicit statement

Every round-1 blocking item (**D-1**, **E-1**, **E-2**) is genuinely closed, verified by reading
the committed artifacts and by re-running the gates, not by accepting the fix report. The
Medium/Low items (M-1…M-5, L-1…L-8) are closed as well.

## Production-code delta — explicit shipping statement

**Safe to ship.** The delta changes only _when_ things become visible so that trunk batch,
composite instances, and procedural removal commit together; it removes two real invariant windows
(canopyless trunk, stale-level double geometry) and one permanent-stickiness bug (cached failed
load). It preserves the TASK-014 render-stability contract (107/107 checks with adapter cycling,
identical pre-existing exception signature to TASK-019), the Low zero-request contract, the LOD
thresholds/cadence/hysteresis, and the steady-state counters to the unit. No security, licensing,
cost, or server-authority surface is touched. The grouped PR is ready for your final review and
merge; nothing was committed or merged by this re-review.
