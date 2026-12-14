import type { RectCollider, WorldGeometry } from '../world';
import { fixture, fixtureCollider } from './fixtures';
import {
  MALL_CAFE_COUNTER,
  MALL_ESCALATOR,
  MALL_FLOOR_BOUNDS,
  MALL_UNIT_BACK_Z,
  MALL_UNIT_CENTERS,
  MALL_UNIT_FRONT_Z,
  REST_GARDEN_BED,
  REST_GARDEN_OUTER,
  cafeTerrace,
  loungeCluster,
  mergeFurniture,
  restGarden,
} from './mallLayout';
import { seatingCollider, type SeatingSpec } from './seating';
import type { WorldCafe, WorldDefinition } from './types';

/**
 * First floor of the shopping center: Café Terraza in the west wing, five decorative
 * storefronts (windows only, no entry), lounges around the open atrium and the roof garden
 * "Jardín Mirador" in the east wing. The escalator hall leads back down to the ground floor.
 */
export const MALL1_BOUNDS = MALL_FLOOR_BOUNDS;

/** Invented display names of the first-floor windows, west to east. Proper nouns, not i18n. */
export const MALL1_STOREFRONT_NAMES = [
  'Casa Lumbre',
  'Aroma & Co',
  'Libreria Alba',
  'Pixel Parc',
  'Verde Mercado',
] as const;

const ATRIUM_VOID = { x: 0, z: 4.5, halfX: 6, halfZ: 5.5 } as const;

const furniture = mergeFurniture(
  loungeCluster('mall1-lounge-w', -16, 6),
  loungeCluster('mall1-lounge-e', 16, 6),
  cafeTerrace('mall1-terraza', [
    [-33, -7],
    [-29, -7],
    [-33, -1],
    [-29, -1],
  ]),
  restGarden('mall1-garden', REST_GARDEN_BED, REST_GARDEN_OUTER),
  // Viewing sofas along the railing of the open atrium, backs to the concourse.
  {
    seating: [
      { id: 'mall1-rail-sofa-s', kind: 'softBench', position: { x: -2.6, z: 10.35 }, rotation: 0 },
      { id: 'mall1-rail-sofa-s2', kind: 'softBench', position: { x: 2.6, z: 10.35 }, rotation: 0 },
    ] satisfies SeatingSpec[],
    fixtures: [],
  },
);

export const MALL1_FIXTURES = [
  ...furniture.fixtures,
  fixture(
    'mall1-atrium-void',
    'atriumVoid',
    ATRIUM_VOID.x,
    ATRIUM_VOID.z,
    ATRIUM_VOID.halfX,
    ATRIUM_VOID.halfZ,
  ),
  fixture(
    'mall1-terraza-counter',
    'cafeCounter',
    MALL_CAFE_COUNTER.x,
    MALL_CAFE_COUNTER.z,
    2.2,
    0.5,
  ),
  fixture('mall1-escalator', 'escalator', MALL_ESCALATOR.x, MALL_ESCALATOR.z, 1.3, 3),
  ...MALL_UNIT_CENTERS.map((cx, index) =>
    fixture(
      `mall1-storefront-${index}`,
      'displayUnit',
      cx,
      (MALL_UNIT_BACK_Z + MALL_UNIT_FRONT_Z) / 2,
      4.85,
      (MALL_UNIT_FRONT_Z - MALL_UNIT_BACK_Z) / 2,
    ),
  ),
  fixture('mall1-planter-1', 'planter', -9, 14, 0.6, 0.6),
  fixture('mall1-planter-2', 'planter', 9, 14, 0.6, 0.6),
  fixture('mall1-planter-3', 'planter', -24, 13, 0.6, 0.6),
  fixture('mall1-planter-4', 'planter', 24, 13, 0.6, 0.6),
];

export const MALL1_SEATING: readonly SeatingSpec[] = furniture.seating;

export const MALL1_CAFES: readonly WorldCafe[] = [
  {
    id: 'terraza',
    counter: { x: MALL_CAFE_COUNTER.x, z: MALL_CAFE_COUNTER.z },
    interactionRadius: 3.2,
    clickRadius: 2.4,
    approach: { x: MALL_CAFE_COUNTER.x, z: MALL_CAFE_COUNTER.z + 1.6 },
    npc: {
      name: 'Pau',
      position: { x: MALL_CAFE_COUNTER.x, z: MALL_CAFE_COUNTER.z - 1.1 },
      rotation: 0,
      appearance: {
        characterModel: 'remy',
        skinTone: 2,
        hairStyle: 1,
        hairColor: 2,
        topColor: 2,
        bottomColor: 3,
        shoeColor: 1,
      },
    },
  },
];

export const MALL1_COLLIDERS: readonly RectCollider[] = [
  ...MALL1_FIXTURES.filter((item) => item.solid).map(fixtureCollider),
  ...MALL1_SEATING.map(seatingCollider),
];

export const MALL1_GEOMETRY: WorldGeometry = {
  bounds: MALL1_BOUNDS,
  colliders: MALL1_COLLIDERS,
  benches: [],
  fountain: null,
};

export const MALL1_WORLD: WorldDefinition = {
  id: 'mall1',
  geometry: MALL1_GEOMETRY,
  defaultEntry: 'escalator-up',
  entries: [{ id: 'escalator-up', position: { x: MALL_ESCALATOR.x, z: -11 }, rotation: 0 }],
  portals: [
    {
      id: 'escalator-down',
      labelKey: 'mall.portal.down',
      position: { x: MALL_ESCALATOR.x, z: -13.2 },
      clickRadius: 1.8,
      approach: { x: MALL_ESCALATOR.x, z: MALL_ESCALATOR.approachZ },
      target: { map: 'mall', entry: 'escalator-down' },
    },
  ],
  shops: [],
  cafes: MALL1_CAFES,
  seating: MALL1_SEATING,
  fixtures: MALL1_FIXTURES,
  bodyAwareNav: true,
  cameraFollow: 0.9,
};
