import {
  HOUSE_DOORWAYS,
  HOUSE_WALLS,
  HOUSE_WALL_THICKNESS,
  type Doorway,
  type WallView,
} from '@the-simsis/game-config';
import * as THREE from 'three';
import type { DetailLevel } from '../../settings/GraphicsConfig';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { PartBuilder, type SlotGeometries } from '../mall/geometryKit';

/**
 * The inner walls of the flat in the three views the player can choose (TASK-074), their doors, and
 * how much of a whole wall has to fade so it never hides the character.
 */

export const WALL_HEIGHT = 2.7;
/** Height of the walls in the half view, so the camera sees into every room. */
export const CUT_HEIGHT = 0.95;
export const SKIRTING_HEIGHT = 0.09;
/** Bottom of the door frame's head, and so the top of the leaf. */
export const DOOR_HEIGHT = 2.05;

/** Skirting, cap and door frames share one material, so they read as one line round the wall. */
const TRIM = 'ceramic';
const SKIRTING_OVERHANG = 0.012;
/** How far the frame covers the wall beside the gap, and how far it comes into the gap. */
const FRAME_OUT = 0.06;
const FRAME_IN = 0.03;
const FRAME_DEPTH = HOUSE_WALL_THICKNESS + 0.04;
const LEAF_THICKNESS = 0.04;
const LEAF_GAP = 0.006;

/** Skirting in every view; the half walls and their cap; the frames where there are doors. */
export function addInnerTrim(builder: PartBuilder, view: WallView): void {
  for (const wall of HOUSE_WALLS) {
    const width = wall.maxX - wall.minX;
    const depth = wall.maxZ - wall.minZ;
    const at = { x: (wall.minX + wall.maxX) / 2, z: (wall.minZ + wall.maxZ) / 2 };
    const over = SKIRTING_OVERHANG * 2;
    builder.box(TRIM, width + over, SKIRTING_HEIGHT, depth + over, {
      ...at,
      y: SKIRTING_HEIGHT / 2,
    });
    if (view !== 'half') continue;
    builder.box('plaster', width, CUT_HEIGHT, depth, { ...at, y: CUT_HEIGHT / 2 });
    builder.box(TRIM, width + over, 0.035, depth + over, { ...at, y: CUT_HEIGHT + 0.0175 });
  }
  if (view !== 'baseboard') {
    for (const door of HOUSE_DOORWAYS) addFrame(builder, door);
  }
}

/** Two posts and a head. They overlap the wall ends, so the trim runs into them without a gap. */
function addFrame(builder: PartBuilder, door: Doorway): void {
  const post = FRAME_OUT + FRAME_IN;
  const top = DOOR_HEIGHT + post;
  for (const z of [door.minZ - FRAME_OUT + post / 2, door.maxZ + FRAME_OUT - post / 2]) {
    builder.box(TRIM, FRAME_DEPTH, DOOR_HEIGHT, post, { x: door.x, y: DOOR_HEIGHT / 2, z });
  }
  builder.box(TRIM, FRAME_DEPTH, post, door.maxZ - door.minZ + FRAME_OUT * 2, {
    x: door.x,
    y: top - post / 2,
    z: (door.minZ + door.maxZ) / 2,
  });
}

export interface DoorLeaf {
  readonly door: Doorway;
  /** Where the hinges are, on the floor. */
  readonly pivot: readonly [number, number, number];
  /** Turn of the open leaf, in radians; closed is 0. */
  readonly openAngle: number;
  /** Middle of the leaf in its own frame, whose origin is `pivot`. */
  readonly centreZ: number;
  readonly geometries: SlotGeometries;
}

/** A little less than a right angle, so the handle does not go into the wall beside it. */
const OPEN_ANGLE = (84 * Math.PI) / 180;

export function buildDoorLeaf(door: Doorway, detail: DetailLevel): DoorLeaf {
  const atMin = door.hinge === 'min';
  // The leaf goes from the hinges to the other post: towards +z or -z.
  const side = atMin ? 1 : -1;
  const width = door.maxZ - door.minZ - (FRAME_IN + LEAF_GAP) * 2;
  const height = DOOR_HEIGHT - LEAF_GAP * 2;
  const centreZ = (side * width) / 2;
  const builder = new PartBuilder(detail);
  builder.box('wood', LEAF_THICKNESS, height, width, { y: height / 2 + LEAF_GAP, z: centreZ });
  for (const face of [-1, 1]) {
    const surface = (face * LEAF_THICKNESS) / 2;
    if (detail !== 'low') {
      // Two raised panels, the lower one shorter.
      for (const [y, tall] of [
        [0.5, 0.66],
        [1.42, 0.94],
      ] as const) {
        builder.box('wood', 0.02, tall, width - 0.24, { x: surface, y, z: centreZ }, 0.008);
      }
    }
    const handleZ = side * (width - 0.06);
    builder.box('brass', 0.012, 0.16, 0.035, { x: surface + face * 0.006, y: 1.0, z: handleZ });
    builder.box('brass', 0.016, 0.018, 0.11, {
      x: surface + face * 0.045,
      y: 1.03,
      z: handleZ - side * 0.045,
    });
    builder.box('brass', 0.045, 0.016, 0.016, { x: surface + face * 0.024, y: 1.03, z: handleZ });
  }
  return {
    door,
    pivot: [door.x, 0, atMin ? door.minZ + FRAME_IN + LEAF_GAP : door.maxZ - FRAME_IN - LEAF_GAP],
    openAngle: -side * OPEN_ANGLE,
    centreZ,
    geometries: builder.build(),
  };
}

/** One straight wall inside the geometry of `FadingWalls`. */
export interface FadingWall {
  /** The axis the wall runs along, and the coordinate of its middle on the other one. */
  readonly axis: 'x' | 'z';
  readonly line: number;
  /** Its vertices. */
  readonly start: number;
  readonly count: number;
}

/**
 * The whole walls in one mesh: each mesh is drawn up to three times a frame (colour, shadow and the
 * normals of the ambient occlusion). Vertices carry their own opacity in the alpha of `color`.
 */
export interface FadingWalls {
  readonly geometry: THREE.BufferGeometry;
  /** Vertices are relative to it, so the renderer sorts the walls by where they stand. */
  readonly centre: readonly [number, number, number];
  readonly walls: readonly FadingWall[];
}

/** Spacing of the vertices: close enough for a smooth fade. */
const CELL = 0.2;

/**
 * A wall with a door is drawn in one piece round it, without the faces that the frame covers: they
 * would show through when the wall is half faded. For the same reason the walls go from the farthest
 * from the camera to the nearest, which is the order they are drawn in.
 */
export function buildFadingWalls(): FadingWalls {
  const walls: FadingWall[] = [];
  const farthestFirst = [...HOUSE_WALLS].sort(
    (a, b) => a.minX + a.maxX + a.minZ + a.maxZ - (b.minX + b.maxX + b.minZ + b.maxZ),
  );
  const parts = farthestFirst.map((wall) => {
    const axis = wall.maxX - wall.minX > wall.maxZ - wall.minZ ? 'x' : 'z';
    const line = axis === 'x' ? (wall.minZ + wall.maxZ) / 2 : (wall.minX + wall.maxX) / 2;
    const door =
      axis === 'z'
        ? HOUSE_DOORWAYS.find(
            (entry) =>
              Math.abs(entry.x - line) < 1e-6 &&
              (entry.minZ === wall.maxZ || entry.maxZ === wall.minZ),
          )
        : undefined;
    const from = axis === 'x' ? wall.minX : wall.minZ;
    const to = axis === 'x' ? wall.maxX : wall.maxZ;
    const start = Math.min(from, door?.minZ ?? from);
    const end = Math.max(to, door?.maxZ ?? to);
    const builder = new PartBuilder('low');
    const half = HOUSE_WALL_THICKNESS / 2;

    /** `along` runs with the wall, `across` through it. */
    const place = (along: number, across: number) =>
      axis === 'x' ? { x: along, z: line + across } : { x: line + across, z: along };
    const facing = axis === 'x' ? 0 : Math.PI / 2;
    const plane = (width: number, height: number) =>
      new THREE.PlaneGeometry(
        width,
        height,
        Math.max(1, Math.ceil(width / CELL)),
        Math.max(1, Math.ceil(height / CELL)),
      );
    const sides = (a: number, b: number, bottom: number) => {
      for (const side of [1, -1]) {
        builder.add('plaster', plane(b - a, WALL_HEIGHT - bottom), {
          ...place((a + b) / 2, side * half),
          y: (bottom + WALL_HEIGHT) / 2,
          ry: facing + (side === 1 ? 0 : Math.PI),
        });
      }
    };
    sides(from, to, 0);
    // Inside the head of the frame.
    if (door) sides(door.minZ, door.maxZ, DOOR_HEIGHT + FRAME_IN);
    for (const [along, turn] of [
      [start, -Math.PI / 2],
      [end, Math.PI / 2],
    ] as const) {
      const bottom = door && (along === door.minZ || along === door.maxZ) ? DOOR_HEIGHT : 0;
      builder.add('plaster', plane(HOUSE_WALL_THICKNESS, WALL_HEIGHT - bottom), {
        ...place(along, 0),
        y: (bottom + WALL_HEIGHT) / 2,
        ry: axis === 'x' ? turn : turn - Math.PI / 2,
      });
    }
    const top = plane(end - start, HOUSE_WALL_THICKNESS).rotateX(-Math.PI / 2);
    builder.add('plaster', top, {
      ...place((start + end) / 2, 0),
      y: WALL_HEIGHT,
      ry: axis === 'x' ? 0 : Math.PI / 2,
    });

    const geometry = builder.build().plaster!;
    const last = walls.at(-1);
    walls.push({
      axis,
      line,
      start: last ? last.start + last.count : 0,
      count: geometry.getAttribute('position').count,
    });
    return geometry;
  });

  const geometry = mergeGeometries(parts);
  for (const part of parts) part.dispose();
  geometry.computeBoundingBox();
  const middle = geometry.boundingBox!.getCenter(new THREE.Vector3());
  geometry.translate(-middle.x, -middle.y, -middle.z);
  const count = geometry.getAttribute('position').count;
  const colour = new THREE.BufferAttribute(new Float32Array(count * 4).fill(1), 4);
  colour.setUsage(THREE.DynamicDrawUsage);
  geometry.setAttribute('color', colour);
  return { geometry, centre: [middle.x, middle.y, middle.z], walls };
}

// The camera always looks from the same side (`CAMERA_OFFSET` of CameraRig): 23 m to +x and to +z,
// 27 m up. These are the sine and the cosine of how far down it looks.
const CAMERA_RUN = Math.hypot(23, 23);
const CAMERA_DISTANCE = Math.hypot(CAMERA_RUN, 27);
const LOOK_SIN = 27 / CAMERA_DISTANCE;
const LOOK_COS = CAMERA_RUN / CAMERA_DISTANCE;

/** Middle of a standing body: the hole in the wall is centred on it. */
const BODY_CENTRE = 0.9;
/** On-screen distance from the body, in metres: nothing is drawn within the first one… */
export const CLEAR_RADIUS = 1.5;
/** …and the wall is whole again from the second one. */
export const SOLID_RADIUS = 2.6;
/** The wall starts to fade when the body crosses its line and is ready to be seen through here. */
const GATE = 0.35;

function smoothstep(from: number, to: number, value: number): number {
  const t = Math.min(1, Math.max(0, (value - from) / (to - from)));
  return t * t * (3 - 2 * t);
}

export interface Ground {
  readonly x: number;
  readonly z: number;
}

/** 1 at the character's place on the screen, down to 0 away from it. */
function nearOnScreen(player: Ground, x: number, y: number, z: number): number {
  const dx = x - player.x;
  const dz = z - player.z;
  const right = (dx - dz) * Math.SQRT1_2;
  const up = (y - BODY_CENTRE) * LOOK_COS - (dx + dz) * Math.SQRT1_2 * LOOK_SIN;
  return 1 - smoothstep(CLEAR_RADIUS, SOLID_RADIUS, Math.hypot(right, up));
}

/** 0 while the wall is behind the character, 1 once it stands between them and the camera. */
export function wallInTheWay(wall: Pick<FadingWall, 'axis' | 'line'>, player: Ground): number {
  return smoothstep(0, GATE, wall.line - (wall.axis === 'x' ? player.z : player.x));
}

/** Writes how opaque each vertex is. Returns false, and writes nothing, when none changes. */
export function fadeWalls({ geometry, centre, walls }: FadingWalls, player: Ground): boolean {
  const position = geometry.getAttribute('position');
  const colour = geometry.getAttribute('color') as THREE.BufferAttribute;
  let changed = false;
  for (const wall of walls) {
    const gate = wallInTheWay(wall, player);
    for (let index = wall.start; index < wall.start + wall.count; index += 1) {
      const near =
        gate === 0
          ? 0
          : nearOnScreen(
              player,
              position.getX(index) + centre[0],
              position.getY(index) + centre[1],
              position.getZ(index) + centre[2],
            );
      const alpha = 1 - gate * near;
      if (Math.abs(colour.getW(index) - alpha) < 1e-3) continue;
      colour.setW(index, alpha);
      changed = true;
    }
  }
  if (changed) colour.needsUpdate = true;
  return changed;
}

/** A door in the way stays this visible: a door can always be told from a gap. */
export const GHOST_LEAF = 0.3;

/** Opacity of a door leaf whose middle is at `x`, `z`. */
export function leafOpacity(player: Ground, x: number, z: number): number {
  const inFront = smoothstep(0, GATE, (x - player.x + z - player.z) * Math.SQRT1_2);
  return 1 - (1 - GHOST_LEAF) * inFront * nearOnScreen(player, x, DOOR_HEIGHT / 2, z);
}

/** Distance from the middle of the gap at which the door opens. */
const DOOR_REACH = 1.15;

export function doorIsOpen(door: Doorway, player: Ground): boolean {
  return Math.hypot(player.x - door.x, player.z - (door.minZ + door.maxZ) / 2) < DOOR_REACH;
}
