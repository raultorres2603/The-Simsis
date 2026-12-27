import type { RectCollider, WorldGeometry } from '../world';
import { fixture, fixtureCollider } from './fixtures';
import { seatingCollider, type SeatingSpec } from './seating';
import type { WorldDefinition } from './types';

/**
 * A residential street (TASK-073; about one metre per unit, +z toward the camera). The two
 * apartment buildings stand behind the north edge, so only their doors are part of the world:
 *
 *   x -18      -9.5       0        9.5      18
 *        ┌───────────┐ passage ┌───────────┐
 *        │building 0 │ (plaza) │building 1 │
 *   z=-7 └───[door]──┘         └──[door]───┘
 *          pavement · trees · benches · lamps
 *   z=-2.6 ─────────────── road ───────────────
 *   z= 3.4 pavement and a small garden
 *   z=10
 */
export const STREET_BOUNDS = { minX: -18, maxX: 18, minZ: -7, maxZ: 10 } as const;
export const STREET_ROAD = { minZ: -2.6, maxZ: 3.4 } as const;
/** Centre x of each building, by `buildingSlot`. */
export const STREET_BUILDING_X = [-9.5, 9.5] as const;
export const STREET_BUILDING_WIDTH = 15;

const HALF_PI = Math.PI / 2;

/** Cars parked along the south kerb. */
export const STREET_PARKED_CARS = [
  { x: -13, z: 2.35, color: '#b8433c' },
  { x: -7.6, z: 2.35, color: '#e8e4da' },
  { x: 6.4, z: 2.35, color: '#3f6f8a' },
  { x: 13.4, z: 2.35, color: '#33383f' },
] as const;
/** Half size of a parked car, matched by the scale the scene draws it at. */
export const STREET_CAR_HALF = { x: 1.85, z: 0.95 } as const;

export const STREET_FIXTURES = [
  fixture('street-tree-1', 'treePlanter', -15.4, -4.2, 0.6, 0.6),
  fixture('street-tree-2', 'treePlanter', -4.2, -4.2, 0.6, 0.6),
  fixture('street-tree-3', 'treePlanter', 4.2, -4.2, 0.6, 0.6),
  fixture('street-tree-4', 'treePlanter', 15.4, -4.2, 0.6, 0.6),
  fixture('street-lamp-1', 'lampPost', -12.4, -3.2, 0.15, 0.15),
  fixture('street-lamp-2', 'lampPost', -1.9, -3.2, 0.15, 0.15),
  fixture('street-lamp-3', 'lampPost', 6.6, -3.2, 0.15, 0.15),
  fixture('street-lamp-4', 'lampPost', 12.4, 4.1, 0.15, 0.15),
  fixture('street-lamp-5', 'lampPost', -6.6, 4.1, 0.15, 0.15),
  fixture('street-planter-1', 'planter', -11.2, -6.5, 0.35, 0.35),
  fixture('street-planter-2', 'planter', -7.8, -6.5, 0.35, 0.35),
  fixture('street-planter-3', 'planter', 7.8, -6.5, 0.35, 0.35),
  fixture('street-planter-4', 'planter', 11.2, -6.5, 0.35, 0.35),
  fixture('street-garden-w', 'gardenBed', -10.5, 7.6, 4.6, 1.3),
  fixture('street-garden-e', 'gardenBed', 10.5, 7.6, 4.6, 1.3),
];

export const STREET_SEATING: readonly SeatingSpec[] = [
  {
    id: 'street-bench-n1',
    kind: 'gardenBench',
    position: { x: -13.2, z: -6.5 },
    rotation: 0,
  },
  { id: 'street-bench-n2', kind: 'gardenBench', position: { x: 13.2, z: -6.5 }, rotation: 0 },
  // A sitting circle between the two gardens.
  { id: 'street-bench-s1', kind: 'gardenBench', position: { x: 0, z: 9.2 }, rotation: Math.PI },
  { id: 'street-bench-s2', kind: 'gardenBench', position: { x: -3.4, z: 7.4 }, rotation: HALF_PI },
  { id: 'street-bench-s3', kind: 'gardenBench', position: { x: 3.4, z: 7.4 }, rotation: -HALF_PI },
];

/** The gate to the plaza stands a little out of the passage, where the balconies do not hide its sign. */
const PLAZA_GATE = { x: 0, z: -6.6 } as const;
/** Where its two posts are, to each side of it, and half their side. */
const GATE_POST = { x: 1.5, half: 0.15 } as const;

export const STREET_COLLIDERS: readonly RectCollider[] = [
  ...[-1, 1].map((side) => ({
    minX: PLAZA_GATE.x + side * GATE_POST.x - GATE_POST.half,
    maxX: PLAZA_GATE.x + side * GATE_POST.x + GATE_POST.half,
    minZ: PLAZA_GATE.z - GATE_POST.half,
    maxZ: PLAZA_GATE.z + GATE_POST.half,
    label: `street-gate-${side}`,
  })),
  ...STREET_FIXTURES.map(fixtureCollider),
  ...STREET_SEATING.map(seatingCollider),
  ...STREET_PARKED_CARS.map((car, index) => ({
    minX: car.x - STREET_CAR_HALF.x,
    maxX: car.x + STREET_CAR_HALF.x,
    minZ: car.z - STREET_CAR_HALF.z,
    maxZ: car.z + STREET_CAR_HALF.z,
    label: `street-car-${index}`,
  })),
];

export const STREET_GEOMETRY: WorldGeometry = {
  bounds: STREET_BOUNDS,
  colliders: STREET_COLLIDERS,
  benches: [],
  fountain: null,
};

/** Entry in front of a building's door, and the id of the door's portal. */
export function streetDoorId(slot: number): string {
  return `door-${slot}`;
}

export const STREET_WORLD: WorldDefinition = {
  id: 'street',
  geometry: STREET_GEOMETRY,
  defaultEntry: 'plaza-gate',
  entries: [
    { id: 'plaza-gate', position: { x: 0, z: -4.4 }, rotation: 0 },
    ...STREET_BUILDING_X.map((x, slot) => ({
      id: streetDoorId(slot),
      position: { x, z: -5 },
      rotation: 0,
    })),
  ],
  portals: [
    {
      id: 'plaza-gate',
      labelKey: 'mall.portal.toPlaza',
      position: PLAZA_GATE,
      clickRadius: 1.8,
      approach: { x: 0, z: -5.7 },
      target: { map: 'plaza', entry: 'street-gate' },
    },
    ...STREET_BUILDING_X.map((x, slot) => ({
      id: streetDoorId(slot),
      labelKey: 'street.portal.door' as const,
      position: { x, z: -7 },
      clickRadius: 1.3,
      approach: { x, z: -6.4 },
      target: { map: 'house' as const, entry: 'front-door' },
    })),
  ],
  shops: [],
  cafes: [],
  seating: STREET_SEATING,
  fixtures: STREET_FIXTURES,
  cameraFollow: 0.9,
};
