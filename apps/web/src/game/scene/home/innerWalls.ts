import {
  HOUSE_WALL_THICKNESS,
  homePlan,
  type Doorway,
  type WallAxis,
} from '@the-simsis/game-config';
import type { HomeStructure } from '@the-simsis/game-types';
import * as THREE from 'three';
import type { DetailLevel } from '../../settings/GraphicsConfig';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { PartBuilder, type SlotGeometries } from '../mall/geometryKit';
import type { FinishSlot } from './finishMaterials';
import {
  CUT_HEIGHT,
  DOOR_TOP,
  HANG_FROM,
  WALL_HEIGHT,
  stripsOf,
  wallPlane,
  wallRuns,
  type ShownWalls,
} from './homeSurfaces';

/**
 * The inner walls of a home in the views the player can choose (TASK-074), their doors, and how much
 * of a whole wall has to fade so it never hides the character. Where they stand is each player's own
 * (TASK-077).
 */

export const SKIRTING_HEIGHT = 0.09;
/** Bottom of the door frame's head, and so the top of the leaf. */
export const DOOR_HEIGHT = 2.05;

/** Skirting, cap and door frames share one material, so they read as one line round the wall. */
const TRIM = 'ceramic';
const SKIRTING_OVERHANG = 0.012;
/** The plaster inside a wall is a little thinner than it: its painted sides are over it. */
const CORE_INSET = 0.003;
/** How far the frame covers the wall beside the gap, and how far it comes into the gap. */
const FRAME_OUT = 0.06;
const FRAME_IN = 0.03;
const FRAME_DEPTH = HOUSE_WALL_THICKNESS + 0.04;
const LEAF_THICKNESS = 0.04;
const LEAF_GAP = 0.006;

/** Skirting in every view; the inside and the cap of cut walls; the frames where there are doors. */
export function addInnerTrim(
  builder: PartBuilder,
  structure: HomeStructure,
  shown: ShownWalls,
): void {
  const { walls, doorways } = homePlan(structure);
  if (shown === 'hanging') {
    for (const { axis, start, end, across } of wallRuns(structure)) {
      const [length, thick] = [end - start, HOUSE_WALL_THICKNESS];
      const core = [length - CORE_INSET * 2, thick - CORE_INSET * 2] as const;
      const middle = (start + end) / 2;
      builder.box(
        'plaster',
        axis === 'x' ? core[0] : core[1],
        WALL_HEIGHT - HANG_FROM,
        axis === 'x' ? core[1] : core[0],
        {
          x: axis === 'x' ? middle : across,
          y: (WALL_HEIGHT + HANG_FROM) / 2,
          z: axis === 'x' ? across : middle,
        },
      );
    }
    return;
  }
  for (const wall of walls) {
    const width = wall.maxX - wall.minX;
    const depth = wall.maxZ - wall.minZ;
    const at = { x: (wall.minX + wall.maxX) / 2, z: (wall.minZ + wall.maxZ) / 2 };
    const over = SKIRTING_OVERHANG * 2;
    builder.box(TRIM, width + over, SKIRTING_HEIGHT, depth + over, {
      ...at,
      y: SKIRTING_HEIGHT / 2,
    });
    if (shown !== 'half') continue;
    const inset = CORE_INSET * 2;
    builder.box('plaster', width - inset, CUT_HEIGHT, depth - inset, { ...at, y: CUT_HEIGHT / 2 });
    builder.box(TRIM, width + over, 0.035, depth + over, { ...at, y: CUT_HEIGHT + 0.0175 });
  }
  if (shown !== 'baseboard') {
    for (const door of doorways) addFrame(builder, door);
  }
}

/** Puts something that goes along a wall and through it where it is in the flat. */
function onWall(axis: WallAxis, along: number, across: number): { x: number; z: number } {
  return axis === 'x' ? { x: along, z: across } : { x: across, z: along };
}

/** Two posts and a head. They overlap the wall ends, so the trim runs into them without a gap. */
function addFrame(builder: PartBuilder, { axis, across, min, max }: Doorway): void {
  const post = FRAME_OUT + FRAME_IN;
  const top = DOOR_HEIGHT + post;
  const box = (along: number, height: number, length: number, y: number) => {
    const [width, depth] = axis === 'x' ? [length, FRAME_DEPTH] : [FRAME_DEPTH, length];
    builder.box(TRIM, width, height, depth, { ...onWall(axis, along, across), y });
  };
  for (const along of [min - FRAME_OUT + post / 2, max + FRAME_OUT - post / 2]) {
    box(along, DOOR_HEIGHT, post, DOOR_HEIGHT / 2);
  }
  box((min + max) / 2, post, max - min + FRAME_OUT * 2, top - post / 2);
}

export interface DoorLeaf {
  readonly door: Doorway;
  /** Where the hinges are, on the floor. */
  readonly pivot: readonly [number, number, number];
  /** Turn of the closed leaf about y, in radians: it is modelled along z. */
  readonly closedAngle: number;
  /** How far it turns to open. */
  readonly openAngle: number;
  /** Middle of the leaf in its own frame, whose origin is `pivot`. */
  readonly centreZ: number;
  readonly geometries: SlotGeometries;
}

/** A little less than a right angle, so the handle does not go into the wall beside it. */
const OPEN_ANGLE = (84 * Math.PI) / 180;

export function buildDoorLeaf(door: Doorway, detail: DetailLevel): DoorLeaf {
  const { axis, across, min, max } = door;
  const atMin = door.hinge === 'min';
  // The leaf goes from the hinges to the other post, along +z or -z of its own frame. On a wall along
  // x that frame has a quarter turn, which takes its +z to -x.
  const side = atMin === (axis === 'z') ? 1 : -1;
  const width = max - min - (FRAME_IN + LEAF_GAP) * 2;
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
  const inset = FRAME_IN + LEAF_GAP;
  const hinges = onWall(axis, atMin ? min + inset : max - inset, across);
  return {
    door,
    pivot: [hinges.x, 0, hinges.z],
    closedAngle: axis === 'x' ? -Math.PI / 2 : 0,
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

/** The plaster on the ends and the top of the walls, and any of the finishes. */
export type FadingSlot = FinishSlot | 'plaster';

/**
 * The whole walls in one mesh, with a group for each stretch of a finish. Vertices carry their own
 * opacity in the alpha of `color`.
 */
export interface FadingWalls {
  readonly geometry: THREE.BufferGeometry;
  /** Material of each group of the geometry. */
  readonly slots: readonly FadingSlot[];
  /** Vertices are relative to it, so the renderer sorts the walls by where they stand. */
  readonly centre: readonly [number, number, number];
  readonly walls: readonly FadingWall[];
}

/** Spacing of the vertices: close enough for a smooth fade. */
const CELL = 0.2;

/**
 * A wall with doors is drawn in one piece round them, without the faces that the frames cover: they
 * would show through when the wall is half faded. For the same reason the walls go from the farthest
 * from the camera to the nearest: the groups of a mesh are drawn in their order. Null without any wall.
 */
export function buildFadingWalls(structure: HomeStructure): FadingWalls | null {
  const walls: FadingWall[] = [];
  const slots: FadingSlot[] = [];
  const parts: THREE.BufferGeometry[] = [];
  let vertices = 0;
  const add = (slot: FadingSlot, geometry: THREE.BufferGeometry) => {
    slots.push(slot);
    parts.push(geometry);
    vertices += geometry.getAttribute('position').count;
  };
  const farthestFirst = [...wallRuns(structure)].sort(
    (a, b) => a.start + a.end + a.across * 2 - (b.start + b.end + b.across * 2),
  );
  const half = HOUSE_WALL_THICKNESS / 2;
  for (const run of farthestFirst) {
    const { axis, across, start, end } = run;
    const from = vertices;
    const sides = [-1, 1] as const;
    const strips = sides.map((side) => stripsOf(structure, run, side));
    sides.forEach((side, index) => {
      for (const { code, door, start: a, end: b } of strips[index]!) {
        const bottom = door ? DOOR_TOP : 0;
        const at = { axis, across: across + side * half };
        add(`wall:${code}`, wallPlane(at, side, [a, b], [bottom, WALL_HEIGHT], CELL));
      }
    });
    const other = axis === 'x' ? 'z' : 'x';
    const [first, last] = [strips[0]![0]!, strips[0]!.at(-1)!];
    for (const [along, side, door] of [
      [start, -1, first.door],
      [end, 1, last.door],
    ] as const) {
      const bottom = door ? DOOR_HEIGHT : 0;
      const at = { axis: other, across: along } as const;
      add(
        'plaster',
        wallPlane(at, side, [across - half, across + half], [bottom, WALL_HEIGHT], CELL),
      );
    }
    const top = new THREE.PlaneGeometry(
      axis === 'x' ? end - start : HOUSE_WALL_THICKNESS,
      axis === 'x' ? HOUSE_WALL_THICKNESS : end - start,
      axis === 'x' ? Math.max(1, Math.ceil((end - start) / CELL)) : 1,
      axis === 'x' ? 1 : Math.max(1, Math.ceil((end - start) / CELL)),
    ).rotateX(-Math.PI / 2);
    const middle = onWall(axis, (start + end) / 2, across);
    add('plaster', top.translate(middle.x, WALL_HEIGHT, middle.z));
    walls.push({ axis, line: across, start: from, count: vertices - from });
  }
  if (parts.length === 0) return null;

  const geometry = mergeGeometries(parts, true);
  for (const part of parts) part.dispose();
  geometry.computeBoundingBox();
  const middle = geometry.boundingBox!.getCenter(new THREE.Vector3());
  geometry.translate(-middle.x, -middle.y, -middle.z);
  const count = geometry.getAttribute('position').count;
  const colour = new THREE.BufferAttribute(new Float32Array(count * 4).fill(1), 4);
  colour.setUsage(THREE.DynamicDrawUsage);
  geometry.setAttribute('color', colour);
  return { geometry, slots, centre: [middle.x, middle.y, middle.z], walls };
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
  const { x, z } = onWall(door.axis, (door.min + door.max) / 2, door.across);
  return Math.hypot(player.x - x, player.z - z) < DOOR_REACH;
}
