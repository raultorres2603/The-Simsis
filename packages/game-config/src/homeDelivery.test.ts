import type { HomeItem } from '@the-simsis/game-types';
import { describe, expect, it } from 'vitest';
import { FURNITURE, MAX_HOME_ITEMS, getFurniture } from './furniture';
import {
  DELIVERY_DOOR_SPOT,
  GREETING_SECONDS,
  crewSize,
  deliveryPlan,
  unpackSeconds,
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
const pieces = (...skus: string[]) => skus.map((sku) => getFurniture(sku)!);

describe('the crew', () => {
  it('grows with the time it takes to unpack everything', () => {
    expect(unpackSeconds(getFurniture('fridge-white')!)).toBe(25);
    expect(unpackSeconds(getFurniture('sofa-grey')!)).toBe(15);
    const plants = (count: number) => pieces(...Array.from({ length: count }, () => 'plant'));
    expect([1, 8, 9, 20, 21].map((count) => crewSize(plants(count)))).toEqual([1, 1, 2, 2, 3]);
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
        expect(job.installedAt - job.opensAt).toBeCloseTo(unpackSeconds(getFurniture(job.sku)!), 1);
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

describe('the door', () => {
  it('has room beside it for the player, however close the furniture is', () => {
    const crowded = withPieces(bought('plant', 37, 8), bought('plant', 29, 7));
    const { geometry } = buildHouse(crowded).world;
    expect(isBodyWalkable(DELIVERY_DOOR_SPOT, -2.4, undefined, geometry)).toBe(true);
    expect(homeIssues(STARTER_HOME).size).toBe(0);
  });
});
