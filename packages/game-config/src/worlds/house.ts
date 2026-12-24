import type { HomeItem } from '@the-simsis/game-types';
import { furnish } from '../homeGrid';
import type { RectCollider } from '../world';
import type { WorldDefinition } from './types';

/**
 * The flat (TASK-073): 10 x 6.5 m, the 65 m² of `STARTER_FLAT`. The walls are the same for everyone;
 * the furniture is each player's own (TASK-076) and starts as `STARTER_HOME_ITEMS`.
 *
 *   x -5   -2.75  -1.5                     5
 *        ┌──────┬──────────────────┬─door─┐ z=-3.25
 *        │ bath │ kitchen          │      │
 *        ├──────┴─┐    table              │ z=-1
 *        │ bedroom│    tv · rug · sofa    │
 *        └────────┴───────────────────────┘ z= 3.25
 */
export const HOUSE_BOUNDS = { minX: -5, maxX: 5, minZ: -3.25, maxZ: 3.25 } as const;

const WALL = 0.1;

/**
 * Inner walls, centred on lines of the home grid. The player chooses how high they are drawn; the
 * gaps are `HOUSE_DOORWAYS`.
 */
export const HOUSE_WALLS: readonly RectCollider[] = [
  // Bathroom, east side: the door is the gap next to the bedroom wall.
  { minX: -2.8, maxX: -2.7, minZ: -3.25, maxZ: -2, label: 'house-wall-bath-e' },
  // Between the bathroom and the bedroom, up to the hall.
  { minX: -5, maxX: -1.45, minZ: -1.05, maxZ: -0.95, label: 'house-wall-bath-s' },
  // Bedroom, east side, south of its door.
  { minX: -1.55, maxX: -1.45, minZ: 0, maxZ: 3.25, label: 'house-wall-bed-e' },
];

/**
 * The gaps between the inner walls (TASK-074). Drawn as doors that open towards -x when the player
 * comes near; they block nobody, so they are not colliders.
 */
export interface Doorway {
  readonly id: string;
  /** Centre of the wall the door is in, which runs along z. */
  readonly x: number;
  readonly minZ: number;
  readonly maxZ: number;
  /** End of the gap the hinges are on: the one where the open leaf rests along a wall. */
  readonly hinge: 'min' | 'max';
}

export const HOUSE_WALL_THICKNESS = WALL;

export const HOUSE_DOORWAYS: readonly Doorway[] = [
  { id: 'house-door-bath', x: -2.75, minZ: -2, maxZ: -1.05, hinge: 'max' },
  { id: 'house-door-bed', x: -1.5, minZ: -0.95, maxZ: 0, hinge: 'min' },
];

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
  ['house-bed', 'bed-single', 0, 13, 0],
  ['house-nightstand', 'nightstand', 0, 11, 1],
  ['house-bedside-lamp', 'table-lamp', 0, 11, 1],
  ['house-wardrobe', 'wardrobe', 0, 20, 1],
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
 * `furnish_home` in `20261225000100_home_editor.sql`, and `furniture.test.ts` fails on drift.
 */
export const STARTER_HOME_ITEMS: readonly HomeItem[] = STARTER.map(([id, sku, x, z, rotation]) => ({
  id,
  sku,
  at: { x, z, rotation },
  paidCoins: null,
}));

/** Centre x of the front door on the north wall. */
export const HOUSE_DOOR_X = 3.8;

/** The map of a flat with this furniture. */
export function houseWorldWith(items: readonly HomeItem[]): WorldDefinition {
  const { seating, fixtures, colliders } = furnish(items);
  return {
    ...EMPTY_HOUSE,
    geometry: {
      bounds: HOUSE_BOUNDS,
      colliders: [...HOUSE_WALLS, ...colliders],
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
export const HOUSE_WORLD: WorldDefinition = houseWorldWith(STARTER_HOME_ITEMS);
