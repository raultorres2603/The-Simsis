import type { HomeItem } from '@the-simsis/game-types';
import { describe, expect, it } from 'vitest';
import migration from '../../../supabase/migrations/20261230000100_furniture_assembly.sql?raw';
import { FURNITURE, assemblySteps, getFurniture } from './furniture';
import {
  ASSEMBLY_REACH,
  PLAYER_STEP_SECONDS,
  WORKER_STEP_SECONDS,
  distanceToPiece,
  isBoxed,
  parkedTops,
} from './homeAssembly';
import { wayToPiece } from './homeDelivery';
import { STARTER_HOME, buildHouse } from './homeLayout';
import { isCircleClear } from './world';

const box = (sku: string, x: number, z: number, rotation = 0): HomeItem => ({
  id: `${sku}@${x},${z}`,
  sku,
  at: { x, z, rotation },
  paidCoins: 1,
  assembly: { by: 'player', done: 0 },
});
const homeWith = (...items: HomeItem[]) => ({
  ...STARTER_HOME,
  items: [...STARTER_HOME.items, ...items],
});

describe('the pace', () => {
  it('is the one the owner approved, from beginning to end', () => {
    const total = (sku: string, step: number) => assemblySteps(getFurniture(sku)!) * step;
    expect(PLAYER_STEP_SECONDS).toBe(WORKER_STEP_SECONDS * 2.5);
    expect(
      ['dining-chair', 'sofa-grey', 'bookshelf', 'bed-single', 'wardrobe'].map((sku) =>
        total(sku, PLAYER_STEP_SECONDS),
      ),
    ).toEqual([45, 60, 75, 105, 150]);
  });

  it('is the one the database checks', () => {
    expect(migration).toContain(`v_step constant interval := '${PLAYER_STEP_SECONDS} seconds';`);
  });
});

describe('a box at home', () => {
  it('waits for the player only when nobody was paid for it', () => {
    const chair = box('dining-chair', 30, 10);
    expect(isBoxed(chair)).toBe(true);
    expect(isBoxed({ ...chair, assembly: { by: 'workers', done: 0 } })).toBe(false);
    expect(isBoxed({ ...chair, assembly: null })).toBe(false);
    expect(isBoxed(STARTER_HOME.items[0]!)).toBe(false);
  });

  it('can be reached by the player, whatever it is, and is close enough for the room', () => {
    for (const { sku, assembly, needsWall } of FURNITURE) {
      if (!assembly || needsWall) continue;
      const item = box(sku, 28, 14);
      const way = wayToPiece(homeWith(item), item.id, { x: 3.5, z: -1.75 })!;
      expect(way.exact, sku).toBe(true);
      expect(distanceToPiece(item, way.goal), sku).toBeLessThan(ASSEMBLY_REACH);
    }
  });

  it('is measured from its place, and from nowhere while it is stored', () => {
    const table = box('dining-table', 20, 10);
    expect(distanceToPiece(table, { x: 0.5, z: -0.25 })).toBe(0);
    expect(distanceToPiece(table, { x: 0, z: -1.75 })).toBeCloseTo(1);
    expect(distanceToPiece({ ...table, at: null }, { x: 0, z: 0 })).toBeNull();
  });
});

describe('what goes on something that is not built', () => {
  it('stands on a free part of the floor, each thing in its own', () => {
    const table = box('dining-table-long', 28, 14);
    const lamps = [29, 31, 33].map((x) => ({ ...box('table-lamp', x, 15), assembly: null }));
    const home = homeWith(table, ...lamps);
    const places = parkedTops(home, isBoxed);
    expect([...places.keys()].sort()).toEqual(lamps.map((lamp) => lamp.id).sort());
    const { geometry } = buildHouse(home).world;
    const spots = [...places.values()];
    for (const spot of spots) expect(isCircleClear(spot, 0.12, geometry)).toBe(true);
    spots.forEach((a, index) => {
      for (const b of spots.slice(index + 1)) {
        expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeGreaterThan(0.2);
      }
    });
    expect(parkedTops(STARTER_HOME, isBoxed).size).toBe(0);
  });
});
