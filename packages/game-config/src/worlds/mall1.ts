import type { RectCollider, WorldGeometry } from '../world';
import { fixture, fixtureCollider } from './fixtures';
import {
  MALL_CAFE_COUNTER,
  MALL_ESCALATOR,
  MALL_FLOOR_BOUNDS,
  MALL_PAVILION,
  MALL_PAVILION_TABLES,
  MALL_TERRACE_TABLES,
  MALL_UNIT_BACK_Z,
  MALL_UNIT_CENTERS,
  MALL_UNIT_FRONT_Z,
  REST_GARDEN_BED,
  REST_GARDEN_OUTER,
  cafeTerrace,
  loungeCluster,
  mergeFurniture,
  pavilionColliders,
  restGarden,
} from './mallLayout';
import { seatingCollider, type SeatingSpec } from './seating';
import type { WorldCafe, WorldDefinition } from './types';

/**
 * First floor of the shopping center: Café Terraza in the same glass pavilion as the café below,
 * the open "Casa Lumbre" bed showroom (TASK-055), four decorative storefronts (windows only), decorative window shops on the west wall,
 * lounges around the open atrium and the roof garden "Jardín Mirador" in the south-east. The escalator hall leads back down to the ground floor.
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

const ATRIUM_VOID = { x: -7.9, z: 1.4, halfX: 5.9, halfZ: 5.3 } as const;

/**
 * TASK-055: the west storefront unit is an open furniture showroom with three single beds, the
 * first place a player can sleep. The unit keeps its footprint; the shell walls are explicit
 * colliders and the front is open between two piers.
 */
export const MALL1_SHOWROOM_INDEX = 0;
const SHOWROOM_CX = MALL_UNIT_CENTERS[MALL1_SHOWROOM_INDEX];
const SHOWROOM_HALF_X = 4.85;
const SHOWROOM_WALL = 0.25;
/** Width of each solid front pier; the doorway between them is open. */
export const MALL1_SHOWROOM_PIER = 1.2;

export const MALL1_SHOWROOM_BEDS: readonly SeatingSpec[] = [-2.6, 0, 2.6].map(
  (dx, index): SeatingSpec => ({
    id: `mall1-showroom-bed-${index}`,
    kind: 'bed',
    position: { x: SHOWROOM_CX + dx, z: MALL_UNIT_BACK_Z + 1.4 },
    rotation: 0,
  }),
);

function showroomColliders(): RectCollider[] {
  const minX = SHOWROOM_CX - SHOWROOM_HALF_X;
  const maxX = SHOWROOM_CX + SHOWROOM_HALF_X;
  const label = 'mall1-showroom';
  return [
    { minX, maxX, minZ: MALL_UNIT_BACK_Z, maxZ: MALL_UNIT_BACK_Z + SHOWROOM_WALL, label },
    { minX, maxX: minX + SHOWROOM_WALL, minZ: MALL_UNIT_BACK_Z, maxZ: MALL_UNIT_FRONT_Z, label },
    { minX: maxX - SHOWROOM_WALL, maxX, minZ: MALL_UNIT_BACK_Z, maxZ: MALL_UNIT_FRONT_Z, label },
    {
      minX,
      maxX: minX + MALL1_SHOWROOM_PIER,
      minZ: MALL_UNIT_FRONT_Z - 0.3,
      maxZ: MALL_UNIT_FRONT_Z,
      label,
    },
    {
      minX: maxX - MALL1_SHOWROOM_PIER,
      maxX,
      minZ: MALL_UNIT_FRONT_Z - 0.3,
      maxZ: MALL_UNIT_FRONT_Z,
      label,
    },
  ];
}

const furniture = mergeFurniture(
  loungeCluster('mall1-lounge-w', -21, 4.5),
  loungeCluster('mall1-lounge-e', 12, 3),
  // Denser concourse (TASK-044): three more lounges south of the atrium and on the east and west
  // thirds, kept clear of the escalator hall, the café approach and the atrium rail.
  loungeCluster('mall1-lounge-c', 1.5, 12.5),
  loungeCluster('mall1-lounge-nw', -22, -6.5),
  loungeCluster('mall1-lounge-ne', 21, -2.5),
  cafeTerrace('mall1-terraza', MALL_PAVILION_TABLES),
  cafeTerrace('mall1-terraza-out', MALL_TERRACE_TABLES),
  restGarden('mall1-garden', REST_GARDEN_BED, REST_GARDEN_OUTER),
  // Viewing sofas along the railing of the open atrium, backs to the concourse.
  {
    seating: [
      { id: 'mall1-rail-sofa-s', kind: 'softBench', position: { x: -10.5, z: 7.1 }, rotation: 0 },
      { id: 'mall1-rail-sofa-s2', kind: 'softBench', position: { x: -5.3, z: 7.1 }, rotation: 0 },
    ] satisfies SeatingSpec[],
    fixtures: [],
  },
  { seating: [...MALL1_SHOWROOM_BEDS], fixtures: [] },
);

/** Decorative window shops on the west wall of the first floor, same bays as below. */
export const MALL1_WEST_SHOPS = [
  ['a', -16.8, 3.2],
  ['b', -10, 3.6],
  ['c', -2, 3.6],
  ['d', 6, 3.6],
  ['e', 14, 3.6],
] as const;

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
    index === MALL1_SHOWROOM_INDEX
      ? fixture(
          'mall1-showroom',
          'showroom',
          cx,
          (MALL_UNIT_BACK_Z + MALL_UNIT_FRONT_Z) / 2,
          SHOWROOM_HALF_X,
          (MALL_UNIT_FRONT_Z - MALL_UNIT_BACK_Z) / 2,
        )
      : fixture(
          `mall1-storefront-${index}`,
          'displayUnit',
          cx,
          (MALL_UNIT_BACK_Z + MALL_UNIT_FRONT_Z) / 2,
          4.85,
          (MALL_UNIT_FRONT_Z - MALL_UNIT_BACK_Z) / 2,
        ),
  ),
  fixture(
    'mall1-terraza-pavilion',
    'pavilion',
    (MALL_PAVILION.minX + MALL_PAVILION.maxX) / 2,
    (MALL_PAVILION.minZ + MALL_PAVILION.maxZ) / 2,
    (MALL_PAVILION.maxX - MALL_PAVILION.minX) / 2,
    (MALL_PAVILION.maxZ - MALL_PAVILION.minZ) / 2,
  ),
  ...MALL1_WEST_SHOPS.map(([name, z, half]) =>
    fixture(`mall1-shop-${name}`, 'shopWindow', -32.25, z, 3.75, half),
  ),
  fixture('mall1-tree-1', 'treePlanter', -26.4, 21, 0.75, 0.75),
  fixture('mall1-tree-2', 'treePlanter', 6, 14, 0.75, 0.75),
  fixture('mall1-tree-3', 'treePlanter', -26.4, 6, 0.75, 0.75),
  fixture('mall1-tree-4', 'treePlanter', 22, 4, 0.75, 0.75),
  fixture('mall1-tree-5', 'treePlanter', -8, -8, 0.75, 0.75),
  fixture('mall1-tree-6', 'treePlanter', 8, -7, 0.75, 0.75),
  fixture('mall1-tree-7', 'treePlanter', 33.8, 4.5, 0.75, 0.75),
  fixture('mall1-tree-8', 'treePlanter', 33.8, 20.5, 0.75, 0.75),
  fixture('mall1-tree-9', 'treePlanter', 24.5, 20.5, 0.75, 0.75),
  fixture('mall1-tree-10', 'treePlanter', -3.5, 20.8, 0.75, 0.75),
  fixture('mall1-tree-11', 'treePlanter', 7.5, 11.5, 0.75, 0.75),
  fixture('mall1-tree-12', 'treePlanter', 13.5, 20.8, 0.75, 0.75),
  fixture('mall1-tree-13', 'treePlanter', 1.6, -9.3, 0.75, 0.75),
  // Planted beds and planters: bay gaps between the storefronts, the west wall, the south-east.
  fixture('mall1-planter-garden', 'gardenBed', 10.2, 16.6, 3, 2),
  fixture('mall1-terrace-bed', 'gardenBed', 27.8, 3.7, 3.2, 2.2),
  ...[-15, -5, 5, 15].map((x, index) =>
    fixture(`mall1-bay-planter-${index}`, 'planter', x, -10.9, 0.6, 0.6),
  ),
  fixture('mall1-planter-w1', 'planter', -26.4, 9.2, 0.6, 0.6),
  fixture('mall1-planter-w2', 'planter', -26.4, 16.2, 0.6, 0.6),
  fixture('mall1-planter-1', 'planter', 15.8, 19.2, 0.6, 0.6),
  fixture('mall1-planter-2', 'planter', 18.8, 19.2, 0.6, 0.6),
  fixture('mall1-planter-3', 'planter', 22.6, 19.2, 0.6, 0.6),
  fixture('mall1-planter-4', 'planter', 24.5, 6.4, 0.6, 0.6),
  // A market block of four kiosk islands east of the planted bed.
  fixture('mall1-market-1', 'kioskIsland', 16.5, 12.3, 1.4, 0.75),
  fixture('mall1-market-2', 'kioskIsland', 20.7, 12.3, 1.4, 0.75),
  fixture('mall1-market-3', 'kioskIsland', 16.5, 15.7, 1.4, 0.75),
  fixture('mall1-market-4', 'kioskIsland', 20.7, 15.7, 1.4, 0.75),
  // Runner rugs in front of every storefront (walkable).
  ...MALL_UNIT_CENTERS.map((cx, index) =>
    fixture(`mall1-runner-${index}`, 'rug', cx, -10.9, 3.4, 0.8),
  ),
  fixture('mall1-lamp-1', 'lampPost', -2, -1.5, 0.15, 0.15),
  fixture('mall1-lamp-2', 'lampPost', 4, 8, 0.15, 0.15),
  fixture('mall1-lamp-3', 'lampPost', 4, 18, 0.15, 0.15),
  fixture('mall1-lamp-4', 'lampPost', -26.4, 12, 0.15, 0.15),
  fixture('mall1-lamp-5', 'lampPost', -10, -9.3, 0.15, 0.15),
  fixture('mall1-lamp-6', 'lampPost', 10, -9.3, 0.15, 0.15),
  fixture('mall1-lamp-7', 'lampPost', 22, 10.5, 0.15, 0.15),
  fixture('mall1-lamp-8', 'lampPost', -1, 19.5, 0.15, 0.15),
  fixture('mall1-totem-1', 'totem', 21.5, -9.5, 0.4, 0.15),
  fixture('mall1-totem-2', 'totem', -4, -7.5, 0.4, 0.15),
  fixture('mall1-totem-3', 'totem', -25, -9.5, 0.4, 0.15),
  fixture('mall1-totem-4', 'totem', 26, -6.5, 0.4, 0.15),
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
  ...pavilionColliders('mall1-terraza'),
  ...showroomColliders(),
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
