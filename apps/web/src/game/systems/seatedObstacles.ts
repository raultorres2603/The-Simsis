import { PLAYER_COLLISION_RADIUS, stepEntersSeatedCircle } from '@the-simsis/game-config';
import type { Vec2 } from '@the-simsis/game-types';

export interface SeatedCircle {
  x: number;
  z: number;
  /** Per-circle radius (body or leg); defaults to the body separation. */
  radius?: number;
}

/**
 * Keeps the client prediction in step with the room's dynamic seated-player
 * check. A step whose straight path would enter a seated body or leg circle is
 * rejected wholesale, matching the server's next-step rejection.
 */
export function applySeatedObstacles(
  current: Vec2,
  next: Vec2,
  circles: readonly SeatedCircle[],
  radius = PLAYER_COLLISION_RADIUS,
): Vec2 {
  for (const circle of circles) {
    if (stepEntersSeatedCircle(current, next, circle, circle.radius ?? radius)) {
      return current;
    }
  }
  return next;
}
