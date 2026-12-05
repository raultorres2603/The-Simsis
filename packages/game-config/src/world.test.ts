import { describe, expect, it } from 'vitest';
import {
  COLLIDERS,
  FOUNTAIN,
  PLAYER_RADIUS,
  WORLD_BOUNDS,
  clampToWorld,
  isWalkable,
  moveWithCollision,
} from './world';

describe('world rules', () => {
  it('keeps the player inside the plaza bounds', () => {
    const clamped = clampToWorld({ x: 200, z: -200 });
    expect(clamped.x).toBe(WORLD_BOUNDS.maxX - PLAYER_RADIUS);
    expect(clamped.z).toBe(WORLD_BOUNDS.minZ + PLAYER_RADIUS);
  });

  it('rejects the fountain and building footprints', () => {
    expect(isWalkable({ x: FOUNTAIN.x, z: FOUNTAIN.z })).toBe(false);
    expect(isWalkable({ x: -9, z: -7 })).toBe(false);
    expect(isWalkable({ x: 0.8, z: 5.4 })).toBe(true);
  });

  it('slides along the café east wall instead of stopping in both directions', () => {
    const cafe = COLLIDERS.find((collider) => collider.label === 'cafe');
    expect(cafe).toBeDefined();
    if (!cafe) throw new Error('The cafe collider must exist');

    // Just outside the cafe's east wall. Moving west is blocked; moving south
    // along the wall remains walkable, so the z axis must still advance.
    const current = { x: cafe.maxX + PLAYER_RADIUS + 0.05, z: cafe.minZ + 2 };
    expect(isWalkable(current)).toBe(true);

    const next = moveWithCollision(current, -2, 1.5);
    expect(next.x).toBe(current.x);
    expect(next.z).toBe(current.z + 1.5);
  });
});
