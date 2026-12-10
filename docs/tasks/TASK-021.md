# TASK-021 — Realistic ground and road modules (visual realism, phase 2 of 3)

## Status

amended — implementation-ready. Spec approved by the Orchestrator 2026-12-09:
`docs/specs/TASK-021-ground-modules.md` (READY, 28 acceptance criteria, §14 complete), then
**§15 Amendment 1** (Orchestrator, 2026-12-10) refreshed the baseline after TASK-023/024 merged
(PR #11, `e6c3285`): 76 files / 16,750,970 B tree, three-pass frozen counters, recomputed AC-17/AC-18
caps, the 195,734,228 B enforced texture ceiling with 13,981,012 B headroom, the TASK-023 §4.9
hand-off (`east-2` fig clearance `0.266`), the `FOLIAGE_GROUND_SINK` rule, and the TASK-026
per-swap-churn exclusion. **§15 Amendment 2** (Orchestrator, 2026-12-10) records the AC-23 hero
rejection at `91cd26d` and the user-approved bounded remediation envelope (warm `concrete` material
factor, corridor lane markings, 1 mm joint stagger, junction corner infill), with a flat-road
revert as the exit rule if the recaptured hero still fails. Implementation follows §15 as an
overlay.
Branch: `feature/glb-ground-modules` (cut fresh from `main` @ `e6c3285`; the earlier PR #11 use of
that name was merged and its remote branch deleted).

Depends on TASK-019, **merged** as `6a1991e` (PR #9, CI green 2026-12-09). Baseline at cut: 75
files / 16,524,878 B; frozen counters Low 942 calls / 177,654 tris, Medium 1,513 / 1,020,307,
High 1,506 / 1,018,319, Ultra 1,503 / 1,019,235; Medium+ scene-attached texture estimate
178,957,012 B (`docs/reviews/TASK-019/`).

## Goal

Second phase of the user-approved 2026-12-09 visual-realism direction: replace flat plane-based
ground detailing (grass plane, plaza discs/rings, `PathSegment` strips, ±19.2 roads in
`DistantScene.tsx`) with realistic curated modules — kerbed road sections, sidewalks, paving
tiles with real curbs/level breaks — from the 3dassets.dev CC0 catalogue, keeping photographic
WebP tiling where planes stay.

## Scope

- Curated GLB ground/road/sidewalk modules (example candidates from discovery: Japanese Street
  Road Section 512 tris / 4×8 m, with-gully variant, park path/lawn tiles 72–180 tris) with the
  same intake pipeline established in TASK-019.
- Plaza apron, curb lines, sidewalk ring, and the two roads rebuilt from validated modules;
  UV/tiling and decal rules for seams; drainage/gully details where visible.
- Walkability unchanged: colliders and `isWalkable()` semantics must not change; visual level
  breaks are cosmetic unless the spec proves otherwise.

## Out of scope

- Building replacement and plaza re-layout (TASK-022). Terrain heightmap/displacement (none —
  the plaza stays flat). Characters, props, foliage (TASK-019).

## Constraints

- Zero cost; same intake/license/verifier rules as TASK-019 (`agent-api` class, per-asset CC0,
  published-only, quantization/webp extensions only, same-origin derivatives).
- Shipped-asset budget: shares the TASK-019 raised cap family — this task must record its own
  +4 MiB request or run inside TASK-019 leftover headroom; the spec decides with measurements.
- Ground is the largest on-screen surface: texture steady/transient caps re-derived; draw calls
  must not grow linearly with tile count (batching/merging required).
- All artifacts in English; no gameplay/protocol changes.

## Dependencies

- TASK-019 merged (`6a1991e`): agent-api intake pipeline (allowlisted downloader + structural
  validator), `StagedGLB`/`InstancedGLB` scene patterns, verifier support for quantized GLBs,
  benchmark methodology, and post-TASK-019 frozen counter baselines.

## Spec

- `docs/specs/TASK-021-ground-modules.md` — approved 2026-12-09, amended 2026-12-10 (§15).

## Documentation impact

- Required: yes
- Spec section: `docs/specs/TASK-021-ground-modules.md` §14
- Docs to update (from §14): `docs/technical/assets-licensing.md` (inventory + TASK-021 intake
  record), `docs/technical/rendering-performance.md` (additive composition, caps, benchmarks),
  `docs/technical/testing.md` (intake/visual-fit/benchmark commands), `docs/game/world.md`,
  `docs/game/art-bible.md`, `docs/game/roadmap.md`, `THIRD_PARTY_NOTICES.md`,
  `docs/tasks/TASK-021.md`, new `docs/reviews/TASK-021/**` evidence.
- Explicitly untouched: `docs/art-direction.md`, handbook, `docs/reference/**`, ADRs, templates,
  portal/README, TASK-016/017/018/019 records.
- Docs updated/verified: `assets-licensing.md`, `rendering-performance.md`, `testing.md`, `world.md`,
  `art-bible.md`, `roadmap.md`, `THIRD_PARTY_NOTICES.md`, this task record, and
  `docs/reviews/TASK-021/**`. No update needed: `art-direction.md`, `LIFE_SIMULATOR_AI_ARCHITECTURE.md`,
  `docs/reference/**`, ADRs, templates, README/portal.
- Evidence: [`docs/reviews/TASK-021/evidence.md`](../reviews/TASK-021/evidence.md) (intake, gates,
  counters, requests, benchmarks, limitations); `npx pnpm docs:check` OK (123 docs, 950 internal
  links, 0 warnings).
- Reviewer result: pending.

## Implementation

Implemented on `feature/glb-ground-modules` (cut from `e6c3285`, spec amendment `d9b5bf4`).

- **Intake.** Both approved 3dassets.dev CC0 models accepted at scale `0.92`:
  `streetRoadSection` 120,200 B (sha256 `ee30dbf2…0bda54b73`) and `streetRoadGully` 132,796 B
  (sha256 `bffefde2…8d318449`). Derivatives and provenance are in
  `docs/reviews/TASK-021/{source-selection,asset-provenance}.json`; the downloader is
  `scripts/prepare-glb-ground-modules.mjs` with an external cache, and the verifier ships them under
  `apps/web/public/assets/models/ground/`.
- **Runtime.** New `groundModules.ts` (50 locked placements, gully slots, measured offsets, role
  table, budgets) and `GroundModules.tsx` (tier-gated `StagedGLB` + `InstancedGLB` per model),
  mounted in `DistantScene` after the retained road/sidewalk meshes. `InstancedGLB` gained an
  additive `roles` prop; the TASK-019 default path is unchanged. Manifest entries, verifier
  re-baseline, `THIRD_PARTY_NOTICES.md`, the frozen walkability fixture, and the DEV probe staging
  are in the same change.
- **Composition.** Additive: no retained ground mesh/material/UV/transform is removed, hidden, or
  changed; a loading, failed, or blocked module leaves the current flat road. Low mounts no loader.
  Walkability/colliders are untouched.
- **Tests.** 19 offline intake tests, `groundModules.test.ts` (placements, offsets, roles, caps),
  manifest and walkability fixtures.

## Review

Pending.

## Verification

Commands run on 2026-12-10, results read from the actual output:

```sh
$ node scripts/verify-assets.mjs
78 files, 17003966 bytes total ...
    TASK-021 ground  252996 B / cap 252996
FAIL TASK-021 streetRoadSection: accepted model needs an explicit accepted visual-fit decision
FAIL TASK-021 streetRoadGully: accepted model needs an explicit accepted visual-fit decision
2 failure(s)

$ node --test scripts/test-prepare-glb-ground-modules.mjs
19 tests, 19 pass, 0 fail

$ npx pnpm check
format:check: All matched files use Prettier code style
docs:check: OK (123 docs, 950 internal links, 27 external skipped, 0 warnings)
lint: eslint . exit 0
typecheck: 6/6 turbo tasks successful
test: 332 web + 81 game-config + 21 validation tests passed
build: 3/3 turbo tasks successful
```

- **Frozen counters:** Low `942 / 177,654 / 144,354,004 B` exact; Medium `1,529 / 1,102,815`,
  High `1,525 / 1,111,621`, Ultra `1,522 / 1,118,147`, all equal to their re-derived three-pass caps.
  Bytes `187,345,624 B` below the `195,734,228 B` ceiling. Raw snapshots in
  `docs/reviews/TASK-021/counters/`.
- **Requests:** Low sends zero ground-GLB requests; Medium/Ultra request both modules.
- **Benchmarks:** Medium 34.2 FPS after (baseline 35.0, Δ frame +0.67 ms); High Δ +1.41 ms; Ultra
  Δ +1.77 ms; Low 60.0 FPS with Δ p50/p95 0.0. All AC-20 bounds pass. Raw JSON in
  `docs/reviews/TASK-021/benchmarks/`.
- **Visual-fit (AC-23): REJECTED.** The captured before/candidate pairs and close crops are in
  `docs/reviews/TASK-021/screenshots/`. The hero fails the seam, junction-cut-end, artifact, palette,
  and markings checks; the conditional gully shares those failures. The verdict is recorded in
  `source-selection.json` and `asset-provenance.json` (`visualFit.status: "rejected"`). This is why
  `verify-assets` still reports the two failures; the hero is mandatory, so the task is blocked.
- **Not run:** blocked/corrupt fallback drill (AC-15) and lifecycle (AC-19), because the hero
  rejection blocks the shippable configuration. Container check/smoke (AC-27) is owned by DevOps in
  parallel.

## Open questions / blockers

- **BLOCKED on AC-23.** The hero fails the visual-fit gate on visible seams, a junction-corner gap,
  lost lane markings, and a cool pavement palette. The Orchestrator must decide to fix those checks,
  replace the model, or restore the flat roads; no acceptance was recorded.
