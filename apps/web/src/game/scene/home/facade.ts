import { HOUSE_BOUNDS, HOUSE_WINDOWS, TERRACE_DOORWAY } from '@the-simsis/game-config';
import type { Vec2 } from '@the-simsis/game-types';
import type * as THREE from 'three';
import type { DetailLevel } from '../../settings/GraphicsConfig';
import { PartBuilder, type SlotGeometries } from '../mall/geometryKit';
import { DOOR_TOP, aroundOpenings } from './homeSurfaces';

/**
 * The wall between the flat and its terrace (TASK-086). It stands between the terrace and the camera,
 * so all of it but a kerb and the frame of the door goes away when the terrace is used: `facadeView.ts`
 * says when. The painted side is in `homeSurfaces.ts`.
 */

const { minX, minZ, maxZ } = HOUSE_BOUNDS;

/** Thickness of an outer wall of a flat. */
export const OUTER_WALL = 0.2;
/** What is left of the outer walls that would hide the flat or its terrace. */
export const KERB_HEIGHT = 0.16;
/** The painted sides of the walls are this much in front of the walls. */
export const BEHIND_PAINT = 0.003;

const FRAME = 0.06;
const MIDDLE_X = minX - OUTER_WALL / 2;

type HouseWindow = (typeof HOUSE_WINDOWS)[number];

/** Metres. The curtains hang before the sill. */
const ROD_FROM_WALL = 0.195;

/** The middle of the rod of the curtains. */
export function curtainRod({ height, centreY }: HouseWindow): { x: number; y: number } {
  return { x: minX + ROD_FROM_WALL, y: centreY + height / 2 + 0.16 };
}

/** Whether the curtains move (TASK-096). `curtainCloth.ts` has them then. */
export const hasClothCurtains = (detail: DetailLevel): boolean =>
  detail === 'high' || detail === 'ultra';

/** A window in its opening: frame, panes, sill and a pair of curtains. */
function addWindow(builder: PartBuilder, window: HouseWindow): void {
  const { z, width, height, centreY, curtains } = window;
  builder.group({ x: minX, z, ry: Math.PI / 2 }, () => {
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
    const { y: top } = curtainRod(window);
    builder.cylinder(
      'brass',
      0.012,
      0.012,
      width + 0.6,
      { y: top, z: ROD_FROM_WALL, rz: Math.PI / 2 },
      8,
    );
    if (hasClothCurtains(builder.level)) return;
    const folds = builder.level === 'low' ? 1 : 4;
    for (const side of [-1, 1]) {
      for (let fold = 0; fold < folds; fold += 1) {
        const span = 0.36 / folds;
        builder.cylinder('fabric', span / 1.6, span / 1.5, top - 0.1, {
          x: side * (width / 2 + 0.2 - fold * span),
          y: (top - 0.1) / 2 + 0.08,
          z: ROD_FROM_WALL,
        });
      }
    }
  });
}

/** What always stands: the kerb, and the frame and the step of the door. */
export function addFacadeKerb(builder: PartBuilder): void {
  const { min, max } = TERRACE_DOORWAY;
  for (const [from, to] of [
    [minZ, min],
    [max, maxZ + OUTER_WALL],
  ] as const) {
    const at = { x: MIDDLE_X - BEHIND_PAINT, z: (from + to) / 2 };
    builder.box('taupe', OUTER_WALL, KERB_HEIGHT, to - from, { ...at, y: KERB_HEIGHT / 2 });
    builder.box('ceramic', 0.015, 0.08, to - from, { ...at, x: minX + 0.008, y: 0.04 });
  }
  const depth = OUTER_WALL + 0.04;
  for (const z of [min, max]) {
    builder.box('ceramic', depth, DOOR_TOP, FRAME, { x: MIDDLE_X, y: DOOR_TOP / 2, z });
  }
  builder.box('ceramic', depth, FRAME, max - min + FRAME, {
    x: MIDDLE_X,
    y: DOOR_TOP,
    z: (min + max) / 2,
  });
  builder.box('stone', depth, 0.02, max - min, { x: MIDDLE_X, y: 0.002, z: (min + max) / 2 });
}

/** What goes away: the rest of the wall, with its windows. */
export function buildFacade(detail: DetailLevel): SlotGeometries {
  const builder = new PartBuilder(detail);
  for (const { along, height } of aroundOpenings('z', [minZ, maxZ + OUTER_WALL])) {
    const bottom = Math.max(height[0], KERB_HEIGHT);
    builder.box('plaster', OUTER_WALL, height[1] - bottom, along[1] - along[0], {
      x: MIDDLE_X - BEHIND_PAINT,
      y: (bottom + height[1]) / 2,
      z: (along[0] + along[1]) / 2,
    });
  }
  for (const window of HOUSE_WINDOWS) addWindow(builder, window);
  return builder.build();
}

export interface TerraceLeaf {
  /** Where its hinges are along the wall. */
  readonly z: number;
  /** How far it turns to open, into the flat. */
  readonly openAngle: number;
  readonly geometries: SlotGeometries;
}

/** Open, each leaf is folded against its side of the way in. */
const OPEN_ANGLE = (86 * Math.PI) / 180;

/** The two glazed leaves of the door, each modelled from its hinges along the wall. */
export function buildTerraceLeaves(detail: DetailLevel): TerraceLeaf[] {
  const { min, max } = TERRACE_DOORWAY;
  const gap = 0.004;
  const width = (max - min) / 2 - FRAME / 2 - gap;
  const height = DOOR_TOP - FRAME / 2 - 0.02;
  return ([1, -1] as const).map((side) => {
    const builder = new PartBuilder(detail);
    const middle = (side * width) / 2;
    const y = height / 2 + 0.015;
    builder.box('glass', 0.012, height - 0.06, width - 0.06, { y, z: middle });
    for (const z of [0.03, width - 0.03]) {
      builder.box('ceramic', 0.045, height, 0.06, { y, z: side * z });
    }
    for (const rail of [0.06, 0.7, height - 0.04]) {
      builder.box('ceramic', 0.045, 0.08, width - 0.1, { y: rail, z: middle });
    }
    builder.box('brass', 0.03, 0.11, 0.018, { x: 0.035, y: 1.03, z: side * (width - 0.03) });
    return {
      z: side === 1 ? min + FRAME / 2 : max - FRAME / 2,
      openAngle: side * OPEN_ANGLE,
      geometries: builder.build(),
    };
  });
}

/** From the wall to the point below, in metres: nearer, the free floor closest to it may be outside. */
const FOOT = 0.6;

/**
 * The floor of the flat in front of where a ray from the camera meets the wall; null when it goes over it
 * or through its door or a window.
 */
export function stopAtFacade({ origin, direction }: THREE.Ray): Vec2 | null {
  const distance = (minX - origin.x) / direction.x;
  const y = origin.y + direction.y * distance;
  const z = origin.z + direction.z * distance;
  const isWall = aroundOpenings('z', [minZ, maxZ]).some(
    ({ along, height }) => z >= along[0] && z <= along[1] && y >= height[0] && y <= height[1],
  );
  return isWall ? { x: minX + FOOT, z } : null;
}
