import { describe, expect, it } from 'vitest';
import { PLAYER_RADIUS, isWalkable } from '../world';
import { findPathWithTarget } from '../pathfinding';
import { createWorldNavGrid } from '../navigation';
import { WORLDS } from './index';
import {
  MALL_CAFE_COUNTER,
  MALL_FLOOR_BOUNDS,
  MALL_PAVILION,
  MALL_PAVILION_TABLES,
  MALL_TERRACE_TABLES,
  pavilionColliders,
} from './mallLayout';

describe.each(['mall', 'mall1'] as const)('%s atrium layout', (mapId) => {
  const world = WORLDS[mapId];

  it('has the glass café pavilion south-west of the garden', () => {
    const pavilion = world.fixtures.find((item) => item.kind === 'pavilion');
    expect(pavilion).toBeDefined();
    if (!pavilion) return;
    expect(pavilion.solid).toBe(false);
    expect(pavilion.position.x - pavilion.halfX).toBeCloseTo(MALL_PAVILION.minX);
    expect(pavilion.position.x + pavilion.halfX).toBeCloseTo(MALL_PAVILION.maxX);
    expect(pavilion.position.z - pavilion.halfZ).toBeCloseTo(MALL_PAVILION.minZ);
    expect(pavilion.position.z + pavilion.halfZ).toBeCloseTo(MALL_PAVILION.maxZ);
    expect(MALL_PAVILION.maxX).toBeLessThan(0);
    expect(MALL_PAVILION.minZ).toBeGreaterThan(0);
    expect(MALL_PAVILION.maxZ).toBeLessThan(MALL_FLOOR_BOUNDS.maxZ);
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
    const walls = pavilionColliders('x');
    expect(walls.map((wall) => wall.label)).toEqual([
      'x-glass-east',
      'x-glass-south-w',
      'x-glass-south-e',
      'x-glass-west',
      'x-back-bar',
    ]);
    for (const wall of walls) {
      const centre = { x: (wall.minX + wall.maxX) / 2, z: (wall.minZ + wall.maxZ) / 2 };
      expect(isWalkable(centre, PLAYER_RADIUS, world.geometry), wall.label).toBe(false);
    }
  });

  it('seats café tables inside the pavilion and on the terrace, reached from the gate', () => {
    const grid = createWorldNavGrid(world.geometry);
    const start = { x: 3.5, z: 20.8 };
    const counterApproach = { x: MALL_CAFE_COUNTER.x, z: MALL_CAFE_COUNTER.z + 1.6 };
    expect(findPathWithTarget(start, counterApproach, undefined, grid)).not.toBeNull();
    for (const [x, z] of MALL_PAVILION_TABLES) {
      expect(x).toBeGreaterThan(MALL_PAVILION.minX);
      expect(x).toBeLessThan(MALL_PAVILION.maxX);
      expect(z).toBeGreaterThan(MALL_PAVILION.minZ);
      expect(z).toBeLessThan(MALL_PAVILION.maxZ);
    }
    for (const [, z] of MALL_TERRACE_TABLES) {
      expect(z).toBeGreaterThan(MALL_PAVILION.maxZ);
      expect(z).toBeLessThan(MALL_FLOOR_BOUNDS.maxZ);
    }
  });

  it('lines the west wall with decorative window shops that stay solid', () => {
    const shops = world.fixtures.filter((item) => item.kind === 'shopWindow');
    expect(shops.length).toBeGreaterThanOrEqual(4);
    for (const shop of shops) {
      expect(shop.solid, shop.id).toBe(true);
      expect(shop.position.x - shop.halfX, shop.id).toBeCloseTo(MALL_FLOOR_BOUNDS.minX);
    }
  });

  it('keeps the escalator wells, fountain and burger court (mall only)', () => {
    if (mapId !== 'mall') return;
    for (const kind of [
      'playground',
      'fountainPool',
      'infoDesk',
      'foodKiosk',
      'escalatorWell',
    ] as const) {
      const item = world.fixtures.find((candidate) => candidate.kind === kind);
      expect(item, kind).toBeDefined();
      expect(item?.solid, kind).toBe(true);
    }
    const kiosk = world.fixtures.find((item) => item.kind === 'foodKiosk');
    expect(kiosk && kiosk.halfZ > kiosk.halfX, 'burger restaurant runs along z').toBe(true);
  });
});

describe('mall1 density (TASK-044)', () => {
  const world = WORLDS.mall1;
  const count = (kind: string) => world.fixtures.filter((item) => item.kind === kind).length;

  it('dresses the first floor with five lounges, greenery, a market block and runner rugs', () => {
    expect(
      world.fixtures.filter((item) => item.id.includes('-lounge-') && item.kind === 'coffeeTable'),
    ).toHaveLength(5);
    expect(count('treePlanter')).toBeGreaterThanOrEqual(13);
    expect(count('planter') + count('gardenBed')).toBeGreaterThanOrEqual(12);
    expect(count('kioskIsland')).toBe(4);
    expect(count('lampPost')).toBeGreaterThanOrEqual(8);
    expect(count('rug')).toBeGreaterThanOrEqual(10);
  });

  it('keeps the escalator hall and its approach free of new solid fixtures', () => {
    const portal = world.portals[0]!;
    for (const item of world.fixtures.filter((candidate) => candidate.solid)) {
      if (item.kind === 'escalator' || item.kind === 'displayUnit') continue;
      const nearX = Math.abs(item.position.x - portal.approach.x) < item.halfX + 1.2;
      const nearZ = Math.abs(item.position.z - portal.approach.z) < item.halfZ + 1.2;
      expect(nearX && nearZ, item.id).toBe(false);
    }
  });
});
