import { PLAYER_COLLISION_RADIUS } from '@the-simsis/game-config';
import { describe, expect, it } from 'vitest';
import { applySeatedObstacles } from './seatedObstacles';

describe('client seated-player collision', () => {
  it('allows a step that stays outside every circle', () => {
    const next = applySeatedObstacles({ x: -2, z: 0 }, { x: -1.5, z: 0 }, [{ x: 0, z: 0 }]);
    expect(next).toEqual({ x: -1.5, z: 0 });
  });

  it('keeps the previous position when a step enters a seated circle', () => {
    const current = { x: -1, z: 0 };
    const next = applySeatedObstacles(current, { x: 1, z: 0 }, [{ x: 0, z: 0 }]);
    expect(next).toBe(current);
  });

  it('uses the shared collision radius and allows escaping', () => {
    const current = { x: PLAYER_COLLISION_RADIUS * 0.5, z: 0 };
    const next = applySeatedObstacles(current, { x: 2, z: 0 }, [{ x: 0, z: 0 }]);
    expect(next).toEqual({ x: 2, z: 0 });
  });
});
