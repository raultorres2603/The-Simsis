import type { HomeItem } from '@the-simsis/game-types';
import { describe, expect, it } from 'vitest';
import { FURNITURE, MAX_HOME_ITEMS, getFurniture } from './furniture';
import { HOME_GRID, cellsToWorld, footprint } from './homeGrid';
import {
  applyHomeChanges,
  buildHouse,
  clearSpot,
  homeIssues,
  homeTicket,
  piecesOn,
  placementChecker,
  placementIssues,
  restingHeight,
} from './homeLayout';
import { STARTER_STRUCTURE } from './homeStructure';
import { getMealSpot, getSeatPose } from './interactables';
import { isCircleClear } from './world';
import { HOUSE_BOUNDS, STARTER_HOME_ITEMS } from './worlds';

/** `sku` at a cell; the id is the sku and its cell. */
function piece(sku: string, x: number, z: number, rotation = 0, paidCoins = 1000): HomeItem {
  return { id: `${sku}@${x},${z}`, sku, at: { x, z, rotation }, paidCoins };
}

/** These pieces within the walls of the starter flat. */
const home = (items: readonly HomeItem[]) => ({ items, structure: STARTER_STRUCTURE });

function issueOf(item: HomeItem, ...others: HomeItem[]) {
  return placementIssues(home([item, ...others])).get(item.id) ?? null;
}

describe('home grid', () => {
  it('covers the flat exactly', () => {
    const all = { minX: 0, maxX: HOME_GRID.columns, minZ: 0, maxZ: HOME_GRID.rows };
    expect(cellsToWorld(all)).toEqual(HOUSE_BOUNDS);
  });

  it('keeps every piece inside its cells on every turn', () => {
    for (const { sku, layer } of FURNITURE) {
      for (const rotation of [0, 1, 2, 3]) {
        const item = piece(sku, 20, 10, rotation);
        const { world } = buildHouse(home([item]));
        const cells = cellsToWorld(footprint(getFurniture(sku)!, item.at!));
        const box =
          world.geometry.colliders.find((entry) => entry.label === item.id) ??
          world.fixtures.map(({ position, halfX, halfZ }) => ({
            minX: position.x - halfX,
            maxX: position.x + halfX,
            minZ: position.z - halfZ,
            maxZ: position.z + halfZ,
          }))[0]!;
        const name = `${sku} turned ${rotation} (${layer})`;
        expect(box.minX, name).toBeGreaterThanOrEqual(cells.minX - 0.011);
        expect(box.maxX, name).toBeLessThanOrEqual(cells.maxX + 0.011);
        expect(box.minZ, name).toBeGreaterThanOrEqual(cells.minZ - 0.011);
        expect(box.maxZ, name).toBeLessThanOrEqual(cells.maxZ + 0.011);
      }
    }
  });
});

describe('where furniture may stand', () => {
  it('accepts the flat as the landlord leaves it, and an empty one', () => {
    expect([...homeIssues(home(STARTER_HOME_ITEMS))]).toEqual([]);
    expect([...homeIssues(home([]))]).toEqual([]);
  });

  it('refuses what leaves the flat or crosses an inner wall', () => {
    expect(issueOf(piece('plant', 38, 23))).toBe('outside');
    expect(issueOf(piece('plant', 37, 23))).toBeNull();
    // The wall between the bedroom and the living room is on line 14.
    expect(issueOf(piece('plant', 13, 20))).toBe('wall');
    expect(issueOf(piece('plant', 14, 20))).toBeNull();
    expect(issueOf(piece('plant', 11, 20))).toBeNull();
  });

  it('refuses two pieces on the same cells, on both of them', () => {
    const [a, b] = [piece('plant', 20, 10), piece('plant', 22, 12)];
    expect([...placementIssues(home([a, b]))]).toEqual([
      [a.id, 'overlap'],
      [b.id, 'overlap'],
    ]);
    expect(issueOf(a, piece('plant', 23, 10))).toBeNull();
  });

  it('keeps free the cells from which a piece is used, on every turn', () => {
    // A 3 x 3 fridge at 20,10 is used from the two cells before its front.
    const front = [
      [20, 13],
      [23, 10],
      [20, 7],
      [17, 10],
    ] as const;
    front.forEach(([x, z], rotation) => {
      const fridge = piece('fridge-white', 20, 10, rotation);
      front.forEach(([px, pz], side) => {
        expect(issueOf(fridge, piece('plant', px, pz)), `turn ${rotation}, side ${side}`).toBe(
          side === rotation ? 'use' : null,
        );
      });
      expect(issueOf(fridge, piece('rug-small', x, z))).toBeNull();
    });
    // Facing the wall, or another piece used from the same cells.
    expect(issueOf(piece('fridge-white', 20, 0, 2))).toBe('use');
    expect(issueOf(piece('fridge-white', 20, 10), piece('fridge-white', 20, 15, 2))).toBeNull();
  });

  it('keeps the way in and the inner doors free', () => {
    expect(issueOf(piece('plant', 34, 3))).toBe('door');
    expect(issueOf(piece('plant', 8, 6))).toBe('door');
    expect(issueOf(piece('plant', 14, 10))).toBe('door');
    expect(issueOf(piece('rug-small', 28, 3))).toBeNull();
    // Nor does anything hang in front of the door that the workers open (TASK-082).
    expect(issueOf(piece('kitchen-wall-unit', 34, 0))).toBe('door');
    expect(issueOf(piece('kitchen-wall-unit', 30, 0))).not.toBe('door');
  });

  it('hangs wall pieces on a wall and only over low furniture', () => {
    expect(issueOf(piece('kitchen-wall-unit', 20, 0))).toBeNull();
    expect(issueOf(piece('kitchen-wall-unit', 20, 1))).toBe('needs-wall');
    expect(issueOf(piece('kitchen-wall-unit', 14, 18, 1))).toBeNull();
    // The wall behind ends at row 13: half of the piece would be over the door.
    expect(issueOf(piece('kitchen-wall-unit', 14, 12, 1))).toBe('needs-wall');
    const hood = piece('extractor-hood', 20, 0);
    expect(issueOf(hood, piece('oven-hob', 20, 0))).toBeNull();
    expect(issueOf(hood, piece('fridge-white', 20, 0))).toBe('overlap');
    const microwave = piece('microwave', 20, 0);
    expect(issueOf(microwave, piece('kitchen-base', 20, 0), hood)).toBeNull();
    expect(issueOf(piece('television', 14, 19, 1), piece('dining-table', 14, 18))).toBe(
      'needs-surface',
    );
  });

  it('stands small pieces on a surface, and knows what moves with it', () => {
    const base = piece('kitchen-base', 20, 0);
    const microwave = piece('microwave', 21, 0);
    expect(issueOf(microwave, base)).toBeNull();
    expect(issueOf(microwave)).toBe('needs-surface');
    expect(issueOf(piece('microwave', 22, 0), base)).toBe('needs-surface');
    expect(issueOf(microwave, base, piece('coffee-machine', 21, 0))).toBe('overlap');
    expect(restingHeight(microwave, [base, microwave])).toBe(0.9);
    expect(restingHeight(base, [base, microwave])).toBe(0);
    expect(piecesOn(base.id, [base, microwave, piece('plant', 30, 10)])).toEqual([microwave.id]);
  });

  it('says the same of one piece as the check of the whole flat', () => {
    const others = [...STARTER_HOME_ITEMS, piece('microwave', 20, 9)];
    for (const { sku } of FURNITURE) {
      const check = placementChecker({ id: 'tried', sku }, home(others));
      for (let x = 0; x < HOME_GRID.columns; x += 3) {
        for (let z = 0; z < HOME_GRID.rows; z += 2) {
          const at = { x, z, rotation: (x + z) % 4 };
          const whole = placementIssues(home([...others, { id: 'tried', sku, at, paidCoins: 1 }]));
          expect(check(at), `${sku} at ${x},${z}`).toBe(whole.get('tried') ?? null);
        }
      }
    }
  });

  it('refuses a piece no one can walk to', () => {
    // Low tables from wall to wall across the bedroom, with the wardrobe behind them.
    const barrier = [
      piece('coffee-table', 0, 15),
      piece('coffee-table', 4, 15),
      piece('coffee-table', 8, 15),
      piece('nightstand', 12, 15),
    ];
    const wardrobe = piece('wardrobe', 0, 20, 1);
    expect([...homeIssues(home([...barrier, wardrobe]))]).toEqual([[wardrobe.id, 'unreachable']]);
    expect([...homeIssues(home([...barrier.slice(1), wardrobe]))]).toEqual([]);
  });

  it('serves a meal along the long side of a dining table', () => {
    const table = piece('dining-table-long', 20, 10);
    const chairs = [piece('dining-chair', 21, 7), piece('dining-chair', 24, 7)];
    expect([...homeIssues(home([table, ...chairs]))]).toEqual([]);
    const { objects } = buildHouse(home([table, ...chairs]));
    for (const chair of objects) {
      expect(chair.actions).toEqual(['sit', 'dine']);
      expect(getSeatPose(chair, 0, 'dine')).not.toBeNull();
      const spot = getMealSpot(chair, 0)!;
      expect(spot.z).toBeGreaterThan(-3.25 + 10 * 0.25);
      expect(spot.z).toBeLessThan(-3.25 + 12 * 0.25);
    }
  });
});

describe('a character at home while the furniture changes', () => {
  it('stays put unless a piece now stands there or closes it in', () => {
    const spot = { x: 1.1, z: 0.6 };
    expect(clearSpot(buildHouse(home([])), spot, 0)).toEqual(spot);
    // 24,15 to 27,18 is x 1 to 1.75 and z 0.5 to 1.25.
    const covered = buildHouse(home([piece('plant', 24, 15)]));
    const moved = clearSpot(covered, spot, 0);
    expect(isCircleClear(moved, 0.2, covered.world.geometry)).toBe(true);
    expect(Math.hypot(moved.x - spot.x, moved.z - spot.z)).toBeLessThan(0.8);
    // Shut in the bedroom by a row of tables.
    const shut = buildHouse(
      home([
        piece('coffee-table', 0, 15),
        piece('coffee-table', 4, 15),
        piece('coffee-table', 8, 15),
        piece('nightstand', 12, 15),
      ]),
    );
    expect(clearSpot(shut, { x: -3, z: 2 }, 0).z).toBeLessThan(0.6);
  });
});

describe('the ticket', () => {
  const uuid = (index: number) => `00000000-0000-4000-8000-${String(index).padStart(12, '0')}`;
  const landlord: HomeItem = { ...piece('plant', 30, 10), id: uuid(1), paidCoins: null };
  const sofa: HomeItem = { ...piece('sofa-grey', 20, 10), id: uuid(2), paidCoins: 44_900 };
  const chair: HomeItem = { ...piece('dining-chair', 20, 20), id: uuid(3), paidCoins: 4_995 };
  const before = home([landlord, sofa, chair]);

  it('is empty when nothing changed', () => {
    const ticket = homeTicket(before, home([...before.items]));
    expect(ticket).toMatchObject({ bought: [], sold: [], works: [], total: 0 });
    expect(ticket.changes).toEqual({ moves: [], sells: [], buys: [] });
  });

  it('adds what is bought and takes off 95 % of what is sold; moving is free', () => {
    const at = { x: 1, z: 20, rotation: 1 };
    const after = [
      { ...landlord, at },
      { ...chair, at: null },
      piece('table-lamp', 1, 1),
      piece('table-lamp', 2, 2),
    ];
    const ticket = homeTicket(before, home(after));
    expect(ticket.bought).toEqual([{ sku: 'table-lamp', count: 2, coins: 4_990 }]);
    expect(ticket.sold).toEqual([{ sku: 'sofa-grey', count: 1, coins: 42_655 }]);
    expect(ticket.total).toBe(4_990 - 42_655);
    expect(ticket.changes.moves).toEqual([
      { id: landlord.id, at },
      { id: chair.id, at: null },
    ]);
    // The room rebuilds the same home from the changes alone.
    const applied = applyHomeChanges(before, ticket.changes)!;
    const places = (items: readonly HomeItem[]) => items.map(({ sku, at: place }) => [sku, place]);
    expect(places(applied.items)).toEqual(places(after));
  });

  it('charges for the assembly of the pieces it was asked for, and of no other', () => {
    const bought = (id: string, sku: string, by: 'player' | 'workers'): HomeItem => ({
      ...piece(sku, 1, 1),
      id,
      assembly: { by, done: 0 },
    });
    const after = home([
      ...before.items,
      { ...piece('table-lamp', 2, 2), id: 'lamp' },
      bought('a', 'dining-chair', 'player'),
      bought('b', 'dining-chair', 'workers'),
      bought('c', 'wardrobe', 'workers'),
    ]);
    const ticket = homeTicket(before, after);
    expect(ticket.assembly).toEqual([
      { id: 'a', sku: 'dining-chair', coins: 1_000, isOrdered: false },
      { id: 'b', sku: 'dining-chair', coins: 1_000, isOrdered: true },
      { id: 'c', sku: 'wardrobe', coins: 4_485, isOrdered: true },
    ]);
    expect(ticket.changes.assembly).toEqual([2, 3]);
    expect(ticket.total).toBe(2_495 + 2 * 4_995 + 29_900 + 1_000 + 4_485);
    const next = applyHomeChanges(before, ticket.changes)!;
    expect(next.items.slice(-4).map((item) => item.assembly?.by)).toEqual([
      undefined,
      'player',
      'workers',
      'workers',
    ]);
    // A lamp comes whole, and there is no fourth piece.
    expect(applyHomeChanges(before, { ...ticket.changes, assembly: [0] })).toBeNull();
    expect(applyHomeChanges(before, { ...ticket.changes, assembly: [4] })).toBeNull();
  });

  it('refuses changes that make no sense', () => {
    const none = { moves: [], sells: [], buys: [] };
    expect(applyHomeChanges(before, { ...none, sells: [uuid(9)] })).toBeNull();
    expect(applyHomeChanges(before, { ...none, sells: [landlord.id] })).toBeNull();
    expect(applyHomeChanges(before, { ...none, sells: [sofa.id, sofa.id] })).toBeNull();
    expect(
      applyHomeChanges(before, { ...none, sells: [sofa.id], moves: [{ id: sofa.id, at: null }] }),
    ).toBeNull();
    expect(applyHomeChanges(before, { ...none, buys: [{ sku: 'gold', at: null }] })).toBeNull();
    const many = Array.from({ length: MAX_HOME_ITEMS - 2 }, () => ({ sku: 'plant', at: null }));
    expect(applyHomeChanges(before, { ...none, buys: many })).toBeNull();
    expect(applyHomeChanges(before, { ...none, buys: many.slice(1) })!.items).toHaveLength(
      MAX_HOME_ITEMS,
    );
  });

  it('fits in one room message even when everything is replaced', () => {
    const longest = [...FURNITURE].sort((a, b) => b.sku.length - a.sku.length)[0]!.sku;
    const message = {
      type: 'home-save',
      requestId: uuid(0),
      revision: 2_147_483_647,
      expectedTotal: -99_999_999,
      changes: {
        moves: [],
        sells: Array.from({ length: MAX_HOME_ITEMS }, (_, index) => uuid(index)),
        buys: Array.from({ length: MAX_HOME_ITEMS }, () => ({
          sku: longest,
          at: { x: 39, z: 25, rotation: 3 },
        })),
        assembly: Array.from({ length: MAX_HOME_ITEMS }, (_, index) => index),
      },
    };
    expect(JSON.stringify(message).length).toBeLessThan(8 * 1024);
  });
});
