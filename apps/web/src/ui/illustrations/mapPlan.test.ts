import {
  HOUSE_WORLD,
  MALL1_WORLD,
  MALL_WORLD,
  STARTER_HOME,
  STREET_WORLD,
  buildWall,
  type HomeDesign,
} from '@the-simsis/game-config';
import { describe, expect, it } from 'vitest';
import { PLAN_VIEW, buildWorldPlan, projectToPlan } from './mapPlan';

describe('mall plan', () => {
  const ground = buildWorldPlan(MALL_WORLD);
  const first = buildWorldPlan(MALL1_WORLD);

  it('draws corners inside the drawing', () => {
    const { minX, maxX, minZ, maxZ } = ground.bounds;
    const topLeft = projectToPlan(ground.bounds, { x: minX, z: minZ });
    const bottomRight = projectToPlan(ground.bounds, { x: maxX, z: maxZ });
    expect(topLeft.x).toBeGreaterThanOrEqual(0);
    expect(topLeft.y).toBeGreaterThanOrEqual(0);
    expect(bottomRight.x).toBeLessThanOrEqual(PLAN_VIEW.width);
    expect(bottomRight.y).toBeLessThanOrEqual(PLAN_VIEW.height);
    expect(topLeft.clamped).toBe(false);
  });

  it('moves the marker east and south as the player does', () => {
    const west = projectToPlan(ground.bounds, { x: -20, z: 0 });
    const east = projectToPlan(ground.bounds, { x: 20, z: 0 });
    const north = projectToPlan(ground.bounds, { x: 0, z: -10 });
    const south = projectToPlan(ground.bounds, { x: 0, z: 10 });
    expect(east.x).toBeGreaterThan(west.x);
    expect(south.y).toBeGreaterThan(north.y);
  });

  it('clamps a position outside the map and says so', () => {
    const marker = projectToPlan(ground.bounds, { x: 500, z: -500 });
    expect(marker.clamped).toBe(true);
    expect(marker.x).toBeLessThanOrEqual(PLAN_VIEW.width);
    expect(marker.y).toBeGreaterThanOrEqual(0);
  });

  it('lists the expected zones per floor', () => {
    const kinds = (plan: typeof ground) => new Set(plan.zones.map((zone) => zone.kind));
    expect(kinds(ground)).toEqual(
      new Set(['shop', 'cafe', 'garden', 'lounge', 'escalator', 'exit']),
    );
    expect(kinds(first).has('atrium')).toBe(true);
    expect(kinds(first).has('windows')).toBe(true);
    expect(kinds(first).has('shop')).toBe(false);
    expect(kinds(first).has('cafe')).toBe(true);
  });
});

describe('the plan of the flat', () => {
  it('has a name for the terrace and each room, and draws its own walls', () => {
    const named = (home?: HomeDesign) =>
      buildWorldPlan(HOUSE_WORLD, home).zones.flatMap(({ kind, labelKey }) =>
        kind === 'room' && labelKey ? [labelKey] : [],
      );
    expect(named().sort()).toEqual([
      'editor.room.bathroom',
      'editor.room.bedroom',
      'editor.room.kitchen-living',
    ]);
    const [terrace] = buildWorldPlan(HOUSE_WORLD).zones.filter(({ kind }) => kind === 'terrace');
    expect(terrace?.labelKey).toBe('map.zone.terrace');
    const structure = buildWall(STARTER_HOME.structure, { axis: 'z', line: 26, from: 0, to: 26 })!;
    expect(named({ ...STARTER_HOME, structure }).sort()).toEqual([
      'editor.room.bathroom',
      'editor.room.bedroom',
      'editor.room.kitchen-living',
      'editor.room.living',
    ]);
  });
});

describe('street and home plans', () => {
  it.each([
    ['street', STREET_WORLD],
    ['house', HOUSE_WORLD],
  ])('keeps every zone of the %s and its entries inside the drawing', (_, world) => {
    const plan = buildWorldPlan(world);
    for (const { id, rect } of plan.zones) {
      expect(rect.width, id).toBeGreaterThan(0);
      expect(rect.x, id).toBeGreaterThanOrEqual(0);
      expect(rect.y, id).toBeGreaterThanOrEqual(0);
      expect(rect.x + rect.width, id).toBeLessThanOrEqual(PLAN_VIEW.width);
      expect(rect.y + rect.height, id).toBeLessThanOrEqual(PLAN_VIEW.height);
    }
    for (const entry of world.entries) {
      expect(projectToPlan(plan.bounds, entry.position).clamped).toBe(false);
    }
  });
});
