import { PLAYER_COLLISION_RADIUS, stepEntersSeatedCircle } from '@the-simsis/game-config';
import type { Vec2 } from '@the-simsis/game-types';

/**
 * Keeps the client prediction in step with the room's dynamic seated-player
 * check. A step whose straight path would enter a seated player's separation
 * circle is rejected wholesale, matching the server's next-step rejection.
 */
export function applySeatedObstacles(
  current: Vec2,
  next: Vec2,
  circles: readonly Vec2[],
  radius = PLAYER_COLLISION_RADIUS,
): Vec2 {
  for (const circle of circles) {
    if (stepEntersSeatedCircle(current, next, circle, radius)) {
      return current;
    }
  }
  return next;
}
