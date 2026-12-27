import { HOUSE_BOUNDS, HOUSE_DOOR_X, homePlan, type WallView } from '@the-simsis/game-config';
import type { HomeStructure } from '@the-simsis/game-types';
import type { DetailLevel } from '../../settings/GraphicsConfig';
import { PartBuilder, type SlotGeometries } from '../mall/geometryKit';
import { FRONT_DOOR, aroundOpenings } from './homeSurfaces';
import { BEHIND_PAINT, KERB_HEIGHT, OUTER_WALL as OUTER, addFacadeKerb } from './facade';
import { addInnerTrim } from './innerWalls';

const { minX, maxX, minZ, maxZ } = HOUSE_BOUNDS;
const WIDTH = maxX - minX;
const DEPTH = maxZ - minZ;

/**
 * Outer walls, front door and what hangs on them, and the solid part of the inner walls in the chosen
 * view: in the same geometry they add no draw call. The floors and the painted sides of the walls are
 * in `homeSurfaces.ts`, and what comes down of the wall of the terrace in `facade.ts`.
 */
export function buildHouseShell(
  detail: DetailLevel,
  structure: HomeStructure,
  shown: WallView,
): SlotGeometries {
  const builder = new PartBuilder(detail);
  addInnerTrim(builder, structure, shown);

  // The north wall, full height, with skirting; of the others there is a kerb.
  for (const { along, height } of aroundOpenings('x', [minX - OUTER, maxX + OUTER])) {
    builder.box('plaster', along[1] - along[0], height[1] - height[0], OUTER, {
      x: (along[0] + along[1]) / 2,
      y: (height[0] + height[1]) / 2,
      z: minZ - OUTER / 2 - BEHIND_PAINT,
    });
  }
  addFacadeKerb(builder);
  for (const [from, to] of [
    [minX, HOUSE_DOOR_X - FRONT_DOOR.width / 2],
    [HOUSE_DOOR_X + FRONT_DOOR.width / 2, maxX],
  ] as const) {
    builder.box('ceramic', to - from, 0.08, 0.015, {
      x: (from + to) / 2,
      y: 0.04,
      z: minZ + 0.008,
    });
  }
  addFrontDoorFrame(builder);
  if (detail !== 'low') addHangings(builder, structure);
  builder.box('taupe', WIDTH + OUTER * 2, KERB_HEIGHT, OUTER, {
    y: KERB_HEIGHT / 2,
    z: maxZ + OUTER / 2,
  });
  builder.box('taupe', OUTER, KERB_HEIGHT, DEPTH + OUTER, {
    x: maxX + OUTER / 2,
    y: KERB_HEIGHT / 2,
    z: -OUTER / 2,
  });
  // The floor slab, so the flat reads as one storey of a building.
  builder.box('stone', WIDTH + OUTER * 2, 0.3, DEPTH + OUTER * 2, { y: -0.155 });
  return builder.build();
}

/** The frame of the front door, whose leaf is in `FrontDoor.tsx`. */
function addFrontDoorFrame(builder: PartBuilder): void {
  builder.group({ x: HOUSE_DOOR_X, z: minZ }, () => {
    for (const side of [-1, 1]) {
      builder.box('woodDark', 0.08, 2.16, 0.07, { x: side * 0.49, y: 1.08, z: 0.035 });
      // The lining of the opening and the floor of the landing are only seen through the open door.
      builder.box('woodDark', 0.02, FRONT_DOOR.height, OUTER, {
        x: (side * FRONT_DOOR.width) / 2,
        y: FRONT_DOOR.height / 2,
        z: -OUTER / 2,
      });
    }
    builder.box('woodDark', 1.06, 0.08, 0.07, { y: 2.14, z: 0.035 });
    builder.floorPlane('taupe', 1, 0.8, { y: -0.004, z: -OUTER - 0.4 });
    builder.floorPlane('soil', 0.8, 0.5, { y: 0.014, z: 0.38 });
  });
}

/** Coat hooks by the door and a wall clock, unless a wall now stands in their place. */
function addHangings(builder: PartBuilder, structure: HomeStructure): void {
  /** Whether no inner wall reaches the north one between two places along it, in metres. */
  const free = (from: number, to: number) =>
    !homePlan(structure).walls.some(
      (wall) => wall.axis === 'z' && wall.from === 0 && wall.minX < to && wall.maxX > from,
    );
  if (free(2.6, 3.3)) {
    builder.box('wood', 0.7, 0.09, 0.02, { x: 2.95, y: 1.7, z: minZ + 0.012 });
    for (const x of [2.7, 2.95, 3.2]) {
      builder.box('brass', 0.02, 0.05, 0.06, { x, y: 1.69, z: minZ + 0.045 });
    }
    builder.box('cloth2', 0.26, 0.7, 0.09, { x: 2.7, y: 1.36, z: minZ + 0.08 }, 0.04);
  }
  if (free(1.13, 1.43)) {
    builder.cylinder(
      'ceramic',
      0.15,
      0.15,
      0.03,
      { x: 1.28, y: 2.05, z: minZ + 0.02, rx: Math.PI / 2 },
      24,
    );
    builder.box('dark', 0.012, 0.1, 0.008, { x: 1.28, y: 2.09, z: minZ + 0.042 });
    builder.box('dark', 0.075, 0.012, 0.008, { x: 1.31, y: 2.05, z: minZ + 0.042 });
  }
}
