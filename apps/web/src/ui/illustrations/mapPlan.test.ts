import { MALL1_WORLD, MALL_WORLD } from '@the-simsis/game-config';
import { describe, expect, it } from 'vitest';
import { PLAN_VIEW, buildMallPlan, projectToPlan } from './mapPlan';

describe('mall plan', () => {
  const ground = buildMallPlan(MALL_WORLD);
  const first = buildMallPlan(MALL1_WORLD);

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
