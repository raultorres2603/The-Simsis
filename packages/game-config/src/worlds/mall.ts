import type { AvatarAppearance } from '@the-simsis/game-types';
import type { ShopId } from '../shop';
import type { RectCollider, WorldGeometry } from '../world';
import { fixture, fixtureCollider } from './fixtures';
import {
  MALL_CAFE_COUNTER,
  MALL_ESCALATOR,
  MALL_FLOOR_BOUNDS,
  MALL_GATE,
  MALL_PAVILION,
  MALL_PAVILION_TABLES,
  MALL_TERRACE_TABLES,
  REST_GARDEN_BED,
  REST_GARDEN_OUTER,
  cafeTerrace,
  loungeCluster,
  mergeFurniture,
  pavilionColliders,
  restGarden,
} from './mallLayout';
import { seatingCollider, type SeatingSpec } from './seating';
import type { WorldCafe, WorldDefinition, WorldShop } from './types';

/**
 * Ground floor of the shopping center: five shops along the north wall, window shops on the west
 * wall, a sculpture garden with wooden benches in the middle, an info desk, a fountain pool, a
 * burger court, a fenced playground, tech demo islands, Café Mercat in a glass pavilion in the
 * south-west and a steel entrance arch in the south. The escalator hall at the far east leads to
 * the first floor (`mall1`). The shared footprint and the furniture builders live in
 * `mallLayout.ts`.
 */
export const MALL_BOUNDS = MALL_FLOOR_BOUNDS;

const STORE_BACK_Z = -20;
const STORE_FRONT_Z = -12;
const COUNTER_Z = -16;

interface ShopSpec {
  readonly id: ShopId;
  readonly centerX: number;
  readonly clerk: string;
  readonly appearance: AvatarAppearance;
}

const SHOP_SPECS: readonly ShopSpec[] = [
  {
    id: 'kinetik',
    centerX: -20,
    clerk: 'Vera',
    appearance: {
      characterModel: 'kate',
      skinTone: 2,
      hairStyle: 3,
      hairColor: 3,
      topColor: 2,
      bottomColor: 1,
      shoeColor: 0,
    },
  },
  {
    id: 'strideLab',
    centerX: -10,
    clerk: 'Nico',
    appearance: {
      characterModel: 'remy',
      skinTone: 1,
      hairStyle: 0,
      hairColor: 2,
      topColor: 4,
      bottomColor: 0,
      shoeColor: 2,
      facialHair: 1,
    },
  },
  {
    id: 'atelierNorte',
    centerX: 0,
    clerk: 'Iris',
    appearance: {
      characterModel: 'kate',
      skinTone: 3,
      hairStyle: 4,
      hairColor: 0,
      topColor: 1,
      bottomColor: 2,
      shoeColor: 1,
    },
  },
  {
    id: 'olaStreet',
    centerX: 10,
    clerk: 'Bruno',
    appearance: {
      characterModel: 'remy',
      skinTone: 4,
      hairStyle: 2,
      hairColor: 1,
      topColor: 3,
      bottomColor: 3,
      shoeColor: 3,
      facialHair: 2,
    },
  },
  {
    id: 'barber',
    centerX: 20,
    clerk: 'Lola',
    appearance: {
      characterModel: 'kate',
      skinTone: 0,
      hairStyle: 1,
      hairColor: 4,
      topColor: 0,
      bottomColor: 4,
      shoeColor: 4,
    },
  },
];

/** Minimum gap between two `shop-exit` messages from one socket. */
export const SHOP_EXIT_COOLDOWN_MS = 1000;

/** Reach of the counter for the server `shop-exit` check and the dialog. */
export const SHOP_INTERACTION_RADIUS = 3.2;

export const MALL_SHOPS: readonly WorldShop[] = SHOP_SPECS.map((spec) => ({
  id: spec.id,
  counter: { x: spec.centerX, z: COUNTER_Z },
  interactionRadius: SHOP_INTERACTION_RADIUS,
  clickRadius: 2.4,
  approach: { x: spec.centerX, z: COUNTER_Z + 1.6 },
  exit: { position: { x: spec.centerX, z: STORE_FRONT_Z + 1.2 }, rotation: 0 },
  npc: {
    name: spec.clerk,
    position: { x: spec.centerX, z: COUNTER_Z - 1.1 },
    rotation: 0,
    appearance: spec.appearance,
  },
}));

/** Display plinths (mannequins, featured products) either side of each counter. */
export const SHOP_PLINTH_OFFSET_X = 2.9;
export const SHOP_PLINTH_Z = -18.7;
const SHOP_PLINTH_HALF = 0.34;

function shopColliders(): RectCollider[] {
  const boxes: RectCollider[] = [];

  // Party walls between units and at both ends (0.3 thick).
  for (const wallX of [-25, -15, -5, 5, 15, 25]) {
    boxes.push({
      minX: wallX - 0.15,
      maxX: wallX + 0.15,
      minZ: STORE_BACK_Z,
      maxZ: STORE_FRONT_Z,
      label: `wall-${wallX}`,
    });
  }

  for (const spec of SHOP_SPECS) {
    const cx = spec.centerX;
    // Counter with the clerk standing behind it.
    boxes.push({
      minX: cx - 2.2,
      maxX: cx + 2.2,
      minZ: COUNTER_Z - 0.5,
      maxZ: COUNTER_Z + 0.5,
      label: `counter-${spec.id}`,
    });
    // Display plinths with mannequins or featured products.
    for (const side of [-1, 1]) {
      boxes.push({
        minX: cx + side * SHOP_PLINTH_OFFSET_X - SHOP_PLINTH_HALF,
        maxX: cx + side * SHOP_PLINTH_OFFSET_X + SHOP_PLINTH_HALF,
        minZ: SHOP_PLINTH_Z - SHOP_PLINTH_HALF,
        maxZ: SHOP_PLINTH_Z + SHOP_PLINTH_HALF,
        label: `plinth-${spec.id}-${side < 0 ? 'left' : 'right'}`,
      });
    }
    // Racks along both side walls.
    boxes.push({
      minX: cx - 4.8,
      maxX: cx - 3.6,
      minZ: -19.4,
      maxZ: -13.6,
      label: `rack-${spec.id}-left`,
    });
    boxes.push({
      minX: cx + 3.6,
      maxX: cx + 4.8,
      minZ: -19.4,
      maxZ: -13.6,
      label: `rack-${spec.id}-right`,
    });
  }

  boxes.push(...pavilionColliders('mall-mercat'));
  return boxes;
}

/** The sculpture garden in the middle of the hall. */
export const ATRIUM = { x: -7.9, z: 1.4, halfX: 5.3, halfZ: 4.7 } as const;

/** Wooden benches ring the garden with their backs to the planting. */
const atriumBenches: SeatingSpec[] = [
  {
    id: 'mall-atrium-bench-n1',
    kind: 'softBench',
    position: { x: ATRIUM.x - 2.6, z: ATRIUM.z - ATRIUM.halfZ - 0.35 },
    rotation: Math.PI,
  },
  {
    id: 'mall-atrium-bench-n2',
    kind: 'softBench',
    position: { x: ATRIUM.x + 2.6, z: ATRIUM.z - ATRIUM.halfZ - 0.35 },
    rotation: Math.PI,
  },
  {
    id: 'mall-atrium-bench-s1',
    kind: 'softBench',
    position: { x: ATRIUM.x - 2.6, z: ATRIUM.z + ATRIUM.halfZ + 0.35 },
    rotation: 0,
  },
  {
    id: 'mall-atrium-bench-s2',
    kind: 'softBench',
    position: { x: ATRIUM.x + 2.6, z: ATRIUM.z + ATRIUM.halfZ + 0.35 },
    rotation: 0,
  },
  {
    id: 'mall-atrium-bench-w1',
    kind: 'softBench',
    position: { x: ATRIUM.x - ATRIUM.halfX - 0.35, z: ATRIUM.z - 2 },
    rotation: -Math.PI / 2,
  },
  {
    id: 'mall-atrium-bench-w2',
    kind: 'softBench',
    position: { x: ATRIUM.x - ATRIUM.halfX - 0.35, z: ATRIUM.z + 2.2 },
    rotation: -Math.PI / 2,
  },
  {
    id: 'mall-atrium-bench-e1',
    kind: 'softBench',
    position: { x: ATRIUM.x + ATRIUM.halfX + 0.35, z: ATRIUM.z - 2 },
    rotation: Math.PI / 2,
  },
  {
    id: 'mall-atrium-bench-e2',
    kind: 'softBench',
    position: { x: ATRIUM.x + ATRIUM.halfX + 0.35, z: ATRIUM.z + 2.2 },
    rotation: Math.PI / 2,
  },
];

const furniture = mergeFurniture(
  {
    seating: atriumBenches,
    fixtures: [
      fixture('mall-atrium-garden', 'gardenBed', ATRIUM.x, ATRIUM.z, ATRIUM.halfX, ATRIUM.halfZ),
      fixture('mall-atrium-sculpture', 'sculpture', ATRIUM.x, ATRIUM.z, 1.3, 1.3),
    ],
  },
  loungeCluster('mall-lounge-w', -20, -6),
  loungeCluster('mall-lounge-e', 4.5, 7.5),
  cafeTerrace('mall-mercat', MALL_PAVILION_TABLES),
  cafeTerrace('mall-mercat-terrace', MALL_TERRACE_TABLES),
  // The burger court: red tables with their chairs east of the restaurant.
  cafeTerrace('mall-burger', [
    [19.6, -4.4],
    [19.6, -0.8],
    [19.6, 2.6],
    [22.2, -4.4],
    [22.2, -0.8],
    [22.2, 2.6],
  ]),
  restGarden('mall-garden', REST_GARDEN_BED, REST_GARDEN_OUTER),
  // Garden benches facing the south-east planting and the hall.
  {
    seating: [
      { id: 'mall-bench-s1', kind: 'gardenBench', position: { x: 17, z: 20.4 }, rotation: Math.PI },
      { id: 'mall-bench-s2', kind: 'gardenBench', position: { x: 21, z: 20.4 }, rotation: Math.PI },
    ] satisfies SeatingSpec[],
    fixtures: [],
  },
);

/** Decorative window shops on the west wall (front plane x -28.5, depth 7.5). */
const WEST_SHOPS = [
  ['toys', -16.8, 3.2],
  ['home', -10, 3.6],
  ['tech', -2, 3.6],
  ['fashion', 6, 3.6],
  ['books', 14, 3.6],
] as const;

const fixtures = [
  ...furniture.fixtures,
  fixture('mall-mercat-counter', 'cafeCounter', MALL_CAFE_COUNTER.x, MALL_CAFE_COUNTER.z, 2.2, 0.5),
  fixture(
    'mall-mercat-pavilion',
    'pavilion',
    (MALL_PAVILION.minX + MALL_PAVILION.maxX) / 2,
    (MALL_PAVILION.minZ + MALL_PAVILION.maxZ) / 2,
    (MALL_PAVILION.maxX - MALL_PAVILION.minX) / 2,
    (MALL_PAVILION.maxZ - MALL_PAVILION.minZ) / 2,
  ),
  fixture('mall-escalator', 'escalator', MALL_ESCALATOR.x, MALL_ESCALATOR.z, 1.3, 3),
  fixture('mall-escalator-well-e', 'escalatorWell', 11.3, -2.2, 2.0, 5),
  fixture('mall-escalator-well-w', 'escalatorWell', -20.1, 3.6, 1.6, 3.1),
  fixture('mall-info-desk', 'infoDesk', 5.8, -4.5, 2.9, 2.9),
  fixture('mall-fountain', 'fountainPool', 13.2, 8, 5.6, 2.8),
  fixture('mall-burger-kiosk', 'foodKiosk', 15.8, -1.1, 1.7, 5),
  fixture('mall-playground', 'playground', 27.8, -3.1, 4, 3.6),
  fixture('mall-terrace-bed', 'gardenBed', 27.8, 3.7, 3.2, 2.2),
  fixture('mall-planter-garden', 'gardenBed', 10.2, 16.6, 3, 2),
  fixture('mall-tech-1', 'kioskIsland', -5.6, 12, 1.4, 0.75),
  fixture('mall-tech-2', 'kioskIsland', -1.4, 12, 1.4, 0.75),
  fixture('mall-tech-3', 'kioskIsland', -5.6, 15.4, 1.4, 0.75),
  fixture('mall-tech-4', 'kioskIsland', -1.4, 15.4, 1.4, 0.75),
  ...WEST_SHOPS.map(([name, z, half]) =>
    fixture(`mall-shop-${name}`, 'shopWindow', -32.25, z, 3.75, half),
  ),
  fixture('mall-tree-1', 'treePlanter', -15.5, -8.6, 0.75, 0.75),
  fixture('mall-tree-2', 'treePlanter', 1.6, -9, 0.75, 0.75),
  fixture('mall-tree-3', 'treePlanter', 10.2, -9.6, 0.75, 0.75),
  fixture('mall-tree-4', 'treePlanter', 26.5, -9.6, 0.75, 0.75),
  fixture('mall-tree-5', 'treePlanter', -26.4, 21, 0.75, 0.75),
  fixture('mall-tree-6', 'treePlanter', -26.4, 3.5, 0.75, 0.75),
  fixture('mall-tree-7', 'treePlanter', 7.5, 11.5, 0.75, 0.75),
  fixture('mall-tree-8', 'treePlanter', 24.5, 20.5, 0.75, 0.75),
  fixture('mall-tree-9', 'treePlanter', 33.8, 4.5, 0.75, 0.75),
  fixture('mall-tree-10', 'treePlanter', -3.5, 20.8, 0.75, 0.75),
  fixture('mall-tree-11', 'treePlanter', 33.8, 20.5, 0.75, 0.75),
  fixture('mall-tree-12', 'treePlanter', -3, -9.4, 0.75, 0.75),
  fixture('mall-planter-1', 'planter', 15.8, 19.2, 0.6, 0.6),
  fixture('mall-planter-2', 'planter', 18.8, 19.2, 0.6, 0.6),
  fixture('mall-planter-3', 'planter', 22.6, 19.2, 0.6, 0.6),
  fixture('mall-planter-4', 'planter', -26.4, 8.5, 0.6, 0.6),
  fixture('mall-planter-5', 'planter', -26.4, 18.5, 0.6, 0.6),
  fixture('mall-planter-6', 'planter', 24.5, 6.4, 0.6, 0.6),
  fixture('mall-lamp-1', 'lampPost', -14.5, -9.6, 0.15, 0.15),
  fixture('mall-lamp-2', 'lampPost', 14.2, 4.2, 0.15, 0.15),
  fixture('mall-lamp-3', 'lampPost', 4.2, 19.6, 0.15, 0.15),
  fixture('mall-lamp-4', 'lampPost', 23.4, 6.2, 0.15, 0.15),
  fixture('mall-totem-1', 'totem', 2.6, -5.4, 0.4, 0.15),
  fixture('mall-totem-2', 'totem', 8.6, 3.4, 0.4, 0.15),
  fixture('mall-totem-3', 'totem', 4.4, 17.4, 0.4, 0.15),
  fixture('mall-totem-4', 'totem', -13.8, 8.4, 0.4, 0.15),
  fixture('mall-totem-5', 'totem', 22.6, 5.4, 0.4, 0.15),
  fixture('mall-totem-6', 'totem', 31.6, -9.5, 0.4, 0.15),
];

export const MALL_SEATING: readonly SeatingSpec[] = furniture.seating;
export const MALL_FIXTURES = fixtures;

export const MALL_CAFES: readonly WorldCafe[] = [
  {
    id: 'mercat',
    counter: { x: MALL_CAFE_COUNTER.x, z: MALL_CAFE_COUNTER.z },
    interactionRadius: 3.2,
    clickRadius: 2.4,
    approach: { x: MALL_CAFE_COUNTER.x, z: MALL_CAFE_COUNTER.z + 1.6 },
    npc: {
      name: 'Marta',
      position: { x: MALL_CAFE_COUNTER.x, z: MALL_CAFE_COUNTER.z - 1.1 },
      rotation: 0,
      appearance: {
        characterModel: 'kate',
        skinTone: 1,
        hairStyle: 2,
        hairColor: 1,
        topColor: 5,
        bottomColor: 4,
        shoeColor: 0,
      },
    },
  },
];

export const MALL_COLLIDERS: readonly RectCollider[] = [
  ...shopColliders(),
  ...MALL_FIXTURES.filter((item) => item.solid).map(fixtureCollider),
  ...MALL_SEATING.map(seatingCollider),
];

export const MALL_GEOMETRY: WorldGeometry = {
  bounds: MALL_BOUNDS,
  colliders: MALL_COLLIDERS,
  benches: [],
  fountain: null,
};

export const MALL_WORLD: WorldDefinition = {
  id: 'mall',
  geometry: MALL_GEOMETRY,
  defaultEntry: 'plaza-gate',
  entries: [
    { id: 'plaza-gate', position: { x: 0, z: MALL_GATE.entryZ }, rotation: Math.PI },
    // Arrival from the first floor: beside the foot of the escalator, facing the concourse.
    { id: 'escalator-down', position: { x: MALL_ESCALATOR.x, z: -11 }, rotation: 0 },
  ],
  portals: [
    {
      id: 'plaza-gate',
      labelKey: 'mall.portal.toPlaza',
      position: { x: 0, z: MALL_GATE.portalZ },
      clickRadius: 1.8,
      approach: { x: 0, z: MALL_GATE.approachZ },
      target: { map: 'plaza', entry: 'mall-gate' },
    },
    {
      id: 'escalator-up',
      labelKey: 'mall.portal.up',
      position: { x: MALL_ESCALATOR.x, z: -13.2 },
      clickRadius: 1.8,
      approach: { x: MALL_ESCALATOR.x, z: MALL_ESCALATOR.approachZ },
      target: { map: 'mall1', entry: 'escalator-up' },
    },
  ],
  shops: MALL_SHOPS,
  cafes: MALL_CAFES,
  seating: MALL_SEATING,
  fixtures: MALL_FIXTURES,
  cameraFollow: 0.9,
};
