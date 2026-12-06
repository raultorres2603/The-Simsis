# TASK-008 — Pathfinding and collision avoidance for click-to-move

## 1. Title and task ID

- **Title:** TASK-008 — Pathfinding and collision avoidance for click-to-move
- **Task ID:** TASK-008
- **Spec path:** `docs/specs/TASK-008-pathfinding.md`
- **Status:** READY for implementation
- **Inspected state:** 2026-12-05; commit `715cb1a` on branch `animations-characters`. Inspected
  `packages/game-config/src/world.ts` (collider list, bounds, `PLAYER_RADIUS`, `isWalkable`,
  `moveWithCollision`), `apps/web/src/game/scene/Characters.tsx` (the `PlayerAvatar` `useFrame` loop),
  `apps/web/src/game/systems/localPlayer.ts`, `apps/game-server/src/rooms/PlazaRoom.ts` (move
  validation), `packages/game-config/src/gameplay.ts` (`PLAYER_SPEED`), and
  `docs/tasks/TASK-007.md` / `docs/tasks/TASK-008.md`.
- **Dependencies:** TASK-003 (approved). TASK-007 (click-to-move) is a soft dependency: its click
  target, run mode, and `RUN_SPEED` constant feed TASK-008's follower, but TASK-008's pure
  pathfinding module is self-contained and testable without TASK-007. The follower wiring degrades
  gracefully when `RUN_SPEED` is not yet exported (it falls back to `PLAYER_SPEED`).
- **Readiness:** No open decisions. Cell size, heuristic, neighbor topology, re-pathing policy, and
  server-authority rationale are decided below.

## 2. Context

The plaza is a single 27 × 27 world-unit bounded area (`WORLD_BOUNDS` in
`packages/game-config/src/world.ts`) with four static rectangular colliders (café, residence, house,
playground) and a circular fountain at the origin (`FOUNTAIN`). The walkability check is a pure
function of position plus `PLAYER_RADIUS = 0.34`. Movement is validated server-side at
`PlazaRoom.ts:146` by `clampMoveStep` (distance budget) plus `moveWithCollision` (per-axis slide).

TASK-007 will produce click targets as world-space `{x, z}` coordinates. A naïve
"walk straight toward the target" follower would clip through the café, the house, the fountain,
and the other buildings whenever the straight line intersects them. The player needs a path that
goes around static obstacles, recomputed only when the target changes or the follower is pushed off
course.

The user explicitly asked for "the best path tracing technique" for this small, static plaza. The
answer is a **static 2D nav grid + A\***:

- **Not a NavMesh.** NavMesh is the right answer for large dynamic worlds with hundreds of
  colliders and variable agent radii. Here the collider set is four rectangles plus a circle; a
  NavMesh adds complexity (polygon generation, portal funneling, edge sampling) with no quality
  gain at this scale.
- **Not steering/flow fields.** Steering behaviors (seek, arrive, obstacle avoidance) produce
  plausible local motion but get trapped in concave corners, U-shapes, and against long walls. The
  plaza's L-shaped gaps between buildings are exactly the case where steering fails.
- **Not a third-party pathfinding library.** The grid is ~3,000 cells. A hand-written A\* with an
  inline binary heap is under 200 lines, has zero dependencies, is trivial to audit, and runs in
  well under 5 ms worst-case. Importing a library would add surface area for no measurable benefit.

## 3. Goal

Deliver a pure, deterministic, dependency-free pathfinding module at
`packages/game-config/src/pathfinding.ts` that, given a click target, returns a short list of
waypoints the local-avatar follower can walk along without clipping static colliders. Wire the
follower into `apps/web/src/game/scene/Characters.tsx`'s `PlayerAvatar` so it advances along
waypoints each frame and recomputes only on target change or collision pushback. Preserve server
authority unchanged: the server continues to validate step length and reject colliding positions.
The module must be unit-testable with Vitest without importing React or R3F.

## 4. Functional requirements

### 4.1 Walkability grid

- **FR-01.** Build a `WalkabilityGrid` once at module load from `WORLD_BOUNDS`, `COLLIDERS`,
  `FOUNTAIN`, and `PLAYER_RADIUS`. The grid is a flat `Uint8Array` indexed by `row * columns + col`,
  where each byte is `0` (blocked) or `1` (walkable).
- **FR-02.** A cell is walkable if and only if the cell center, queried through the existing
  `isWalkable({x, z}, PLAYER_RADIUS)` function, returns `true`. This reuses the canonical collision
  rules and stays in sync with any future collider addition.
- **FR-03.** **Cell size: `CELL_SIZE = 0.5` world units.** Justification:
  - World span is 27 × 27 units → grid is **54 columns × 54 rows = 2,916 cells**.
  - `PLAYER_RADIUS = 0.34` → player diameter 0.68 → spans ~1.36 cells, so every gap the player
    can physically enter occupies at least one full cell. Narrower cells would not improve walkable
    resolution.
  - The largest building edge is ~8 units → 16 cells, giving the pathfinder ample resolution to
    route around corners.
  - A 0.25 m cell (108 × 108 = 11,664 cells) roughly quadruples memory and search cost for no
    perceptible path-quality gain; the plaza's corridors are 4–6 units wide.
  - `2,916 × 1 byte = 2.9 KiB` for the walkability buffer. Negligible.
- **FR-04.** Expose the grid as a module-level singleton (`walkabilityGrid`). Building it is
  idempotent: the constructor walks the grid once and caches the result.
- **FR-05.** Expose `worldToCell(x, z): {col, row}` and `cellToWorld(col, row): {x, z}` helpers.
  `worldToCell` clamps out-of-world queries to the nearest edge cell (never returns out-of-range).

### 4.2 A\* search

- **FR-06.** `findPath(from: Vec2, to: Vec2, maxPathLength?: number): Vec2[] | null` returns an
  array of world-space waypoints (cell centers), or `null` if no path exists. The array always
  starts at `from`'s cell and ends at `to`'s cell (or the nearest reachable cell; see FR-09).
- **FR-07.** **Neighbor topology: 8-directional.** Each cell has up to 8 neighbors (N, NE, E, SE,
  S, SW, W, NW). **Corner cutting is disabled:** a diagonal move from cell A to cell C is permitted
  only if both adjacent cardinal neighbors B1 and B2 are walkable. This prevents paths from
  squeezing diagonally through the corner of a single blocked cell.
- **FR-08.** **Heuristic: octile distance.** For cell offset `(dx, dz)` in cell units:
  `h = max(|dx|, |dz|) + (sqrt(2) - 1) * min(|dx|, |dz|)`.
  Octile is admissible and consistent for 8-direction movement with unit cardinal cost 1 and
  diagonal cost `sqrt(2)`. It never overestimates and yields optimal grid paths.
- **FR-09.** `snapToNearestReachable(pos: Vec2): Vec2` returns the world position of the nearest
  walkable cell to `pos`, searching outward in a spiral up to a configurable radius
  (`MAX_SNAP_RADIUS = 5` units, i.e., 10 cells). If no reachable cell exists within the radius,
  return `null`. Used to recover from unreachable click targets (inside a collider) and from starts
  inside a collider.
- **FR-10.** `maxPathLength` defaults to `grid.columns * grid.rows` (no effective limit). If set,
  the search terminates and returns `null` after expanding that many nodes, protecting against
  degenerate inputs.
- **FR-11.** The implementation must use an **inline binary heap** (min-heap keyed on `f = g + h`).
  No library. The heap holds open nodes; a `Uint8Array` "closed" bitmap of `grid.cells` bytes tracks
  visited cells. Parent pointers are stored in a parallel `Int32Array` of cell indices (`-1` for
  unset).
- **FR-12.** Path post-processing: after A\* returns the raw cell path, apply a single pass of
  **line-of-sight simplification** (iterative endpoint fit): starting from the first waypoint, find
  the farthest waypoint visible from it via Bresenham walk on the grid, emit that as the next
  waypoint, and repeat. This reduces waypoint count from O(cells-along-path) to O(corners), which
  produces smoother follower motion.

### 4.3 Pure module contract

- **FR-13.** The module must import only from `@the-simsis/game-config` internal files (`world.ts`
  for `WORLD_BOUNDS`, `COLLIDERS`, `FOUNTAIN`, `PLAYER_RADIUS`, `isWalkable`). No React, no
  Three.js, no R3F, no DOM, no `window`, no `performance` timing in production code. The module
  must load cleanly in a plain Node process (for Vitest and future server-side smoke tests).
- **FR-14.** All exports are synchronous. The grid construction is O(cells) and runs once; each
  `findPath` call is O(cells · log(cells)) worst-case. Re-export the public API from
  `packages/game-config/src/index.ts`.

### 4.4 Client follower integration

- **FR-15.** In `apps/web/src/game/scene/Characters.tsx`, extend the `PlayerAvatar` component with a
  **path follower ref** (`useRef<PathFollowerState | null>(null)`). `PathFollowerState` holds the
  current waypoint array, the current waypoint index, and the target position.
- **FR-16.** On a new click target (supplied by TASK-007's click-to-move target ref), compute the
  path via `findPath(localPlayerRuntime.position, clickTarget)`. If `findPath` returns `null`, call
  `snapToNearestReachable(clickTarget)` and re-path to the snapped position. Store the resulting
  waypoints as the follower's ref. Cancel any active path when a new click arrives.
- **FR-17.** **Per-frame advance** (inside the existing `useFrame`): when the follower has a path
  and no WASD input is active, move toward the current waypoint at `PLAYER_SPEED` (or `RUN_SPEED`
  when the click was a double-click / run flag is set — TASK-007). When the avatar reaches the
  current waypoint within a small threshold (`WAYPOINT_REACH_THRESHOLD = 0.15` units), advance to
  the next. When the last waypoint is reached, clear the path and stop.
- **FR-18.** Issue `move` snapshots at the existing 10 Hz cadence while the follower is active
  (same network clock as the current WASD path). No new message types. No changes to the wire
  protocol.
- **FR-19.** **Collision pushback re-path.** After `moveWithCollision` returns a position, compare
  it to the intended next position along the path. If the displacement between intended and actual
  exceeds `PUSHBACK_THRESHOLD = 0.1` units, the avatar was nudged off course (e.g., by a server
  reject-and-clamp on a remote tick). In that case, recompute the path from the current position to
  the same target. Cap re-pathing to at most once per 250 ms to prevent pathological loops.
- **FR-20.** **Cancellation.** The active path is cleared when: (a) a new click target arrives,
  (b) WASD input becomes active while in `keyboard` mode, (c) the follower reaches the final
  waypoint, (d) the server rejects a position (see FR-24). In all cases, the avatar stops or
  transitions to keyboard control naturally.
- **FR-21.** The existing `moveWithCollision` call stays as the final safety net. The follower
  feeds it the per-frame direction toward the current waypoint; `moveWithCollision` handles any
  residual micro-collision.

### 4.5 Debug visualization

- **FR-22.** When `import.meta.env.DEV` is true **and** the URL contains `?debugPath=1`, render the
  walkability grid and the active path as flat colored boxes in the scene via `useFrame` (or
  `<instancedMesh>` updated from a ref). Walkable cells: faint green overlay. Blocked cells: faint
  red overlay. Active path cells: bright yellow line or boxes. All overlays sit at `y = 0.01` to
  avoid z-fighting with the ground.
- **FR-23.** The debug overlay is **dev-only**: guarded by `import.meta.env.DEV` so Vite's
  production build tree-shakes the entire block. No debug code runs in the production bundle. No
  user-facing copy; no i18n keys needed.

### 4.6 Server authority (unchanged)

- **FR-24.** The server does not compute or store paths. It continues to validate each `move`
  message with `clampMoveStep` + `moveWithCollision`. If the server clamps or rejects a position
  (because the client's path step exceeded the speed budget or clipped a collider), the client logs
  a warning via `console.warn('[pathfinding] server rejected step', ...)` and stops the follower.
  **Why this is safe:** the server's `clampMoveStep` limits per-tick displacement to
  `speed × elapsed`; combined with `moveWithCollision`, any straight-line shortcut through a
  collider is rejected at the step boundary. A\* produces paths that are themselves collider-free
  on the client, so the server will almost never reject a path-following step under normal
  operation — but when it does, the server remains the final authority and the client concedes.

## 5. Non-functional requirements

- **Zero cost and no new dependencies.** The implementation uses only existing workspace packages
  (`@the-simsis/game-config`, `@the-simsis/game-types`) and built-in TypeScript/JavaScript. No npm
  install.
- **No network.** Pathfinding is a local CPU computation. No new WebSocket messages, no HTTP
  endpoints.
- **Performance.** A\* worst-case (start at one plaza corner, target at the opposite corner, path
  around all four buildings and the fountain) must complete in **< 5 ms** on the development host
  CPU. The `pathfinding.test.ts` suite includes a benchmark test that records the measured time and
  fails if it exceeds 5 ms. Expected measurement: **< 2 ms** for 2,916 cells on a modern iGPU-era
  CPU. Grid construction is a one-time O(2,916) cost at module load (~0.1 ms).
- **Reliability.** If `findPath` returns `null` (no reachable cell), the follower snaps to the
  nearest reachable cell and stops. If the grid singleton fails to initialize (impossible in
  practice, since the collider set is hardcoded), the module throws a clear error at load time.
- **Determinism.** Given the same `from`, `to`, and grid, `findPath` returns the same path. Tie
  breaking in the open set uses cell index (lower index first). No `Math.random`, no `Date.now`.
- **Cross-platform.** Paths, line endings, and imports use POSIX conventions. The module works in
  Node (Vitest) and the browser (Vite). No Node-only globals.
- **Accuracy.** The path is optimal on the grid (octile heuristic + admissible A\*). The grid's
  0.5 m resolution means the real-space path may deviate from the theoretical optimum by up to
  ~0.35 m (half a cell diagonal); this is imperceptible at the avatar's scale.
- **Accessibility.** The debug overlay is behind a URL param, not a UI control; no a11y impact. The
  follower does not change HUD behavior; WCAG 2.2 AA targets remain unchanged.
- **i18n.** No new user-facing copy. The only new string is a `console.warn` identifier, which is
  not localized.
- **Security.** No secrets, no user input beyond world coordinates (validated by the existing
  `isWalkable`). The follower cannot move the avatar into a collider on the client; the server
  independently rejects such positions.
- **Maintainability.** The module is under 250 lines. Ownership: `@the-simsis/game-config` package
  maintainers. The collider list in `world.ts` remains the single source of truth; the grid reads
  it, it does not duplicate it.
- **Reviewability.** The Reviewer verifies: (1) the grid cell count matches the spec (2,916),
  (2) the benchmark test passes under 5 ms, (3) the six test scenarios pass, (4) the follower
  wiring in `Characters.tsx` respects the stated boundaries, (5) no production code path imports
  the debug overlay.

## 6. Out of scope

- **Dynamic obstacles.** Moving NPCs, opening doors, player-blocking-player. The grid is static;
  re-pathing on collision pushback (FR-19) is the only reaction to transient blockage.
- **Multi-level / multi-floor pathfinding.** The plaza is single-level.
- **Mobile-specific tap path selection.** TASK-007 handles tap-to-move; TASK-008's grid and A\* are
  input-agnostic.
- **Performance on large worlds.** If the world grows beyond ~50 × 50 units or the collider count
  exceeds ~20, the cell size and/or algorithm must be revisited. Out of scope for this task.
- **Server-side path computation.** The server has no path state.
- **Asset pipeline, Settings UI, character model, remote-avatar interpolation, or LOD.** Untouched.

## 7. Affected modules and files

### New files

| Path                                           | Purpose                                                                                         |
| ---------------------------------------------- | ----------------------------------------------------------------------------------------------- |
| `packages/game-config/src/pathfinding.ts`      | Pure pathfinding module: `WalkabilityGrid`, `findPath`, `snapToNearestReachable`, helpers.      |
| `packages/game-config/src/pathfinding.test.ts` | Vitest suite: six scenarios + benchmark + grid invariant tests.                                 |
| `apps/web/src/game/scene/DebugPathOverlay.tsx` | Dev-only debug overlay component (grid + path visualization). Guarded by `import.meta.env.DEV`. |

### Modified files

| Path                                            | Change                                                                                                          |
| ----------------------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| `packages/game-config/src/index.ts`             | Add `export * from './pathfinding';`.                                                                           |
| `apps/web/src/game/scene/Characters.tsx`        | Add path-follower ref, click-target handling, per-frame waypoint advance, pushback re-path, cancellation logic. |
| `apps/web/src/game/scene/Scene.tsx` (or parent) | Conditionally mount `<DebugPathOverlay />` behind `import.meta.env.DEV` and `?debugPath=1`.                     |
| `docs/game/systems.md`                          | Add "Pathfinding" subsection describing the static grid + A\* and re-pathing triggers.                          |
| `docs/game/world.md`                            | Note that the walkability grid is derived from the existing collider list and is resolution 0.5 m.              |
| `docs/game/controls.md`                         | Describe click-to-move pathfinding behavior (client computes path; server still validates).                     |
| `docs/technical/rendering-performance.md`       | Document A\* CPU cost (benchmark value, grid dimensions, cell count) in a new "Pathfinding" subsection.         |
| `docs/technical/testing.md`                     | Add the `pathfinding.test.ts` suite to the "Current suites" table.                                              |
| `docs/technical/architecture.md`                | Note the pathfinding module boundary (pure `game-config`, no R3F imports) in the shared-packages section.       |

### Explicitly untouched

| Path / area                                  | Reason                                                                                        |
| -------------------------------------------- | --------------------------------------------------------------------------------------------- |
| `apps/game-server/src/rooms/PlazaRoom.ts`    | Server authority unchanged; no path state. Only `RUN_SPEED` from TASK-007 may touch it later. |
| `packages/game-config/src/world.ts`          | Source of truth for colliders; read-only consumer.                                            |
| `packages/game-config/src/gameplay.ts`       | `PLAYER_SPEED`, rate limits, and `clampMoveStep` are unchanged.                               |
| `apps/web/src/game/systems/localPlayer.ts`   | Mutable runtime struct unchanged; the follower writes to it via the existing path.            |
| `apps/web/src/state/useGameStore.ts`         | No new UI store or Zustand slice. Path state lives in a ref.                                  |
| `apps/web/src/net/**`                        | No new message types; existing 10 Hz `move` cadence is reused.                                |
| `apps/web/src/ui/**`, Settings panel         | No Settings change for pathfinding.                                                           |
| `apps/web/src/game/scene/Avatar.tsx`         | Motion/animation contract unchanged.                                                          |
| `apps/web/src/game/scene/CharacterModel.tsx` | LOD and model rendering unchanged.                                                            |
| `supabase/**`                                | No database change.                                                                           |
| `docs/art-direction.md`, `docs/reference/**` | Canonical visual direction; not modified.                                                     |
| `docs/LIFE_SIMULATOR_AI_ARCHITECTURE.md`     | Canonical handbook; not modified.                                                             |

## 8. Data and API contracts

### Module API (`packages/game-config/src/pathfinding.ts`)

```typescript
import type { Vec2 } from '@the-simsis/game-types';

export const CELL_SIZE: 0.5;
export const GRID_COLUMNS: number; // 54
export const GRID_ROWS: number; // 54
export const GRID_CELL_COUNT: number; // 2,916

export interface WalkabilityGrid {
  readonly cells: Uint8Array; // 0 = blocked, 1 = walkable
  readonly columns: number;
  readonly rows: number;
}

export const walkabilityGrid: WalkabilityGrid; // module-level singleton

export function worldToCell(x: number, z: number): { col: number; row: number };
export function cellToWorld(col: number, row: number): Vec2;

export function findPath(from: Vec2, to: Vec2, maxPathLength?: number): Vec2[] | null;

export function snapToNearestReachable(pos: Vec2, maxRadius?: number): Vec2 | null;
```

### Runtime state (client only, not serialized)

```typescript
interface PathFollowerState {
  waypoints: Vec2[];
  index: number;
  target: Vec2;
  running: boolean;
  lastRepathAt: number; // epoch ms, for the 250 ms cooldown
}
```

This state lives in a `useRef` inside `PlayerAvatar`. It is never sent over the wire, never stored
in Zustand, and never persisted.

### Wire protocol

**Unchanged.** No new message types, no new fields. The follower reuses the existing `move` message
at the existing 10 Hz cadence. `PROTOCOL_VERSION` stays at its current value.

### Determinism contract

`findPath(from, to)` returns the same `Vec2[]` for the same inputs. Tie-breaking uses cell index
(lower first). The grid singleton is built once; no mutations after construction.

## 9. Security considerations

- **Trust boundary.** Pathfinding is a client-only UX feature. The server does not trust the path;
  it trusts only per-step position, validated by `clampMoveStep` + `moveWithCollision`. A malicious
  client could ignore the path and attempt straight-line clipping; the server rejects such steps
  with no additional logic needed.
- **No user input reaches the grid constructor.** The grid is built from hardcoded
  `WORLD_BOUNDS` and `COLLIDERS`. User-supplied click coordinates reach `findPath` only as
  start/end queries; they cannot mutate the grid.
- **No secrets.** No credentials, tokens, or keys involved.
- **Debug overlay.** `?debugPath=1` is gated by `import.meta.env.DEV`, so it is not present in the
  production bundle. Even if a user added the param in production, the guard prevents the overlay
  from mounting.

## 10. Free-tier and deployment impact

| Area               | Task use                         | Free-tier / deployment impact | Guardrail                                  |
| ------------------ | -------------------------------- | ----------------------------- | ------------------------------------------ |
| CPU (client)       | A\* on click, ~0.5–2 ms per call | None (client-side)            | Benchmark test fails at > 5 ms.            |
| Memory (client)    | ~3 KiB for the grid singleton    | None                          | Fixed at module load; no growth.           |
| Cloudflare Workers | No change                        | None                          | Server is untouched.                       |
| Durable Objects    | No change                        | None                          | No path state on the server.               |
| Supabase           | No change                        | None                          | No database change.                        |
| CDN / bandwidth    | No change                        | None                          | No new assets; debug overlay is code-only. |

## 11. Acceptance criteria (testable)

- [ ] **AC-01 — Module purity.** `packages/game-config/src/pathfinding.ts` imports only from
      sibling files in `@the-simsis/game-config` and from `@the-simsis/game-types` (for `Vec2`). It
      does not import `react`, `@react-three/fiber`, `three`, or any DOM global. Verified by
      `grep -E "from '(react|three|@react-three|.*dom.*)" packages/game-config/src/pathfinding.ts`
      returning zero matches.
- [ ] **AC-02 — Grid dimensions.** The exported `GRID_COLUMNS`, `GRID_ROWS`, and `GRID_CELL_COUNT`
      match 54, 54, and 2,916 respectively. Verified by a unit test.
- [ ] **AC-03 — Trivial open path.** `findPath` between two open-plaza points returns a path whose
      length is within 5% of the straight-line distance (i.e., the grid does not introduce a large
      detour in open space).
- [ ] **AC-04 — Path around a single collider.** `findPath` from one side of the café to the
      opposite side returns a path that does not pass through any collider cell. Verified by walking
      every waypoint through `isWalkable`.
- [ ] **AC-05 — Path around multiple colliders (L-shape).** `findPath` from the café corner to the
      house corner, routed around the fountain, returns a valid path with at least one intermediate
      waypoint (not a straight line).
- [ ] **AC-06 — Unreachable target.** `findPath` with `to` inside the café returns `null` or a path
      to the nearest reachable cell. `snapToNearestReachable(insideCafé)` returns a walkable position
      adjacent to the café.
- [ ] **AC-07 — Start inside a collider.** `findPath` with `from` inside a collider returns a path
      starting from the nearest reachable cell, or `null` if no reachable cell exists.
- [ ] **AC-08 — Performance budget.** A worst-case benchmark test (start at `(-12, -12)`, target at
      `(12, 12)`) completes `findPath` in < 5 ms on the development host. The test records and logs the
      measured time and cell count. The test fails if the time exceeds 5 ms.
- [ ] **AC-09 — Corner cutting disabled.** A path from a cell adjacent to a collider corner to the
      cell diagonally across the corner does not pass through the collider; the path must take the
      cardinal route around.
- [ ] **AC-10 — Follower integration.** `PlayerAvatar` in `Characters.tsx` computes a path on click
      target, advances along waypoints per frame, and cancels the path on new click or WASD input.
      Verified by manual test and by the presence of a `pathFollowerRef` in the component.
- [ ] **AC-11 — Pushback re-path.** After `moveWithCollision` returns a position displaced by
  > 0.1 units from the intended step, the follower recomputes the path within 250 ms. Verified by
  > code inspection and manual test.
- [ ] **AC-12 — Debug overlay dev-only.** `DebugPathOverlay` is imported only inside
      `import.meta.env.DEV` guards. `grep "DebugPathOverlay" apps/web/src --include="*.tsx" -r` shows
      only the definition site and the guarded mount site. `npx pnpm build` output does not contain the
      overlay's string literals.
- [ ] **AC-13 — Server untouched.** `git diff` on `apps/game-server/src/rooms/PlazaRoom.ts` is empty
      for this task.
- [ ] **AC-14 — Full gate passes.** `npx pnpm check` passes, including `docs:check`, lint,
      typecheck, all unit tests, and build.
- [ ] **AC-15 — Documentation updated.** The docs listed in §14 are updated in the same change and
      `npx pnpm docs:check` passes.

## 12. Test scenarios

### TS-01 — Grid construction and invariants

1. Import `walkabilityGrid`, `GRID_COLUMNS`, `GRID_ROWS`, `GRID_CELL_COUNT`.
2. Expected: `GRID_COLUMNS === 54`, `GRID_ROWS === 54`, `GRID_CELL_COUNT === 2916`,
   `walkabilityGrid.cells.length === 2916`.
3. For each cell marked walkable, verify `isWalkable(cellToWorld(col, row), PLAYER_RADIUS) === true`.
4. For each cell marked blocked, verify `isWalkable(cellToWorld(col, row), PLAYER_RADIUS) === false`
   OR the cell is within one cell of a true boundary (discretization tolerance of ±0.5 m).

### TS-02 — Trivial open path

1. `findPath({x: -2, z: 5}, {x: 2, z: 5})` in open plaza (no colliders between).
2. Expected: non-null path, length ≤ 4.5 units (straight-line distance is 4.0; grid overhead ≤ 5%).
3. All waypoints satisfy `isWalkable`.

### TS-03 — Path around the café

1. `findPath({x: -9, z: -7}, {x: -9, z: 0})` — start and end are west of the café, but the
   straight line would clip the café's east edge.
2. Expected: non-null path, at least 3 waypoints, all waypoints satisfy `isWalkable`, path does not
   enter the café collider.

### TS-04 — L-shape path around multiple colliders

1. `findPath({x: -9, z: -7}, {x: -10, z: 7})` — route from south of the café to north of the
   house, which requires going around the fountain and/or the café's east side.
2. Expected: non-null path, at least 2 intermediate waypoints, all walkable.

### TS-05 — Unreachable target snaps to nearest reachable

1. `findPath({x: 0, z: 5}, {x: -9, z: -7})` where the target is deep inside the café.
2. Expected: `snapToNearestReachable({x: -9, z: -7})` returns a walkable position on the café's
   perimeter. `findPath` either returns a path to that snapped cell or returns `null`.

### TS-06 — Start inside a collider

1. `findPath({x: -9, z: -7}, {x: 5, z: 5})` where the start is inside the café.
2. Expected: the follower's `snapToNearestReachable` relocates the start to the nearest walkable
   cell, then `findPath` returns a valid path from there.

### TS-07 — Performance benchmark

1. `findPath({x: -12, z: -12}, {x: 12, z: 12})` — diagonal across the full plaza.
2. Measure `performance.now()` before and after (or `process.hrtime.bigint()` in Node).
3. Expected: elapsed < 5 ms. Log the value: `benchmark: {elapsedMs, cellsExpanded, pathLength}`.
4. Run the call 100 times and assert the **p95** is < 5 ms (to absorb JIT warmup variance).

### TS-08 — Corner cutting prevention

1. Place a scenario where the start and end are diagonally adjacent to a single blocked cell
   (e.g., one cell east of the café's southeast corner).
2. Expected: the path does not include the diagonal through the blocked cell; it takes the
   cardinal route.

### TS-09 — Follower manual test (desktop)

1. Start the dev server, load the app, click on a spot across the plaza behind the fountain.
2. Expected: the avatar walks around the fountain, not through it, and stops at the clicked spot.
3. Click a spot inside the café.
4. Expected: the avatar walks to the nearest reachable cell adjacent to the café and stops.
5. While walking, press a WASD key.
6. Expected: the path cancels, keyboard control takes over.

### TS-10 — Debug overlay visual test

1. Start the dev server with `?debugPath=1`.
2. Expected: faint green/red grid overlay appears on the plaza; when a path is active, a bright
   yellow line shows the waypoints.
3. Run `npx pnpm build` and serve the production build with `?debugPath=1`.
4. Expected: no debug overlay appears.

## 13. Open questions and assumptions

### Open questions

None blocking.

### Assumptions

- **A1.** `WORLD_BOUNDS` and `COLLIDERS` remain static for the prototype's lifetime. If a future
  task adds or moves a collider, the grid rebuilds automatically at module load (it reads from
  `world.ts`); no manual cache invalidation is needed.
  - Impact if false: the grid would be stale; paths would route through new colliders. Mitigation:
    the grid is constructed at module load, so a page reload picks up any collider change.
- **A2.** TASK-007 will supply click targets as world-space `{x, z}` and a `running` flag. The
  follower accepts either shape; if `RUN_SPEED` is not yet exported, the follower uses
  `PLAYER_SPEED`.
  - Impact if false: the follower would not know when to run. Mitigation: conditional import with
    fallback.
- **A3.** The 0.5 m cell size is sufficient for the current plaza. If a future task narrows a
  corridor to < 0.68 units (the player diameter), the grid would mark it blocked, which is correct
  (the player cannot fit). If a corridor is 0.7–1.0 units wide, it occupies 1–2 cells, which is
  navigable but tight.
  - Impact if false: paths may clip tight corridors. Mitigation: the follower's `moveWithCollision`
    safety net catches micro-clips; the server rejects them.
- **A4.** The binary heap's worst-case memory is O(cells) = O(2,916) entries, each ~24 bytes
  (cell index, f, g, parent). Total ~70 KiB. Negligible.
- **A5.** The development host CPU is representative of the target audience (integrated GPU era,
  2023+). The 5 ms budget is generous; the expected measurement is < 2 ms.

### Risks and mitigations

| Risk                                                              | Mitigation                                                                                                            |
| ----------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------- |
| A\* is slower than expected on a cold start (JIT warmup)          | Benchmark uses p95 over 100 runs; first run is discarded.                                                             |
| The follower jitters when re-pathing too frequently               | 250 ms re-path cooldown (FR-19).                                                                                      |
| Debug overlay causes a production regression (bundled by mistake) | `import.meta.env.DEV` guard; reviewer checks `npx pnpm build` output.                                                 |
| TASK-007 and TASK-008 merge in a conflicting order                | TASK-008's follower is written to accept click targets from a ref; TASK-007 writes to that ref. Independent branches. |
| A future collider narrows a corridor below the player diameter    | The grid correctly marks it blocked; `moveWithCollision` prevents entry; server rejects.                              |

## 14. Documentation impact

- **Documentation required:** yes
- **Reason:** TASK-008 introduces a new subsystem (pathfinding) that affects how click-to-move
  works, how the world is traversed, and what performance characteristics the client CPU has. The
  Game Codex and Engineering Manual must reflect the new behavior so players and engineers have
  accurate information.
- **Game Codex:**
  - `docs/game/systems.md` — **update.** Add a "Pathfinding" subsection after the "Server
    authority" section, explaining the static grid + A\*, the 0.5 m resolution, the re-pathing
    triggers (target change, pushback), and that the server still validates every step.
  - `docs/game/world.md` — **update.** In the "What is walkable" section, add a note that the
    walkability grid is derived from the collider list at 0.5 m resolution and that paths go around
    (not through) buildings and the fountain.
  - `docs/game/controls.md` — **update.** In the click-to-move row (to be added by TASK-007), note
    that the avatar computes a path around obstacles; if the target is unreachable, the avatar
    walks to the nearest reachable cell.
- **Engineering Manual:**
  - `docs/technical/rendering-performance.md` — **update.** Add a "Pathfinding" subsection after
    the "Effects pipeline" section. Document: grid dimensions (54 × 54, 2,916 cells), cell size
    (0.5 m), A\* worst-case budget (< 5 ms), measured p95 value (filled in by the Implementer from
    the benchmark test), and memory footprint (~3 KiB grid + ~70 KiB A\* workspace).
  - `docs/technical/testing.md` — **update.** Add `pathfinding.test.ts` to the "Current suites"
    table under "Shared unit tests." Note the benchmark test and its pass criterion.
  - `docs/technical/architecture.md` — **update.** In the shared-packages section, note that
    `@the-simsis/game-config` now exports a pure pathfinding module with no R3F imports, and that
    it is consumed by `Characters.tsx`'s follower.
- **ADRs:** `docs/adr/` — **none.** The decision to use a static nav grid + A\* is a tactical
  choice for the current prototype, not a durable architectural decision warranting an ADR. If a
  future task migrates to NavMesh or flow fields, that migration would merit an ADR.
- **Templates/governance:** `docs/templates/spec.md`, `AGENTS.md`, `.opencode/agents/specifier.md` —
  **none.** No template or governance change is required.
- **Root/project docs:** `README.md`, `THIRD_PARTY_NOTICES.md` — **none.** No new dependency, no
  project-level change.
- **Historical records:**
  - `docs/tasks/TASK-008.md` — **update** (Orchestrator-owned; the Implementer fills in the
    "Implementation" and "Verification" sections after completion).
  - `docs/specs/TASK-008-pathfinding.md` — this document. Created by the Specifier.
  - `docs/reviews/TASK-008/evidence.md` — **create** (Reviewer-owned; created during review).
- **Validation:**
  - `npx pnpm docs:check` must pass.
  - Manual checks: verify that `docs/game/systems.md`, `docs/game/world.md`,
    `docs/game/controls.md`, `docs/technical/rendering-performance.md`,
    `docs/technical/testing.md`, and `docs/technical/architecture.md` contain the new pathfinding
    content and that all cross-references resolve.
