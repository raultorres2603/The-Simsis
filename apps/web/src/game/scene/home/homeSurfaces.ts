import {
  DOOR_CELLS,
  HOME_CELL,
  HOME_GRID,
  HOUSE_BOUNDS,
  HOUSE_WALL_THICKNESS,
  cellBeside,
  cellIndex,
  cellOf,
  edgeAt,
  getFinish,
  homePlan,
  rectanglesOf,
  type WallAxis,
} from '@the-simsis/game-config';
import type { HomeStructure } from '@the-simsis/game-types';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { FinishSlot } from './finishMaterials';

/**
 * Floors, painted walls and ceilings of a home (TASK-077), in one geometry per finish. Texture
 * coordinates are metres of the flat, so a pattern goes on from one piece to the next.
 */
export type SurfaceGeometries = Partial<Record<FinishSlot, THREE.BufferGeometry>>;

export const WALL_HEIGHT = 2.7;
/** Height of the walls in the half view, so the camera sees into every room. */
export const CUT_HEIGHT = 0.95;
/** Top of the door frames, and so the bottom of the wall over a door. */
export const DOOR_TOP = 2.08;
/** Looking up, only the top of the inner walls is there: more would hide the ceilings. */
export const HANG_FROM = 2.2;

/** How much of the inner walls is drawn: up to the player's view, or hanging from the ceiling. */
export type ShownWalls = 'baseboard' | 'half' | 'full' | 'hanging';

const { originX, originZ, columns, rows } = HOME_GRID;
const xOf = (column: number) => originX + column * HOME_CELL;
const zOf = (row: number) => originZ + row * HOME_CELL;

/** Collects geometry for each finish and merges it. */
export class SurfaceBuilder {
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

/** The finishes a home has on its floors and walls. */
export function slotsOf({ floor, facesX, facesZ }: HomeStructure): Set<string> {
  const slots = new Set([...new Set(floor)].map((code) => `floor:${code}`));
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

export function buildFloor(floor: string): SurfaceGeometries {
  const builder = new SurfaceBuilder();
  for (const { code, minX, maxX, minZ, maxZ } of rectanglesOf(floor)) {
    const geometry = new THREE.PlaneGeometry((maxX - minX) * HOME_CELL, (maxZ - minZ) * HOME_CELL)
      .rotateX(-Math.PI / 2)
      .translate(xOf((minX + maxX) / 2), 0, zOf((minZ + maxZ) / 2));
    builder.add(
      `floor:${code}`,
      mapByPlace(geometry, (x, _, z) => [x - originX, originZ - z]),
    );
  }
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

/**
 * The painted sides of the walls that never fade: the two tall outer ones, and the inner ones when
 * they are cut. Whole inner walls are in `FadingWalls`.
 */
export function buildWallFaces(structure: HomeStructure, shown: ShownWalls): SurfaceGeometries {
  const builder = new SurfaceBuilder();
  const { minX, maxX, minZ, maxZ } = HOUSE_BOUNDS;
  const outer = [
    { axis: 'x', line: 0, from: 0, to: columns, start: minX, end: maxX, across: minZ },
    { axis: 'z', line: 0, from: 0, to: rows, start: minZ, end: maxZ, across: minX },
  ] as const;
  for (const run of outer) {
    for (const { code, start, end } of stripsOf(structure, run, 1)) {
      builder.add(`wall:${code}`, wallPlane(run, 1, [start, end], [0, WALL_HEIGHT]));
    }
  }
  if (shown !== 'half' && shown !== 'hanging') return builder.build();
  const range = shown === 'half' ? ([0, CUT_HEIGHT] as const) : ([HANG_FROM, WALL_HEIGHT] as const);
  for (const run of wallRuns(structure)) {
    for (const side of [1, -1] as const) {
      const at = { axis: run.axis, across: run.across + (side * HOUSE_WALL_THICKNESS) / 2 };
      for (const { code, door, start, end } of stripsOf(structure, run, side)) {
        if (door && shown === 'half') continue;
        builder.add(`wall:${code}`, wallPlane(at, side, [start, end], range));
      }
    }
  }
  return builder.build();
}

// ---------------------------------------------------------------------------
// Ceilings
// ---------------------------------------------------------------------------

/** Timber every 75 cm, on the middle row of each three. */
const BEAM_ROWS = 3;
const BEAM_WIDTH = 0.15;
const BEAM_DEPTH = 0.17;
const VAULT_DEPTH = 0.13;
const VAULT_RISE = 0.11;
const isBeamRow = (row: number): boolean => row % BEAM_ROWS === 1;

/** Runs of cells along x with a ceiling of some kinds: a beam goes from wall to wall. */
function ceilingRuns(
  structure: HomeStructure,
  row: number,
): { code: string; from: number; to: number }[] {
  const { roomOf } = homePlan(structure);
  const runs: { code: string; from: number; to: number }[] = [];
  for (let at = 0; at < columns; at += 1) {
    const index = cellIndex(at, row);
    const code = structure.ceiling[index]!;
    const before = runs.at(-1);
    if (before?.code === code && at > 0 && roomOf[index] === roomOf[index - 1]) before.to = at + 1;
    else runs.push({ code, from: at, to: at + 1 });
  }
  return runs;
}

const kindOf = (code: string) => getFinish('ceiling', code)?.kind;

function addBeam(
  builder: SurfaceBuilder,
  slot: FinishSlot,
  [start, end]: readonly [number, number],
  z: number,
  depth: number,
): void {
  const geometry = new THREE.BoxGeometry(end - start, depth, BEAM_WIDTH).translate(
    (start + end) / 2,
    WALL_HEIGHT - depth / 2,
    z,
  );
  // The oak was photographed along x and the walnut along y; every beam is cut elsewhere.
  const along = slot === 'ceiling:e:relief';
  builder.add(
    slot,
    mapByPlace(geometry, (px, py, pz) => {
      const round = pz + py + z * 3.7;
      return along ? [px, round] : [round, px];
    }),
  );
}

/** One row of cells of a vault: a strip of a shallow arch between two beams. */
function addVault(
  builder: SurfaceBuilder,
  slot: FinishSlot,
  [start, end]: readonly [number, number],
  row: number,
): void {
  const slices = 4;
  const span = BEAM_ROWS * HOME_CELL;
  const geometry = new THREE.PlaneGeometry(end - start, HOME_CELL, 1, slices)
    .rotateX(Math.PI / 2)
    .translate((start + end) / 2, 0, zOf(row + 0.5));
  const position = geometry.getAttribute('position') as THREE.BufferAttribute;
  const normal = geometry.getAttribute('normal') as THREE.BufferAttribute;
  for (let index = 0; index < position.count; index += 1) {
    // From one beam (0) to the next one (1).
    const t = ((((position.getZ(index) - zOf(1.5)) / span) % 1) + 1) % 1;
    const slope = (4 * VAULT_RISE * (1 - 2 * t)) / span;
    const length = Math.hypot(slope, 1);
    position.setY(index, WALL_HEIGHT - VAULT_DEPTH + 4 * VAULT_RISE * t * (1 - t));
    normal.setXYZ(index, 0, -1 / length, slope / length);
  }
  builder.add(
    slot,
    mapByPlace(geometry, (x, _, z) => [x - originX, z - originZ]),
  );
}

/** Seen only from below, by looking up in the editor. */
export function buildCeiling(structure: HomeStructure): SurfaceGeometries {
  const builder = new SurfaceBuilder();
  for (const { code, minX, maxX, minZ, maxZ } of rectanglesOf(structure.ceiling)) {
    if (kindOf(code) === 'vault') continue;
    const geometry = new THREE.PlaneGeometry((maxX - minX) * HOME_CELL, (maxZ - minZ) * HOME_CELL)
      .rotateX(Math.PI / 2)
      .translate(xOf((minX + maxX) / 2), WALL_HEIGHT, zOf((minZ + maxZ) / 2));
    builder.add(
      `ceiling:${code}`,
      mapByPlace(geometry, (x, _, z) => [x - originX, z - originZ]),
    );
  }
  for (let row = 0; row < rows; row += 1) {
    for (const { code, from, to } of ceilingRuns(structure, row)) {
      const kind = kindOf(code);
      const range = [xOf(from), xOf(to)] as const;
      if (kind === 'vault') addVault(builder, `ceiling:${code}`, range, row);
      if ((kind === 'vault' || kind === 'beams') && isBeamRow(row)) {
        addBeam(
          builder,
          `ceiling:${code}:relief`,
          range,
          zOf(row + 0.5),
          kind === 'beams' ? BEAM_DEPTH : VAULT_DEPTH + 0.03,
        );
      }
    }
  }
  addMouldings(builder, structure);
  return builder.build();
}

/** Three steps of plaster round the room, and a rose in the middle. */
function addMouldings(builder: SurfaceBuilder, structure: HomeStructure): void {
  const { faces, rooms } = homePlan(structure);
  for (const { axis, line, side, from, to } of faces) {
    const metres = axis === 'x' ? xOf : zOf;
    const inner = line > 0 && line < (axis === 'x' ? rows : columns);
    const wall = (axis === 'x' ? zOf : xOf)(line) + (inner ? (side * HOUSE_WALL_THICKNESS) / 2 : 0);
    for (let start = from; start < to; start += 1) {
      const codeAt = (at: number) => structure.ceiling[cellBeside(axis, line, at, side)]!;
      const code = codeAt(start);
      let end = start + 1;
      while (end < to && codeAt(end) === code) end += 1;
      if (kindOf(code) === 'moulding') {
        for (const [out, down] of [
          [0.045, 0.16],
          [0.09, 0.1],
          [0.15, 0.045],
        ] as const) {
          const length = (end - start) * HOME_CELL;
          const middle = metres((start + end) / 2);
          const across = wall + (side * out) / 2;
          const box = new THREE.BoxGeometry(
            axis === 'x' ? length : out,
            down,
            axis === 'x' ? out : length,
          );
          builder.add(
            `ceiling:${code}:relief`,
            box.translate(
              axis === 'x' ? middle : across,
              WALL_HEIGHT - down / 2,
              axis === 'x' ? across : middle,
            ),
          );
        }
      }
      start = end - 1;
    }
  }
  for (const { cells } of rooms) {
    const places = cells.map(cellOf);
    const middle = (values: number[]) => (Math.min(...values) + Math.max(...values) + 1) / 2;
    const [column, row] = [middle(places.map(({ x }) => x)), middle(places.map(({ z }) => z))];
    const index = cellIndex(Math.floor(column), Math.floor(row));
    const code = structure.ceiling[index]!;
    // In an L-shaped room the middle may be in another one.
    if (kindOf(code) !== 'moulding' || !cells.includes(index)) continue;
    for (const [radius, down] of [
      [0.36, 0.025],
      [0.26, 0.05],
      [0.1, 0.085],
    ] as const) {
      builder.add(
        `ceiling:${code}:relief`,
        new THREE.CylinderGeometry(radius, radius, down, 32).translate(
          xOf(column),
          WALL_HEIGHT - down / 2,
          zOf(row),
        ),
      );
    }
  }
}
