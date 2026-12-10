# TASK-025 — Interim hotfix: broadleaf near LOD back to procedural leaf cards

## Status

implementing — user-approved 2026-12-10 as an interim fix while TASK-024 (hybrid foliage) is
specced/built. Mechanical, fully specified change → Implementer dispatched directly from this
record (no separate spec file; this record's scope IS the spec) at `deepseek-v4.1-flash#low`
per the approved mechanical-batch fallback. Worktree:
`/var/home/raultorraco/.local/share/opencode/worktree/4b30af/simsis-hotfix`, branch
`fix/paddock-procedural-interim` from `main` @ `6a1991e`.

## Goal

`main` currently renders the seven broadleaf near-LOD trees as the untextured flat-facet
paddock GLB blob the user reported. Until the hybrid composite ships, broadleaf near
placements must fall back to the procedural textured leaf-card + core path (TASK-016-era
look, already budget-measured and leafier), while the two cherry GLB placements and all
mid/far behavior remain exactly as shipped.

## Scope (locked, mechanical)

- In the near-LOD model mapping (`apps/web/src/game/scene/glbModels.ts` and its use in
  `scene/GLBFoliage.tsx`): remove the `paddockTree` broadleaf near substitution so all seven
  broadleaf placements keep procedural near geometry at every tier. No other mapping change —
  `cherryBlossom` near placements, shrub GLB, props, LOD thresholds, hysteresis, cadence all
  unchanged.
- Resulting behavior: `paddock-tree.glb` is never requested at runtime; the asset file,
  manifest entry, notices, and verifier inventory stay UNCHANGED (75 files / 16,524,878 B) —
  deliberately no retirement (TASK-024 may reuse the trunk).
- Tests: update `glbModels.test.ts` near-count fixtures (GLB near trees = 2 cherry on
  Medium/High/Ultra; 0 on Low; broadleaf near = procedural), `foliage.test.ts` partition
  expectations if affected; keep all other suites green.
- Docs: one honest "interim" note in `docs/technical/rendering-performance.md` +
  `docs/game/roadmap.md` asset-pipeline row and a current-build sentence in
  `docs/game/world.md`/`art-bible.md` broadleaf wording (procedural cards until TASK-024);
  task record + `docs/reviews/TASK-025/` evidence.

## Out of scope

Anything beyond the mapping + fixtures + doc sentences: no asset changes, no verifier changes,
no cherry changes, no new intake, no hybrid work.

## Constraints

- No dependency/lockfile/container changes; zero cost; same-origin only.
- Budgets: counters must return to procedural-near numbers and stay within the existing
  TASK-019 hard caps (Low exactly 942 calls / 177,654 tris; Medium <= 1,649 / 1,028,193;
  High <= 1,650 / 1,029,753; Ultra <= 1,650 / 1,029,749). Full matched benchmark is NOT
  required because this restores the already-measured TASK-016-era near path; one 30-second
  Medium sanity capture + snapshots per tier are required evidence.
- Close-up screenshot beside one broadleaf tree (High, 1440x900) showing textured cards
  instead of facets, as the user-visible acceptance signal.

## Dependencies

- TASK-019 (`6a1991e`). Superseded per-placement by TASK-024 when that group PR lands.

## Spec

- This record is the specification (mechanical batch).

## Documentation impact

- Required: yes
- Spec section: this record (Scope + Constraints)
- Docs updated/verified: rendering-performance, roadmap, world.md, art-bible.md, this record,
  `docs/reviews/TASK-025/`
- Evidence: `npx pnpm docs:check` passed; see
  [`docs/reviews/TASK-025/evidence.md`](../reviews/TASK-025/evidence.md)
- Reviewer result: pending

## Implementation

Implemented on `fix/paddock-procedural-interim` (worktree
`/var/home/raultorraco/.local/share/opencode/worktree/4b30af/simsis-hotfix`).

- `apps/web/src/game/scene/glbModels.ts`: `TREE_MODEL_MAP` keeps only `cherry-west` and
  `south-center`; every broadleaf key now resolves to no near GLB. The `paddockTree` source
  bounds, fit, palette roles, and capacity stay authored for TASK-024.
- `apps/web/src/game/scene/GLBFoliage.tsx`: mounts only `cherryBlossom` and `shrubClump`; the
  paddock path is not in `MODEL_PATHS`/`MODELS`, so `StagedGLB` never requests it. No LOD,
  hysteresis, cadence, cherry, shrub, prop, asset, manifest, notice, or verifier change.
- `apps/web/src/game/scene/glbModels.test.ts`: fixtures assert two cherry GLB near trees on
  Medium/High/Ultra, zero on Low, and broadleaf near = procedural everywhere; cherry §4.4
  heights retained and broadleaf has no GLB height.
- Docs: rendering-performance interim note, roadmap asset-pipeline row, world.md and
  art-bible.md current-build broadleaf wording.

Evidence: [`docs/reviews/TASK-025/evidence.md`](../reviews/TASK-025/evidence.md).

## Review

Pending. Light independent pass (mapping diff + fixtures + counters + one screenshot).

## Verification

Passed. Targeted vitest 3 files / 53 tests; `node scripts/verify-assets.mjs` still 75 files /
16,524,878 B; `npx pnpm check` green; container smoke green; frozen counters inside the TASK-019
caps (Low exactly 942 / 177,654, Medium 1,293 / 1,013,447, High 1,484 / 1,021,187, Ultra 1,501 /
1,019,211 with no remote guest); Medium 30 s sanity 46.6 avg FPS; network log shows zero
`paddock-tree.glb` requests. Details and captures in
[`docs/reviews/TASK-025/evidence.md`](../reviews/TASK-025/evidence.md).

## Open questions / blockers

- None. Merge this BEFORE the TASK-023/024 group PR; the group branch rebases over it and
  TASK-024's mapping restores GLB trunks with the composite canopy.
