import type { HomeItem } from '@the-simsis/game-types';
import { describe, expect, it } from 'vitest';
import { STARTER_HOME, STARTER_HOUSE, buildHouse, type HomeDesign } from './homeLayout';
import { getMealSpot } from './interactables';
import {
  dishSpot,
  homePieces,
  missingFor,
  piecesFor,
  plateBeside,
  plateInTheWay,
  plateSpot,
  standBefore,
  standsBeside,
} from './kitchen';
import { createWorldNavGrid, planRoute } from './navigation';
import { RECIPES, getRecipe } from './recipes';
import { isCircleClear } from './world';
import { CAFE_TABLE_TOP_Y } from './worlds/fixtures';

const { items } = STARTER_HOME;
const { geometry, entries } = STARTER_HOUSE.world;
const always = () => true;
const without = (...skus: string[]) => items.filter((item) => !skus.includes(item.sku));
const piece = (sku: string, x: number, z: number, rotation = 0): HomeItem => ({
  id: `${sku}@${x},${z}`,
  sku,
  at: { x, z, rotation },
  paidCoins: 1,
});
const homeWith = (...more: HomeItem[]): HomeDesign => ({
  ...STARTER_HOME,
  items: [...items, ...more],
});

describe('the furniture of a new flat', () => {
  const pieces = homePieces(items, always);

  it('can cook every recipe, and has no dishwasher', () => {
    for (const recipe of RECIPES) expect(missingFor(recipe, pieces), recipe.id).toEqual([]);
    expect(pieces.dishwasher).toBeUndefined();
    expect(pieces.sink?.id).toBe('house-kitchen-sink');
    expect(pieces.wardrobe?.id).toBe('house-wardrobe');
  });

  it('keeps the plates in another cabinet than the worktop', () => {
    // The one beside the hob is the worktop.
    expect(pieces.worktop?.id).toBe('house-kitchen-base-e');
    expect(pieces.cupboard?.id).toBe('house-kitchen-base-w');
  });

  it('can be used from a place that is reached from the door', () => {
    const grid = createWorldNavGrid(geometry);
    for (const [use, item] of Object.entries(pieces)) {
      const stand = standBefore(item, 0.62, geometry)!;
      expect(stand, use).not.toBeNull();
      expect(isCircleClear(stand, 0.22, geometry), use).toBe(true);
      expect(planRoute(grid, entries[0]!.position, [stand])?.exact, use).toBe(true);
    }
  });
});

describe('what a home lacks', () => {
  const missing = (id: string, ...gone: string[]) =>
    missingFor(getRecipe(id)!, homePieces(without(...gone), always));

  it('is said by its use', () => {
    expect(missing('roast-chicken', 'oven-hob')).toEqual(['oven']);
    expect(missing('grilled-salmon', 'oven-hob')).toEqual(['hob']);
    expect(missing('garden-salad', 'oven-hob')).toEqual([]);
    expect(missing('garden-salad', 'fridge-white')).toEqual(['fridge']);
    expect(missing('garden-salad', 'kitchen-base')).toEqual(['worktop']);
    expect(missing('garden-salad', 'kitchen-base', 'kitchen-wall-unit')).toEqual([
      'worktop',
      'cupboard',
    ]);
  });

  it('includes what is there and cannot be used', () => {
    const pieces = homePieces(items, (item) => item.sku !== 'oven-hob');
    expect(missingFor(getRecipe('roast-chicken')!, pieces)).toEqual(['oven']);
    const stored = items.map((item) => (item.sku === 'wardrobe' ? { ...item, at: null } : item));
    expect(piecesFor('wardrobe', stored, always)).toEqual([]);
  });

  it('needs a worktop with nothing on it, and uses the only cabinet for everything', () => {
    const microwave = piece('microwave', 21, 0);
    const pieces = homePieces([...items, microwave], always);
    expect(pieces.worktop?.id).toBe('house-kitchen-base-w');
    expect(pieces.cupboard?.id).toBe('house-kitchen-base-e');
    const both = homePieces([...items, microwave, piece('microwave', 12, 0)], always);
    expect(both.worktop).toBeUndefined();
    const single = items.filter(
      ({ id, sku }) => sku !== 'kitchen-wall-unit' && id !== 'house-kitchen-base-e',
    );
    expect(homePieces(single, always).cupboard?.id).toBe('house-kitchen-base-w');
  });

  it('chooses the same pieces whatever their ids and order are', () => {
    const renamed = [...items].reverse().map((item, index) => ({ ...item, id: `x${index}` }));
    const places = (list: readonly HomeItem[]) =>
      Object.entries(homePieces(list, always)).map(([use, { at }]) => [use, at]);
    expect(places(renamed)).toEqual(places(items));
  });
});

describe('where things rest', () => {
  const house = STARTER_HOUSE;
  const chair = house.objects.find((object) => object.id === 'house-chair-n')!;
  const spot = getMealSpot(chair, 0)!;

  it('is the worktop for a dish, or nowhere without one', () => {
    const dish = dishSpot(homePieces(items, always))!;
    expect(dish.y).toBe(0.9);
    expect(dish.x).toBeGreaterThan(0.25);
    expect(dish.x).toBeLessThan(1);
    expect(dishSpot({})).toBeNull();
  });

  it('is the table for a plate while the table is there, and then the floor', () => {
    expect(plateSpot(items, house, spot)).toEqual({ x: spot.x, z: spot.z, y: CAFE_TABLE_TOP_Y });
    const bare = { ...STARTER_HOME, items: without('dining-table') };
    expect(plateSpot(bare.items, buildHouse(bare), spot).y).toBe(0);
    // Something else stands there now.
    const wardrobe = homeWith(piece('wardrobe', 28, 14));
    const built = buildHouse(wardrobe);
    const moved = plateSpot(wardrobe.items, built, { x: 2.6, z: 0.6 });
    expect(moved.y).toBe(0);
    expect(isCircleClear(moved, 0.12, built.world.geometry)).toBe(true);
  });

  it('is reached from somewhere, also at the table', () => {
    const grid = createWorldNavGrid(geometry);
    for (const point of [spot, { x: 3, z: 0.5 }]) {
      const stands = standsBeside(point, geometry);
      expect(stands.length).toBeGreaterThan(0);
      expect(planRoute(grid, entries[0]!.position, stands)?.exact).toBe(true);
    }
  });

  it('is beside who eats without a table', () => {
    const beside = plateBeside(items, house, { x: 3, z: 0.5 }, 0);
    expect(beside.x).toBeCloseTo(3);
    expect(beside.z).toBeCloseTo(1);
    // On the sofa the low table is in front.
    const sofa = house.objects.find((object) => object.id === 'house-sofa')!;
    const plate = plateBeside(items, house, sofa.position, sofa.rotation);
    expect(Math.hypot(plate.x - sofa.position.x, plate.z - sofa.position.z)).toBeGreaterThan(0.3);
  });

  it('is in the way of eating only in the same place', () => {
    const plate = { id: 'a', x: spot.x + 0.05, z: spot.z };
    expect(plateInTheWay([plate], spot)).toBe(plate);
    expect(plateInTheWay([plate], { x: spot.x + 0.5, z: spot.z })).toBeUndefined();
  });
});
