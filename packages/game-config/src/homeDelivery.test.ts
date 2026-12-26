import type { HomeAssembler, HomeItem } from '@the-simsis/game-types';
import { describe, expect, it } from 'vitest';
import { FURNITURE, MAX_HOME_ITEMS, getFurniture } from './furniture';
import {
  DELIVERY_DOOR_SPOT,
  GREETING_SECONDS,
  crewSize,
  deliveryPlan,
  LAY_OUT_SECONDS,
  workSeconds,
  type DeliveryJob,
} from './homeDelivery';
import { cellsToWorld, footprint } from './homeGrid';
import { STARTER_HOME, buildHouse, homeIssues, type HomeDesign } from './homeLayout';
import { isBodyWalkable, isCircleClear } from './world';

const STARTER_IDS = STARTER_HOME.items.map((item) => item.id);
const bought = (sku: string, x: number, z: number, rotation = 0): HomeItem => ({
  id: sku,
  sku,
  at: { x, z, rotation },
  paidCoins: 1,
});
const withPieces = (...items: HomeItem[]): HomeDesign => ({
  ...STARTER_HOME,
  items: [...STARTER_HOME.items, ...items],
});
const jobOf = (jobs: readonly DeliveryJob[], id: string) => jobs.find((job) => job.itemId === id)!;
/** A piece in parts, and who puts them together. */
const inParts = (item: HomeItem, by: HomeAssembler, done = 0): HomeItem => ({
  ...item,
  assembly: { by, done },
});

describe('the crew', () => {
  const many = (count: number, item: HomeItem) => Array.from({ length: count }, () => item);

  it('works 25 s on an appliance, 15 s on what comes whole and 3 s on each step', () => {
    expect(workSeconds(bought('fridge-white', 0, 0))).toBe(25);
    expect(workSeconds(bought('plant', 0, 0))).toBe(15);
    // What was on order before there was assembly comes whole too.
    expect(workSeconds(bought('sofa-grey', 0, 0))).toBe(15);
    const work = (sku: string) => workSeconds(inParts(bought(sku, 0, 0), 'workers'));
    expect(
      ['dining-chair', 'coffee-table', 'sofa-grey', 'bookshelf', 'bed-double', 'wardrobe'].map(
        work,
      ),
    ).toEqual([18, 24, 24, 30, 42, 60]);
    expect(workSeconds(inParts(bought('wardrobe', 0, 0), 'player'))).toBe(0);
    expect(workSeconds(inParts(bought('wardrobe', 0, 0), 'called-workers', 15))).toBe(15);
  });

  it('is one worker up to 2 min of work, two up to 5 and three beyond', () => {
    const plants = [1, 8, 9, 20, 21].map((count) => crewSize(many(count, bought('plant', 0, 0))));
    expect(plants).toEqual([1, 1, 2, 2, 3]);
    const wardrobe = inParts(bought('wardrobe', 0, 0), 'workers');
    expect([2, 3, 5, 6].map((count) => crewSize(many(count, wardrobe)))).toEqual([1, 2, 2, 3]);
  });
});

describe('the visit', () => {
  // The whole starter flat, as if it had just been bought: every kind of place there is.
  const plan = deliveryPlan(STARTER_HOME, STARTER_IDS);

  it('brings every piece once, and says the same twice', () => {
    expect(plan.jobs.map((job) => job.itemId).sort()).toEqual([...STARTER_IDS].sort());
    expect(plan.crew).toBe(3);
    expect(deliveryPlan(STARTER_HOME, STARTER_IDS)).toEqual(plan);
    expect(deliveryPlan(STARTER_HOME, [])).toEqual({ crew: 1, jobs: [], endsAt: 0 });
  });

  it('has each worker walk clear of everything, to somewhere beside the piece', () => {
    const { geometry } = buildHouse(STARTER_HOME).world;
    for (const { itemId, sku, route } of plan.jobs) {
      const inside = route.slice(4);
      for (const point of inside) expect(isCircleClear(point, 0.2, geometry), itemId).toBe(true);
      const stand = route.at(-1)!;
      const { at } = STARTER_HOME.items.find((item) => item.id === itemId)!;
      const area = cellsToWorld(footprint(getFurniture(sku)!, at!));
      const gap = Math.hypot(
        Math.max(area.minX - stand.x, 0, stand.x - area.maxX),
        Math.max(area.minZ - stand.z, 0, stand.z - area.maxZ),
      );
      expect(gap, itemId).toBeGreaterThan(0.15);
      expect(gap, itemId).toBeLessThan(1.2);
    }
  });

  it('keeps each worker to one box at a time and everybody apart in the doorway', () => {
    const crossings: number[] = [];
    for (let worker = 0; worker < plan.crew; worker += 1) {
      const own = plan.jobs.filter((job) => job.worker === worker);
      expect(own.length).toBeGreaterThan(0);
      let free = GREETING_SECONDS;
      for (const job of own) {
        expect(job.startsAt).toBeGreaterThanOrEqual(free);
        expect(job.arrivesAt).toBeGreaterThan(job.startsAt);
        expect(job.opensAt).toBeCloseTo(job.arrivesAt + 2, 1);
        const item = STARTER_HOME.items.find((entry) => entry.id === job.itemId)!;
        expect(job.installedAt - job.opensAt).toBeCloseTo(workSeconds(item), 1);
        expect(job.goneAt).toBeGreaterThan(job.installedAt);
        free = job.goneAt - 0.02;
        crossings.push(job.startsAt + 1.21, job.goneAt - 0.93);
      }
    }
    crossings.sort((a, b) => a - b);
    crossings.slice(1).forEach((at, index) => expect(at - crossings[index]!).toBeGreaterThan(1.5));
    expect(plan.endsAt).toBe(Math.max(...plan.jobs.map((job) => job.goneAt)));
  });

  it('never has two workers at the same spot', () => {
    // A row of plants against each other: the best place to work on each is the same few cells.
    const plants = [28, 31, 34, 37].flatMap((x) =>
      [17, 20, 23].map((z) => ({ ...bought('plant', x, z), id: `plant-${x}-${z}` })),
    );
    const keep = STARTER_HOME.items.filter((item) => !item.id.startsWith('house-plant'));
    const home = { ...STARTER_HOME, items: [...keep, ...plants] };
    const { crew, jobs } = deliveryPlan(home, [...STARTER_IDS, ...plants.map((item) => item.id)]);
    expect(crew).toBe(3);
    for (const a of jobs) {
      for (const b of jobs) {
        const together =
          Math.min(a.installedAt, b.installedAt) - Math.max(a.arrivesAt, b.arrivesAt);
        if (a.worker >= b.worker || together < 0.05) continue;
        const [here, there] = [a.route.at(-1)!, b.route.at(-1)!];
        const apart = Math.hypot(here.x - there.x, here.z - there.z);
        expect(apart, `${a.itemId} and ${b.itemId}`).toBeGreaterThan(0.45);
      }
    }
  });

  it('waits for what a piece stands on, hangs over or lies under', () => {
    const { jobs } = plan;
    const after = (later: string, earlier: string) =>
      expect(jobOf(jobs, later).opensAt).toBeGreaterThanOrEqual(
        jobOf(jobs, earlier).installedAt - 0.02,
      );
    after('house-bedside-lamp', 'house-nightstand');
    after('house-tv', 'house-tv-unit');
    after('house-hood', 'house-oven');
    after('house-coffee-table', 'house-rug');
  });

  it('puts each box where the piece can be unpacked', () => {
    const { jobs } = plan;
    expect(jobOf(jobs, 'house-fridge').box.y).toBe(0);
    expect(jobOf(jobs, 'house-tv').box.y).toBe(0.46);
    // On the worktop, and on the floor where there is none.
    expect(jobOf(jobs, 'house-hood').box.y).toBe(0.92);
    const alone = withPieces(bought('kitchen-wall-unit', 32, 0));
    expect(deliveryPlan(alone, ['kitchen-wall-unit']).jobs[0]!.box.y).toBe(0);
  });

  it('stands in front of what is used from the front, and on its side of the walls', () => {
    const fridge = jobOf(plan.jobs, 'house-fridge');
    expect(Math.abs(fridge.facing)).toBeCloseTo(Math.PI, 0);
    const shower = jobOf(plan.jobs, 'house-shower').route.at(-1)!;
    expect(shower.x).toBeLessThan(-2.75);
    expect(shower.z).toBeLessThan(-1);
  });

  it('finds a place for every product, wherever the shop puts it', () => {
    for (const { sku, layer, needsWall } of FURNITURE) {
      const home =
        layer === 'top'
          ? withPieces(bought('dining-table-long', 30, 18), bought(sku, 31, 19))
          : withPieces(needsWall ? bought(sku, 5, 23, 2) : bought(sku, 28, 14));
      const [job] = deliveryPlan(home, [sku]).jobs;
      expect(job!.route.length, sku).toBeGreaterThan(4);
    }
  });

  it('works out the fullest flat in a moment', () => {
    const extra = Array.from({ length: MAX_HOME_ITEMS - STARTER_IDS.length }, (_, index) => ({
      ...bought('table-lamp', 20 + (index % 4), 9 + (Math.floor(index / 4) % 4)),
      id: `lamp-${index}`,
    }));
    const start = performance.now();
    const { jobs } = deliveryPlan(
      withPieces(...extra),
      extra.map((item) => item.id),
    );
    expect(jobs).toHaveLength(extra.length);
    expect(performance.now() - start).toBeLessThan(2_000);
  });
});

describe('furniture in parts (TASK-084)', () => {
  const wardrobe = bought('wardrobe', 28, 14);
  const planOf = (item: HomeItem) => deliveryPlan(withPieces(item), [item.id]).jobs[0]!;

  it('is put together after its box is opened, 3 s a step', () => {
    const job = planOf(inParts(wardrobe, 'workers'));
    expect(job).toMatchObject({ work: 'assemble', done: 0 });
    expect(job.opensAt - job.arrivesAt).toBeCloseTo(2, 1);
    expect(job.buildsAt - job.opensAt).toBeCloseTo(LAY_OUT_SECONDS, 1);
    expect(job.installedAt - job.buildsAt).toBeCloseTo(60, 1);
  });

  it('is left in its box for the player when nobody pays for it', () => {
    const job = planOf(inParts(wardrobe, 'player'));
    expect(job.work).toBe('leave');
    expect(job.installedAt - job.arrivesAt).toBeCloseTo(2, 1);
  });

  it('is finished from the step the player left, without bringing anything', () => {
    const job = planOf(inParts(wardrobe, 'called-workers', 12));
    expect(job).toMatchObject({ work: 'finish', done: 12 });
    expect([job.opensAt, job.buildsAt]).toEqual([job.arrivesAt, job.arrivesAt]);
    expect(job.installedAt - job.buildsAt).toBeCloseTo(8 * 3, 1);
    // A box nobody has touched has to be opened first.
    const closed = planOf(inParts(wardrobe, 'called-workers'));
    expect(closed.installedAt - closed.opensAt).toBeCloseTo(LAY_OUT_SECONDS + 60, 1);
  });

  it('holds nothing until it is built: what goes on it waits on the floor beside it', () => {
    const table = bought('dining-table-long', 28, 14);
    const lamp = bought('table-lamp', 30, 15);
    const jobs = (by: HomeAssembler) =>
      deliveryPlan(withPieces(inParts(table, by), lamp), [table.id, lamp.id]).jobs;
    const [built, onTop] = jobs('workers');
    expect(onTop!.box).toMatchObject({ y: 0.76 });
    expect(onTop!.opensAt).toBeGreaterThanOrEqual(built!.installedAt - 0.02);
    const beside = jobOf(jobs('player'), lamp.id);
    const area = cellsToWorld(footprint(getFurniture(table.sku)!, table.at!));
    expect(beside.box.y).toBe(0);
    const { x, z } = beside.box;
    expect(x > area.minX && x < area.maxX && z > area.minZ && z < area.maxZ).toBe(false);
  });

  it('has something to stand the box of a cupboard on while it is a box itself', () => {
    const base = inParts(bought('kitchen-base', 32, 0), 'player');
    const cupboard = bought('kitchen-wall-unit', 32, 0);
    const { jobs } = deliveryPlan(withPieces(base, cupboard), [base.id, cupboard.id]);
    expect(jobOf(jobs, cupboard.id).box.y).toBe(0.3);
  });
});

describe('the door', () => {
  it('has room beside it for the player, however close the furniture is', () => {
    const crowded = withPieces(bought('plant', 37, 8), bought('plant', 29, 7));
    const { geometry } = buildHouse(crowded).world;
    expect(isBodyWalkable(DELIVERY_DOOR_SPOT, -2.4, undefined, geometry)).toBe(true);
    expect(homeIssues(STARTER_HOME).size).toBe(0);
  });
});
