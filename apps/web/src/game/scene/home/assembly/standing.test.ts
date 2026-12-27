import {
  STARTER_HOME,
  buildHouse,
  createWorldNavGrid,
  isCircleClear,
} from '@the-simsis/game-config';
import { describe, expect, it } from 'vitest';
import { distanceTo, type FloorRect } from './partsLayout';
import { WorkSpots, freeInside } from './standing';

const { geometry } = buildHouse(STARTER_HOME).world;
/** In front of the shelves of the landlord, in the hall. */
const HOME = { x: 2.375, z: -1.375 };
const spots = new WorkSpots(createWorldNavGrid(geometry), HOME);
/** The back of a cabinet between two sides, open to the south. */
const BACK: FloorRect = { minX: 1.5, maxX: 2.7, minZ: -0.6, maxZ: -0.59 };
const SIDES: readonly FloorRect[] = [
  { minX: 1.48, maxX: 1.5, minZ: -0.6, maxZ: 0 },
  { minX: 2.7, maxX: 2.72, minZ: -0.6, maxZ: 0 },
];

describe('where to stand to build', () => {
  it('is on free floor, within reach and not on a pile', () => {
    const pile: FloorRect = { minX: 2, maxX: 3, minZ: 0.2, maxZ: 0.6 };
    const target: FloorRect = { minX: 2, maxX: 2.4, minZ: -0.5, maxZ: -0.3 };
    const spot = spots.best({ target, from: HOME, piles: [pile] });
    expect(isCircleClear(spot, 0.2, geometry)).toBe(true);
    expect(distanceTo(target, spot)).toBeLessThan(0.6);
    expect(distanceTo(pile, spot)).toBeGreaterThan(0.14);
  });

  it('is not behind a board that is already up', () => {
    const north: FloorRect = { minX: 1.5, maxX: 2.7, minZ: -0.62, maxZ: -0.6 };
    for (const from of [HOME, { x: 1.2, z: -0.4 }, { x: 3, z: -0.4 }]) {
      const spot = spots.best({ target: BACK, from, piles: [], upright: [...SIDES, north] });
      expect(spot.z).toBeGreaterThan(-0.59);
      expect(spot.x).toBeGreaterThan(1.5);
      expect(spot.x).toBeLessThan(2.7);
    }
  });

  it('is the same for the upper half of a board as for the lower one', () => {
    const need = { target: BACK, from: { x: 2.1, z: 0.4 }, piles: [] };
    expect(spots.best({ ...need, upright: [...SIDES, BACK] })).toEqual(
      spots.best({ ...need, upright: SIDES }),
    );
  });

  it('may be in the place of a wide piece, among its parts', () => {
    const place: FloorRect = { minX: 0, maxX: 2, minZ: 0, maxZ: 1.5 };
    const free = freeInside(place, [{ minX: 0, maxX: 2, minZ: 0, maxZ: 0.1 }]);
    expect(free.length).toBeGreaterThan(20);
    for (const point of free) expect(point.z).toBeGreaterThan(0.3);
    expect(freeInside(place, [place])).toEqual([]);
  });

  it('is reached round the furniture', () => {
    const way = spots.way({ x: 0.6, z: 0.4 }, { x: 0.625, z: -1.125 });
    expect(way[0]).toEqual({ x: 0.6, z: 0.4 });
    expect(way.at(-1)).toEqual({ x: 0.625, z: -1.125 });
    for (const point of way.slice(1)) expect(isCircleClear(point, 0.1, geometry)).toBe(true);
  });
});
