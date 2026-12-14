import type { AvatarAppearance } from '@the-simsis/game-types';
import type { ShopId } from '../shop';
import type { RectCollider, WorldGeometry } from '../world';
import { fixture, fixtureCollider } from './fixtures';
import {
  MALL_CAFE_COUNTER,
  MALL_ESCALATOR,
  MALL_FLOOR_BOUNDS,
  REST_GARDEN_BED,
  REST_GARDEN_OUTER,
  cafeTerrace,
  loungeCluster,
  mergeFurniture,
  restGarden,
} from './mallLayout';
import { seatingCollider, type SeatingSpec } from './seating';
import type { WorldCafe, WorldDefinition, WorldShop } from './types';

/**
 * Ground floor of the shopping center: five clothing shops, Café Mercat in the west wing, a
 * garden atrium in the middle, two sofa lounges and a rest garden in the east wing. The
 * escalator hall at the far east leads to the first floor (`mall1`). The shared footprint and
 * the furniture builders live in `mallLayout.ts`.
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

  return boxes;
}

const ATRIUM = { x: 0, z: 4.5, halfX: 5.5, halfZ: 4.5 } as const;

const atriumBenches: SeatingSpec[] = [
  // Soft benches ring the atrium garden with their backs to the planting.
  {
    id: 'mall-atrium-bench-n1',
    kind: 'softBench',
    position: { x: -2.6, z: -0.35 },
    rotation: Math.PI,
  },
  {
    id: 'mall-atrium-bench-n2',
    kind: 'softBench',
    position: { x: 2.6, z: -0.35 },
    rotation: Math.PI,
  },
  { id: 'mall-atrium-bench-s1', kind: 'softBench', position: { x: -2.6, z: 9.35 }, rotation: 0 },
  { id: 'mall-atrium-bench-s2', kind: 'softBench', position: { x: 2.6, z: 9.35 }, rotation: 0 },
  {
    id: 'mall-atrium-bench-w1',
    kind: 'softBench',
    position: { x: -5.85, z: 2 },
    rotation: -Math.PI / 2,
  },
  {
    id: 'mall-atrium-bench-w2',
    kind: 'softBench',
    position: { x: -5.85, z: 7 },
    rotation: -Math.PI / 2,
  },
  {
    id: 'mall-atrium-bench-e1',
    kind: 'softBench',
    position: { x: 5.85, z: 2 },
    rotation: Math.PI / 2,
  },
  {
    id: 'mall-atrium-bench-e2',
    kind: 'softBench',
    position: { x: 5.85, z: 7 },
    rotation: Math.PI / 2,
  },
];

const furniture = mergeFurniture(
  {
    seating: atriumBenches,
    fixtures: [
      fixture('mall-atrium-garden', 'gardenBed', ATRIUM.x, ATRIUM.z, ATRIUM.halfX, ATRIUM.halfZ),
    ],
  },
  loungeCluster('mall-lounge-w', -16, 6),
  loungeCluster('mall-lounge-e', 16, 6),
  cafeTerrace('mall-mercat', [
    [-33, -7],
    [-29, -7],
    [-33, -1],
    [-29, -1],
  ]),
  restGarden('mall-garden', REST_GARDEN_BED, REST_GARDEN_OUTER),
);

const fixtures = [
  ...furniture.fixtures,
  fixture('mall-mercat-counter', 'cafeCounter', MALL_CAFE_COUNTER.x, MALL_CAFE_COUNTER.z, 2.2, 0.5),
  fixture('mall-escalator', 'escalator', MALL_ESCALATOR.x, MALL_ESCALATOR.z, 1.3, 3),
  fixture('mall-planter-1', 'planter', -9, 13, 0.6, 0.6),
  fixture('mall-planter-2', 'planter', 9, 13, 0.6, 0.6),
  fixture('mall-planter-3', 'planter', -24, 13, 0.6, 0.6),
  fixture('mall-planter-4', 'planter', 24, 13, 0.6, 0.6),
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
    { id: 'plaza-gate', position: { x: 0, z: 17 }, rotation: Math.PI },
    // Arrival from the first floor: beside the foot of the escalator, facing the concourse.
    { id: 'escalator-down', position: { x: MALL_ESCALATOR.x, z: -11 }, rotation: 0 },
  ],
  portals: [
    {
      id: 'plaza-gate',
      labelKey: 'mall.portal.toPlaza',
      position: { x: 0, z: 19.1 },
      clickRadius: 1.8,
      approach: { x: 0, z: 17.8 },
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
  bodyAwareNav: true,
  cameraFollow: 0.9,
};
