import {
  FIXTURE_KINDS,
  FURNITURE,
  MALL1_WORLD,
  MALL_WORLD,
  SEATING_DEFINITIONS,
  SEATING_KINDS,
  STARTER_STRUCTURE,
  houseWorldWith,
  type FixtureKind,
} from '@the-simsis/game-config';
import { describe, expect, it } from 'vitest';
import type { DetailLevel } from '../../settings/GraphicsConfig';
import { buildFixtureGeometry, localFixtureShape } from './fixtureGeometry';
import { boundsOf, disposeSlots, triangleCount } from './geometryKit';
import { buildSeatingGeometry } from './furnitureGeometry';
import { buildShopGeometry } from './shopGeometry';

const LEVELS: DetailLevel[] = ['low', 'medium', 'high', 'ultra'];

describe('seating geometry', () => {
  for (const kind of SEATING_KINDS) {
    it(`${kind} fits its footprint and seat height at every detail level`, () => {
      const definition = SEATING_DEFINITIONS[kind];
      for (const level of LEVELS) {
        const slots = buildSeatingGeometry(kind, level);
        const box = boundsOf(slots);
        // The shape stays inside the collider footprint (a little slack for splayed legs).
        expect(box.max.x).toBeLessThanOrEqual(definition.halfWidth + 0.06);
        expect(box.min.x).toBeGreaterThanOrEqual(-definition.halfWidth - 0.06);
        expect(box.max.z).toBeLessThanOrEqual(definition.halfDepth + 0.06);
        expect(box.min.z).toBeGreaterThanOrEqual(-definition.halfDepth - 0.06);
        expect(box.min.y).toBeGreaterThanOrEqual(-0.01);
        // Something to sit on, and something to lean against, above the seat.
        expect(box.max.y).toBeGreaterThan(definition.surfaceHeight);
        expect(triangleCount(slots)).toBeGreaterThan(50);
        disposeSlots(slots);
      }
    });

    it(`${kind} gains detail on higher tiers`, () => {
      const low = buildSeatingGeometry(kind, 'low');
      const ultra = buildSeatingGeometry(kind, 'ultra');
      expect(triangleCount(ultra)).toBeGreaterThan(triangleCount(low));
      disposeSlots(low);
      disposeSlots(ultra);
    });
  }
});

describe('fixture geometry', () => {
  /** One of each piece the home editor sells. */
  const home = houseWorldWith(
    FURNITURE.map(({ sku }) => ({ id: sku, sku, at: { x: 9, z: 9, rotation: 0 }, paidCoins: 1 })),
    STARTER_STRUCTURE,
  );
  const fixtures = [...MALL_WORLD.fixtures, ...MALL1_WORLD.fixtures, ...home.fixtures];

  it('every fixture kind of the mall and the flat builds at every detail level', () => {
    const seen = new Set<FixtureKind>();
    for (const item of fixtures) {
      seen.add(item.kind);
      for (const level of LEVELS) {
        const slots = buildFixtureGeometry(localFixtureShape(item), level, 'up');
        expect(triangleCount(slots), `${item.id} ${level}`).toBeGreaterThan(0);
        disposeSlots(slots);
      }
    }
    expect([...seen].sort()).toEqual([...FIXTURE_KINDS].sort());
  });

  it('solid fixtures stay within their collider footprint (plus trim and overhangs)', () => {
    for (const item of fixtures) {
      if (!item.solid || item.kind === 'atriumVoid') continue;
      const shape = localFixtureShape(item);
      const slots = buildFixtureGeometry(shape, 'ultra');
      // Tree crowns are well above head height and may overhang the planter that holds the
      // trunk, so only the trunk, base and planter are held to the collider. The leaves of a small
      // planter also spill a little over its rim.
      if (item.kind === 'treePlanter' || item.kind === 'planter') {
        slots.leaf?.dispose();
        slots.leafLight?.dispose();
        slots.leafCard?.dispose();
        delete slots.leaf;
        delete slots.leafLight;
        delete slots.leafCard;
      }
      const box = boundsOf(slots);
      // Counter tops overhang; everything else stays inside.
      const slack = item.kind === 'cafeCounter' ? 0.4 : 0.25;
      expect(box.max.x, item.id).toBeLessThanOrEqual(shape.halfX + slack);
      expect(box.min.x, item.id).toBeGreaterThanOrEqual(-shape.halfX - slack);
      expect(box.max.z, item.id).toBeLessThanOrEqual(shape.halfZ + slack);
      expect(box.min.z, item.id).toBeGreaterThanOrEqual(-shape.halfZ - slack);
      disposeSlots(slots);
    }
  });

  it('plants are deterministic for the same id', () => {
    const shape = { id: 'mall-garden-bed', kind: 'gardenBed' as const, halfX: 2.5, halfZ: 5.5 };
    const first = buildFixtureGeometry(shape, 'high');
    const second = buildFixtureGeometry(shape, 'high');
    expect(triangleCount(first)).toBe(triangleCount(second));
    expect(first.leaf?.getAttribute('position').array).toEqual(
      second.leaf?.getAttribute('position').array,
    );
    disposeSlots(first);
    disposeSlots(second);
  });

  it('flowers only appear from Medium detail up', () => {
    const shape = { id: 'g', kind: 'gardenBed' as const, halfX: 2.5, halfZ: 5.5 };
    const low = buildFixtureGeometry(shape, 'low');
    const high = buildFixtureGeometry(shape, 'high');
    expect(low.flowerA).toBeUndefined();
    expect(high.flowerA).toBeDefined();
    expect(high.flowerC).toBeDefined();
    disposeSlots(low);
    disposeSlots(high);
  });

  it('adds alpha-cut leaf cards above Low while keeping the same tree footprint', () => {
    const shape = { id: 'tree-detail', kind: 'treePlanter' as const, halfX: 0.75, halfZ: 0.75 };
    const low = buildFixtureGeometry(shape, 'low');
    const high = buildFixtureGeometry(shape, 'high');
    expect(low.leafCard).toBeUndefined();
    expect(high.leafCard).toBeDefined();
    expect(triangleCount(high)).toBeGreaterThan(triangleCount(low));
    expect(low.leaf).toBeDefined();
    expect(high.leaf).toBeDefined();
    disposeSlots(low);
    disposeSlots(high);
  });
});

describe('shop fit-out', () => {
  it('builds every shop at every detail level, inside its 10 x 8 unit', () => {
    for (const shop of MALL_WORLD.shops) {
      for (const level of LEVELS) {
        const slots = buildShopGeometry(shop.id, level);
        const box = boundsOf(slots);
        expect(box.min.x, shop.id).toBeGreaterThanOrEqual(-5);
        expect(box.max.x, shop.id).toBeLessThanOrEqual(5);
        expect(box.min.z, shop.id).toBeGreaterThanOrEqual(-20.05);
        expect(box.max.z, shop.id).toBeLessThanOrEqual(-12);
        expect(triangleCount(slots)).toBeGreaterThan(200);
        disposeSlots(slots);
      }
    }
  });
});
