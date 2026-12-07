# TASK-008 — Pathfinding and collision avoidance for click-to-move

## Status

specified — READY for implementation

## Goal

When the user click-to-moves (TASK-007), the character must not pass through buildings, café furniture, the fountain, trees, or any other collidable object. The plaza is small and the collider set is fixed; the best practical technique is a **static 2D nav grid derived from `COLLIDERS`** with **A\* search** at click time, client-side, backed by server step-length authority. The server continues to validate every movement snapshot; pathfinding stays a client-side UX feature.

## Scope

- A `packages/game-config/src/pathfinding.ts` module that builds a walkability grid from `COLLIDERS`, `WORLD_BOUNDS`, and `PLAYER_RADIUS` at module load, exposes `findPath(from, to)` returning waypoints, and handles unreachable targets by snapping to the nearest reachable cell.
- Pure, deterministic, dependency-free TypeScript (Node + browser) with a focused unit test suite over the grid and A\* (no R3F).
- Client integration: `CharacterModel`/`Characters.tsx` consume the path via a per-frame waypoint follower; the existing `moveWithCollision` stays as a safety net.
- No server-side path recomputation: the server already validates per-tick step length and collider membership; it rejects positions that clip through a collider. Server changes are limited to supporting `RUN_SPEED` from TASK-007.
- Visualization: the spec may propose a subtle debug-only path line behind a `?debugPath=1` flag; it is not part of the player experience.
- The grid size, cell size, and neighbor count are tuned once; document the chosen values.

## Out of scope

- Dynamic obstacles, moving NPCs, doors, opening/closing colliders.
- Multi-level / multi-floor pathfinding.
- Mobile-specific tap path selection.
- Emotes, accounts, or new gameplay mechanics.

## Constraints

- Zero cost, no new dependency.
- The A\* must run comfortably within a 16 ms frame at 60 fps on the existing Intel iGPU for the plaza grid; document the worst-case cell count and the measured search time in a tiny benchmark test.
- Pure module, no R3F/React imports, so it can be unit-tested with Vitest and used in a future Node smoke harness.
- Server authority unchanged: the server still clamps position by step length and rejects colliding positions.

## Dependencies

TASK-003 approved. TASK-007 (click-to-move) is the trigger that produces click targets; TASK-008 should accept a world target from TASK-007 without depending on its UI. The two tasks are independent specs but TASK-008's grid must read the same `COLLIDERS` and `WORLD_BOUNDS` used by TASK-007's client move loop.

## Spec

- `docs/specs/TASK-008-pathfinding.md` — READY, 15 acceptance criteria, 6 functional test scenarios, plus a p95 < 5 ms performance benchmark.

## Documentation impact

- Required: yes
- Spec section: `docs/specs/TASK-008-pathfinding.md` §14
- Docs updated/verified: pending Specifier; expected `docs/game/world.md`, `docs/game/controls.md`, `docs/game/systems.md`, `docs/technical/networking.md` (if server step logic changes), `docs/technical/testing.md`, `docs/technical/rendering-performance.md` (CPU cost note), `docs/reviews/TASK-008/evidence.md`; `docs/tasks/TASK-008.md` is Orchestrator-owned.
- Evidence: pending `npx pnpm docs:check` and full gate.
- Reviewer result: pending

## Implementation

Pending spec approval.

## Review

**APPROVED** 2026-12-06. All 15 AC pass. M1 (missing console.warn for server-rejected steps) and M2 (DebugPathLine stub) resolved. Low findings: test count arithmetic in report (cosmetic), dead-code suppression markers (cosmetic).

## Verification

- `npx pnpm --filter @the-simsis/game-config exec vitest run src/pathfinding.test.ts` — 15 tests pass
- `npx pnpm --filter @the-simsis/game-config exec vitest run src/gameplay.test.ts` — 26 tests pass (no regression)
- `npx pnpm --filter @the-simsis/web exec vitest run src/game/systems/clickToMove.test.ts` — 9 tests pass (no regression)
- `npx pnpm --filter @the-simsis/web test` — 92 tests pass (web suite)
- `npx pnpm --filter @the-simsis/validation exec vitest run src/index.test.ts` — 17 tests pass
- **Total: 146 tests pass**
- `npx pnpm --filter @the-simsis/web typecheck` — exit 0
- `npx pnpm --filter @the-simsis/web build` — exit 0 (1,711 kB / 478 kB gzip)
- `npx pnpm lint` — exit 0
- `npx pnpm docs:check` — exit 0 (67 docs, 525 internal links)
- `npx pnpm format:check` — exit 0
- `npx pnpm check` — exit 0 (full gate)
- `node scripts/verify-assets.mjs` — 15 files, 10.46 MiB, all checks passed
- Production bundle grep: `debugPath` 0 matches (dev-only overlay excluded)

## Open questions / blockers

None blocking. The plaza is small and static, which is exactly what a nav grid solves cleanly.
