import {
  DOOR_CELLS,
  HOME_CELL,
  HOME_GRID,
  HOUSE_BOUNDS,
  HOUSE_DOOR_X,
  HOUSE_WALL_THICKNESS,
  HOUSE_WINDOWS,
  TERRACE,
  TERRACE_DOORWAY,
  cellBeside,
  edgeAt,
  homePlan,
  rectanglesOf,
  type GridRect,
  type WallAxis,
  type WallView,
} from '@the-simsis/game-config';
import type { HomeStructure } from '@the-simsis/game-types';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { FinishSlot } from './finishMaterials';

/**
 * Floors and painted walls of a home (TASK-077), in one geometry per finish. Texture
 * coordinates are metres of the flat, so a pattern goes on from one piece to the next.
 */
export type SurfaceGeometries = Partial<Record<FinishSlot, THREE.BufferGeometry>>;

export const WALL_HEIGHT = 2.7;
/** Height of the walls in the half view, so the camera sees into every room. */
export const CUT_HEIGHT = 0.95;
/** Top of the door frames, and so the bottom of the wall over a door. */
export const DOOR_TOP = 2.08;

const { originX, originZ, columns, rows } = HOME_GRID;
const xOf = (column: number) => originX + column * HOME_CELL;
const zOf = (row: number) => originZ + row * HOME_CELL;

/** Collects geometry for each finish and merges it. */
class SurfaceBuilder {
  private readonly parts = new Map<FinishSlot, THREE.BufferGeometry[]>();

  add(slot: FinishSlot, geometry: THREE.BufferGeometry): void {
    const list = this.parts.get(slot);
    if (list) list.push(geometry);
    else this.parts.set(slot, [geometry]);
  }

  build(): SurfaceGeometries {
    const built: SurfaceGeometries = {};
    for (const [slot, list] of this.parts) {
      built[slot] = mergeGeometries(list);
      for (const geometry of list) geometry.dispose();
    }
    this.parts.clear();
    return built;
  }
}

/** The finishes a home has on its floors and walls, the terrace included. */
export function slotsOf({ floor, facesX, facesZ }: HomeStructure): Set<string> {
  const slots = new Set([...new Set(floor)].map((code) => `floor:${code}`)).add(TERRACE_FLOOR);
  for (const code of new Set(facesX + facesZ)) if (code !== '.') slots.add(`wall:${code}`);
  return slots;
}

export function disposeSurfaces(surfaces: SurfaceGeometries): void {
  for (const geometry of Object.values(surfaces)) geometry?.dispose();
}

/** Writes the texture coordinates of each vertex from where it is. */
export function mapByPlace(
  geometry: THREE.BufferGeometry,
  place: (x: number, y: number, z: number) => readonly [number, number],
): THREE.BufferGeometry {
  const position = geometry.getAttribute('position');
  const uv = geometry.getAttribute('uv') as THREE.BufferAttribute;
  for (let index = 0; index < position.count; index += 1) {
    uv.setXY(index, ...place(position.getX(index), position.getY(index), position.getZ(index)));
  }
  return geometry;
}

/** Clay tiles, as on the flat roofs of the city. Nobody can change them. */
export const TERRACE_FLOOR: FinishSlot = 'floor:f';

function floorPlane({ minX, maxX, minZ, maxZ }: GridRect): THREE.BufferGeometry {
  const geometry = new THREE.PlaneGeometry((maxX - minX) * HOME_CELL, (maxZ - minZ) * HOME_CELL)
    .rotateX(-Math.PI / 2)
    .translate(xOf((minX + maxX) / 2), 0, zOf((minZ + maxZ) / 2));
  return mapByPlace(geometry, (x, _, z) => [x - originX, originZ - z]);
}

export function buildFloor(floor: string): SurfaceGeometries {
  const builder = new SurfaceBuilder();
  for (const rect of rectanglesOf(floor)) builder.add(`floor:${rect.code}`, floorPlane(rect));
  builder.add(TERRACE_FLOOR, floorPlane({ ...TERRACE, maxX: TERRACE.maxX + 0.2 }));
  return builder.build();
}

// ---------------------------------------------------------------------------
// Walls
// ---------------------------------------------------------------------------

/** Inner walls and doors that follow each other on a line, with the ends as they are drawn. */
export interface WallRun {
  readonly axis: WallAxis;
  readonly line: number;
  /** Corners of the grid, and metres. */
  readonly from: number;
  readonly to: number;
  readonly start: number;
  readonly end: number;
  /** Middle of its thickness, in metres. */
  readonly across: number;
}

export function wallRuns(structure: HomeStructure): WallRun[] {
  const { walls, doorways } = homePlan(structure);
  const pieces = [
    ...walls.map(({ axis, line, from, to, minX, maxX, minZ, maxZ }) => ({
      axis,
      line,
      from,
      to,
      start: axis === 'x' ? minX : minZ,
      end: axis === 'x' ? maxX : maxZ,
      across: axis === 'x' ? (minZ + maxZ) / 2 : (minX + maxX) / 2,
    })),
    ...doorways.map(({ axis, line, at, min, max, across }) => ({
      axis,
      line,
      from: at,
      to: at + DOOR_CELLS,
      start: min,
      end: max,
      across,
    })),
  ].sort((a, b) => a.axis.localeCompare(b.axis) || a.line - b.line || a.from - b.from);
  const runs: WallRun[] = [];
  for (const piece of pieces) {
    const before = runs.at(-1);
    if (before?.axis === piece.axis && before.line === piece.line && before.to === piece.from) {
      runs[runs.length - 1] = { ...before, to: piece.to, end: piece.end };
    } else {
      runs.push(piece);
    }
  }
  return runs;
}

/** A stretch of one side of a wall with one finish. */
export interface WallStrip {
  readonly code: string;
  /** Over a door there is only the top of the wall. */
  readonly door: boolean;
  readonly start: number;
  readonly end: number;
}

/** One side of a run, from one end to the other. */
export function stripsOf(
  structure: HomeStructure,
  run: Pick<WallRun, 'axis' | 'line' | 'from' | 'to' | 'start' | 'end'>,
  side: 1 | -1,
): WallStrip[] {
  const { axis, line, from, to } = run;
  const layer = axis === 'x' ? structure.facesX : structure.facesZ;
  const metres = axis === 'x' ? xOf : zOf;
  const strips: WallStrip[] = [];
  for (let at = from; at < to; at += 1) {
    const code = layer[cellBeside(axis, line, at, side)]!;
    const door = edgeAt(structure, axis, line, at) !== 'w';
    const before = strips.at(-1);
    const end = at + 1 === to ? run.end : metres(at + 1);
    if (before?.code === code && before.door === door) {
      strips[strips.length - 1] = { ...before, end };
    } else {
      strips.push({ code, door, start: at === from ? run.start : metres(at), end });
    }
  }
  return strips;
}

/** Turn about y that makes a plane look to one side of an axis. */
const facing = (axis: WallAxis, side: 1 | -1): number =>
  axis === 'x' ? (side === 1 ? 0 : Math.PI) : (side * Math.PI) / 2;

/** A stretch of a wall seen from one side, `cell` metres between its vertices. */
export function wallPlane(
  { axis, across }: Pick<WallRun, 'axis' | 'across'>,
  side: 1 | -1,
  [start, end]: readonly [number, number],
  [bottom, top]: readonly [number, number],
  cell = Infinity,
): THREE.BufferGeometry {
  const [width, height] = [end - start, top - bottom];
  const middle = (start + end) / 2;
  const geometry = new THREE.PlaneGeometry(
    width,
    height,
    Math.max(1, Math.ceil(width / cell)),
    Math.max(1, Math.ceil(height / cell)),
  )
    .rotateY(facing(axis, side))
    .translate(axis === 'x' ? middle : across, (bottom + top) / 2, axis === 'x' ? across : middle);
  // Left to right as it is seen, so no drawing is mirrored.
  const sign = axis === 'x' ? side : -side;
  return mapByPlace(geometry, (x, y, z) => [sign * (axis === 'x' ? x - originX : z - originZ), y]);
}

type Range = readonly [from: number, to: number];

/** The leaf of the front door, and where its handle is from the middle of the opening. */
export const FRONT_DOOR = { width: 0.9, height: 2.08, handle: { x: 0.34, y: 1.02 } } as const;

/**
 * What the two tall outer walls leave open: the windows and the terrace to the west, the front door to
 * the north.
 */
const OPENINGS: Readonly<Record<WallAxis, readonly { along: Range; height: Range }[]>> = {
  z: [
    ...HOUSE_WINDOWS.map(({ z, width, height, centreY }) => ({
      along: [z - width / 2, z + width / 2] as const,
      height: [centreY - height / 2, centreY + height / 2] as const,
    })),
    { along: [TERRACE_DOORWAY.min, TERRACE_DOORWAY.max] as const, height: [0, DOOR_TOP] as const },
  ].sort((a, b) => a.along[0] - b.along[0]),
  x: [
    {
      along: [HOUSE_DOOR_X - FRONT_DOOR.width / 2, HOUSE_DOOR_X + FRONT_DOOR.width / 2],
      height: [0, FRONT_DOOR.height],
    },
  ],
};

/** A stretch of an outer wall without its openings, as rectangles along it and up it. */
export function aroundOpenings(
  axis: WallAxis,
  [start, end]: Range,
): { along: Range; height: Range }[] {
  const pieces: { along: Range; height: Range }[] = [];
  let from = start;
  for (const { along, height } of OPENINGS[axis]) {
    const left = Math.max(from, along[0]);
    const right = Math.min(end, along[1]);
    if (left >= right) continue;
    if (left > from) pieces.push({ along: [from, left], height: [0, WALL_HEIGHT] });
    if (height[0] > 0) pieces.push({ along: [left, right], height: [0, height[0]] });
    pieces.push({ along: [left, right], height: [height[1], WALL_HEIGHT] });
    from = right;
  }
  if (from < end) pieces.push({ along: [from, end], height: [0, WALL_HEIGHT] });
  return pieces;
}

/** The painted side of a tall outer wall, round its openings. */
function addOuterFaces(builder: SurfaceBuilder, structure: HomeStructure, axis: WallAxis): void {
  const { minX, maxX, minZ, maxZ } = HOUSE_BOUNDS;
  const run =
    axis === 'x'
      ? { axis, line: 0, from: 0, to: columns, start: minX, end: maxX, across: minZ }
      : { axis, line: 0, from: 0, to: rows, start: minZ, end: maxZ, across: minX };
  for (const { code, start, end } of stripsOf(structure, run, 1)) {
    for (const { along, height } of aroundOpenings(axis, [start, end])) {
      builder.add(`wall:${code}`, wallPlane(run, 1, along, height));
    }
  }
}

/** The painted side of the wall that comes down when the terrace is used (TASK-086). */
export function buildFacadeFaces(structure: HomeStructure): SurfaceGeometries {
  const builder = new SurfaceBuilder();
  addOuterFaces(builder, structure, 'z');
  return builder.build();
}

/**
 * The painted sides of the walls that are always there: the north one, and the inner ones when they are
 * cut. Whole inner walls are in `FadingWalls`.
 */
export function buildWallFaces(structure: HomeStructure, shown: WallView): SurfaceGeometries {
  const builder = new SurfaceBuilder();
  addOuterFaces(builder, structure, 'x');
  if (shown !== 'half') return builder.build();
  for (const run of wallRuns(structure)) {
    for (const side of [1, -1] as const) {
      const at = { axis: run.axis, across: run.across + (side * HOUSE_WALL_THICKNESS) / 2 };
      for (const { code, door, start, end } of stripsOf(structure, run, side)) {
        if (door) continue;
        builder.add(`wall:${code}`, wallPlane(at, side, [start, end], [0, CUT_HEIGHT]));
      }
    }
  }
  return builder.build();
}
