import { describe, expect, it } from 'vitest';
import { PLAYER_RADIUS, isWalkable } from '../world';
import { createNavGrid, findPathWithTarget } from '../pathfinding';
import { WORLDS } from './index';
import {
  MALL_CAFE_COUNTER,
  MALL_PAVILION,
  MALL_PAVILION_TABLES,
  pavilionColliders,
} from './mallLayout';

describe.each(['mall', 'mall1'] as const)('%s atrium layout', (mapId) => {
  const world = WORLDS[mapId];

  it('has the glass café pavilion in the north-west corner', () => {
    const pavilion = world.fixtures.find((item) => item.kind === 'pavilion');
    expect(pavilion).toBeDefined();
    if (!pavilion) return;
    expect(pavilion.solid).toBe(false);
    expect(pavilion.position.x - pavilion.halfX).toBeCloseTo(MALL_PAVILION.minX);
    expect(pavilion.position.x + pavilion.halfX).toBeCloseTo(MALL_PAVILION.maxX);
    expect(pavilion.position.z - pavilion.halfZ).toBeCloseTo(MALL_PAVILION.minZ);
    expect(pavilion.position.z + pavilion.halfZ).toBeCloseTo(MALL_PAVILION.maxZ);
  });

  it('keeps the pavilion door open and the glass solid', () => {
    const doorX = MALL_PAVILION.doorCenterX;
    for (const dx of [
      -MALL_PAVILION.doorHalfWidth + PLAYER_RADIUS + 0.05,
      0,
      MALL_PAVILION.doorHalfWidth - PLAYER_RADIUS - 0.05,
    ]) {
      expect(
        isWalkable({ x: doorX + dx, z: MALL_PAVILION.maxZ }, PLAYER_RADIUS, world.geometry),
        `door ${dx}`,
      ).toBe(true);
    }
    const [east, southWest] = pavilionColliders('x');
    expect(
      isWalkable({ x: (east!.minX + east!.maxX) / 2, z: -6 }, PLAYER_RADIUS, world.geometry),
    ).toBe(false);
    expect(
      isWalkable(
        {
          x: MALL_PAVILION.minX + 1,
          z: (southWest!.minZ + southWest!.maxZ) / 2,
        },
        PLAYER_RADIUS,
        world.geometry,
      ),
    ).toBe(false);
  });

  it('seats café tables inside the pavilion and reaches them through the door', () => {
    const grid = createNavGrid(world.geometry, { bodyAware: world.bodyAwareNav });
    const start = { x: 0.75, z: 16.25 };
    const counterApproach = { x: MALL_CAFE_COUNTER.x, z: MALL_CAFE_COUNTER.z + 1.6 };
    expect(findPathWithTarget(start, counterApproach, undefined, grid)).not.toBeNull();
    for (const [x, z] of MALL_PAVILION_TABLES) {
      expect(x).toBeGreaterThan(MALL_PAVILION.minX);
      expect(x).toBeLessThan(MALL_PAVILION.maxX);
      expect(z).toBeGreaterThan(MALL_PAVILION.minZ);
      expect(z).toBeLessThan(MALL_PAVILION.maxZ);
    }
  });

  it('fences the playground and keeps the fountain solid (mall only)', () => {
    if (mapId !== 'mall') return;
    for (const kind of ['playground', 'fountainPool', 'infoDesk', 'foodKiosk'] as const) {
      const item = world.fixtures.find((candidate) => candidate.kind === kind);
      expect(item, kind).toBeDefined();
      expect(item?.solid, kind).toBe(true);
    }
  });
});
