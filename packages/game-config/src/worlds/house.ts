import type { HomeItem, HomeStructure } from '@the-simsis/game-types';
import { furnish } from '../homeGrid';
import { STARTER_STRUCTURE, solidWalls } from '../homeStructure';
import { HOME_BOUNDS } from '../homeTerrace';
import type { WorldDefinition } from './types';

/**
 * The flat (TASK-073): 10 x 6.5 m, the 65 m² of `STARTER_FLAT`. The furniture (TASK-076) and the
 * inner walls (TASK-077) are each player's own, and start as `STARTER_HOME_ITEMS` and
 * `STARTER_STRUCTURE`:
 *
 *   x -5   -2.75  -1.5                     5
 *        ┌──────┬──────────────────┬─door─┐ z=-3.25
 *        │ bath │ kitchen          │      │
 *        ├──────┴─┐    table              │ z=-1
 *        │ bedroom│    tv · rug · sofa    │
 *        └────────┴───────────────────────┘ z= 3.25
 *
 * The terrace is to the west of it, and its door in the bedroom: see `homeTerrace.ts`.
 */
export const HOUSE_BOUNDS = { minX: -5, maxX: 5, minZ: -3.25, maxZ: 3.25 } as const;

/** `[id, sku, x, z, rotation]`, in cells: see `HomePlacement`. */
const STARTER: readonly (readonly [string, string, number, number, number])[] = [
  // Bathroom.
  ['house-shower', 'shower', 0, 0, 0],
  ['house-toilet', 'toilet', 0, 6, 1],
  ['house-washbasin', 'washbasin', 5, 0, 0],
  // Kitchen, along the north wall.
  ['house-fridge', 'fridge-white', 9, 0, 0],
  ['house-kitchen-base-w', 'kitchen-base', 12, 0, 0],
  ['house-kitchen-sink', 'kitchen-sink', 15, 0, 0],
  ['house-oven', 'oven-hob', 18, 0, 0],
  ['house-kitchen-base-e', 'kitchen-base', 21, 0, 0],
  ['house-wall-unit-w', 'kitchen-wall-unit', 12, 0, 0],
  ['house-wall-unit-c', 'kitchen-wall-unit', 15, 0, 0],
  ['house-hood', 'extractor-hood', 18, 0, 0],
  ['house-wall-unit-e', 'kitchen-wall-unit', 21, 0, 0],
  ['house-table', 'dining-table', 20, 9, 0],
  ['house-chair-n', 'dining-chair', 21, 6, 0],
  ['house-chair-s', 'dining-chair', 21, 14, 2],
  // Bedroom.
  ['house-bed', 'bed-single', 0, 15, 0],
  ['house-nightstand', 'nightstand', 0, 13, 1],
  ['house-bedside-lamp', 'table-lamp', 0, 13, 1],
  ['house-wardrobe', 'wardrobe', 0, 21, 1],
  ['house-bedroom-rug', 'rug-small', 4, 18, 0],
  // Living room.
  ['house-bookshelf', 'bookshelf', 26, 0, 0],
  ['house-tv-unit', 'tv-unit', 14, 18, 1],
  ['house-tv', 'television', 14, 19, 1],
  ['house-rug', 'rug-large', 17, 17, 0],
  ['house-coffee-table', 'coffee-table', 20, 19, 1],
  ['house-sofa', 'sofa-grey', 26, 17, 3],
  ['house-plant-sofa', 'plant', 37, 23, 0],
  ['house-plant-hall', 'plant', 37, 13, 0],
];

/**
 * What the landlord leaves in every flat. The database hands out the same list, with its own ids:
 * `furnish_home` in `20261231000100_playable_terraces.sql`, and `furniture.test.ts` fails on drift.
 */
export const STARTER_HOME_ITEMS: readonly HomeItem[] = STARTER.map(([id, sku, x, z, rotation]) => ({
  id,
  sku,
  at: { x, z, rotation },
  paidCoins: null,
}));

/** Centre x of the front door on the north wall. */
export const HOUSE_DOOR_X = 3.8;

/** The map of a flat with this furniture and these walls, and its terrace. */
export function houseWorldWith(
  items: readonly HomeItem[],
  structure: HomeStructure,
): WorldDefinition {
  const { seating, fixtures, colliders } = furnish(items);
  return {
    ...EMPTY_HOUSE,
    geometry: {
      bounds: HOME_BOUNDS,
      colliders: [...solidWalls(structure), ...colliders],
      benches: [],
      fountain: null,
    },
    seating,
    fixtures,
  };
}

const EMPTY_HOUSE: Omit<WorldDefinition, 'geometry' | 'seating' | 'fixtures'> = {
  id: 'house',
  defaultEntry: 'front-door',
  entries: [{ id: 'front-door', position: { x: 3.5, z: -1.75 }, rotation: 0 }],
  portals: [
    {
      id: 'front-door',
      labelKey: 'street.portal.leaveHome',
      position: { x: HOUSE_DOOR_X, z: -3.15 },
      clickRadius: 0.9,
      approach: { x: HOUSE_DOOR_X, z: -2.75 },
      // The street and the door depend on the address; `travel.ts` picks them.
      target: { map: 'street', entry: 'door-0' },
    },
  ],
  shops: [],
  cafes: [],
  cameraFollow: 0.35,
  cameraZoom: 1.7,
};

/** The flat as the landlord leaves it. */
export const HOUSE_WORLD: WorldDefinition = houseWorldWith(STARTER_HOME_ITEMS, STARTER_STRUCTURE);
