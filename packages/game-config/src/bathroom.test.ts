import type { BathroomAct, HomeItem } from '@the-simsis/game-types';
import { BATHROOM_ACTS } from '@the-simsis/game-types';
import { describe, expect, it } from 'vitest';
import {
  bathroomRestore,
  bathroomStand,
  entersRoom,
  pickBathroomAct,
  planBathroom,
  privateRoomOf,
  wayOut,
  type BathroomPlace,
} from './bathroom';
import { clothesSpot, homeRoomAt } from './homeErrand';
import { STARTER_HOME, buildHouse, homeIssues } from './homeLayout';
import { createWorldNavGrid, planRoute } from './navigation';
import { demolish } from './homeStructure';
import { CHARACTER_STANDING_HALF_WIDTH, isCircleClear } from './world';

const { structure } = STARTER_HOME;

function placeOf(sku: string, items: readonly HomeItem[] = STARTER_HOME.items): BathroomPlace {
  const house = buildHouse({ items, structure });
  const item = items.find((entry) => entry.sku === sku)!;
  return { item, items, house, structure, isUsable: () => true };
}

const put = (sku: string, x: number, z: number, rotation: number): HomeItem => ({
  id: `new-${sku}`,
  sku,
  at: { x, z, rotation },
  paidCoins: 1,
});

/** The bathroom of the landlord with a bathtub along its north wall instead of the shower. */
const WITH_TUB = [
  ...STARTER_HOME.items.filter(({ sku }) => sku !== 'shower' && sku !== 'washbasin'),
  put('bathtub', 0, 0, 0),
];

const HALL = { x: 3.5, z: -1.75 };
const planOf = (act: BathroomAct) => {
  const place = act === 'bath' ? placeOf('bathtub', WITH_TUB) : null;
  const used = place ?? placeOf(act === 'shower' ? 'shower' : 'toilet');
  const from = bathroomStand(used.item, used.house)!;
  return { place: used, plan: planBathroom(act, used, from, 0)! };
};

describe('what is done in a bathroom (TASK-091)', () => {
  it('has a bathtub that fits in a bathroom', () => {
    expect(homeIssues({ items: WITH_TUB, structure })).toEqual(new Map());
  });

  it('is one thing or the other in a toilet, and a man stands for the shorter one', () => {
    expect(pickBathroomAct('toilet', true, 0.1)).toBe('poo');
    expect(pickBathroomAct('toilet', false, 0.1)).toBe('poo');
    expect(pickBathroomAct('toilet', true, 0.9)).toBe('pee-standing');
    expect(pickBathroomAct('toilet', false, 0.9)).toBe('pee-seated');
    expect(pickBathroomAct('shower', true, 0.1)).toBe('shower');
    expect(pickBathroomAct('bathtub', false, 0.9)).toBe('bath');
  });

  it('gives back the need it is for', () => {
    expect(bathroomRestore('poo')).toEqual({ need: 'bladder', amount: 100 });
    expect(bathroomRestore('bath')).toEqual({ need: 'hygiene', amount: 100 });
  });

  it.each(BATHROOM_ACTS)('%s goes on without a gap, and ends where one can walk on', (act) => {
    const { place, plan } = planOf(act);
    let clock = 0;
    let at = plan.steps[0]!.path[0]!;
    for (const { from, actsAt, to, path, way } of plan.steps) {
      expect(from).toBeCloseTo(clock);
      expect(actsAt).toBeGreaterThanOrEqual(from);
      expect(to).toBeGreaterThan(actsAt);
      expect(Math.hypot(path[0]!.x - at.x, path[0]!.z - at.z)).toBeLessThan(1e-6);
      at = way.at(-1)!;
      clock = to;
    }
    expect(plan.seconds).toBeCloseTo(clock);
    expect(plan.main.to).toBeGreaterThan(plan.main.from);
    const { geometry } = place.house.world;
    expect(isCircleClear(plan.end.position, CHARACTER_STANDING_HALF_WIDTH, geometry)).toBe(true);
    const grid = createWorldNavGrid(geometry);
    expect(planRoute(grid, plan.end.position, [HALL])?.exact).toBe(true);
  });

  it('is the same for whoever works it out from the same start', () => {
    expect(planOf('shower').plan).toEqual(planOf('shower').plan);
  });

  it('undresses before washing and dresses after it', () => {
    for (const act of ['shower', 'bath'] as const) {
      const ids = planOf(act).plan.steps.map(({ id }) => id);
      expect(ids.indexOf('bottom-down')).toBeLessThan(ids.indexOf('step-in'));
      expect(ids.indexOf('step-out')).toBeLessThan(ids.indexOf('bottom-on'));
      expect(ids.at(-1)).toBe('shoes-on');
    }
  });

  it('cannot be done at a piece on order', () => {
    const place = { ...placeOf('shower'), isUsable: () => false };
    expect(planBathroom('shower', place, HALL, 0)).toBeNull();
  });
});

describe('where the clothes are left (TASK-091)', () => {
  const spotIn = (items: readonly HomeItem[]) => {
    const place = placeOf('shower', items);
    return clothesSpot(place, bathroomStand(place.item, place.house)!);
  };

  it('is the lid of the toilet when there is nothing better', () => {
    expect(spotIn(STARTER_HOME.items)).toMatchObject({ y: 0.46, isHung: false });
  });

  it('is a hook before a table, and a table before the toilet', () => {
    const table = put('nightstand', 6, 7, 3);
    const rack = put('coat-rack', 6, 7, 3);
    expect(spotIn([...STARTER_HOME.items, table])).toMatchObject({ y: 0.5, isHung: false });
    expect(spotIn([...STARTER_HOME.items, rack])).toMatchObject({ y: 1.6, isHung: true });
  });

  it('is the floor of the same room when there is no furniture', () => {
    const items = STARTER_HOME.items.filter(({ sku }) => sku !== 'toilet');
    const spot = spotIn(items);
    expect(spot.y).toBe(0);
    expect(homeRoomAt(structure, spot)).toBe(homeRoomAt(structure, { x: -4, z: -2 }));
  });
});

describe('a closed bathroom (TASK-091)', () => {
  const { item, house } = placeOf('shower');
  const room = privateRoomOf(item, house, structure)!;
  const inside = { x: -3.6, z: -1.6 };

  it('is the room of the shower', () => {
    expect(room).toBe(homeRoomAt(structure, inside));
  });

  it('lets people out and nobody in', () => {
    expect(entersRoom(structure, room, HALL, inside)).toBe(true);
    expect(entersRoom(structure, room, inside, HALL)).toBe(false);
    expect(entersRoom(structure, room, inside, { x: -3.5, z: -1.6 })).toBe(false);
  });

  it('is left by its door, to a place where one can stand', () => {
    const spot = wayOut(house, structure, room, inside);
    expect(homeRoomAt(structure, spot)).not.toBe(room);
    expect(Math.hypot(spot.x + 2.75, spot.z + 1.5)).toBeLessThan(2);
    const grid = createWorldNavGrid(house.world.geometry);
    expect(planRoute(grid, inside, [spot])?.exact).toBe(true);
  });

  it('is not closed without walls: whoever is there may stay, as in a public one', () => {
    const open = demolish(structure, { axis: 'z', line: 9, from: 5, to: 9 })!;
    expect(privateRoomOf(item, buildHouse({ ...STARTER_HOME, structure: open }), open)).toBeNull();
  });
});
