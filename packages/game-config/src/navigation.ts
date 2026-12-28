import type { Vec2 } from '@the-simsis/game-types';
import {
  MAX_SNAP_RADIUS,
  cellToWorld,
  createNavGrid,
  findPath,
  fitsDiagonally,
  worldToCell,
  type RouteBlocker,
  type WalkabilityGrid,
} from './pathfinding';
import {
  CHARACTER_STANDING_HALF_WIDTH,
  PLAYER_RADIUS,
  isBodyWalkable,
  isCircleClear,
  isWalkable,
  type WorldGeometry,
} from './world';

/**
 * Route planning and path following for the click-to-move walker.
 *
 * The client and the tests share this module, so what the tests walk is what
 * the game walks. Pure: no React, no Three.js, no DOM. The walker never moves
 * anything itself; the caller applies each step with its own collision rules.
 */

/** Fine enough that any gap of 0.69 or more keeps at least one walkable cell. */
export const NAV_CELL_SIZE = 0.25;

/** Intermediate waypoints count as reached inside this distance. */
export const WAYPOINT_REACH_THRESHOLD = 0.15;
/** Closer than this a waypoint is always reached, even around a tight corner. */
const WAYPOINT_EXACT_THRESHOLD = 0.03;
/** The remaining path must shrink by at least this much to count as progress. */
const PROGRESS_EPSILON = 0.05;
/** Seconds without progress before the first re-plan; it grows with each retry. */
const STUCK_PATIENCE_SECONDS = 0.5;
export const MAX_REPLANS = 3;
/** Sampling step along a segment, well under the body depth. */
const SEGMENT_SAMPLE_STEP = 0.05;
/**
 * Room kept from a corner that is cut. Between two samples a body gets up to 1.4 mm closer to it, and one that
 * walks, in steps shorter than a sample, would stop there (TASK-090).
 */
const CORNER_MARGIN = 0.004;
/**
 * How far from the walker a first grid cell is searched. A body can stand in a
 * slot too narrow to hold a cell centre, so this reaches past such a slot.
 */
const START_SEARCH_CELLS = 12;
/** A later goal in the list must be this much shorter per rank to win. */
const GOAL_RANK_PENALTY = 0.1;
/** Full routes compared before the best one wins. */
const MAX_COMPARED_ROUTES = 3;

/** Body-clearance grid of one map. Build once per map and reuse. */
export function createWorldNavGrid(world: WorldGeometry): WalkabilityGrid {
  return createNavGrid(world, { bodyAware: true, cellSize: NAV_CELL_SIZE });
}

export interface Route {
  /** Points to walk after the starting position, ending at `goal`. */
  readonly waypoints: readonly Vec2[];
  readonly goal: Vec2;
  /** True when the goal is one of the requested points, not a nearby stand-in. */
  readonly exact: boolean;
  readonly length: number;
}

export interface PlanOptions {
  readonly blockers?: readonly RouteBlocker[];
  /**
   * When no requested goal is reachable, walk to the closest reachable point
   * next to the first one (a click on a prop). Off for seats.
   */
  readonly snap?: boolean;
}

function distance(a: Vec2, b: Vec2): number {
  return Math.hypot(b.x - a.x, b.z - a.z);
}

function isBlocked(point: Vec2, blockers: readonly RouteBlocker[]): boolean {
  return blockers.some((b) => Math.hypot(point.x - b.x, point.z - b.z) < b.radius);
}

function everySample(a: Vec2, b: Vec2, test: (point: Vec2) => boolean): boolean {
  const steps = Math.max(1, Math.ceil(distance(a, b) / SEGMENT_SAMPLE_STEP));
  for (let i = 1; i <= steps; i += 1) {
    const t = i / steps;
    if (!test({ x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t })) return false;
  }
  return true;
}

/** The segment is free for a body of any facing. */
function isOpenSegment(grid: WalkabilityGrid, a: Vec2, b: Vec2): boolean {
  const blockers = grid.blockers ?? [];
  return everySample(
    a,
    b,
    (p) =>
      isCircleClear(p, CHARACTER_STANDING_HALF_WIDTH + CORNER_MARGIN, grid.world) &&
      !isBlocked(p, blockers),
  );
}

/** The segment is free for a body that faces the way it walks. */
function isHeadOnSegment(grid: WalkabilityGrid, a: Vec2, b: Vec2): boolean {
  const heading = Math.atan2(b.x - a.x, b.z - a.z);
  const blockers = grid.blockers ?? [];
  return everySample(
    a,
    b,
    (p) => isBodyWalkable(p, heading, PLAYER_RADIUS, grid.world) && !isBlocked(p, blockers),
  );
}

/** Copy of the grid with the blockers closed. A blocker the walker overlaps shrinks to let it out. */
function withBlockers(
  grid: WalkabilityGrid,
  from: Vec2,
  blockers: readonly RouteBlocker[],
): WalkabilityGrid {
  if (blockers.length === 0) return grid;
  const active = blockers.map((b) => ({
    x: b.x,
    z: b.z,
    radius: Math.min(b.radius + 0.02, Math.max(0, Math.hypot(from.x - b.x, from.z - b.z) - 0.02)),
  }));
  const cells = grid.cells.slice();
  for (let index = 0; index < cells.length; index += 1) {
    if (cells[index] !== 1) continue;
    const col = index % grid.columns;
    const center = cellToWorld(col, (index - col) / grid.columns, grid);
    if (isBlocked(center, active)) cells[index] = 0;
  }
  return { ...grid, cells, blockers: active };
}

/** Nearest cell the walker can walk straight to; the nearest walkable one if none. */
function findStartCell(grid: WalkabilityGrid, from: Vec2): number | null {
  const center = worldToCell(from.x, from.z, grid);
  const candidates: { index: number; point: Vec2; distance: number }[] = [];
  for (let dr = -START_SEARCH_CELLS; dr <= START_SEARCH_CELLS; dr += 1) {
    for (let dc = -START_SEARCH_CELLS; dc <= START_SEARCH_CELLS; dc += 1) {
      const col = center.col + dc;
      const row = center.row + dr;
      if (col < 0 || col >= grid.columns || row < 0 || row >= grid.rows) continue;
      const index = row * grid.columns + col;
      if (grid.cells[index] !== 1) continue;
      const point = cellToWorld(col, row, grid);
      candidates.push({ index, point, distance: distance(from, point) });
    }
  }
  candidates.sort((a, b) => a.distance - b.distance || a.index - b.index);
  const open = candidates.find((c) => isHeadOnSegment(grid, from, c.point));
  return (open ?? candidates[0])?.index ?? null;
}

/** Last connected area per unblocked grid; most clicks stay inside it. */
const connectedCache = new WeakMap<WalkabilityGrid, Uint8Array>();

function connectedTo(grid: WalkabilityGrid, start: number): Uint8Array {
  const cached = connectedCache.get(grid);
  if (cached?.[start]) return cached;
  const reached = floodFrom(grid, start);
  if (!grid.blockers) connectedCache.set(grid, reached);
  return reached;
}

/** Marks every cell connected to `start`, by the same moves the search makes. */
function floodFrom(grid: WalkabilityGrid, start: number): Uint8Array {
  const reached = new Uint8Array(grid.cells.length);
  const queue = [start];
  reached[start] = 1;
  const isOpen = (col: number, row: number): boolean =>
    col >= 0 &&
    col < grid.columns &&
    row >= 0 &&
    row < grid.rows &&
    grid.cells[row * grid.columns + col] === 1;
  while (queue.length > 0) {
    const index = queue.pop()!;
    const col = index % grid.columns;
    const row = (index - col) / grid.columns;
    for (let dr = -1; dr <= 1; dr += 1) {
      for (let dc = -1; dc <= 1; dc += 1) {
        const nc = col + dc;
        const nr = row + dr;
        if (!isOpen(nc, nr) || reached[nr * grid.columns + nc]) continue;
        if (
          dc !== 0 &&
          dr !== 0 &&
          !(isOpen(nc, row) && isOpen(col, nr)) &&
          !fitsDiagonally(grid, col, row, nc, nr)
        ) {
          continue;
        }
        reached[nr * grid.columns + nc] = 1;
        queue.push(nr * grid.columns + nc);
      }
    }
  }
  return reached;
}

/** Reachable cell centres near `point`, closest first. */
function reachableNear(
  grid: WalkabilityGrid,
  reached: Uint8Array,
  point: Vec2,
  maxDistance: number,
): Vec2[] {
  const found: { point: Vec2; distance: number }[] = [];
  const center = worldToCell(point.x, point.z, grid);
  const radius = Math.ceil(maxDistance / grid.cellSize);
  for (let row = center.row - radius; row <= center.row + radius; row += 1) {
    for (let col = center.col - radius; col <= center.col + radius; col += 1) {
      if (col < 0 || col >= grid.columns || row < 0 || row >= grid.rows) continue;
      if (!reached[row * grid.columns + col]) continue;
      const cell = cellToWorld(col, row, grid);
      const d = distance(point, cell);
      if (d <= maxDistance) found.push({ point: cell, distance: d });
    }
  }
  return found.sort((a, b) => a.distance - b.distance).map((entry) => entry.point);
}

/** How far from a requested goal the last grid cell may be for an exact finish. */
const EXACT_FINISH_RADIUS = 1.1;

/**
 * Plans from the walker's real position to the best of `goals` (ordered by
 * preference). Every segment that leaves the grid is checked, so a returned
 * route never ends by walking through a prop. Returns null when nothing can be
 * reached.
 */
export function planRoute(
  grid: WalkabilityGrid,
  from: Vec2,
  goals: readonly Vec2[],
  options: PlanOptions = {},
): Route | null {
  const effective = withBlockers(grid, from, options.blockers ?? []);
  const start = findStartCell(effective, from);
  if (start === null) return null;
  const reached = connectedTo(effective, start);
  const startCol = start % grid.columns;
  const startPoint = cellToWorld(startCol, (start - startCol) / grid.columns, effective);

  const route = (cell: Vec2, goal: Vec2, exact: boolean): Route | null => {
    const path = findPath(startPoint, cell, undefined, effective);
    if (!path) return null;
    // Skip the start cell when the walker can head straight for the second point.
    const skipStart = path.length > 1 && isOpenSegment(effective, from, path[1]!);
    const waypoints = skipStart ? path.slice(1) : path.slice();
    if (distance(waypoints.at(-1)!, goal) > 1e-6) waypoints.push({ x: goal.x, z: goal.z });
    let length = 0;
    let previous = from;
    for (const point of waypoints) {
      length += distance(previous, point);
      previous = point;
    }
    return { waypoints, goal, exact, length };
  };

  let best: Route | null = null;
  let bestScore = Infinity;
  let compared = 0;
  // Most promising first, so the search can stop after a few full routes.
  const ranked = goals
    .map((goal, rank) => ({ goal, penalty: rank * GOAL_RANK_PENALTY }))
    .sort((a, b) => distance(from, a.goal) + a.penalty - distance(from, b.goal) - b.penalty);
  for (const { goal, penalty } of ranked) {
    if (compared >= MAX_COMPARED_ROUTES || distance(from, goal) + penalty >= bestScore) break;
    if (!isWalkable(goal, PLAYER_RADIUS, grid.world)) continue;
    let candidate: Route | null = null;
    // Already next to the goal: walk straight, even out of a spot with no cell.
    if (distance(from, goal) <= EXACT_FINISH_RADIUS && isHeadOnSegment(effective, from, goal)) {
      candidate = {
        waypoints: [{ x: goal.x, z: goal.z }],
        goal,
        exact: true,
        length: distance(from, goal),
      };
    } else {
      const cell = reachableNear(effective, reached, goal, EXACT_FINISH_RADIUS).find((point) =>
        isHeadOnSegment(effective, point, goal),
      );
      if (cell) candidate = route(cell, goal, true);
    }
    if (!candidate) continue;
    compared += 1;
    const score = candidate.length + penalty;
    if (score < bestScore) {
      best = candidate;
      bestScore = score;
    }
  }
  if (best || options.snap !== true || goals.length === 0) return best;

  const nearest = reachableNear(effective, reached, goals[0]!, MAX_SNAP_RADIUS)[0];
  return nearest ? route(nearest, nearest, false) : null;
}

export type WalkState =
  | {
      readonly kind: 'walking';
      readonly waypoint: Vec2;
      /** Route length left to the goal, for braking. */
      readonly remaining: number;
    }
  | { readonly kind: 'arrived' }
  | { readonly kind: 'failed' };

export interface RouteWalkerOptions {
  readonly snap?: boolean;
  /** Arrival distance at the final point. */
  readonly arrivalTolerance?: number;
}

/**
 * Follows a route with progress-based stuck detection: when the remaining path
 * stops shrinking it re-plans from where it stands, at most `MAX_REPLANS`
 * times with growing patience, and then reports `failed`.
 */
export class RouteWalker {
  readonly goals: readonly Vec2[];
  private readonly grid: WalkabilityGrid;
  private readonly snap: boolean;
  private readonly arrivalTolerance: number;
  private route: Route | null = null;
  private index = 0;
  private bestRemaining = Infinity;
  private stalledSeconds = 0;
  private replans = 0;
  private done: 'arrived' | 'failed' | null = null;

  constructor(grid: WalkabilityGrid, goals: readonly Vec2[], options: RouteWalkerOptions = {}) {
    this.grid = grid;
    this.goals = goals.map((goal) => ({ x: goal.x, z: goal.z }));
    this.snap = options.snap ?? false;
    this.arrivalTolerance = options.arrivalTolerance ?? WAYPOINT_REACH_THRESHOLD;
  }

  /** Current route points, for the dev overlay. The same array until a re-plan. */
  get path(): readonly Vec2[] | null {
    return this.route?.waypoints ?? null;
  }

  get retries(): number {
    return this.replans;
  }

  private plan(from: Vec2, blockers: readonly RouteBlocker[]): boolean {
    const route = planRoute(this.grid, from, this.goals, { blockers, snap: this.snap });
    if (!route) return false;
    this.route = route;
    this.index = 0;
    this.bestRemaining = Infinity;
    this.stalledSeconds = 0;
    return true;
  }

  private advance(position: Vec2): void {
    const waypoints = this.route!.waypoints;
    while (this.index < waypoints.length) {
      const gap = distance(position, waypoints[this.index]!);
      const last = this.index === waypoints.length - 1;
      const reached = last
        ? gap <= this.arrivalTolerance
        : gap <= WAYPOINT_EXACT_THRESHOLD ||
          (gap < WAYPOINT_REACH_THRESHOLD &&
            isOpenSegment(this.grid, position, waypoints[this.index + 1]!));
      if (!reached) return;
      this.index += 1;
    }
  }

  /** Call once per frame with the walker's real position. */
  next(position: Vec2, deltaSeconds: number, blockers: readonly RouteBlocker[] = []): WalkState {
    if (this.done) return { kind: this.done };
    if (!this.route && !this.plan(position, blockers)) return this.finish('failed');
    this.advance(position);
    const waypoints = this.route!.waypoints;
    if (this.index >= waypoints.length) return this.finish('arrived');

    let remaining = this.remainingFrom(position);
    if (remaining < this.bestRemaining - PROGRESS_EPSILON) {
      this.bestRemaining = remaining;
      this.stalledSeconds = 0;
    } else {
      this.stalledSeconds += Math.max(0, deltaSeconds);
    }

    if (this.stalledSeconds > STUCK_PATIENCE_SECONDS * (this.replans + 1)) {
      if (this.replans >= MAX_REPLANS) return this.finish('failed');
      this.replans += 1;
      if (!this.plan(position, blockers)) return this.finish('failed');
      this.advance(position);
      if (this.index >= this.route!.waypoints.length) return this.finish('arrived');
      remaining = this.remainingFrom(position);
    }
    return { kind: 'walking', waypoint: this.route!.waypoints[this.index]!, remaining };
  }

  /** Route length left from the walker's position. */
  private remainingFrom(position: Vec2): number {
    const waypoints = this.route!.waypoints;
    let remaining = distance(position, waypoints[this.index]!);
    for (let i = this.index + 1; i < waypoints.length; i += 1) {
      remaining += distance(waypoints[i - 1]!, waypoints[i]!);
    }
    return remaining;
  }

  private finish(kind: 'arrived' | 'failed'): WalkState {
    this.done = kind;
    return { kind };
  }
}
