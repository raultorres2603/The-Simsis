import { PLAYER_SPEED } from '../gameplay';
import { findPathWithTarget, snapToNearestReachable } from '../pathfinding';
import type { WalkabilityGrid } from '../pathfinding';
import { easeBodyRotation, moveBodyWithCollision } from '../world';

/**
 * Test helper for the mall pathing regression (TASK-040 slice 40B review).
 *
 * `simulateFollower` repeats the click-to-move follower in
 * `apps/web/src/game/scene/Characters.tsx` step for step: the nav grid path is
 * walked with `moveBodyWithCollision` at the real body rotation, the rotation
 * eases toward the heading, a pushback or path deviation re-plans after the
 * 250 ms cooldown, and a waypoint counts as reached inside 0.15 units. If a
 * constant changes there, change it here.
 */
const WAYPOINT_REACH_THRESHOLD = 0.15;
const PUSHBACK_THRESHOLD = 0.1;
const REPATH_COOLDOWN_MS = 250;
const PATH_DEVIATION_THRESHOLD = 0.5;
const MAX_SECONDS = 90;

export type Point = { x: number; z: number };

export interface Outcome {
  readonly arrived: boolean;
  readonly seconds: number;
  readonly position: Point;
}

export function simulateFollower(
  grid: WalkabilityGrid,
  start: Point,
  startRotation: number,
  target: Point,
  fps: number,
  holdTurnIfBlocked = true,
): Outcome {
  const geometry = grid.world;
  const dt = Math.min(1 / fps, 0.05);
  let position = { ...start };
  let rotation = startRotation;

  const plan = (from: Point): Point[] | null => {
    const startPos = snapToNearestReachable(from, undefined, grid) ?? from;
    return findPathWithTarget(startPos, target, undefined, grid);
  };

  let waypoints = plan(position);
  if (!waypoints || waypoints.length < 2) {
    return { arrived: false, seconds: 0, position };
  }
  let index = 1;
  let lastRepathAt = 0;

  for (let frame = 0; frame * dt < MAX_SECONDS; frame += 1) {
    const clock = frame * dt;
    while (index < waypoints.length) {
      const wp = waypoints[index]!;
      const dx = wp.x - position.x;
      const dz = wp.z - position.z;
      if (dx * dx + dz * dz < WAYPOINT_REACH_THRESHOLD * WAYPOINT_REACH_THRESHOLD) index += 1;
      else break;
    }
    if (index >= waypoints.length) return { arrived: true, seconds: clock, position };

    const next = waypoints[index]!;
    const dx = next.x - position.x;
    const dz = next.z - position.z;
    const dist = Math.hypot(dx, dz);
    const step = PLAYER_SPEED * dt;
    let directionX = 0;
    let directionZ = 0;
    if (dist > 0.001) {
      directionX = dx / dist;
      directionZ = dz / dist;
    }
    const intendedX = position.x + directionX * step;
    const intendedZ = position.z + directionZ * step;

    position =
      step >= dist
        ? moveBodyWithCollision(position, dx, dz, rotation, geometry)
        : moveBodyWithCollision(position, directionX * step, directionZ * step, rotation, geometry);

    const pushDist = Math.hypot(position.x - intendedX, position.z - intendedZ);
    let pathDeviation = 0;
    const previous = waypoints[index - 1]!;
    const segX = next.x - previous.x;
    const segZ = next.z - previous.z;
    const segLength = Math.hypot(segX, segZ);
    if (segLength > 0.001) {
      const along =
        ((position.x - previous.x) * segX + (position.z - previous.z) * segZ) /
        (segLength * segLength);
      pathDeviation = Math.hypot(
        position.x - (previous.x + along * segX),
        position.z - (previous.z + along * segZ),
      );
    }
    const now = clock * 1000;
    if (
      (pushDist > PUSHBACK_THRESHOLD || pathDeviation > PATH_DEVIATION_THRESHOLD) &&
      now - lastRepathAt > REPATH_COOLDOWN_MS
    ) {
      const replanned = plan(position);
      if (replanned && replanned.length >= 2) {
        waypoints = replanned;
        index = 1;
        lastRepathAt = now;
      }
    }

    if (directionX !== 0 || directionZ !== 0) {
      rotation = easeBodyRotation(
        position,
        rotation,
        Math.atan2(directionX, directionZ),
        dt,
        geometry,
        holdTurnIfBlocked,
      );
    }
  }
  return { arrived: false, seconds: MAX_SECONDS, position };
}
