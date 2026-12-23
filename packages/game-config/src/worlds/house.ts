import type { RectCollider, WorldGeometry } from '../world';
import { fixture, fixtureCollider, type WorldFixture } from './fixtures';
import { seatingCollider, type SeatingSpec } from './seating';
import type { WorldDefinition } from './types';

/**
 * The starter flat (TASK-073): 10 x 6.5 m, the 65 m² of `STARTER_FLAT`, with a basic kitchen and
 * bathroom. Every player gets the same one; the phase 3 editor will make it their own.
 *
 *   x -5     -2.7                          5
 *        ┌──────┬──────────────────┬─door─┐ z=-3.25
 *        │ bath │ kitchen          │      │
 *        ├──────┴─┐    table              │ z=-0.95
 *        │ bedroom│    tv · rug · sofa    │
 *        └────────┴───────────────────────┘ z= 3.25
 */
export const HOUSE_BOUNDS = { minX: -5, maxX: 5, minZ: -3.25, maxZ: 3.25 } as const;

const WALL = 0.1;

/** Inner walls. The player chooses how high they are drawn; the gaps are `HOUSE_DOORWAYS`. */
export const HOUSE_WALLS: readonly RectCollider[] = [
  // Bathroom, east side: the door is the gap next to the bedroom wall.
  { minX: -2.75, maxX: -2.75 + WALL, minZ: -3.25, maxZ: -1.95, label: 'house-wall-bath-e' },
  // Between the bathroom and the bedroom, up to the hall.
  { minX: -5, maxX: -1.55, minZ: -1.0, maxZ: -1.0 + WALL, label: 'house-wall-bath-s' },
  // Bedroom, east side, either side of its door.
  { minX: -1.65, maxX: -1.65 + WALL, minZ: 0.2, maxZ: 3.25, label: 'house-wall-bed-e' },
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
  { id: 'house-door-bath', x: -2.7, minZ: -1.95, maxZ: -1.0, hinge: 'max' },
  { id: 'house-door-bed', x: -1.6, minZ: -0.9, maxZ: 0.2, hinge: 'min' },
];

function turned(item: WorldFixture, rotation: number): WorldFixture {
  return { ...item, rotation };
}

const HALF_PI = Math.PI / 2;

export const HOUSE_FIXTURES: readonly WorldFixture[] = [
  // Bathroom.
  fixture('house-shower', 'shower', -4.5, -2.75, 0.5, 0.5),
  turned(fixture('house-toilet', 'toilet', -4.65, -1.5, 0.35, 0.22), HALF_PI),
  fixture('house-washbasin', 'washbasin', -3.4, -3.0, 0.4, 0.25),
  // Kitchen, along the north wall.
  fixture('house-fridge', 'fridge', -2.27, -2.92, 0.33, 0.33),
  fixture('house-kitchen', 'kitchenCounter', -0.4, -2.94, 1.5, 0.31),
  fixture('house-table', 'cafeTable', 0.3, -0.75, 0.45, 0.45),
  // Bedroom.
  turned(fixture('house-wardrobe', 'wardrobe', -4.7, 2.55, 0.3, 0.6), HALF_PI),
  turned(fixture('house-nightstand', 'nightstand', -4.75, -0.35, 0.22, 0.25), HALF_PI),
  fixture('house-bedroom-rug', 'rug', -3.3, 1.75, 1.0, 0.55),
  // Living room.
  fixture('house-bookshelf', 'bookshelf', 2.1, -3.05, 0.6, 0.2),
  turned(fixture('house-tv', 'tvUnit', -1.32, 2.0, 0.22, 0.8), HALF_PI),
  fixture('house-rug', 'rug', 0.75, 2.0, 1.5, 1.1),
  fixture('house-coffee-table', 'coffeeTable', 0.45, 2.0, 0.28, 0.45),
  fixture('house-plant-sofa', 'planter', 4.5, 2.75, 0.35, 0.35),
  fixture('house-plant-hall', 'planter', 4.6, 0.3, 0.3, 0.3),
];

export const HOUSE_SEATING: readonly SeatingSpec[] = [
  { id: 'house-bed', kind: 'bed', position: { x: -3.9, z: 0.5 }, rotation: 0 },
  { id: 'house-sofa', kind: 'sofa', position: { x: 2.0, z: 2.0 }, rotation: -HALF_PI },
  { id: 'house-chair-n', kind: 'chair', position: { x: 0.3, z: -1.75 }, rotation: 0 },
  { id: 'house-chair-s', kind: 'chair', position: { x: 0.3, z: 0.25 }, rotation: Math.PI },
];

export const HOUSE_COLLIDERS: readonly RectCollider[] = [
  ...HOUSE_WALLS,
  ...HOUSE_FIXTURES.filter((item) => item.solid).map(fixtureCollider),
  ...HOUSE_SEATING.map(seatingCollider),
];

export const HOUSE_GEOMETRY: WorldGeometry = {
  bounds: HOUSE_BOUNDS,
  colliders: HOUSE_COLLIDERS,
  benches: [],
  fountain: null,
};

/** Centre x of the front door on the north wall. */
export const HOUSE_DOOR_X = 3.8;

export const HOUSE_WORLD: WorldDefinition = {
  id: 'house',
  geometry: HOUSE_GEOMETRY,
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
  seating: HOUSE_SEATING,
  fixtures: HOUSE_FIXTURES,
  cameraFollow: 0.35,
  cameraZoom: 1.7,
};
