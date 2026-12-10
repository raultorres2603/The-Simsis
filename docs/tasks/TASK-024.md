# TASK-024 — Hybrid foliage: textured GLB trunks + composite leaf canopy

## Status

approved — grouped PR open. Phase A + Phase B complete 2026-12-10 on `feature/glb-broadleaf-hero`(rebased over main; 11 commits). Close-up gate PASS after the pre-authorized §13.6 remedy(olive `stone` hidden — walk-under fix, full capture set re-run). AC-15 not met as originallywritten: §4.11's 2-pass model omitted the Medium+ composer pass; Phase B proved a 3-pass modelreproducing measurements to the unit, and **§16 Amendment 2** re-derives the hard caps(1,026,143 / 1,034,949 / 1,041,475; Low exact). All frame-time gates pass worst Δ +0.40 ms;drills, lifecycle, container check+smoke exit 0, production cleanliness, manual ES/EN desktop/mobile — all PASS. 76 files / 16,750,970 B. Reviewer dispatched 2026-12-10(`qwen3.8-flash#xhigh`, grouped with TASK-023).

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
- Docs updated/verified: `docs/game/world.md`, `docs/game/art-bible.md`,
  `docs/game/characters.md`, `docs/game/roadmap.md`, `docs/technical/assets-licensing.md`,
  `docs/technical/rendering-performance.md`, `docs/technical/testing.md`, `THIRD_PARTY_NOTICES.md`,
  this record, `docs/tasks/TASK-023.md`, and `docs/reviews/TASK-024/**` — updated 2026-12-10,
  fix round included.
- Evidence: `npx pnpm docs:check` → `docs:check: OK (119 docs, 934 internal links, 27 external
links skipped, 0 warnings)` on the final tree; `npx pnpm check` exit 0.
- Reviewer result: `CHANGES_REQUESTED` (round 1, 2026-12-10,
  [`docs/reviews/TASK-024/review.md`](../reviews/TASK-024/review.md)); the fix round is delivered on
  this branch and a re-review is pending.

## Implementation

Complete (Implementer `minimax-m4#max`, phases A+B; see `docs/reviews/TASK-024/evidence.md` for the full index: gates, counters, matched benchmarks (6 runs), drills, lifecycle, container, manual, visual-fit image set). Deviations: AC-15 model error → §16 Amendment 2; §13.6 remedy applied and re-captured; branch rebased with TASK-024's composite mapping winning the shared surface; work performed in the `/tmp/opencode/task024` worktree during concurrent main-repo activity.

Fix round (2026-12-10, after the independent review):

- Post-remedy re-captures of the default-zoom set, the manual desktop/mobile ES+EN set (HUD
  visible), and the four two-direction shadow captures; DEV asset-probe close-ups per model and the
  ~10 m shrub crop.
- The full blocked-asset drill matrix in `blocked/report.json`: per model a mid-play tier crossing
  and a mid-play LOD crossing with the URL blocked, a delayed-staged-materials run, and a restore
  sequence for each. Nine drills, nine passes, zero invariant violations.
- Lifecycle evidence in `counters/lifecycle.json`, `counters/probe-cycles.json`, and
  `counters/transient.json`: twenty Low↔Ultra swaps, ten probe cycles, six canvas remounts, one
  forced asset re-suspension, and one forced context loss/restoration.
- `counters/composite-disabled-diagnostic.json`, `probe/raw-probe.json`, `recapture-report.json`,
  `framing-report.json`, and `probe-capture-report.json`.
- Tests: `InstancedGLB.test.ts` (AC-05 hidden-set batch invariant) and a golden-angle coupling test
  in `canopyComposite.test.ts`.
- Five readiness fixes the drills surfaced: trunk placements gated on the committed readiness set, a
  mounted-children signal for re-suspension, the procedural rewrite moved to a layout effect on
  committed state, no mount-time level reset when the writer changes, and forgetting a failed load
  so the next explicit remount re-stages it. The DEV probe now mounts the shrub composite and the
  fig probe anchor no longer overlaps the shrub and lamp probes.

## Review

Round 1 CHANGES_REQUESTED (D-1/E-1/E-2 + mediums). Fix round also changed
production lifecycle code, so round 2 received full scrutiny: **APPROVED** 2026-12-10
(`qwen3.8-flash#xhigh`, `docs/reviews/TASK-024/review.md` Re-review round 2): production
delta certified safe (committed-state gating closes both round-1 windows; TASK-014 stability
re-run 107/107 with the documented pre-existing 3-exception harness signature;
`forgetFailedAsset` has no retry-storm path; steady counters matched to the byte by the
reviewer's own fresh-page measurements); all round-1 items genuinely closed; round-2 Lows
dispositioned in evidence §13. Carry-forward: TASK-021 must consume §16 caps/inventory.

## Verification

`node scripts/verify-assets.mjs` exit 0 (76 files / 16,750,970 B, net +226,092 B); `node --test`
on both intake suites 39/39; targeted Vitest 6 files / 91 tests; `npx pnpm check` exit 0 (format,
docs, lint, typecheck, test, build); container cold start, `podman compose --profile test run --rm
check`, and `smoke` exit 0. Drill report 9/9 PASS with zero violations; lifecycle run with zero
invariant violations. Pre-existing items outside this group are disclosed in
`docs/reviews/TASK-024/evidence.md` §8.2, §8.9, and §9.

## Open questions / blockers

- Whether hidden-then-composited trunks (olive/fig/vineyard-olive) beat the existing paddock
  trunk at close-up — spec decides with probe + screenshot evidence.
- Interim hotfix (revert broadleaf near placements to procedural cards on main while this
  slice completes) was offered to the user 2026-12-10; if approved it becomes `fix/` branch
  outside this group.
