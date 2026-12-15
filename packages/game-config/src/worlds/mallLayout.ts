import { fixture, type WorldFixture } from './fixtures';
import { type SeatingKind, type SeatingSpec } from './seating';

/**
 * Shared floor plan of the shopping center (world units, about one metre; +z is toward the
 * camera/south). Both floors use the same footprint, so the escalators line up. Ground floor:
 *
 *   x -36   -28.5   -25     -15     -5       5      15      25        36
 *   z=-20  ┌───────┬───────┬───────┬───────┬───────┬───────┬─────────┐
 *          │window │ shop  │ shop  │ shop  │ shop  │ shop  │escalator│
 *          │shops  ├───────┴───────┴───────┴───────┴───────┤  + WC   │
 *   z=-12  │(W wall) shopfront walk · info desk · escalator well · burger court · playground
 *          │       lounge · sculpture garden (centre) · fountain pool
 *   z= 10  │       glass café (SW) · tech demo islands · planter gardens · terrace tables
 *   z= 23  └──────────────── [steel entrance arch, south] ─────────────────────────┘
 */
export const MALL_FLOOR_BOUNDS = { minX: -36, maxX: 36, minZ: -20, maxZ: 23 } as const;

export const MALL_UNIT_BACK_Z = -20;
export const MALL_UNIT_FRONT_Z = -12;
export const MALL_COUNTER_Z = -16;
/** Centre x of the five shop units along the north wall. */
export const MALL_UNIT_CENTERS = [-20, -10, 0, 10, 20] as const;
/** The escalator hall at the east end of both floors. */
export const MALL_ESCALATOR = { x: 30, z: -17, approachZ: -12.2 } as const;

/**
 * The glass café pavilion south-west of the garden, on both floors. Black steel frame with glass
 * on every side; one door in the south side faces the terrace. The north side is a solid back
 * bar with the shelves and the menu board.
 */
export const MALL_PAVILION = {
  minX: -23.5,
  maxX: -8.5,
  minZ: 10.5,
  maxZ: 18.5,
  doorCenterX: -19.5,
  doorHalfWidth: 1.6,
} as const;

/** The café counter inside the pavilion; the clerk stands north of it, the guest south. */
export const MALL_CAFE_COUNTER = { x: -16, z: 12.6 } as const;

/** Café tables inside the pavilion and on the terrace just outside its door. */
export const MALL_PAVILION_TABLES: readonly (readonly [number, number])[] = [
  [-22, 14.7],
  [-10, 14.7],
  [-12.8, 16.5],
  [-16.8, 16.4],
];
export const MALL_TERRACE_TABLES: readonly (readonly [number, number])[] = [
  [-22, 21.2],
  [-17, 21.2],
  [-12, 21.2],
];

/** The street gate: a steel portal arch in the middle of the south edge (ground floor). */
export const MALL_GATE = { halfWidth: 7, entryZ: 20, approachZ: 20.8, portalZ: 22.1 } as const;

const GLASS_WALL_HALF = 0.06;

/** Colliders of the pavilion glass: four sides, the south side split around the door. */
export function pavilionColliders(
  prefix: string,
): { minX: number; maxX: number; minZ: number; maxZ: number; label: string }[] {
  const { minX, maxX, minZ, maxZ, doorCenterX, doorHalfWidth } = MALL_PAVILION;
  const h = GLASS_WALL_HALF;
  return [
    { minX: maxX - h, maxX: maxX + h, minZ, maxZ, label: `${prefix}-glass-east` },
    {
      minX,
      maxX: doorCenterX - doorHalfWidth,
      minZ: maxZ - h,
      maxZ: maxZ + h,
      label: `${prefix}-glass-south-w`,
    },
    {
      minX: doorCenterX + doorHalfWidth,
      maxX,
      minZ: maxZ - h,
      maxZ: maxZ + h,
      label: `${prefix}-glass-south-e`,
    },
    { minX: minX - h, maxX: minX + h, minZ, maxZ, label: `${prefix}-glass-west` },
    { minX, maxX, minZ: minZ - h, maxZ: minZ + h, label: `${prefix}-back-bar` },
  ];
}

const HALF_PI = Math.PI / 2;

function seat(id: string, kind: SeatingKind, x: number, z: number, rotation: number): SeatingSpec {
  return { id, kind, position: { x, z }, rotation };
}

export interface FloorFurniture {
  readonly seating: SeatingSpec[];
  readonly fixtures: WorldFixture[];
}

/**
 * A sofa lounge around a low table: two sofas face each other across the table and an
 * armchair closes each short side. `centerX`/`centerZ` is the table centre.
 */
export function loungeCluster(prefix: string, centerX: number, centerZ: number): FloorFurniture {
  return {
    seating: [
      seat(`${prefix}-sofa-n`, 'sofa', centerX, centerZ - 1.4, 0),
      seat(`${prefix}-sofa-s`, 'sofa', centerX, centerZ + 1.4, Math.PI),
      seat(`${prefix}-armchair-w`, 'armchair', centerX - 1.9, centerZ, HALF_PI),
      seat(`${prefix}-armchair-e`, 'armchair', centerX + 1.9, centerZ, -HALF_PI),
    ],
    fixtures: [
      fixture(`${prefix}-table`, 'coffeeTable', centerX, centerZ, 0.6, 0.4),
      fixture(`${prefix}-rug`, 'rug', centerX, centerZ, 2.8, 2.3),
    ],
  };
}

/** A café terrace: round tables with one chair on each of the north and south sides. */
export function cafeTerrace(
  prefix: string,
  tables: readonly (readonly [number, number])[],
): FloorFurniture {
  const seating: SeatingSpec[] = [];
  const fixtures: WorldFixture[] = [];
  tables.forEach(([x, z], index) => {
    fixtures.push(fixture(`${prefix}-table-${index}`, 'cafeTable', x, z, 0.45, 0.45));
    seating.push(seat(`${prefix}-chair-${index}-n`, 'chair', x, z - 1.0, 0));
    seating.push(seat(`${prefix}-chair-${index}-s`, 'chair', x, z + 1.0, Math.PI));
  });
  return { seating, fixtures };
}

/**
 * A rest garden: a planted bed ringed by a walkway, with wooden benches against the outer
 * edge facing the greenery. `bed` is the centre and half size of the bed.
 */
export function restGarden(
  prefix: string,
  bed: { readonly x: number; readonly z: number; readonly halfX: number; readonly halfZ: number },
  outer: {
    readonly minX: number;
    readonly maxX: number;
    readonly minZ: number;
    readonly maxZ: number;
  },
): FloorFurniture {
  const inset = 0.25;
  const midX = bed.x;
  const midZ = bed.z;
  return {
    fixtures: [fixture(`${prefix}-bed`, 'gardenBed', bed.x, bed.z, bed.halfX, bed.halfZ)],
    seating: [
      // East edge, facing west.
      seat(`${prefix}-bench-e1`, 'gardenBench', outer.maxX - inset, midZ - 3, -HALF_PI),
      seat(`${prefix}-bench-e2`, 'gardenBench', outer.maxX - inset, midZ + 3, -HALF_PI),
      // West edge, facing east.
      seat(`${prefix}-bench-w1`, 'gardenBench', outer.minX + inset, midZ - 3, HALF_PI),
      seat(`${prefix}-bench-w2`, 'gardenBench', outer.minX + inset, midZ + 3, HALF_PI),
      // North edge facing south, south edge facing north.
      seat(`${prefix}-bench-n`, 'gardenBench', midX, outer.minZ + inset, 0),
      seat(`${prefix}-bench-s`, 'gardenBench', midX, outer.maxZ - inset, Math.PI),
    ],
  };
}

export function mergeFurniture(...parts: readonly FloorFurniture[]): FloorFurniture {
  return {
    seating: parts.flatMap((part) => part.seating),
    fixtures: parts.flatMap((part) => part.fixtures),
  };
}

/** The south-east rest garden, identical on both floors. */
export const REST_GARDEN_BED = { x: 29.5, z: 13, halfX: 3, halfZ: 3 } as const;
export const REST_GARDEN_OUTER = { minX: 24.5, maxX: 35, minZ: 7.5, maxZ: 18.5 } as const;
