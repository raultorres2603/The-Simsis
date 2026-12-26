import {
  HOUSE_BOUNDS,
  HOUSE_DOOR_X,
  HOUSE_WINDOWS,
  homePlan,
  type WallAxis,
  type WallView,
} from '@the-simsis/game-config';
import type { HomeStructure } from '@the-simsis/game-types';
import type { DetailLevel } from '../../settings/GraphicsConfig';
import { PartBuilder, type SlotGeometries } from '../mall/geometryKit';
import { FRONT_DOOR, aroundOpenings } from './homeSurfaces';
import { addInnerTrim } from './innerWalls';

const { minX, maxX, minZ, maxZ } = HOUSE_BOUNDS;
const WIDTH = maxX - minX;
const DEPTH = maxZ - minZ;
const OUTER = 0.2;
/** The two outer walls nearest to the camera are only a kerb. */
const KERB_HEIGHT = 0.16;
/** The painted sides of the walls are this much in front of the walls. */
const BEHIND_PAINT = 0.003;

/** A window in its opening: frame, panes, sill and a pair of curtains. */
function addWindow(
  builder: PartBuilder,
  at: { x: number; z: number; ry: number },
  width: number,
  height: number,
  centreY: number,
  curtains: boolean,
): void {
  builder.group(at, () => {
    builder.box('glass', width - 0.06, height - 0.06, 0.012, { y: centreY, z: 0.03 });
    for (const side of [-1, 0, 1]) {
      builder.box('ceramic', 0.06, height, 0.06, {
        x: side * (width / 2 - 0.03),
        y: centreY,
        z: 0.03,
      });
    }
    for (const side of [-1, 1]) {
      builder.box('ceramic', width, 0.06, 0.06, {
        y: centreY + side * (height / 2 - 0.03),
        z: 0.03,
      });
    }
    builder.box('stone', width + 0.12, 0.04, 0.16, { y: centreY - height / 2 - 0.02, z: 0.08 });
    if (!curtains) return;
    const top = centreY + height / 2 + 0.16;
    builder.cylinder('brass', 0.012, 0.012, width + 0.6, { y: top, z: 0.12, rz: Math.PI / 2 }, 8);
    const folds = builder.level === 'low' ? 1 : 4;
    for (const side of [-1, 1]) {
      for (let fold = 0; fold < folds; fold += 1) {
        const span = 0.36 / folds;
        builder.cylinder('fabric', span / 1.6, span / 1.5, top - 0.1, {
          x: side * (width / 2 + 0.2 - fold * span),
          y: (top - 0.1) / 2 + 0.08,
          z: 0.12,
        });
      }
    }
  });
}

/**
 * Outer walls, windows, front door and what hangs on them, and the solid part of the inner walls in
 * the chosen view: in the same geometry they add no draw call. The floors and the painted sides of
 * the walls are in `homeSurfaces.ts`.
 */
export function buildHouseShell(
  detail: DetailLevel,
  structure: HomeStructure,
  shown: WallView,
): SlotGeometries {
  const builder = new PartBuilder(detail);
  addInnerTrim(builder, structure, shown);

  // North and west walls, full height, with skirting; the south and east ones are a kerb.
  for (const { along, height } of aroundOpenings('x', [minX - OUTER, maxX + OUTER])) {
    builder.box('plaster', along[1] - along[0], height[1] - height[0], OUTER, {
      x: (along[0] + along[1]) / 2,
      y: (height[0] + height[1]) / 2,
      z: minZ - OUTER / 2 - BEHIND_PAINT,
    });
  }
  for (const { along, height } of aroundOpenings('z', [minZ, maxZ + OUTER])) {
    builder.box('plaster', OUTER, height[1] - height[0], along[1] - along[0], {
      x: minX - OUTER / 2 - BEHIND_PAINT,
      y: (height[0] + height[1]) / 2,
      z: (along[0] + along[1]) / 2,
    });
  }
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
  builder.box('ceramic', 0.015, 0.08, DEPTH, { x: minX + 0.008, y: 0.04 });
  addOpenings(builder);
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

/** The frame of the front door, whose leaf is in `FrontDoor.tsx`, and the windows. */
function addOpenings(builder: PartBuilder): void {
  // Front door on the north wall.
  builder.group({ x: HOUSE_DOOR_X, z: minZ }, () => {
    for (const side of [-1, 1]) {
      builder.box('woodDark', 0.08, 2.16, 0.07, { x: side * 0.49, y: 1.08, z: 0.035 });
      // The lining of the opening, and the light floor of the landing beyond: only an open door shows them.
      builder.box('woodDark', 0.02, FRONT_DOOR.height, OUTER, {
        x: (side * FRONT_DOOR.width) / 2,
        y: FRONT_DOOR.height / 2,
        z: -OUTER / 2,
      });
    }
    builder.box('woodDark', 1.06, 0.08, 0.07, { y: 2.14, z: 0.035 });
    builder.floorPlane('taupe', 2.4, 1.6, { y: -0.004, z: -OUTER - 0.8 });
    builder.floorPlane('soil', 0.8, 0.5, { y: 0.014, z: 0.38 });
  });

  for (const { z, width, height, centreY, curtains } of HOUSE_WINDOWS) {
    addWindow(builder, { x: minX, z, ry: Math.PI / 2 }, width, height, centreY, curtains);
  }
}

/** Coat hooks by the door, a picture and a wall clock, unless a wall now stands in their place. */
function addHangings(builder: PartBuilder, structure: HomeStructure): void {
  /** Whether no inner wall reaches the outer one between two places along it, in metres. */
  const free = (axis: WallAxis, from: number, to: number) =>
    !homePlan(structure).walls.some((wall) => {
      if (axis === 'x') {
        return wall.axis === 'z' && wall.from === 0 && wall.minX < to && wall.maxX > from;
      }
      return wall.axis === 'x' && wall.from === 0 && wall.minZ < to && wall.maxZ > from;
    });
  if (free('x', 2.6, 3.3)) {
    builder.box('wood', 0.7, 0.09, 0.02, { x: 2.95, y: 1.7, z: minZ + 0.012 });
    for (const x of [2.7, 2.95, 3.2]) {
      builder.box('brass', 0.02, 0.05, 0.06, { x, y: 1.69, z: minZ + 0.045 });
    }
    builder.box('cloth2', 0.26, 0.7, 0.09, { x: 2.7, y: 1.36, z: minZ + 0.08 }, 0.04);
  }
  if (free('z', 1.98, 2.82)) {
    builder.box('woodDark', 0.03, 0.62, 0.84, { x: minX + 0.02, y: 1.55, z: 2.4 });
    builder.box('cloth4', 0.012, 0.52, 0.74, { x: minX + 0.042, y: 1.55, z: 2.4 });
  }
  if (free('x', 1.13, 1.43)) {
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
