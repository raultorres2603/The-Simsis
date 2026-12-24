import { UNITS_PER_BUILDING } from '@the-simsis/game-config';
import { describe, expect, it } from 'vitest';
import { planSurroundings, type StoreyPart } from './surroundingsPlan';

const everybody = [1, 2].flatMap((building) =>
  Array.from({ length: UNITS_PER_BUILDING }, (_, index) => ({
    building,
    unit: index + 1,
    name: `${building}-${index + 1}`,
  })),
);
const planOf = (building: number, unit: number, residents = everybody) =>
  planSurroundings({ building, unit, residents });

/** The parts beside the flat of the player, from the nearest one. */
function beside(parts: readonly StoreyPart[]) {
  const own = parts.findIndex(({ state }) => state === 'own');
  const kinds = (side: readonly StoreyPart[]) => side.map(({ kind }) => kind);
  return {
    north: kinds(parts.slice(0, own).reverse()),
    south: kinds(parts.slice(own + 1)),
  };
}

describe('the surroundings of a flat', () => {
  it('put the player in the middle once, and leave no gaps', () => {
    for (const building of [1, 2]) {
      for (let unit = 1; unit <= UNITS_PER_BUILDING; unit += 1) {
        const { parts } = planOf(building, unit);
        const [own, ...others] = parts.filter(({ state }) => state === 'own');
        expect(others).toEqual([]);
        expect((own!.minZ + own!.maxZ) / 2).toBeCloseTo(0);
        parts.slice(1).forEach((part, index) => {
          expect(part.minZ).toBeCloseTo(parts[index]!.maxZ);
        });
        // Wide enough for the widest screen, on both sides.
        expect(parts[0]!.minZ).toBeLessThan(-36);
        expect(parts.at(-1)!.maxZ).toBeGreaterThan(36);
      }
    }
  });

  it('are as high over the street as the floor is', () => {
    expect([1, 2, 3, 4, 5].map((unit) => planOf(1, unit).drop)).toEqual([3.5, 3.5, 6.5, 6.5, 9.5]);
  });

  it('go by the door: the stairs are to the north and the neighbour on one side', () => {
    expect(beside(planOf(1, 1).parts).north.slice(0, 2)).toEqual(['core', 'flat']);
    expect(beside(planOf(1, 1).parts).south.slice(0, 2)).toEqual(['flat', 'passage']);
    expect(beside(planOf(1, 2).parts).north.slice(0, 2)).toEqual(['core', 'flat']);
    expect(beside(planOf(1, 2).parts).south[0]).toBe('passage');
    // Alone on the third floor, between two stairs.
    expect(beside(planOf(1, 5).parts).north[0]).toBe('core');
    expect(beside(planOf(1, 5).parts).south.slice(0, 2)).toEqual(['core', 'passage']);
  });

  it('go by the building: the way to the plaza is on the side the street has it', () => {
    expect(beside(planOf(2, 1).parts).north.slice(0, 2)).toEqual(['core', 'passage']);
    expect(beside(planOf(2, 2).parts).south[0]).not.toBe('passage');
    expect(planOf(1, 1).streetX).toBeLessThan(0);
    expect(planOf(2, 1).streetX).toBeGreaterThan(0);
    // Buildings 3 and 4 stand where 1 and 2 do, on the next street.
    expect(planOf(3, 2).streetX).toBe(planOf(1, 2).streetX);
  });

  it('show who lives next door', () => {
    const neighbour = (residents: typeof everybody) =>
      planOf(1, 1, residents).parts.find(({ minZ }) => minZ > 0)?.state;
    expect(neighbour(everybody)).toBe('occupied');
    expect(neighbour([])).toBe('vacant');
  });
});
