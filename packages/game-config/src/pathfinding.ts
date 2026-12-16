import type { Vec2 } from '@the-simsis/game-types';
import {
  CHARACTER_STANDING_HALF_WIDTH,
  PLAYER_RADIUS,
  PLAZA_GEOMETRY,
  WORLD_BOUNDS,
  isCircleClear,
  isWalkable,
  type WorldGeometry,
} from './world';

/**
 * Static 2D nav-grid + A* pathfinding.
 *
 * One grid is built per map from its `WorldGeometry` (bounds, colliders,
 * fountain, benches) and `PLAYER_RADIUS`. The plaza grid is the default for
 * every function; other maps pass their own grid as the last argument. A* uses an inline binary heap,
 * an octile heuristic, 8-directional neighbors with corner cutting disabled,
 * and a single-pass line-of-sight simplification.
 *
 * Pure module: no React, no Three.js, no DOM, no R3F. Safe in Node (Vitest)
 * and the browser (Vite).
 */

// ---------------------------------------------------------------------------
// Grid constants
// ---------------------------------------------------------------------------

export const CELL_SIZE = 0.5 as const;

const WORLD_SPAN_X = WORLD_BOUNDS.maxX - WORLD_BOUNDS.minX; // 27
const WORLD_SPAN_Z = WORLD_BOUNDS.maxZ - WORLD_BOUNDS.minZ; // 27

export const GRID_COLUMNS = Math.ceil(WORLD_SPAN_X / CELL_SIZE); // 54
export const GRID_ROWS = Math.ceil(WORLD_SPAN_Z / CELL_SIZE); // 54
export const GRID_CELL_COUNT = GRID_COLUMNS * GRID_ROWS; // 2916

// ---------------------------------------------------------------------------
// Walkability grid
// ---------------------------------------------------------------------------

export interface WalkabilityGrid {
  readonly cells: Uint8Array;
  /** Edge length of one cell in world units. */
  readonly cellSize: number;
  /** Temporary round obstacles (seated players) that shortcuts must also avoid. */
  readonly blockers?: readonly RouteBlocker[];
  readonly columns: number;
  readonly rows: number;
  /** World-space origin (minimum corner) of cell (0, 0). */
  readonly minX: number;
  readonly minZ: number;
  /** Geometry the grid was rasterised from; used for exact-target checks. */
  readonly world: WorldGeometry;
  /**
   * Radius the cells were rasterised with and shortcuts are checked against:
   * `PLAYER_RADIUS` by default, the full standing body when `bodyAware`.
   */
  readonly clearance: number;
}

/** A round obstacle that only exists for the current route search. */
export interface RouteBlocker {
  readonly x: number;
  readonly z: number;
  /** Minimum distance the walker's centre keeps from this point. */
  readonly radius: number;
}

export interface NavGridOptions {
  /** Cell edge length; `CELL_SIZE` by default. */
  readonly cellSize?: number;
  /**
   * Cells are rasterised with `PLAYER_RADIUS`, but the walker is the wider
   * facing-aware body (`isBodyWalkable`). On a map with narrow props this lets
   * a path clip a corner the body cannot pass (a shortcut past a kiosk corner,
   * or a hop across a thin wall between two cell centres), and the follower
   * then re-plans the same path for ever. With `bodyAware` the cells and the
   * line-of-sight shortcuts use `CHARACTER_STANDING_HALF_WIDTH`, a superset of
   * the body whatever its facing, so every path point has body clearance.
   * The game maps always use it (`createWorldNavGrid`).
   */
  readonly bodyAware?: boolean;
}

/** Rasterises one map into a walkability grid. Build once per map and reuse. */
export function createNavGrid(world: WorldGeometry, options: NavGridOptions = {}): WalkabilityGrid {
  const cellSize = options.cellSize ?? CELL_SIZE;
  const columns = Math.ceil((world.bounds.maxX - world.bounds.minX) / cellSize);
  const rows = Math.ceil((world.bounds.maxZ - world.bounds.minZ) / cellSize);
  const clearance = options.bodyAware === true ? CHARACTER_STANDING_HALF_WIDTH : PLAYER_RADIUS;
  const cells = new Uint8Array(columns * rows);
  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < columns; col++) {
      const center = {
        x: world.bounds.minX + (col + 0.5) * cellSize,
        z: world.bounds.minZ + (row + 0.5) * cellSize,
      };
      const open = options.bodyAware
        ? isCircleClear(center, clearance, world)
        : isWalkable(center, clearance, world);
      cells[row * columns + col] = open ? 1 : 0;
    }
  }
  return {
    cells,
    cellSize,
    columns,
    rows,
    minX: world.bounds.minX,
    minZ: world.bounds.minZ,
    world,
    clearance,
  };
}

/** Plaza grid. Built once at import time; the default for every function. */
export const walkabilityGrid: WalkabilityGrid = createNavGrid(PLAZA_GEOMETRY);

// ---------------------------------------------------------------------------
// Coordinate helpers
// ---------------------------------------------------------------------------

/** Convert a world position to a grid cell. Clamps to the nearest edge cell. */
export function worldToCell(
  x: number,
  z: number,
  grid: WalkabilityGrid = walkabilityGrid,
): { col: number; row: number } {
  const col = Math.min(grid.columns - 1, Math.max(0, Math.floor((x - grid.minX) / grid.cellSize)));
  const row = Math.min(grid.rows - 1, Math.max(0, Math.floor((z - grid.minZ) / grid.cellSize)));
  return { col, row };
}

/** Convert a grid cell to its world-space center. */
export function cellToWorld(
  col: number,
  row: number,
  grid: WalkabilityGrid = walkabilityGrid,
): Vec2 {
  return {
    x: grid.minX + (col + 0.5) * grid.cellSize,
    z: grid.minZ + (row + 0.5) * grid.cellSize,
  };
}

function isCellWalkable(grid: WalkabilityGrid, col: number, row: number): boolean {
  if (col < 0 || col >= grid.columns || row < 0 || row >= grid.rows) return false;
  return grid.cells[row * grid.columns + col] === 1;
}

// ---------------------------------------------------------------------------
// A* search
// ---------------------------------------------------------------------------

const SQRT2 = Math.SQRT2;
const SQRT2_MINUS_1 = SQRT2 - 1;

/** Octile distance heuristic (admissible, consistent for 8-dir). */
function octileHeuristic(ax: number, az: number, bx: number, bz: number): number {
  const dx = Math.abs(ax - bx);
  const dz = Math.abs(az - bz);
  return Math.max(dx, dz) + SQRT2_MINUS_1 * Math.min(dx, dz);
}

// Cardinal directions: [dcol, dz, cost]
const CARDINAL_DIRS: readonly [number, number, number][] = [
  [0, -1, 1],
  [1, 0, 1],
  [0, 1, 1],
  [-1, 0, 1],
];

// Diagonal directions: [dcol, dz, cost, adjacent cardinal 1 col, adjacent cardinal 1 row, adjacent cardinal 2 col, adjacent cardinal 2 row]
const DIAGONAL_DIRS: readonly [number, number, number, number, number, number, number][] = [
  [-1, -1, SQRT2, -1, 0, 0, -1],
  [1, -1, SQRT2, 1, 0, 0, -1],
  [-1, 1, SQRT2, -1, 0, 0, 1],
  [1, 1, SQRT2, 1, 0, 0, 1],
];

/**
 * Find a path from `from` to `to` in world space. Returns an array of
 * world-space waypoints (cell centers) or `null` if no path exists.
 *
 * The path starts at `from`'s cell and ends at `to`'s cell. If either endpoint
 * is unwalkable, the caller should use `snapToNearestReachable` first.
 *
 * `maxPathLength` caps the number of expanded nodes (defaults to cell count).
 */
export function findPath(
  from: Vec2,
  to: Vec2,
  maxPathLength?: number,
  grid: WalkabilityGrid = walkabilityGrid,
): Vec2[] | null {
  const columns = grid.columns;
  const cellCount = grid.columns * grid.rows;
  const startCell = worldToCell(from.x, from.z, grid);
  const goalCell = worldToCell(to.x, to.z, grid);

  if (!isCellWalkable(grid, startCell.col, startCell.row)) return null;
  if (!isCellWalkable(grid, goalCell.col, goalCell.row)) return null;

  const startIdx = startCell.row * columns + startCell.col;
  const goalIdx = goalCell.row * columns + goalCell.col;

  if (startIdx === goalIdx) {
    return [cellToWorld(startCell.col, startCell.row, grid)];
  }

  const nodeLimit = maxPathLength ?? cellCount;

  // A* data structures.
  const gScore = new Float64Array(cellCount);
  gScore.fill(Infinity);
  gScore[startIdx] = 0;

  const fScore = new Float64Array(cellCount);
  fScore.fill(Infinity);
  fScore[startIdx] = octileHeuristic(startCell.col, startCell.row, goalCell.col, goalCell.row);

  const parent = new Int32Array(cellCount);
  parent.fill(-1);

  const closed = new Uint8Array(cellCount);

  // Inline binary min-heap keyed on fScore, tie-breaking on cell index.
  const heap: number[] = [startIdx];

  function heapPush(idx: number): void {
    heap.push(idx);
    let i = heap.length - 1;
    while (i > 0) {
      const pi = (i - 1) >> 1;
      if (heapLessThan(i, pi)) {
        const tmp = heap[i]!;
        heap[i] = heap[pi]!;
        heap[pi] = tmp;
        i = pi;
      } else {
        break;
      }
    }
  }

  function heapPop(): number {
    const top = heap[0]!;
    const last = heap.pop()!;
    if (heap.length > 0) {
      heap[0] = last;
      let i = 0;
      const len = heap.length;
      while (true) {
        let smallest = i;
        const l = 2 * i + 1;
        const r = 2 * i + 2;
        if (l < len && heapLessThan(l, smallest)) smallest = l;
        if (r < len && heapLessThan(r, smallest)) smallest = r;
        if (smallest === i) break;
        const tmp = heap[i]!;
        heap[i] = heap[smallest]!;
        heap[smallest] = tmp;
        i = smallest;
      }
    }
    return top;
  }

  function heapLessThan(a: number, b: number): boolean {
    const ha = heap[a]!;
    const hb = heap[b]!;
    const fa = fScore[ha]!;
    const fb = fScore[hb]!;
    if (fa !== fb) return fa < fb;
    return ha < hb; // tie-break: lower cell index first
  }

  let expanded = 0;

  while (heap.length > 0 && expanded < nodeLimit) {
    const currentIdx = heapPop();
    if (closed[currentIdx]) continue;
    closed[currentIdx] = 1;
    expanded++;

    if (currentIdx === goalIdx) {
      return reconstructPath(startIdx, goalIdx, parent, grid);
    }

    const curCol = currentIdx % columns;
    const curRow = (currentIdx - curCol) / columns;
    const curG = gScore[currentIdx]!;

    // Cardinal neighbors (always allowed if walkable).
    for (const dir of CARDINAL_DIRS) {
      const dc = dir[0];
      const dr = dir[1];
      const cost = dir[2];
      const nc = curCol + dc;
      const nr = curRow + dr;
      if (!isCellWalkable(grid, nc, nr)) continue;
      const nIdx = nr * columns + nc;
      if (closed[nIdx]) continue;
      const tentativeG = curG + cost;
      if (tentativeG < gScore[nIdx]!) {
        gScore[nIdx] = tentativeG;
        fScore[nIdx] = tentativeG + octileHeuristic(nc, nr, goalCell.col, goalCell.row);
        parent[nIdx] = currentIdx;
        heapPush(nIdx);
      }
    }

    // Diagonal neighbors: corner cutting disabled — both adjacent cardinals must be walkable.
    for (const dir of DIAGONAL_DIRS) {
      const dc = dir[0];
      const dr = dir[1];
      const cost = dir[2];
      const ac1 = dir[3];
      const ar1 = dir[4];
      const ac2 = dir[5];
      const ar2 = dir[6];
      const nc = curCol + dc;
      const nr = curRow + dr;
      if (!isCellWalkable(grid, nc, nr)) continue;
      if (
        (!isCellWalkable(grid, curCol + ac1, curRow + ar1) ||
          !isCellWalkable(grid, curCol + ac2, curRow + ar2)) &&
        !fitsDiagonally(grid, curCol, curRow, nc, nr)
      ) {
        continue;
      }
      const nIdx = nr * columns + nc;
      if (closed[nIdx]) continue;
      const tentativeG = curG + cost;
      if (tentativeG < gScore[nIdx]!) {
        gScore[nIdx] = tentativeG;
        fScore[nIdx] = tentativeG + octileHeuristic(nc, nr, goalCell.col, goalCell.row);
        parent[nIdx] = currentIdx;
        heapPush(nIdx);
      }
    }
  }

  return null;
}

/**
 * On a fine grid two clear cells that touch only at a corner are still
 * connected when the body fits half way between them: a slanted gap between two
 * props has no pair of side cells. The coarse default grid never cuts corners.
 */
export function fitsDiagonally(
  grid: WalkabilityGrid,
  col: number,
  row: number,
  nextCol: number,
  nextRow: number,
): boolean {
  if (grid.cellSize >= CELL_SIZE) return false;
  const a = cellToWorld(col, row, grid);
  const b = cellToWorld(nextCol, nextRow, grid);
  const middle = { x: (a.x + b.x) / 2, z: (a.z + b.z) / 2 };
  return (
    isCircleClear(middle, grid.clearance, grid.world) &&
    !grid.blockers?.some((o) => Math.hypot(middle.x - o.x, middle.z - o.z) < o.radius)
  );
}

/** Reconstruct the cell-index path from parent pointers, then convert to world waypoints. */
function reconstructPath(
  startIdx: number,
  goalIdx: number,
  parent: Int32Array,
  grid: WalkabilityGrid,
): Vec2[] {
  const indices: number[] = [];
  let idx = goalIdx;
  while (idx !== -1) {
    indices.push(idx);
    if (idx === startIdx) break;
    idx = parent[idx] ?? -1;
  }
  indices.reverse();

  // Line-of-sight simplification. A fine grid yields long straight runs, so
  // only its turning points are tested; that keeps a route search short.
  const simplified = lineOfSightSimplify(
    grid.cellSize < CELL_SIZE ? turningPoints(indices) : indices,
    grid,
  );

  return simplified.map((i) => {
    const col = i % grid.columns;
    const row = (i - col) / grid.columns;
    return cellToWorld(col, row, grid);
  });
}

/** Drops the cells inside a straight run; both ends and every turn stay. */
function turningPoints(indices: number[]): number[] {
  return indices.filter(
    (index, i) =>
      i === 0 || i === indices.length - 1 || index - indices[i - 1]! !== indices[i + 1]! - index,
  );
}

// ---------------------------------------------------------------------------
// Line-of-sight simplification (Bresenham walk)
// ---------------------------------------------------------------------------

/**
 * Reduce the raw cell-index path by connecting the farthest visible waypoint
 * from each anchor. Uses a Bresenham-style walk on the grid to check
 * line-of-sight.
 */
function lineOfSightSimplify(indices: number[], grid: WalkabilityGrid): number[] {
  if (indices.length <= 2) return indices;

  const result: number[] = [indices[0]!];
  let anchor = 0;

  while (anchor < indices.length - 1) {
    let farthestVisible = anchor + 1;

    for (let candidate = indices.length - 1; candidate > anchor + 1; candidate--) {
      if (
        hasLineOfSight(indices[anchor]!, indices[candidate]!, grid) &&
        (grid.clearance === PLAYER_RADIUS ||
          clearsAlong(indices[anchor]!, indices[candidate]!, grid))
      ) {
        farthestVisible = candidate;
        break;
      }
    }

    result.push(indices[farthestVisible]!);
    anchor = farthestVisible;
  }

  return result;
}

/** Sampling step along a shortcut, well under the body radius. */
const BODY_SAMPLE_STEP = 0.05;

/**
 * True when a circle of the grid's clearance stays walkable at every sampled
 * point of the straight segment between two cell centres. Bresenham only
 * tests cell centres, so a thin obstacle between them needs this.
 */
function clearsAlong(a: number, b: number, grid: WalkabilityGrid): boolean {
  const aCol = a % grid.columns;
  const bCol = b % grid.columns;
  const from = cellToWorld(aCol, (a - aCol) / grid.columns, grid);
  const to = cellToWorld(bCol, (b - bCol) / grid.columns, grid);
  const length = Math.hypot(to.x - from.x, to.z - from.z);
  const steps = Math.max(1, Math.ceil(length / BODY_SAMPLE_STEP));
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const point = { x: from.x + (to.x - from.x) * t, z: from.z + (to.z - from.z) * t };
    if (!isCircleClear(point, grid.clearance, grid.world)) return false;
    if (grid.blockers?.some((b) => Math.hypot(point.x - b.x, point.z - b.z) < b.radius)) {
      return false;
    }
  }
  return true;
}

/** Check if two cell indices have a clear line-of-sight via Bresenham walk. */
function hasLineOfSight(a: number, b: number, grid: WalkabilityGrid): boolean {
  const aCol = a % grid.columns;
  const aRow = (a - aCol) / grid.columns;
  const bCol = b % grid.columns;
  const bRow = (b - bCol) / grid.columns;

  let col = aCol;
  let row = aRow;
  const dcol = Math.abs(bCol - aCol);
  const drow = Math.abs(bRow - aRow);
  const stepCol = bCol > aCol ? 1 : bCol < aCol ? -1 : 0;
  const stepRow = bRow > aRow ? 1 : bRow < aRow ? -1 : 0;

  // Bresenham's line algorithm.
  if (dcol >= drow) {
    let error = dcol / 2;
    for (let i = 0; i < dcol; i++) {
      col += stepCol;
      error -= drow;
      if (error < 0) {
        row += stepRow;
        error += dcol;
      }
      if (!isCellWalkable(grid, col, row)) return false;
    }
  } else {
    let error = drow / 2;
    for (let i = 0; i < drow; i++) {
      row += stepRow;
      error -= dcol;
      if (error < 0) {
        col += stepCol;
        error += drow;
      }
      if (!isCellWalkable(grid, col, row)) return false;
    }
  }

  return true;
}

// ---------------------------------------------------------------------------
// Snap to nearest reachable
// ---------------------------------------------------------------------------

/** Default maximum snap radius in world units (10 cells). */
export const MAX_SNAP_RADIUS = 5;

/**
 * Path to the goal cell plus the exact target when it is walkable. A* returns
 * cell centers; appending the requested point lets the follower finish on the
 * precise contact plane instead of stopping at the nearest cell center.
 */
export function findPathWithTarget(
  from: Vec2,
  to: Vec2,
  maxPathLength?: number,
  grid: WalkabilityGrid = walkabilityGrid,
): Vec2[] | null {
  const snapped = snapToNearestReachable(to, MAX_SNAP_RADIUS, grid) ?? to;
  const path = findPath(from, snapped, maxPathLength, grid);
  if (!path) return null;
  const last = path.at(-1);
  if (!last) return path;
  if (Math.abs(last.x - to.x) < 1e-9 && Math.abs(last.z - to.z) < 1e-9) return path;
  if (!isWalkable(to, PLAYER_RADIUS, grid.world)) return path;
  return [...path, { x: to.x, z: to.z }];
}

/**
 * Find the nearest walkable cell to `pos` by spiral search. Returns the world
 * position of that cell, or `null` if no reachable cell exists within
 * `maxRadius` (world units, default `MAX_SNAP_RADIUS`).
 */
export function snapToNearestReachable(
  pos: Vec2,
  maxRadius: number = MAX_SNAP_RADIUS,
  grid: WalkabilityGrid = walkabilityGrid,
): Vec2 | null {
  const center = worldToCell(pos.x, pos.z, grid);

  // If the center is already walkable, return it.
  if (isCellWalkable(grid, center.col, center.row)) {
    return cellToWorld(center.col, center.row, grid);
  }

  const cellRadius = Math.ceil(maxRadius / grid.cellSize);

  // Spiral outward from the center.
  let bestDist = Infinity;
  let bestCol = -1;
  let bestRow = -1;

  for (let ring = 1; ring <= cellRadius; ring++) {
    let col = center.col - ring;
    let row = center.row - ring;

    // Walk the perimeter of the ring.
    // Top edge: left to right
    for (let i = 0; i < 2 * ring; i++) {
      checkCell(col + i, row);
    }
    col += 2 * ring;
    // Right edge: top to bottom
    for (let i = 0; i < 2 * ring; i++) {
      checkCell(col, row + i);
    }
    row += 2 * ring;
    // Bottom edge: right to left
    for (let i = 0; i < 2 * ring; i++) {
      checkCell(col - i, row);
    }
    col -= 2 * ring;
    // Left edge: bottom to top
    for (let i = 0; i < 2 * ring; i++) {
      checkCell(col, row - i);
    }

    if (bestCol >= 0) {
      return cellToWorld(bestCol, bestRow, grid);
    }
  }

  return null;

  function checkCell(c: number, r: number): void {
    if (!isCellWalkable(grid, c, r)) return;
    const dx = c - center.col;
    const dz = r - center.row;
    const dist = dx * dx + dz * dz;
    if (dist < bestDist) {
      bestDist = dist;
      bestCol = c;
      bestRow = r;
    }
  }
}
