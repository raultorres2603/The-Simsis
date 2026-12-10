# TASK-024 — Hybrid foliage: textured GLB trunks + composite leaf canopy

## Status

implementing (phase A) — spec approved by the Orchestrator 2026-12-10:
`docs/specs/TASK-024-hybrid-foliage.md` (READY, 28 acceptance criteria, 12 test scenarios,
§14 complete). Evidence-based decisions: olive `37095` primary trunk for the 4 open-grass
placements + fig `37096` variant for the 3 footprint-constrained ones (trunk mesh quality
table §4.2: textured `oak/wood` 512², smooth, UV present); vineyard olive `36824` rejected
(100% flat-shaded coarse trunk); paddock retired at last (superseded in ALL near placements);
canopies hidden statically, deterministic 4-drift LeafSet001 alpha-card composite per model
envelope; re-derived hard caps Ultra 1,033,231 tris (explicitly +3,482 over TASK-019's cap,
supersession recorded for TASK-021's amendment).
ENVIRONMENT SEQUENCING: phase A (intake/retire/scene/tests/docs draft) runs now; phase B
(counter snapshots, close-up gates, benchmarks, container, browser QA) is deferred until the
TASK-025 hotfix PR completes its container/browser usage and merges; the group branch then
rebases over main and resolves the one shared mapping surface in favor of TASK-024's
composite. Branch: `feature/glb-broadleaf-hero` (grouped with TASK-023; single PR).

## Goal

The 3DAssets.dev catalogue cannot supply a textured-canopy tree (TASK-023 §15.6 finding:
seven models parsed, zero textured/MASK canopies; accepted cherry reads well only via smooth
shading + drift density). Fix the user-reported broadleaf blob look by COMPOSITING, the
approved fallback: render selected CC0 GLB trees with their textured trunk/branch meshes and
replace the flat faceted canopy meshes with a procedural leaf-card composite built from
assets already shipped and licensed (LeafSet001 alpha WebP + `GREEN_CANOPIES`/palette roles +
existing card geometry from `foliage.ts`), arranged in layered smooth clusters so foliage
reads as leaves at character-relative close-up, not facets or billboards-at-distance.

## Scope

- Selection per spec: per-placement trunk sources (candidates already validated structurally
  and in the external cache: olive `37095` textured trunk, fig `37096`, vineyard olive
  `36824`; or trunk-only use of the in-tree paddock if the spec proves it superior — spec
  decides with close-up evidence), canopy meshes of the GLB HIDDEN at render (never deleted
  from source files), and leaf-card clusters placed from each model's canopy envelope.
- Cherry GLBs unchanged (accepted look); shrub/flower-bed props unchanged unless the probe
  evidence shows the same blob pathology (spec must probe shipped `shrub-clump.glb` and
  record the outcome; extension only if proven and in scope).
- LOD/tier policy: what shows at near vs mid vs far per tier (Low remains fully procedural
  zero-GLB), card counts, hysteresis, shadow behavior (cutout alpha card shadows via the
  existing TASK-019 rules; GLB MASK path remains unexercised — record honestly).
- Paddock retirement decision per chosen design (only if superseded in ALL near placements).
- Budget arithmetic: trunk mesh triangles + composite card triangles per tier vs the
  post-TASK-019 measured baseline; instance-matrix/geometry budgets; re-derive caps honestly.
- Close-up visual-fit gate (character-relative crop vs `paddock-closeup-before.png` AND the
  current procedural look; default zoom; mobile), same fail-closed discipline that caught the
  olive/fig.
- Intake only if new trunk sources are chosen (same agent-api rules, dated rechecks, cache,
  no runtime URLs); LeafSet001-derived textures stay in-tree as-is.

## Out of scope

- Ground/roads (TASK-021), buildings (TASK-022), animations/wind, new providers, Sketchfab or
  manual-browser hunts, commissioned assets, character changes, catalogue mirroring.

## Constraints

- Zero cost, no new dependencies, no KTX2/Draco/meshopt; all shipped assets same-origin.
- No per-frame React state; cards written via instanced matrices; reuse `InstancedGLB`,
  `StagedGLB`, `AssetBoundary`, `foliage.ts` helpers; no weakening of existing gates.
- Performance gates unchanged: Medium ≥30 FPS, TASK-017 §11.1 Amendment 1 frame bounds
  (≤+4.5 ms) vs fresh matched post-TASK-019 baseline; Low exact zero-regression; texture
  steady bound re-derived; draw calls batched per cluster type, not per tree.
- World contracts byte-identical (`world.ts`, interactables, pathfinding, protocol, i18n).
- Palette authority retained: leaf tints from existing `GREEN_CANOPIES` roles; no new colour
  arrays; species read must stay broadleaf-green at plaza scale.
- Documentation honesty: no shipped-state claims until the gate passes; §14 in the spec is
  binding; canopy-probe results recorded either way.

## Dependencies

- TASK-023 tooling on this branch (canopy probe, pre-screen script, rule-parity intake
  tests) — already committed.
- TASK-019 merged (`6a1991e`) baselines; LeafSet001 derivatives shipped.
- Blocks TASK-021 implementation start (grouped PR lands first; TASK-021 amendment consumes
  the final counters/bytes).

## Spec

- `docs/specs/TASK-024-hybrid-foliage.md` — **approved 2026-12-10**, 28 acceptance criteria.
  Binding: §4.2 trunk evidence table + decision; §4.10 retirement branch A (paddock removed
  from public/manifest/notices; TASK-019 evidence untouched); §4.11 hard caps and the TASK-019
  supersession note (TASK-021 amendment consumes these numbers); close-up gate as final
  ship-blocker; "no other species, slug, or model is pre-authorized."

## Documentation impact

- Required: yes
- Spec section: `docs/specs/TASK-024-hybrid-foliage.md` §14
- Expected (beyond TASK-023's list, which this task absorbs): `docs/technical/assets-licensing.md`
  — durable guidance sentence replaced with the accurate finding: 3DAssets.dev tree canopies
  carry no base-color/MASK textures (catalogue-wide observation, dated); accepted technique is
  trunk-GLB + procedural card composite; `docs/game/world.md`/`art-bible.md` foliage section;
  `rendering-performance.md` hybrid budget; `testing.md` probe/gate commands;
  `THIRD_PARTY_NOTICES.md` if new trunks ship; `docs/game/roadmap.md`; TASK-023/024 records;
  `docs/reviews/TASK-024/**` evidence.
- Docs updated/verified: pending
- Evidence: `npx pnpm docs:check` pending
- Reviewer result: pending

## Implementation

**Phase A complete** (2026-12-10, Implementer `minimax-m4#max`, session continuation; commits
`2835c04` + `10c7475`, working tree clean). Inventory: **76 files / 16,750,970 B**, net
+226,092 B of 4,194,304; foliage cap 409,300 B; verifier passes. Intake: dated `get_asset`
recheck today (zero drift); bytes reused from the authorized TASK-023 cache with original
`retrievedAt` preserved; both OPAQUE → cutout shadows exercised via the CARD path.
Visible/hidden tris: olive 402/1,580, fig 126/1,138, shrub 12/190. Tests: 29 intake + 10
probe + 84 targeted vitest; full suites 307/77/21; typecheck/lint/format/docs clean. ACs
code-complete pending Phase B: AC-10, 13–19, 21–26 (gates, counters, benchmarks, drills,
lifecycle, container, manual, production cleanliness). Reported spec ambiguity handled by
**§15 Amendment 1** (AC-08 shell-division clause superseded; locked formula kept). Phase B
checklist in `docs/reviews/TASK-024/evidence.md` §8; starts only when TASK-025 releases the
container/browser and merges; group branch then rebases with TASK-024's composite mapping
winning on the shared `glbModels.ts`/`GLBFoliage.tsx` surface, followed by the full gate
re-run.

## Review

Pending. Reviewer `qwen3.8-flash#xhigh`: close-up gate images, probe honesty, budget
arithmetic, grouped-PR scope (023 tooling + 024 hybrid).

## Verification

Pending.

## Open questions / blockers

- Whether hidden-then-composited trunks (olive/fig/vineyard-olive) beat the existing paddock
  trunk at close-up — spec decides with probe + screenshot evidence.
- Interim hotfix (revert broadleaf near placements to procedural cards on main while this
  slice completes) was offered to the user 2026-12-10; if approved it becomes `fix/` branch
  outside this group.
