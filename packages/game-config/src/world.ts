export const WORLD_BOUNDS = {
  minX: -13.5,
  maxX: 13.5,
  minZ: -13.5,
  maxZ: 13.5,
} as const;

export const PLAYER_RADIUS = 0.34;
export const FOUNTAIN = { x: 0, z: 0, radius: 3.5 } as const;

export interface RectCollider {
  readonly minX: number;
  readonly maxX: number;
  readonly minZ: number;
  readonly maxZ: number;
  readonly label: string;
}

/**
 * Axis-aligned blockers. Buildings are intentionally axis-aligned in the scene
 * so these boxes stay easy to reason about on the client and the server.
 * Keep this list in sync with the geometry in `apps/web/src/game/scene`.
 */
export const COLLIDERS: readonly RectCollider[] = [
  { minX: -13.2, maxX: -5.6, minZ: -11.2, maxZ: -3.1, label: 'cafe' },
  { minX: 7.0, maxX: 13.2, minZ: -12.2, maxZ: -3.6, label: 'residence' },
  { minX: -13.2, maxX: -7.2, minZ: 4.6, maxZ: 10.8, label: 'house' },
  { minX: 7.3, maxX: 12.9, minZ: 5.2, maxZ: 9.8, label: 'playground' },
] as const;

export function isInsideBounds(position: { x: number; z: number }, radius = 0): boolean {
  return (
    position.x >= WORLD_BOUNDS.minX + radius &&
    position.x <= WORLD_BOUNDS.maxX - radius &&
    position.z >= WORLD_BOUNDS.minZ + radius &&
    position.z <= WORLD_BOUNDS.maxZ - radius
  );
}

export function isWalkable(position: { x: number; z: number }, radius = PLAYER_RADIUS): boolean {
  if (!isInsideBounds(position, radius)) return false;

  const fountainDx = position.x - FOUNTAIN.x;
  const fountainDz = position.z - FOUNTAIN.z;
  if (fountainDx * fountainDx + fountainDz * fountainDz < (FOUNTAIN.radius + radius) ** 2) {
    return false;
  }

  return !COLLIDERS.some(
    (box) =>
      position.x > box.minX - radius &&
      position.x < box.maxX + radius &&
      position.z > box.minZ - radius &&
      position.z < box.maxZ + radius,
  );
}

/** Hard server-side clamp for values that arrive from an untrusted client. */
export function clampToWorld(
  position: { x: number; z: number },
  radius = PLAYER_RADIUS,
): { x: number; z: number } {
  return {
    x: Math.min(Math.max(position.x, WORLD_BOUNDS.minX + radius), WORLD_BOUNDS.maxX - radius),
    z: Math.min(Math.max(position.z, WORLD_BOUNDS.minZ + radius), WORLD_BOUNDS.maxZ - radius),
  };
}

/**
 * Moves one axis at a time so a blocked diagonal becomes a slide along the
 * wall instead of a dead stop. Shared by the client predictor and the room.
 */
export function moveWithCollision(
  current: { x: number; z: number },
  dx: number,
  dz: number,
  radius = PLAYER_RADIUS,
): { x: number; z: number } {
  let next = clampToWorld(current, radius);

  const nextX = next.x + dx;
  if (isWalkable({ x: nextX, z: next.z }, radius)) {
    next = { x: nextX, z: next.z };
  }

  const nextZ = next.z + dz;
  if (isWalkable({ x: next.x, z: nextZ }, radius)) {
    next = { x: next.x, z: nextZ };
  }

  return next;
}
