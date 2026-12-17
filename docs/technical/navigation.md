# Navigation

> **Status:** living
> **Owner:** engineering
> **Last reviewed:** 2026-12-16
> **Source of truth:** `packages/game-config/src/navigation.ts`, `packages/game-config/src/pathfinding.ts`, `packages/game-config/src/interactables.ts`
> **Related spec:** `docs/specs/TASK-056-navigation-reliability.md`
> **Related code:** `apps/web/src/game/scene/Characters.tsx`, `apps/web/src/game/world/activeWorld.ts`, `apps/web/src/game/interactions/actionExecutor.ts`, `apps/web/src/game/scene/DebugPathOverlay.tsx`

## Purpose

How click-to-move and walk-to-seat find a way around furniture, and what happens when they cannot.
Route planning runs in the client. The game server still validates every move and seat request and
keeps its own copy of each position.

## Grid

- One grid per map, 0.25-unit cells, built on first use (`createWorldNavGrid`).
- A cell is open when the full walking body (0.44 across) fits there. Prop corners are rounded.
- A diagonal step between two blocked cells is allowed when the body fits at the midpoint.
- Gaps of 0.69 and wider are always open. Gaps between 0.44 and 0.69 may or may not be, depending
  on where they fall on the grid.

## Route and walker

`planRoute(grid, from, goals, options)` ranks the goals, checks the first and last segments, and
returns `null` when no goal is in the walker's connected area. A ground click may snap to the
nearest connected cell; a seat walk never snaps.

`RouteWalker` follows one click:

| State     | Meaning                                                         |
| --------- | --------------------------------------------------------------- |
| `walking` | Move toward `waypoint`.                                         |
| `arrived` | A goal is reached.                                              |
| `failed`  | No route, or three re-plans made no progress. Stop and explain. |

Stuck means no progress toward the next point for 0.5 s; the patience grows with each re-plan.
Seated remote players are passed in as temporary blockers.

## Seats

A seat's contact point can be too close to furniture for a walking body. `getSeatStaging` lists
body-clear points beside each seat. The walk ends at one of them, a short straight step (at most
0.95 units) reaches the contact.

On release the room places the player at `getSeatExit` (the first staging point). The client walks
back to the same point before moving on, so both positions agree.

## Room movement

The room receives about ten positions a second, so a straight step between two of them can cut a
corner the player walked around. `moveBodyToReported` accepts a reported position when the body fits
there and the straight line to it enters no prop. Otherwise it collides axis by axis
(`moveBodyWithCollision`). Without this, the room's copy could stop behind furniture for good.
Speed limits and the seated-player check are unchanged.

## Debug overlay

In development, open the game with `?debugPath=1`: walkable and blocked cells, prop outlines, the
body ring, route segments (red when a segment is not clear), the target, and the re-plan count. The
overlay is not part of production builds.

## Tests

`packages/game-config/src/navigation.test.ts` walks to every seat, counter and portal on all maps
with the same `RouteWalker` as the client, sampling start points and alternating 60 and 20 fps. It
also checks that a walk to a seat ends close enough to sit, and that the room's copy stays with the
walker on the way to and from seats.

A seat walk ends on its staging point (within 0.001 units). A looser tolerance left about one walk in
four too far from the seat to take the last step.

## Known limits

- Furniture does not move at runtime and non-player characters do not walk, so neither is handled.
- Walking players do not avoid each other; only seated players block.
- The axis-by-axis fallback checks only where a step ends, so a modified client could still jump a
  thin prop within its speed budget. This predates TASK-056.
- A few long or running walks to a seat can still end with the "can't get there" message (at most 2
  in 1,200 in the review sweep).
- With the neighbouring seat taken, a few walks end with the same message (3 of 78 plaza bench
  walks in the review).

## Cost

Planning runs once per click or re-plan, never per frame. Measured on the development machine on
2026-12-16 over sampled walks to seats on mall floor 1: median about 7 ms, p95 about 34 ms, worst
about 37 ms. Slower devices will take longer.

## Verification

- `npx pnpm --filter @the-simsis/game-config test` runs the sweep and the navigator unit tests.
- `?debugPath=1` in development shows the grid and the live route.

## Related sources

- [`navigation.ts`](../../packages/game-config/src/navigation.ts): planner and walker.
- [`navigation.test.ts`](../../packages/game-config/src/navigation.test.ts): sweeps and unit tests.
- [TASK-056 spec](../specs/TASK-056-navigation-reliability.md): root causes and acceptance criteria.
- [Rendering and performance](rendering-performance.md): frame-time rules.
