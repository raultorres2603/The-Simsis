import { WALK_SPEED } from '../gameplay';
import { RouteWalker } from '../navigation';
import type { RouteBlocker, WalkabilityGrid } from '../pathfinding';
import { easeBodyRotation, moveBodyWithCollision, stepEntersSeatedCircle } from '../world';

/**
 * Test helper: walks the shared `RouteWalker` with the same step, collision and
 * turn rules as the click-to-move branch in
 * `apps/web/src/game/scene/Characters.tsx`. Route choice and stuck handling are
 * the production code; only the few lines that apply a step are repeated here.
 */
const MAX_SECONDS = 90;
/** A snapped walk still "arrives" when it ends this close to the target. */
const ARRIVAL_DISTANCE = 0.45;

export type Point = { x: number; z: number };

export interface Outcome {
  readonly arrived: boolean;
  readonly failed: boolean;
  readonly seconds: number;
  readonly position: Point;
  readonly trail: readonly Point[];
}

export interface FollowerOptions {
  /** Several acceptable end points, best first; `target` alone by default. */
  readonly goals?: readonly Point[];
  readonly snap?: boolean;
  readonly arrivalTolerance?: number;
  readonly blockers?: readonly RouteBlocker[];
  /** Metres a second; a walk by default. */
  readonly speed?: number;
}

export function simulateFollower(
  grid: WalkabilityGrid,
  start: Point,
  startRotation: number,
  target: Point,
  fps: number,
  options: FollowerOptions = {},
): Outcome {
  const geometry = grid.world;
  const dt = Math.min(1 / fps, 0.05);
  const goals = options.goals ?? [target];
  const blockers = options.blockers ?? [];
  const walker = new RouteWalker(grid, goals, {
    snap: options.snap ?? true,
    ...(options.arrivalTolerance === undefined
      ? {}
      : { arrivalTolerance: options.arrivalTolerance }),
  });
  let position: Point = { ...start };
  let rotation = startRotation;
  const trail: Point[] = [position];
  const end = (arrived: boolean, failed: boolean, seconds: number): Outcome => ({
    arrived,
    failed,
    seconds,
    position,
    trail,
  });

  for (let frame = 0; frame * dt < MAX_SECONDS; frame += 1) {
    const state = walker.next(position, dt, blockers);
    if (state.kind === 'failed') return end(false, true, frame * dt);
    if (state.kind === 'arrived') {
      const close = goals.some(
        (goal) => Math.hypot(goal.x - position.x, goal.z - position.z) <= ARRIVAL_DISTANCE,
      );
      return end(close, false, frame * dt);
    }

    const dx = state.waypoint.x - position.x;
    const dz = state.waypoint.z - position.z;
    const dist = Math.hypot(dx, dz);
    const step = (options.speed ?? WALK_SPEED) * dt;
    const directionX = dist > 0.001 ? dx / dist : 0;
    const directionZ = dist > 0.001 ? dz / dist : 0;
    const next =
      step >= dist
        ? moveBodyWithCollision(position, dx, dz, rotation, geometry)
        : moveBodyWithCollision(position, directionX * step, directionZ * step, rotation, geometry);
    if (!blockers.some((b) => stepEntersSeatedCircle(position, next, b, b.radius))) {
      position = next;
      trail.push(position);
    }
    if (directionX !== 0 || directionZ !== 0) {
      rotation = easeBodyRotation(
        position,
        rotation,
        Math.atan2(directionX, directionZ),
        dt,
        geometry,
        true,
      );
    }
  }
  return end(false, false, MAX_SECONDS);
}
