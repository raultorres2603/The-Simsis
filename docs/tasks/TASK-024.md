# TASK-024 — Hybrid foliage: textured GLB trunks + composite leaf canopy

## Status

in-review — Phase A + Phase B complete 2026-12-10 on `feature/glb-broadleaf-hero`(rebased over main; 11 commits). Close-up gate PASS after the pre-authorized §13.6 remedy(olive `stone` hidden — walk-under fix, full capture set re-run). AC-15 not met as originallywritten: §4.11's 2-pass model omitted the Medium+ composer pass; Phase B proved a 3-pass modelreproducing measurements to the unit, and **§16 Amendment 2** re-derives the hard caps(1,026,143 / 1,034,949 / 1,041,475; Low exact). All frame-time gates pass worst Δ +0.40 ms;drills, lifecycle, container check+smoke exit 0, production cleanliness, manual ES/EN desktop/mobile — all PASS. 76 files / 16,750,970 B. Reviewer dispatched 2026-12-10(`qwen3.8-flash#xhigh`, grouped with TASK-023).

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

Complete (Implementer `minimax-m4#max`, phases A+B; see`docs/reviews/TASK-024/evidence.md` for the full index: gates, counters, matched benchmarks(6 runs), drills ×4 models, lifecycle, container, manual, visual-fit image set). Deviations:AC-15 model error → §16 Amendment 2; §13.6 remedy applied and re-captured; branch rebased withTASK-024's composite mapping winning the shared surface; work performed in the`/tmp/opencode/task024` worktree during concurrent main-repo activity.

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
