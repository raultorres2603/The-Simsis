import type { HomeItem } from '@the-simsis/game-types';
import { describe, expect, it } from 'vitest';
import migration from '../../../supabase/migrations/20261231000100_playable_terraces.sql?raw';
import wallsMigration from '../../../supabase/migrations/20261231000200_terrace_changed_walls.sql?raw';
import { parkedTops } from './homeAssembly';
import { deliveryPlan, wayToPiece } from './homeDelivery';
import { HOME_GRID, cellsToWorld } from './homeGrid';
import {
  STARTER_HOME,
  buildHouse,
  homeIssues,
  placementIssues,
  roomUse,
  type HomeDesign,
} from './homeLayout';
import {
  STARTER_STRUCTURE,
  buildWall,
  cellIndex,
  cellOf,
  homePlan,
  structureIssue,
  type WallSpan,
} from './homeStructure';
import {
  HOME_BOUNDS,
  TERRACE,
  TERRACE_DOOR,
  TERRACE_DOORWAY,
  canFurnishTerrace,
  homeAreaOf,
  isOutside,
} from './homeTerrace';
import { createWorldNavGrid, planRoute } from './navigation';
import { isBodyWalkable } from './world';

const terrace = cellsToWorld(TERRACE);

function piece(sku: string, x: number, z: number, rotation = 0): HomeItem {
  return { id: `${sku}@${x},${z}`, sku, at: { x, z, rotation }, paidCoins: 1000 };
}

const withPieces = (...items: HomeItem[]): HomeDesign => ({
  ...STARTER_HOME,
  items: [...STARTER_HOME.items, ...items],
});
const issueOf = (item: HomeItem) => placementIssues(withPieces(item)).get(item.id) ?? null;

describe('the terrace of the landlord’s flat', () => {
  const { world } = buildHouse(STARTER_HOME);
  const grid = createWorldNavGrid(world.geometry);
  const frontDoor = world.entries[0]!.position;

  it('opens into a living room or a bedroom', () => {
    const { rooms, roomOf } = homePlan(STARTER_STRUCTURE);
    const uses = [TERRACE_DOOR.from, TERRACE_DOOR.to - 1].map((row) =>
      roomUse(rooms[roomOf[cellIndex(0, row)]!]!, STARTER_HOME.items),
    );
    expect(uses).toEqual(['bedroom', 'bedroom']);
    for (const use of uses) expect(['living', 'kitchen-living', 'bedroom']).toContain(use);
  });

  it('can be walked to its corners from the front door, and only through its door', () => {
    const { min, max } = TERRACE_DOORWAY;
    for (const x of [terrace.minX + 0.4, terrace.maxX - 0.4]) {
      for (const z of [terrace.minZ + 0.4, terrace.maxZ - 0.4]) {
        const route = planRoute(grid, frontDoor, [{ x, z }]);
        expect(route?.exact, `${x},${z}`).toBe(true);
        const points = [frontDoor, ...route!.waypoints];
        const out = points.findIndex(isOutside);
        const [from, to] = [points[out - 1]!, points[out]!];
        const t = (HOME_GRID.originX - from.x) / (to.x - from.x);
        const crossing = from.z + (to.z - from.z) * t;
        expect(crossing).toBeGreaterThan(min);
        expect(crossing).toBeLessThan(max);
      }
    }
  });

  it('ends at its railing and its sides', () => {
    const stands = (x: number, z: number) => isBodyWalkable({ x, z }, 0, undefined, world.geometry);
    expect(HOME_BOUNDS.minX).toBe(terrace.minX);
    expect(stands(terrace.minX + 0.05, 0)).toBe(false);
    expect(stands(-6, terrace.minZ - 0.1) || stands(-6, terrace.maxZ + 0.1)).toBe(false);
    expect(stands(-5.1, -2)).toBe(false);
    expect(stands(-6, 0)).toBe(true);
  });
});

describe('furniture on the terrace', () => {
  it('is only for the ones deep enough to walk past a chair', () => {
    expect(canFurnishTerrace(TERRACE)).toBe(true);
    expect(canFurnishTerrace({ ...TERRACE, minX: -5 })).toBe(false);
    expect(homeAreaOf(TERRACE)).toBe(TERRACE);
  });

  it('accepts chairs with a table, a sofa and a rug, all within reach', () => {
    const breakfast = [
      piece('dining-chair', -8, 14, 0),
      piece('dining-table', -8, 17),
      piece('dining-chair', -8, 22, 2),
      piece('table-lamp', -7, 18),
    ];
    expect([...homeIssues(withPieces(...breakfast))]).toEqual([]);
    expect([...homeIssues(withPieces(piece('sofa-grey', -8, 14, 1)))]).toEqual([]);
    expect(issueOf(piece('rug-small', -8, 5, 1))).toBeNull();
  });

  it('refuses what does not fit, crosses the wall or blocks the door', () => {
    expect(issueOf(piece('plant', -9, 10))).toBe('outside');
    expect(issueOf(piece('plant', -3, 10))).toBe('outside');
    expect(issueOf(piece('plant', -4, 14))).toBeNull();
    expect(issueOf(piece('plant', -8, 22))).toBe('outside');
    expect(issueOf(piece('rug-large', -8, 5))).toBe('outside');
    // On both sides of the door, but not at the far end of the way out.
    expect(issueOf(piece('plant', -4, 10))).toBe('door');
    expect(issueOf(piece('nightstand', 2, 10))).toBe('door');
    expect(issueOf(piece('plant', -8, 10))).toBeNull();
    // It would be used from the street, or through the wall.
    expect(issueOf(piece('sofa-grey', -8, 14, 3))).toBe('use');
    expect(issueOf(piece('sofa-grey', -5, 14, 1))).toBe('use');
  });

  it('refuses what hangs, on the terrace and on its door', () => {
    expect(issueOf(piece('wall-shelf', -3, 5, 3))).toBe('needs-wall');
    expect(issueOf(piece('wall-shelf', 0, 9, 1))).toBe('door');
  });

  it('says so when it cannot be reached', () => {
    // A row across the terrace, from the wall to the railing.
    const row = [piece('coffee-table', -5, 13, 1), piece('plant', -8, 13)];
    const chair = piece('dining-chair', -8, 20, 1);
    expect([...homeIssues(withPieces(...row, chair))]).toEqual([[chair.id, 'unreachable']]);
  });

  it('does not change what the rooms of the flat are for', () => {
    // As a number, this cell would be the one of the kitchen a row above.
    const { rooms } = homePlan(STARTER_STRUCTURE);
    const items = [piece('toilet', -8, 5)];
    expect(rooms.map((room) => roomUse(room, items))).toEqual(rooms.map(() => 'room'));
  });
});

describe('the way to the door of the terrace', () => {
  const issueWith = (span: WallSpan) => structureIssue(buildWall(STARTER_STRUCTURE, span)!);

  it('stays clear of inner walls', () => {
    expect(issueWith({ axis: 'x', line: 11, from: 0, to: 10 })).toBe('terrace');
    expect(issueWith({ axis: 'z', line: 2, from: 9, to: 26 })).toBe('terrace');
    // A wall may stand beside it, as a room that is closed until it has a door.
    expect(issueWith({ axis: 'x', line: 13, from: 0, to: 14 })).toBe('closed-room');
  });
});

describe('workers on the terrace', () => {
  it('put things together there, and not through the wall', () => {
    const chair: HomeItem = {
      ...piece('dining-chair', -4, 15, 3),
      assembly: { by: 'workers', done: 0 },
    };
    const home = withPieces(chair);
    const [job] = deliveryPlan(home, [chair.id]).jobs;
    expect(isOutside(job!.route.at(-1)!)).toBe(true);
    // And what is inside against that wall is not reached from the terrace.
    const shelf = piece('cube-shelf', 0, 21, 1);
    const inside = {
      ...home,
      items: [...home.items.filter(({ sku }) => sku !== 'wardrobe'), shelf],
    };
    expect(isOutside(wayToPiece(inside, shelf.id, { x: -6, z: 2 })!.goal)).toBe(false);
  });

  it('leave a lamp on the same side as the table it waits for', () => {
    const [table, lamp] = [piece('coffee-table', -5, 15, 1), piece('table-lamp', -4, 16)];
    const spot = parkedTops(withPieces(table, lamp), ({ id }) => id === table.id).get(lamp.id);
    expect(spot && isOutside(spot)).toBe(true);
  });
});

describe('the migrations', () => {
  it('compare the walls of the bedroom, and know where its furniture is', () => {
    const { rooms, roomOf } = homePlan(STARTER_STRUCTURE);
    const cells = rooms[roomOf[cellIndex(0, TERRACE_DOOR.from)]!]!.cells.map(cellOf);
    const [columns, firstRow] = [
      Math.max(...cells.map(({ x }) => x)) + 1,
      Math.min(...cells.map(({ z }) => z)),
    ];
    const rows = HOME_GRID.rows - firstRow;
    for (const part of [
      `generate_series(${firstRow}, ${HOME_GRID.rows - 1})`,
      `'wallsX', (line - 1) * ${HOME_GRID.columns} + 1, ${columns})`,
      `generate_series(1, ${columns})`,
      `'wallsZ', (line - 1) * ${HOME_GRID.rows} + ${firstRow + 1}, ${rows})`,
    ]) {
      expect(wallsMigration).toContain(part);
    }
    for (const sku of ['bed-single', 'nightstand', 'table-lamp', 'wardrobe']) {
      const { x, z, rotation } = STARTER_HOME.items.find((item) => item.sku === sku)!.at!;
      expect(wallsMigration).toContain(`('${sku}', ${x}, ${z}, ${rotation}, `);
    }
  });

  it('accepts the same cells', () => {
    const { minX, maxX, minZ, maxZ } = TERRACE;
    expect(migration).toContain(
      `(x between ${minX} and ${maxX - 1} and z between ${minZ} and ${maxZ - 1})`,
    );
    expect(migration).toContain(
      `(x between 0 and ${HOME_GRID.columns - 1} and z between 0 and ${HOME_GRID.rows - 1})`,
    );
  });
});
