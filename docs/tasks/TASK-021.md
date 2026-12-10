# TASK-021 — Realistic ground and road modules (visual realism, phase 2 of 3)

## Status

**REJECTED at visual-fit after the user-approved Amendment 2 pass; ground modules reverted.** The
branch keeps the retained flat-road composition. Spec:
`docs/specs/TASK-021-ground-modules.md` (28 acceptance criteria, §14, §15 Amendments 1–2).
Branch: `feature/glb-ground-modules` (cut fresh from `main` @ `e6c3285`; local only, not pushed).

The implementation passed intake, unit tests, type checks, builds, frozen counters, and the matched
AC-20 matrix. It failed the AC-23 visual-fit gate twice: first at `91cd26d`, then after Amendment 2.
Section 15.9 F therefore reverts the modules and records the rejection; the merged canopy work is
untouched.

## Goal

Second phase of the user-approved 2026-12-09 visual-realism direction: replace flat plane-based
ground detailing with kerbed road/sidewalk modules from the 3dassets.dev CC0 catalogue, keeping
photographic WebP tiling where planes stay.

## Scope

- Curated GLB ground/road/sidewalk modules through the TASK-019 intake pipeline.
- Additive mount over the retained roads; walkability and colliders unchanged.
- No runtime third-party network; same-origin derivatives only.

## Out of scope

- Building replacement and plaza re-layout (TASK-022), terrain heightmaps, characters and props.

## Constraints

- Zero cost, no new dependency, CC0 only, published-only, quantization/WebP extensions only.
- Zero cost and no runtime third-party request; static same-origin assets.
- All artifacts in English; no gameplay/protocol changes.

## Dependencies

- TASK-019 merged (`6a1991e`): intake pipeline, `StagedGLB`/`InstancedGLB`, verifier support,
  benchmark methodology.
- TASK-023/024 merged (`e6c3285`): baseline refresh consumed by §15.1.

## Spec

- `docs/specs/TASK-021-ground-modules.md` — approved 2026-12-09, amended 2026-12-10 (§15).

## Documentation impact

- Required: yes for the attempted implementation; the revert restores the pre-task game/technical
  documents to their `e6c3285` state.
- Final docs changed: `docs/tasks/TASK-021.md` (this record),
  `docs/reviews/TASK-021/**` (intake, rejection, Amendment 2 captures, benchmarks, counters,
  container record), `docs/specs/TASK-021-ground-modules.md` (§15 amendments),
  `scripts/verify-assets.mjs` (branch-cut baseline constants only).
- Reverted to the pre-task state: `docs/game/world.md`, `docs/game/art-bible.md`,
  `docs/game/roadmap.md`, `docs/technical/assets-licensing.md`,
  `docs/technical/rendering-performance.md`, `docs/technical/testing.md`, `THIRD_PARTY_NOTICES.md`.
- Never touched: `docs/art-direction.md`, `LIFE_SIMULATOR_AI_ARCHITECTURE.md`,
  `docs/reference/**`, ADRs, templates.

## Implementation

The implementation existed in two local commits and was reverted by the final commit:

1. `4987e70` — intake, `groundModules.ts`, `GroundModules.tsx`, `InstancedGLB` roles prop,
   `DistantScene` mount, manifest/verifier/notices updates, tests, evidence.
2. `91cd26d` — AC-23 rejection evidence.
3. Amendment 2 (uncommitted until the revert) — warm `concrete` factor patch, corridor markings,
   2 mm butt joints, junction corner infill, fresh captures.

**Final branch state:** no module code, no module assets, no manifest entries, no probe staging.
`DistantScene`, `InstancedGLB`, `glbModels`, and the game/technical docs are restored to `e6c3285`.
The opt-in intake tooling (`scripts/prepare-glb-ground-modules.mjs` and its offline test) stays as
the recorded procedure; it is not imported by the app, build, CI, container, or smoke tests.

## Review

Reviewer to confirm the recorded rejection and the flat-road revert. No acceptance is claimed.

## Verification

Commands run on 2026-12-10, results read from the actual output:

```sh
$ node scripts/verify-assets.mjs
76 files, 16750970 bytes total (effective cap 20945274 B; absolute cap 24718396 B; net +0 B of 4 MiB)
All checks passed.

$ node --test scripts/test-prepare-glb-ground-modules.mjs
19 tests, 19 pass, 0 fail

$ npx pnpm check
format:check, docs:check, lint, typecheck, test, build: all exit 0
```

### Amendment 2 result (§15.9 A–D)

- **A — palette:** `concrete` baseColorFactor `[0.64,0.63,0.6,1]` → `[0.69,0.57,0.4,1]`
  (`#d1d0cb` → `#d8c7aa`, toward `#d8c5aa`); same byte count, images/UVs/normals/other factors
  unchanged. **Pass at capture.**
- **B — markings:** the buried `render` mesh is not authored lane markings, so the runtime path was
  taken: one merged dash mesh at `+0.002` world Y reusing the retained dash material, clipped to
  the corridor. **Pass at capture.**
- **C — butt joints:** 2 mm one-sided overlap and 0.5 mm alternating lift. **Fail:** the source
  ends carry a ~4 mm × 2.6 mm chamfer, so the joint still renders as a 1 px bright ridge.
- **D — corner infill:** concrete pavement and kerb from the accepted material at the four junction
  quadrants; no carriageway, collider, or walkability change. **Pass at capture.**

A 10 mm diagnostic overlap removes the ridge but exceeds the §15.9 C cap, so it was not shipped.

### Historical evidence of the rejected line

- Intake accepted both models at scale `0.92` (120,200 B / 132,796 B; four §4.4.4 gates pass).
- Frozen counters: Low exact `942 / 177,654 / 144,354,004 B`; Medium `1,529 / 1,102,815`; High
  `1,525 / 1,111,621`; Ultra `1,522 / 1,118,147`; bytes `187,345,624 B`.
- Matched benchmarks: Medium 34.2 FPS after (baseline 35.0, Δ frame +0.67 ms); High Δ +1.41 ms;
  Ultra Δ +1.77 ms; Low 60.0 FPS with zero regression and zero ground-GLB requests.
- AC-15 and AC-19 drills were not run after the revert; AC-27 container evidence exists at
  `docs/reviews/TASK-021/container/container.md` and is superseded.

Full record: [`docs/reviews/TASK-021/evidence.md`](../reviews/TASK-021/evidence.md).

## Open questions / blockers

None for the branch: the task is recorded as rejected and reverted. A future attempt needs a new
user decision, because the source end-chamfer requires more than the 2 mm overlap cap to hide.
