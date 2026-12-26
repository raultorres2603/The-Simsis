import type { DetailLevel } from '../../../settings/GraphicsConfig';
import { PartBuilder, type SlotGeometries } from '../../mall/geometryKit';
import { ROLL_RADIUS } from './packages';

/** What the workers bring besides the boxes (TASK-082). */

/** Where the hands hold the truck, in its own frame: across, up and forward. */
export const TRUCK_GRIP = { x: 0.19, y: 1.14, z: -0.13 } as const;
/** Thickness of the plate the box stands on, and how far in front of the frame it stands. */
export const TRUCK_PLATE = { y: 0.05, z: 0.04 } as const;

/**
 * A steel hand truck standing upright. Origin on the floor under the axle, the load towards +z and the
 * worker behind.
 */
export function buildHandTruck(detail: DetailLevel): SlotGeometries {
  const builder = new PartBuilder(detail);
  const tube = 0.016;
  for (const side of [-1, 1]) {
    const x = side * TRUCK_GRIP.x;
    builder.cylinder('red', tube, tube, 1.02, { x, y: 0.57 }, 10);
    // The bent handle and its rubber grip.
    builder.cylinder('red', tube, tube, 0.14, { x, y: 1.11, z: -0.045, rx: -0.85 }, 10);
    builder.cylinder('dark', 0.021, 0.021, 0.13, { x, y: 1.15, z: -0.14, rx: Math.PI / 2 }, 10);
    builder.cylinder('dark', 0.11, 0.11, 0.045, {
      x: side * 0.27,
      y: 0.11,
      z: -0.05,
      rz: Math.PI / 2,
    });
    builder.cylinder('steel', 0.055, 0.055, 0.05, {
      x: side * 0.27,
      y: 0.11,
      z: -0.05,
      rz: Math.PI / 2,
    });
  }
  builder.cylinder('metal', 0.012, 0.012, 0.54, { y: 0.11, z: -0.05, rz: Math.PI / 2 }, 8);
  for (const y of [0.34, 0.64, 0.94]) {
    builder.box('red', TRUCK_GRIP.x * 2, 0.03, 0.012, { y, z: 0.012 });
  }
  builder.box('steel', 0.42, 0.008, 0.26, { y: 0.03, z: 0.14 });
  builder.box('steel', 0.42, 0.12, 0.008, { y: 0.08, z: 0.02 });
  return builder.build();
}

/** Polystyrene over the top of a box: a frame with its four corners. */
export function buildFoam(width: number, depth: number, detail: DetailLevel): SlotGeometries {
  const builder = new PartBuilder(detail);
  const [x, z] = [width / 2 - 0.07, depth / 2 - 0.07];
  for (const side of [-1, 1]) {
    builder.box('ceramic', width - 0.06, 0.05, 0.08, { y: 0.025, z: side * z }, 0.012);
    builder.box('ceramic', 0.08, 0.05, depth - 0.06, { x: side * x, y: 0.025 }, 0.012);
  }
  return builder.build();
}

/** A rolled rug of radius 1, along x, with its two straps. */
export function buildRoll(length: number, detail: DetailLevel): SlotGeometries {
  const builder = new PartBuilder(detail);
  builder.cylinder('rug', 1, 1, length, { rz: Math.PI / 2 }, 18);
  for (const side of [-1, 1]) {
    builder.cylinder('dark', 1.04, 1.04, 0.03, { x: side * length * 0.3, rz: Math.PI / 2 }, 18);
  }
  // Scaled across to the radius it has at each moment.
  return builder.build();
}

export const ROLL = { radius: ROLL_RADIUS, core: 0.02 } as const;
