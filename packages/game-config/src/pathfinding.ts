import type { Vec2 } from '@the-simsis/game-types';
import { PLAYER_RADIUS, WORLD_BOUNDS, isWalkable } from './world';

/**
 * Static 2D nav-grid + A* pathfinding for the plaza.
 *
 * The grid is built once at module load from the canonical `WORLD_BOUNDS`,
 * `COLLIDERS`, `FOUNTAIN`, and `PLAYER_RADIUS`. A* uses an inline binary heap,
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
  readonly columns: number;
  readonly rows: number;
}

function buildWalkabilityGrid(): WalkabilityGrid {
  const cells = new Uint8Array(GRID_CELL_COUNT);
  for (let row = 0; row < GRID_ROWS; row++) {
    for (let col = 0; col < GRID_COLUMNS; col++) {
      const world = cellToWorldUnsafe(col, row);
      cells[row * GRID_COLUMNS + col] = isWalkable(world, PLAYER_RADIUS) ? 1 : 0;
    }
  }
  return { cells, columns: GRID_COLUMNS, rows: GRID_ROWS };
}

/** Cell center in world space (no bounds clamp — used during grid construction). */
function cellToWorldUnsafe(col: number, row: number): Vec2 {
  return {
    x: WORLD_BOUNDS.minX + (col + 0.5) * CELL_SIZE,
    z: WORLD_BOUNDS.minZ + (row + 0.5) * CELL_SIZE,
  };
}

/** Module-level singleton. Built once at import time. */
export const walkabilityGrid: WalkabilityGrid = buildWalkabilityGrid();

// ---------------------------------------------------------------------------
// Coordinate helpers
// ---------------------------------------------------------------------------

/** Convert a world position to a grid cell. Clamps to the nearest edge cell. */
export function worldToCell(x: number, z: number): { col: number; row: number } {
  const col = Math.min(
    GRID_COLUMNS - 1,
    Math.max(0, Math.floor((x - WORLD_BOUNDS.minX) / CELL_SIZE)),
  );
  const row = Math.min(GRID_ROWS - 1, Math.max(0, Math.floor((z - WORLD_BOUNDS.minZ) / CELL_SIZE)));
  return { col, row };
}

/** Convert a grid cell to its world-space center. */
export function cellToWorld(col: number, row: number): Vec2 {
  return {
    x: WORLD_BOUNDS.minX + (col + 0.5) * CELL_SIZE,
    z: WORLD_BOUNDS.minZ + (row + 0.5) * CELL_SIZE,
  };
}

function cellIndex(col: number, row: number): number {
  return row * GRID_COLUMNS + col;
}

function isCellWalkable(col: number, row: number): boolean {
  if (col < 0 || col >= GRID_COLUMNS || row < 0 || row >= GRID_ROWS) return false;
  return walkabilityGrid.cells[row * GRID_COLUMNS + col] === 1;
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
export function findPath(from: Vec2, to: Vec2, maxPathLength?: number): Vec2[] | null {
  const startCell = worldToCell(from.x, from.z);
  const goalCell = worldToCell(to.x, to.z);

  if (!isCellWalkable(startCell.col, startCell.row)) return null;
  if (!isCellWalkable(goalCell.col, goalCell.row)) return null;

  const startIdx = cellIndex(startCell.col, startCell.row);
  const goalIdx = cellIndex(goalCell.col, goalCell.row);

  if (startIdx === goalIdx) {
    return [cellToWorld(startCell.col, startCell.row)];
  }

  const nodeLimit = maxPathLength ?? GRID_CELL_COUNT;

  // A* data structures.
  const gScore = new Float64Array(GRID_CELL_COUNT);
  gScore.fill(Infinity);
  gScore[startIdx] = 0;

  const fScore = new Float64Array(GRID_CELL_COUNT);
  fScore.fill(Infinity);
  fScore[startIdx] = octileHeuristic(startCell.col, startCell.row, goalCell.col, goalCell.row);

  const parent = new Int32Array(GRID_CELL_COUNT);
  parent.fill(-1);

  const closed = new Uint8Array(GRID_CELL_COUNT);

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
      return reconstructPath(startIdx, goalIdx, parent);
    }

    const curCol = currentIdx % GRID_COLUMNS;
    const curRow = (currentIdx - curCol) / GRID_COLUMNS;
    const curG = gScore[currentIdx]!;

    // Cardinal neighbors (always allowed if walkable).
    for (const dir of CARDINAL_DIRS) {
      const dc = dir[0];
      const dr = dir[1];
      const cost = dir[2];
      const nc = curCol + dc;
      const nr = curRow + dr;
      if (!isCellWalkable(nc, nr)) continue;
      const nIdx = cellIndex(nc, nr);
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
      if (!isCellWalkable(nc, nr)) continue;
      if (!isCellWalkable(curCol + ac1, curRow + ar1)) continue;
      if (!isCellWalkable(curCol + ac2, curRow + ar2)) continue;
      const nIdx = cellIndex(nc, nr);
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

/** Reconstruct the cell-index path from parent pointers, then convert to world waypoints. */
function reconstructPath(startIdx: number, goalIdx: number, parent: Int32Array): Vec2[] {
  const indices: number[] = [];
  let idx = goalIdx;
  while (idx !== -1) {
    indices.push(idx);
    if (idx === startIdx) break;
    idx = parent[idx] ?? -1;
  }
  indices.reverse();

  // Line-of-sight simplification.
  const simplified = lineOfSightSimplify(indices);

  return simplified.map((i) => {
    const col = i % GRID_COLUMNS;
    const row = (i - col) / GRID_COLUMNS;
    return cellToWorld(col, row);
  });
}

// ---------------------------------------------------------------------------
// Line-of-sight simplification (Bresenham walk)
// ---------------------------------------------------------------------------

/**
 * Reduce the raw cell-index path by connecting the farthest visible waypoint
 * from each anchor. Uses a Bresenham-style walk on the grid to check
 * line-of-sight.
 */
function lineOfSightSimplify(indices: number[]): number[] {
  if (indices.length <= 2) return indices;

  const result: number[] = [indices[0]!];
  let anchor = 0;

  while (anchor < indices.length - 1) {
    let farthestVisible = anchor + 1;

    for (let candidate = indices.length - 1; candidate > anchor + 1; candidate--) {
      if (hasLineOfSight(indices[anchor]!, indices[candidate]!)) {
        farthestVisible = candidate;
        break;
      }
    }

    result.push(indices[farthestVisible]!);
    anchor = farthestVisible;
  }

  return result;
}

/** Check if two cell indices have a clear line-of-sight via Bresenham walk. */
function hasLineOfSight(a: number, b: number): boolean {
  const aCol = a % GRID_COLUMNS;
  const aRow = (a - aCol) / GRID_COLUMNS;
  const bCol = b % GRID_COLUMNS;
  const bRow = (b - bCol) / GRID_COLUMNS;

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
      if (!isCellWalkable(col, row)) return false;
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
      if (!isCellWalkable(col, row)) return false;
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
export function findPathWithTarget(from: Vec2, to: Vec2, maxPathLength?: number): Vec2[] | null {
  const snapped = snapToNearestReachable(to) ?? to;
  const path = findPath(from, snapped, maxPathLength);
  if (!path) return null;
  const last = path.at(-1);
  if (!last) return path;
  if (Math.abs(last.x - to.x) < 1e-9 && Math.abs(last.z - to.z) < 1e-9) return path;
  if (!isWalkable(to, PLAYER_RADIUS)) return path;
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
): Vec2 | null {
  const center = worldToCell(pos.x, pos.z);

  // If the center is already walkable, return it.
  if (isCellWalkable(center.col, center.row)) {
    return cellToWorld(center.col, center.row);
  }

  const cellRadius = Math.ceil(maxRadius / CELL_SIZE);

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
      return cellToWorld(bestCol, bestRow);
    }
  }

  return null;

  function checkCell(c: number, r: number): void {
    if (!isCellWalkable(c, r)) return;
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
