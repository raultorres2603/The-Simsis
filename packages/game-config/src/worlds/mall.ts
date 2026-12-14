import type { AvatarAppearance } from '@the-simsis/game-types';
import type { ShopId } from '../shop';
import type { RectCollider, WorldGeometry } from '../world';
import type { WorldDefinition, WorldShop } from './types';

/**
 * Mall layout (world units, +z is toward the camera/south):
 *
 *   z=-20  back wall ┌────┬────┬────┬────┬────┐
 *                    │ k  │ s  │ a  │ o  │ b  │  five open-front units, 10 wide
 *   z=-12            └─  ─┴─  ─┴─  ─┴─  ─┴─  ─┘  storefronts
 *                    central concourse (planters, kiosk)
 *   z= 20  front edge          [exit gate]
 */
export const MALL_BOUNDS = { minX: -30, maxX: 30, minZ: -20, maxZ: 20 } as const;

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
    // Instanced racks along both side walls.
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

export const MALL_COLLIDERS: readonly RectCollider[] = [
  ...shopColliders(),
  // Concourse dressing.
  { minX: -10.2, maxX: -7.8, minZ: 1.8, maxZ: 4.2, label: 'planter-w' },
  { minX: 7.8, maxX: 10.2, minZ: 1.8, maxZ: 4.2, label: 'planter-e' },
  { minX: -1.5, maxX: 1.5, minZ: 1.5, maxZ: 4.5, label: 'kiosk' },
  { minX: -20.4, maxX: -19.6, minZ: 0, maxZ: 0.8, label: 'pillar-w' },
  { minX: 19.6, maxX: 20.4, minZ: 0, maxZ: 0.8, label: 'pillar-e' },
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
  entries: [{ id: 'plaza-gate', position: { x: 0, z: 17 }, rotation: Math.PI }],
  portals: [
    {
      id: 'plaza-gate',
      labelKey: 'mall.portal.toPlaza',
      position: { x: 0, z: 19.1 },
      clickRadius: 1.8,
      approach: { x: 0, z: 17.8 },
      target: { map: 'plaza', entry: 'mall-gate' },
    },
  ],
  shops: MALL_SHOPS,
  bodyAwareNav: true,
  cameraFollow: 0.9,
};
