import { fixture, type WorldFixture } from './fixtures';
import { type SeatingKind, type SeatingSpec } from './seating';

/**
 * Shared floor plan of the shopping center (world units, about one metre; +z is toward the
 * camera/south). Both floors use the same footprint, so the escalators line up:
 *
 *   x -36        -25     -15     -5       5      15      25        36
 *   z=-20  ┌───────┬───────┬───────┬───────┬───────┬───────┬─────────┐
 *          │ café  │ shop  │ shop  │ shop  │ shop  │ shop  │escalator│
 *   z=-12  └──   ──┴──   ──┴──   ──┴──   ──┴──   ──┴──   ──┴──     ──┘
 *          café terrace · lounge · atrium garden / void · lounge · rest garden
 *   z= 20                        [exit gate on the ground floor]
 */
export const MALL_FLOOR_BOUNDS = { minX: -36, maxX: 36, minZ: -20, maxZ: 20 } as const;

export const MALL_UNIT_BACK_Z = -20;
export const MALL_UNIT_FRONT_Z = -12;
export const MALL_COUNTER_Z = -16;
/** Centre x of the five shop units; the west wing is a café and the east wing the escalator. */
export const MALL_UNIT_CENTERS = [-20, -10, 0, 10, 20] as const;
/** The escalator hall at the east end of both floors. */
export const MALL_ESCALATOR = { x: 30, z: -17, approachZ: -12.2 } as const;
/** The café counter in the west wing of both floors. */
export const MALL_CAFE_COUNTER = { x: -31, z: MALL_COUNTER_Z } as const;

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

/** The east rest garden, identical on both floors so the escalators stay readable. */
export const REST_GARDEN_BED = { x: 30.5, z: 0, halfX: 2.5, halfZ: 5.5 } as const;
export const REST_GARDEN_OUTER = { minX: 25.5, maxX: 36, minZ: -9, maxZ: 9 } as const;
