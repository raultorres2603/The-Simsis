# TASK-019 — Realistic GLB foliage and park props (visual realism, phase 1 of 3)

## Status

in-review — Implementation complete on `feature/glb-foliage-props` (all seven assets accepted;
AC-1–25 + 27 pass, AC-26 unblocked by a user-approved one-line `compose.yaml` mount fix for the
pre-existing TASK-018 reference gap; container check exit 0). Reviewer dispatched 2026-12-09
(`qwen3.7-plus#max`). Spec: `docs/specs/TASK-019-glb-foliage-props.md` (READY, 27 acceptance
criteria, §14 complete). Branch cut from `main` @ `84855a8` (matches the spec's inspected commit;
live verifier passed at 68 files / 16,253,850 B at the cut).

## Goal

User request (2026-12-09): "proceed to update our game's look to have more realistic textures,
models, assets… trees need to have realistic foliage, also ground and buildings… everything must
<<<<<<< HEAD
have realistic looking." Phases 2 and 3 are tracked as TASK-021 (ground/roads) and TASK-022
=======
have realistic looking." Phases 2 and 3 are tracked as TASK-020 (ground/roads) and TASK-021
>>>>>>> 7b7096d3c8bb784a68aa1a3a74c569c447abbe24
(buildings). This phase replaces the procedural primitives used for trees, bushes, and selected
park furniture with curated CC0 GLB models from 3dassets.dev (the approved `agent-api` intake
class, ADR-0006), while keeping the warm late-afternoon palette, readable proportions, staged
fallbacks, and the existing LOD pipeline.

## Scope

- Curated intake of CC0 GLB models from 3dassets.dev into `apps/web/public/assets/models/`
  (immutable `cdnUrl`, one-time download to an external cache, structural validation, hashes,
  manifest/notes/verifier updates — per the registry in `docs/technical/assets-licensing.md`).
- Realistic trees: replace/augment the canopy-and-leaf-card system for the 9 authored placements
  in `apps/web/src/game/scene/foliage.ts` (cherry placements get blossoming GLB cherry models at
  the near LOD; existing cards/shells remain the far and fallback tier).
- Bushes/flower beds/shrub clumps: GLB variants where the spec proves visible benefit at
  isometric zoom.
- Selected park props: playground equipment and/or benches/lamps/bins from the City Park and
  Playground pack where they beat the current procedural photo-textured geometry, per a visual-fit
  gate (the pack is tagged stylized; procedural fallbacks stay authoritative on failure).
- Re-derived per-tier triangle and draw-call budgets with measurements (user-approved).

## Out of scope

<<<<<<< HEAD
- Ground/road geometry modules (TASK-021). Building replacement and re-layout (TASK-022).
=======
- Ground/road geometry modules (TASK-020). Building replacement and re-layout (TASK-021).
>>>>>>> 7b7096d3c8bb784a68aa1a3a74c569c447abbe24
- Character models/materials (canonical "Avoid"), avatars stay Mixamo.
- Runtime third-party URL loading (forbidden by policy); CDN mirroring; catalogue writes;
  account/upload tools on the MCP.
- New npm dependencies; KTX2/Basis/Draco/meshopt decoders (rejected workflows).
- Fountain water shader, sky dome, post-processing changes.

## Constraints

- Zero cost, no payment card, no paid service. Read-only 3dassets discovery tools only.
- Budget (user-approved 2026-12-09): shipped-asset absolute cap raised by 4,194,304 B to
  **24,718,396 bytes**, measured from the verified baseline at branch cut (68 files / 16,253,850 B;
  effective ceiling = baseline + 4 MiB). Per-file 5 MiB cap unchanged. Intake shortlist is well
  under budget (rough guide: 4 tree models ≈ 460 KB; a 15-prop park set ≈ 500 KB).
- Only assets with `status: published` and exact `license.slug: cc0-1.0`; preserve
  `license.attributionText` verbatim when present (none on current shortlist); record `aiGenerated`
  and extensions in provenance. Allowed GLB extensions: `KHR_mesh_quantization`, `EXT_texture_webp`
  (native in three.js `GLTFLoader`); any other extension stops intake.
- Performance: 60 fps target, DPR caps and tier system unchanged; Medium ≥ 30 FPS with
  TASK-016/017-precedent regression bounds; zero regression on Low; per-tier GLB-vs-card LOD
  counts stated as exact numbers in the spec; `useFrame` writes stay outside React state.
- Stability: keep `ParkedPBRMaterial`/`useAssetGLTF`/`AssetBoundary` staged-load and fallback
  rules; a failed GLB load must fall back to the current procedural tree, never blank the scene.
- Art direction: palette tints remain authoritative; `docs/art-direction.md` and the handbook are
  not edited (fidelity upgrade inside stylized realism, user-approved direction).
- i18n: no new user-facing copy expected; any addition goes through `@the-simsis/game-config`.
- All artifacts in English.

## Dependencies

- TASK-016/017 merged infrastructure (loader lifetime, verifier group caps, `propMaterials.ts`).
- TASK-018 asset-source registry (`agent-api` class for 3dassets.dev, ADR-0006).
<<<<<<< HEAD
- No blockers. Schedules the start of the phase-3 re-layout decisions in TASK-022.
=======
- No blockers. Schedules the start of the phase-3 re-layout decisions in TASK-021.
>>>>>>> 7b7096d3c8bb784a68aa1a3a74c569c447abbe24

## Spec

- `docs/specs/TASK-019-glb-foliage-props.md` — **approved 2026-12-09**, 27 acceptance criteria.
  Closed seven-asset intake (2 mandatory realistic hero trees: cherry-blossom 152,156 B / 2,294 tris
  and paddock 19,572 B / 348 tris; 5 conditional City Park models with an independent visual-fit
  gate and procedural fallback on rejection), exact 9-tree / 7-bush LOD mapping, Low stays
  procedural-only (zero regression), re-derived whole-frame caps (triangles
  177,654 / 1,028,193 / 1,029,753 / 1,029,749; calls 942 / 1,649 / 1,650 / 1,650; texture steady
  bound 196,782,804 B), byte caps (effective 20,448,154 B operative, absolute 24,718,396 B,
  all-accepted completion 75 files / 16,524,878 B), no AnimationMixer, no new dependencies.

## Documentation impact

- Required: yes
- Spec section: `docs/specs/TASK-019-glb-foliage-props.md` §14
- Docs to update (from §14): `docs/technical/assets-licensing.md` (inventory + TASK-019 intake
  record), `docs/technical/rendering-performance.md` (partition, derived/measured budgets, matched
  benchmark), `docs/technical/testing.md` (intake/unit/visual-fit/benchmark commands),
  `docs/game/world.md`, `docs/game/art-bible.md`, `docs/game/roadmap.md` (asset-pipeline row),
  `THIRD_PARTY_NOTICES.md`, `docs/tasks/TASK-019.md`, and new `docs/reviews/TASK-019/**` evidence
  (selection/provenance JSON, verify/intake logs, matched benchmark + snapshot JSON, lifecycle,
  blocked-asset drill, desktop/mobile ES+EN screenshots).
- Explicitly untouched: `docs/art-direction.md`, handbook, `docs/reference/**`, ADRs
  (ADR-0006 already governs this route), TASK-016/017/018 records, root/docs READMEs.
- Docs updated/verified: pending implementation
- Evidence: `npx pnpm docs:check` pending
- Reviewer result: pending

## Implementation

Complete (Implementer `deepseek-v4.1-flash#max`, 2026-12-09; report inline in the handoff). All
seven §4.1 assets passed dated recheck (`published`, `cc0-1.0`, `attributionText: null`,
quantization/webp only), structural intake, and the visual-fit gate — no conditional rejection.
7 GLBs vendored under `apps/web/public/assets/models/{foliage,props}/`; verifier: **75 files /
16,524,878 B** (effective 20,448,154 / absolute 24,718,396; foliage 183,208 / props 87,820).
Counters vs caps: Low exact 942/177,654; Medium 1,513/1,020,307; High 1,506/1,018,319;
Ultra 1,503/1,019,235 (all under caps; better than §4.8 expectations due to real prop savings and
receive-only roles). Matched Intel iGPU benchmarks: Medium 35.0 FPS avg (≥30), all deltas ≤ +1.1 ms
(Amendment-1 maxima +4.5), Low isolated matched pair improved (−0.5/−0.7/−0.5 ms) with all
contaminated runs disclosed. 15/15 intake tests, 60/60 targeted Vitest, full `pnpm test`/`check`,
`docs:check` 104 docs / 0 warnings, container cold start + smoke + (post-mount-fix) exact check
exit 0 (`docs/reviews/TASK-019/container-check.txt`). Limitations: all sources are `OPAQUE` — the
MASK cutout-shadow path ships unexercised; probe shadow captures 1248×681 vs 1440×900 matched; one
stale-inventory sentence corrected in `docs/game/characters.md`; `--tier all` absent from the
committed harness, four explicit tier runs used.

## Review

Round 1 (2026-12-09): **APPROVED** — Reviewer (`qwen3.7-plus#max`,
`docs/reviews/TASK-019/review.md`): 27/27 ACs pass from independent verification (own re-runs of
verify-assets 75 files / 16,524,878 B, 15/15 intake tests, 60/60 targeted Vitest, docs:check,
format:check; own GLB JSON-chunk parses and sha256 checks on all seven files; screenshot hash
comparison; runtime third-party and mixer greps; scope discipline vs §7 lists). Zero
Critical/High/Medium. Four Lows recorded as accepted nuances: probe viewport 1248×681 (covered by
separate 1440×900 manual QA), `--tier all` harness form absent (disclosed tooling deviation),
MASK cutout path ships unexercised (all sources OPAQUE), Low before/after screenshots identical
(correct zero-regression signal). Compose fix confirmed confined to the test-only check service.

## Verification

Pending. Required: `npx pnpm check`, `verify-assets`, intake tool tests, matched frame benchmark,
container cold start + smoke, manual desktop/mobile ES+EN visual pass with screenshots of near/far
LOD and a blocked-asset fallback drill.

## Open questions / blockers

- Visual fit of the stylized-tagged City Park props against photographic PBR surfaces — resolved by
  the spec's screenshot gate; procedural fallbacks stay if unfit.
- Exact per-tier GLB tree counts — resolved by measurement in the spec/implementation, bounded by
  the approved re-derived triangle budgets.
