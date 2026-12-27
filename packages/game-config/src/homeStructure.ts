import type { HomeStructure, Vec2 } from '@the-simsis/game-types';
import { HOME_CELL } from './furniture';
import {
  FINISHES,
  NEW_WALL_FINISH,
  WORK_PRICES,
  finishCost,
  type FinishDefinition,
  type FinishSurface,
  type WorkKind,
} from './homeFinishes';
import { HOME_GRID, type GridRect } from './homeGrid';
import { TERRACE_WALLS, TERRACE_WAY } from './homeTerrace';
import type { RectCollider } from './world';

/**
 * The inner walls, doors and finishes of a home (TASK-077), stored in the layers of `HomeStructure`.
 *
 * A wall stands on a line of the grid, between two cells. `axis` is the one it runs along, `line` the
 * grid line it is on and `at` the cell along it. Lines 0 and the last one are the outer walls, which
 * are not stored: nobody can touch them.
 */

const { columns: COLUMNS, rows: ROWS } = HOME_GRID;
const CELLS = COLUMNS * ROWS;

export type WallAxis = 'x' | 'z';

export const HOUSE_WALL_THICKNESS = 0.1;
const HALF = HOUSE_WALL_THICKNESS / 2;

/** Cells across a door: one metre, less the thickness of the walls beside it. */
export const DOOR_CELLS = 4;
/** Cells a door needs free on the side it opens to, and on the other one. */
const DOOR_SWING = 4;
const DOOR_FRONT = 2;

/** The longest total of inner walls and doors, in edges: 60 m. */
export const MAX_WALL_EDGES = 240;

/** The short wall of the bathroom holds the building up: it cannot be pulled down or opened. */
const BEARING = { axis: 'z', line: 9, from: 0, to: 5 } as const;

/**
 * The windows of the west wall, in metres: the middle along z, the size and the height. The one of the
 * bedroom is beside the door to the terrace.
 */
export const HOUSE_WINDOWS = [
  { z: 1, width: 1.1, height: 1.2, centreY: 1.5, curtains: true },
  { z: -1.6, width: 0.6, height: 0.6, centreY: 1.8, curtains: false },
] as const;

/** Cells kept clear of walls where one comes into the flat. */
const ENTRANCE: GridRect = { minX: 32, maxX: 39, minZ: 0, maxZ: 8 };

export const STRUCTURE_LAYERS = {
  wallsX: COLUMNS * (ROWS - 1),
  wallsZ: ROWS * (COLUMNS - 1),
  floor: CELLS,
  facesX: CELLS,
  facesZ: CELLS,
} as const satisfies Record<keyof HomeStructure, number>;
export type StructureLayer = keyof HomeStructure;
const LAYERS = Object.keys(STRUCTURE_LAYERS) as StructureLayer[];

export const cellIndex = (x: number, z: number): number => z * COLUMNS + x;
export const cellOf = (index: number): { x: number; z: number } => ({
  x: index % COLUMNS,
  z: Math.floor(index / COLUMNS),
});

/** Cells along an axis, and grid lines a wall along it can be on, the outer ones included. */
const lengthAlong = (axis: WallAxis): number => (axis === 'x' ? COLUMNS : ROWS);
const lastLine = (axis: WallAxis): number => (axis === 'x' ? ROWS : COLUMNS);

export const layerOfAxis = (axis: WallAxis) => (axis === 'x' ? 'wallsX' : 'wallsZ');
const edgeIndex = (axis: WallAxis, line: number, at: number): number =>
  (line - 1) * lengthAlong(axis) + at;

/** What is on an edge: `.`, `w`, `D` or `d`. The outer walls are walls, and there is nothing outside. */
export function edgeAt(
  structure: Pick<HomeStructure, 'wallsX' | 'wallsZ'>,
  axis: WallAxis,
  line: number,
  at: number,
): string {
  if (at < 0 || at >= lengthAlong(axis) || line < 0 || line > lastLine(axis)) return '.';
  if (line === 0 || line === lastLine(axis)) return 'w';
  return structure[layerOfAxis(axis)][edgeIndex(axis, line, at)] ?? '.';
}

const isDoor = (edge: string): boolean => edge === 'D' || edge === 'd';

/** The cell beside an edge: on the side the axis across grows to (1) or on the other one (-1). */
export function cellBeside(axis: WallAxis, line: number, at: number, side: 1 | -1): number {
  const across = side === 1 ? line : line - 1;
  return axis === 'x' ? cellIndex(at, across) : cellIndex(across, at);
}

/** Metres of a grid line, and of a corner along a wall. */
const acrossMetres = (axis: WallAxis, line: number): number =>
  (axis === 'x' ? HOME_GRID.originZ : HOME_GRID.originX) + line * HOME_CELL;
const alongMetres = (axis: WallAxis, corner: number): number =>
  (axis === 'x' ? HOME_GRID.originX : HOME_GRID.originZ) + corner * HOME_CELL;

// ---------------------------------------------------------------------------
// Wire format
// ---------------------------------------------------------------------------

/** `aaab` as `a3b`. */
export function encodeLayer(layer: string): string {
  return layer.replace(/(.)\1*/gs, (run, char: string) =>
    run.length > 1 ? `${char}${run.length}` : char,
  );
}

/** Null unless it is exactly as long as the layer. Never builds more than that. */
export function decodeLayer(layer: StructureLayer, encoded: string): string | null {
  const length = STRUCTURE_LAYERS[layer];
  let decoded = '';
  let read = 0;
  for (const [part, char, count] of encoded.matchAll(/(\D)(\d*)/g)) {
    const run = count === '' ? 1 : Number(count);
    if (run < 1 || decoded.length + run > length) return null;
    decoded += char!.repeat(run);
    read += part.length;
  }
  return read === encoded.length && decoded.length === length ? decoded : null;
}

/** The layers that are not the same, encoded; undefined when all are. */
export function structureChanges(
  before: HomeStructure,
  after: HomeStructure,
): Partial<HomeStructure> | undefined {
  if (before === after) return undefined;
  const changed = LAYERS.filter((layer) => before[layer] !== after[layer]);
  return changed.length > 0
    ? Object.fromEntries(changed.map((layer) => [layer, encodeLayer(after[layer])]))
    : undefined;
}

/** The structure after some changes, or null when they are not well formed. */
export function applyStructureChanges(
  structure: HomeStructure,
  changes: Partial<HomeStructure> | undefined,
): HomeStructure | null {
  if (!changes) return structure;
  const next = { ...structure };
  for (const layer of LAYERS) {
    const encoded = changes[layer];
    if (encoded === undefined) continue;
    const decoded = decodeLayer(layer, encoded);
    if (decoded === null) return null;
    next[layer] = decoded;
  }
  return isHomeStructure(next) ? next : null;
}

const CODES: Readonly<Record<FinishSurface, ReadonlySet<string>>> = {
  wall: new Set(FINISHES.filter((f) => f.surface === 'wall').map((f) => f.code)),
  floor: new Set(FINISHES.filter((f) => f.surface === 'floor').map((f) => f.code)),
};

/** Whether a cell has a wall along each axis, on either of its sides. */
function wallsBeside(
  structure: Pick<HomeStructure, 'wallsX' | 'wallsZ'>,
  x: number,
  z: number,
): { alongX: number; alongZ: number } {
  const count = (axis: WallAxis, line: number, at: number) =>
    Number(edgeAt(structure, axis, line, at) !== '.');
  return {
    alongX: count('x', z, x) + count('x', z + 1, x),
    alongZ: count('z', x, z) + count('z', x + 1, z),
  };
}

/** Doors are whole, every finish exists and is where there is something to cover. */
export function isHomeStructure(structure: HomeStructure): boolean {
  if (LAYERS.some((layer) => structure[layer].length !== STRUCTURE_LAYERS[layer])) return false;
  for (const axis of ['x', 'z'] as const) {
    const length = lengthAlong(axis);
    for (let line = 1; line < lastLine(axis); line += 1) {
      const edges = structure[layerOfAxis(axis)].slice((line - 1) * length, line * length);
      if (!/^(?:\.|w|Dd{3})*$/.test(edges)) return false;
    }
  }
  for (let index = 0; index < CELLS; index += 1) {
    if (!CODES.floor.has(structure.floor[index]!)) return false;
    const { x, z } = cellOf(index);
    const { alongX, alongZ } = wallsBeside(structure, x, z);
    for (const [walls, face] of [
      [alongX, structure.facesX[index]!],
      [alongZ, structure.facesZ[index]!],
    ] as const) {
      if (walls > 0 ? !CODES.wall.has(face) : face !== '.') return false;
    }
  }
  return true;
}

// ---------------------------------------------------------------------------
// What is built with it
// ---------------------------------------------------------------------------

/** A straight inner wall between two ends or doors: its rectangle blocks the way. */
export interface HomeWall extends RectCollider {
  readonly axis: WallAxis;
  readonly line: number;
  /** Corners of the grid where it starts and ends. */
  readonly from: number;
  readonly to: number;
}

/**
 * A door in a wall (TASK-074). It opens to the side where the axis across gets smaller, which is away
 * from the camera; it blocks nobody, so it is not a collider.
 */
export interface Doorway {
  readonly id: string;
  /** The axis its wall runs along. */
  readonly axis: WallAxis;
  /** Grid line and first cell. */
  readonly line: number;
  readonly at: number;
  /** Middle of the thickness of the wall, in metres. */
  readonly across: number;
  /** The gap, in metres along the wall. */
  readonly min: number;
  readonly max: number;
  /** End of the gap the hinges are on: the one where the open leaf rests along a wall. */
  readonly hinge: 'min' | 'max';
}

/** One side of a straight wall inside one room: what is painted at once. */
export interface WallFace {
  readonly axis: WallAxis;
  readonly line: number;
  /** The side it looks to: the one the axis across grows to, or the other. */
  readonly side: 1 | -1;
  readonly from: number;
  readonly to: number;
  readonly room: number;
}

export interface HomeRoom {
  readonly index: number;
  readonly cells: readonly number[];
}

/** Everything the scene, the editor and the walker need to know about a structure. */
export interface HomePlan {
  readonly walls: readonly HomeWall[];
  readonly doorways: readonly Doorway[];
  /** Kept free of furniture, in metres: both sides of each door, more where its leaf turns. */
  readonly doorZones: readonly GridRect[];
  readonly rooms: readonly HomeRoom[];
  /** Index of the room of each cell. */
  readonly roomOf: Int16Array;
  readonly faces: readonly WallFace[];
}

/** Everything built that nobody walks or works through: the inner walls and the one of the façade. */
export function solidWalls(structure: HomeStructure): readonly RectCollider[] {
  return [...homePlan(structure).walls, ...TERRACE_WALLS];
}

const plans = new WeakMap<HomeStructure, HomePlan>();

/** Built once for each structure. */
export function homePlan(structure: HomeStructure): HomePlan {
  let plan = plans.get(structure);
  if (!plan) {
    const { rooms, roomOf } = findRooms(structure);
    const doorways = findDoorways(structure);
    plan = {
      walls: findWalls(structure),
      doorways,
      doorZones: doorways.map(doorZone),
      rooms,
      roomOf,
      faces: findFaces(structure, roomOf),
    };
    plans.set(structure, plan);
  }
  return plan;
}

/** Which sides of a corner another inner wall leaves it by, across `axis`. */
function crossing(
  structure: HomeStructure,
  axis: WallAxis,
  line: number,
  corner: number,
): { before: boolean; after: boolean } {
  const other = axis === 'x' ? 'z' : 'x';
  if (corner <= 0 || corner >= lengthAlong(axis)) return { before: false, after: false };
  return {
    before: edgeAt(structure, other, corner, line - 1) !== '.',
    after: edgeAt(structure, other, corner, line) !== '.',
  };
}

/** Where what begins at a cell of a line ends: a whole door, a stretch of wall, or one empty cell. */
function runEnd(structure: HomeStructure, axis: WallAxis, line: number, at: number): number {
  const edge = edgeAt(structure, axis, line, at);
  if (edge === 'D') return at + DOOR_CELLS;
  let to = at + 1;
  while (edge === 'w' && edgeAt(structure, axis, line, to) === 'w') to += 1;
  return to;
}

/** Runs of equal kind along a line: walls, or doors one by one. */
function eachRun(
  structure: HomeStructure,
  visit: (axis: WallAxis, line: number, from: number, to: number, door: boolean) => void,
): void {
  for (const axis of ['x', 'z'] as const) {
    const length = lengthAlong(axis);
    for (let line = 1; line < lastLine(axis); line += 1) {
      for (let at = 0; at < length;) {
        const edge = edgeAt(structure, axis, line, at);
        const to = runEnd(structure, axis, line, at);
        if (edge !== '.') visit(axis, line, at, to, edge === 'D');
        at = to;
      }
    }
  }
}

function findWalls(structure: HomeStructure): HomeWall[] {
  const walls: HomeWall[] = [];
  eachRun(structure, (axis, line, from, to, door) => {
    if (door) return;
    const other = axis === 'x' ? 'z' : 'x';
    // Half the thickness more where the corner would be left open: turning into another wall, at a
    // door that starts there, or between two doors.
    const reach = (corner: number, next: number): number => {
      const { before, after } = crossing(structure, axis, line, corner);
      if (!before && !after) return 0;
      if (before !== after || isDoor(edgeAt(structure, axis, line, next))) return HALF;
      const doors = [line - 1, line].every((at) => isDoor(edgeAt(structure, other, corner, at)));
      return doors ? HALF : 0;
    };
    const start = alongMetres(axis, from) - reach(from, from - 1);
    const end = alongMetres(axis, to) + reach(to, to);
    const across = acrossMetres(axis, line);
    walls.push({
      axis,
      line,
      from,
      to,
      minX: axis === 'x' ? start : across - HALF,
      maxX: axis === 'x' ? end : across + HALF,
      minZ: axis === 'x' ? across - HALF : start,
      maxZ: axis === 'x' ? across + HALF : end,
      label: `house-wall-${axis}${line}-${from}`,
    });
  });
  return walls;
}

function findDoorways(structure: HomeStructure): Doorway[] {
  const doorways: Doorway[] = [];
  eachRun(structure, (axis, line, from, to, door) => {
    if (!door) return;
    const [first, last] = [
      crossing(structure, axis, line, from),
      crossing(structure, axis, line, to),
    ];
    doorways.push({
      id: `house-door-${axis}${line}-${from}`,
      axis,
      line,
      at: from,
      across: acrossMetres(axis, line),
      min: alongMetres(axis, from) + (first.before || first.after ? HALF : 0),
      max: alongMetres(axis, to) - (last.before || last.after ? HALF : 0),
      hinge: !first.before && last.before ? 'max' : 'min',
    });
  });
  return doorways;
}

/** Cells joined without a wall or a door between them. */
function findRooms(structure: HomeStructure): { rooms: HomeRoom[]; roomOf: Int16Array } {
  const roomOf = new Int16Array(CELLS).fill(-1);
  const rooms: HomeRoom[] = [];
  for (let start = 0; start < CELLS; start += 1) {
    if (roomOf[start] !== -1) continue;
    const cells: number[] = [];
    const pending = [start];
    roomOf[start] = rooms.length;
    while (pending.length > 0) {
      const index = pending.pop()!;
      cells.push(index);
      const { x, z } = cellOf(index);
      for (const [edge, next] of [
        [edgeAt(structure, 'z', x, z), index - 1],
        [edgeAt(structure, 'z', x + 1, z), index + 1],
        [edgeAt(structure, 'x', z, x), index - COLUMNS],
        [edgeAt(structure, 'x', z + 1, x), index + COLUMNS],
      ] as const) {
        if (edge !== '.' || roomOf[next] !== -1) continue;
        roomOf[next] = rooms.length;
        pending.push(next);
      }
    }
    rooms.push({ index: rooms.length, cells: cells.sort((a, b) => a - b) });
  }
  return { rooms, roomOf };
}

/** The stretches of wall seen from one side of a line. */
function facesOfSide(
  structure: HomeStructure,
  roomOf: Int16Array,
  { axis, line, side }: Pick<WallFace, 'axis' | 'line' | 'side'>,
): WallFace[] {
  const faces: WallFace[] = [];
  let from = -1;
  for (let at = 0; at <= lengthAlong(axis); at += 1) {
    const wall = edgeAt(structure, axis, line, at) !== '.';
    const { before, after } = crossing(structure, axis, line, at);
    // Another wall on this side ends it.
    if (from >= 0 && (!wall || (side === 1 ? after : before))) {
      const room = roomOf[cellBeside(axis, line, from, side)]!;
      faces.push({ axis, line, side, from, to: at, room });
      from = -1;
    }
    if (wall && from < 0) from = at;
  }
  return faces;
}

function findFaces(structure: HomeStructure, roomOf: Int16Array): WallFace[] {
  const faces: WallFace[] = [];
  for (const axis of ['x', 'z'] as const) {
    const last = lastLine(axis);
    for (let line = 0; line <= last; line += 1) {
      // Nothing is seen from outside the flat.
      if (line < last) faces.push(...facesOfSide(structure, roomOf, { axis, line, side: 1 }));
      if (line > 0) faces.push(...facesOfSide(structure, roomOf, { axis, line, side: -1 }));
    }
  }
  return faces;
}

// ---------------------------------------------------------------------------
// Rules
// ---------------------------------------------------------------------------

export type StructureIssue =
  /** The bearing wall is open or gone. */
  | 'bearing'
  | 'window'
  | 'entrance'
  /** The door to the terrace would open onto a wall. */
  | 'terrace'
  /** Less than half a metre between two walls. */
  | 'too-close'
  /** A door without a wall at each side. */
  | 'door-support'
  /** Another wall where a door opens. */
  | 'door-clear'
  | 'too-long'
  /** A room with no way in. */
  | 'closed-room';

/** Lines along x that a wall cannot be on where it meets the west wall. */
const WINDOW_LINES: ReadonlySet<number> = new Set(
  Array.from({ length: ROWS - 1 }, (_, index) => index + 1).filter((line) =>
    HOUSE_WINDOWS.some(
      ({ z, width }) => Math.abs(acrossMetres('x', line) - z) < width / 2 + HALF - 1e-6,
    ),
  ),
);

/** Whether a stretch of wall is strictly inside some cells: a wall may close them. */
function standsIn({ axis, line, from, to }: WallSpan, cells: GridRect): boolean {
  const [alongMin, alongMax, acrossMin, acrossMax] =
    axis === 'x'
      ? [cells.minX, cells.maxX, cells.minZ, cells.maxZ]
      : [cells.minZ, cells.maxZ, cells.minX, cells.maxX];
  return line > acrossMin && line < acrossMax && from < alongMax && to > alongMin;
}

/** The first rule a structure breaks. The room runs it before saving; the editor, on every change. */
export function structureIssue(structure: HomeStructure): StructureIssue | null {
  let edges = 0;
  let found: StructureIssue | null = null;
  const report = (issue: StructureIssue) => {
    found ??= issue;
  };
  for (let at = BEARING.from; at < BEARING.to; at += 1) {
    if (edgeAt(structure, BEARING.axis, BEARING.line, at) !== 'w') report('bearing');
  }
  eachRun(structure, (axis, line, from, to, door) => {
    edges += to - from;
    if (axis === 'x' && from === 0 && WINDOW_LINES.has(line)) report('window');
    if (standsIn({ axis, line, from, to }, ENTRANCE)) report('entrance');
    if (standsIn({ axis, line, from, to }, TERRACE_WAY)) report('terrace');
    if (door) {
      const issue = doorIssue(structure, axis, line, from, to);
      if (issue) report(issue);
    }
  });
  if (edges > MAX_WALL_EDGES) report('too-long');
  for (let index = 0; index < CELLS && !found; index += 1) {
    const { x, z } = cellOf(index);
    const { alongX, alongZ } = wallsBeside(structure, x, z);
    if (alongX > 1 || alongZ > 1) report('too-close');
  }
  return found ?? (allRoomsOpen(structure) ? null : 'closed-room');
}

function doorIssue(
  structure: HomeStructure,
  axis: WallAxis,
  line: number,
  from: number,
  to: number,
): StructureIssue | null {
  const held = (corner: number, next: number) => {
    const { before, after } = crossing(structure, axis, line, corner);
    const outer = corner === 0 || corner === lengthAlong(axis);
    return before || after || outer || edgeAt(structure, axis, line, next) === 'w';
  };
  if (!held(from, from - 1) || !held(to, to)) return 'door-support';
  if (line < DOOR_SWING || line + DOOR_FRONT > lastLine(axis)) return 'door-clear';
  const other = axis === 'x' ? 'z' : 'x';
  for (let across = line - DOOR_SWING; across < line + DOOR_FRONT; across += 1) {
    for (let corner = from + 1; corner < to; corner += 1) {
      if (edgeAt(structure, other, corner, across) !== '.') return 'door-clear';
    }
    if (across === line || across === line - DOOR_SWING) continue;
    for (let at = from; at < to; at += 1) {
      if (edgeAt(structure, axis, across, at) !== '.') return 'door-clear';
    }
  }
  return null;
}

/** Whether every room is joined to the one of the front door by doors. */
function allRoomsOpen(structure: HomeStructure): boolean {
  const { rooms, roomOf, doorways } = homePlan(structure);
  const open = new Set([roomOf[cellIndex(ENTRANCE.minX, ENTRANCE.minZ)]!]);
  for (let grew = true; grew;) {
    grew = false;
    for (const { axis, line, at } of doorways) {
      const sides = [
        roomOf[cellBeside(axis, line, at, 1)]!,
        roomOf[cellBeside(axis, line, at, -1)]!,
      ];
      if (sides.some((room) => open.has(room)) && sides.some((room) => !open.has(room))) {
        for (const room of sides) open.add(room);
        grew = true;
      }
    }
  }
  return open.size === rooms.length;
}

function doorZone({ axis, across, min, max }: Doorway): GridRect {
  const [low, high] = [across - DOOR_SWING * HOME_CELL, across + DOOR_FRONT * HOME_CELL];
  return axis === 'x'
    ? { minX: min, maxX: max, minZ: low, maxZ: high }
    : { minX: low, maxX: high, minZ: min, maxZ: max };
}

// ---------------------------------------------------------------------------
// Changes
// ---------------------------------------------------------------------------

/** The cells of each code of a layer as few rectangles: equal runs of following rows join. */
export function rectanglesOf(layer: string): (GridRect & { readonly code: string })[] {
  const done: { code: string; minX: number; maxX: number; minZ: number; maxZ: number }[] = [];
  let above: typeof done = [];
  for (let row = 0; row < ROWS; row += 1) {
    const next: typeof done = [];
    for (let from = 0; from < COLUMNS;) {
      const code = layer[cellIndex(from, row)]!;
      let to = from + 1;
      while (to < COLUMNS && layer[cellIndex(to, row)] === code) to += 1;
      let rect = above.find(
        (entry) => entry.code === code && entry.minX === from && entry.maxX === to,
      );
      if (rect) {
        rect.maxZ = row + 1;
      } else {
        rect = { code, minX: from, maxX: to, minZ: row, maxZ: row + 1 };
        done.push(rect);
      }
      next.push(rect);
      from = to;
    }
    above = next;
  }
  return done;
}

/** Copy of a layer with some characters changed. */
function withChars(layer: string, changes: Iterable<readonly [number, string]>): string {
  const chars = [...layer];
  for (const [index, char] of changes) chars[index] = char;
  return chars.join('');
}

/** New walls are painted white and the finish of the ones that go is forgotten. */
function withFaces(structure: HomeStructure): HomeStructure {
  const facesX: string[] = [];
  const facesZ: string[] = [];
  for (let index = 0; index < CELLS; index += 1) {
    const { x, z } = cellOf(index);
    const { alongX, alongZ } = wallsBeside(structure, x, z);
    const face = (walls: number, now: string) =>
      walls === 0 ? '.' : now === '.' ? NEW_WALL_FINISH : now;
    facesX.push(face(alongX, structure.facesX[index]!));
    facesZ.push(face(alongZ, structure.facesZ[index]!));
  }
  return { ...structure, facesX: facesX.join(''), facesZ: facesZ.join('') };
}

function withEdges(
  structure: HomeStructure,
  axis: WallAxis,
  line: number,
  edges: readonly (readonly [number, string])[],
): HomeStructure {
  const layer = layerOfAxis(axis);
  return withFaces({
    ...structure,
    [layer]: withChars(
      structure[layer],
      edges.map(([at, char]) => [edgeIndex(axis, line, at), char] as const),
    ),
  });
}

/** Some cells of a wall line, from one corner of the grid to another. */
export interface WallSpan {
  readonly axis: WallAxis;
  readonly line: number;
  readonly from: number;
  readonly to: number;
}

const cellsOfSpan = ({ from, to }: WallSpan): number[] =>
  Array.from({ length: to - from }, (_, index) => from + index);

/** Puts up a wall where there is nothing. Null when there is no such place or nothing to do. */
export function buildWall(structure: HomeStructure, span: WallSpan): HomeStructure | null {
  const { axis, line } = span;
  if (line < 1 || line >= lastLine(axis) || span.from < 0 || span.to > lengthAlong(axis))
    return null;
  const free = cellsOfSpan(span).filter((at) => edgeAt(structure, axis, line, at) === '.');
  return free.length > 0
    ? withEdges(
        structure,
        axis,
        line,
        free.map((at) => [at, 'w'] as const),
      )
    : null;
}

/** Opens a door in a wall; `at` is its first cell. */
export function openDoor(
  structure: HomeStructure,
  axis: WallAxis,
  line: number,
  at: number,
): HomeStructure | null {
  const cells = cellsOfSpan({ axis, line, from: at, to: at + DOOR_CELLS });
  if (line < 1 || line >= lastLine(axis)) return null;
  if (cells.some((cell) => edgeAt(structure, axis, line, cell) !== 'w')) return null;
  return withEdges(
    structure,
    axis,
    line,
    cells.map((cell, index) => [cell, index === 0 ? 'D' : 'd'] as const),
  );
}

/** Pulls down what stands on a span: doors whole, and also the ones left without a wall to hold them. */
export function demolish(structure: HomeStructure, span: WallSpan): HomeStructure | null {
  const { axis, line } = span;
  if (line < 1 || line >= lastLine(axis)) return null;
  const gone = new Set(cellsOfSpan(span).filter((at) => edgeAt(structure, axis, line, at) !== '.'));
  for (const at of [...gone]) {
    if (!isDoor(edgeAt(structure, axis, line, at))) continue;
    let first = at;
    while (edgeAt(structure, axis, line, first) === 'd') first -= 1;
    for (let cell = first; cell < first + DOOR_CELLS; cell += 1) gone.add(cell);
  }
  if (gone.size === 0) return null;
  let next = withEdges(
    structure,
    axis,
    line,
    [...gone].map((at) => [at, '.'] as const),
  );
  const loose = homePlan(next).doorways.find(
    (door) =>
      doorIssue(next, door.axis, door.line, door.at, door.at + DOOR_CELLS) === 'door-support',
  );
  if (loose) {
    next =
      demolish(next, {
        axis: loose.axis,
        line: loose.line,
        from: loose.at,
        to: loose.at + DOOR_CELLS,
      }) ?? next;
  }
  return next;
}

export function coverFloor(
  structure: HomeStructure,
  cells: Iterable<number>,
  code: string,
): HomeStructure {
  const changes = [...cells].map((index) => [index, code] as const);
  return { ...structure, floor: withChars(structure.floor, changes) };
}

export function coverFaces(
  structure: HomeStructure,
  faces: Iterable<Pick<WallFace, 'axis' | 'line' | 'side' | 'from' | 'to'>>,
  code: string,
): HomeStructure {
  const changes = { x: [] as [number, string][], z: [] as [number, string][] };
  for (const { axis, line, side, from, to } of faces) {
    for (let at = from; at < to; at += 1) {
      changes[axis].push([cellBeside(axis, line, at, side), code]);
    }
  }
  return {
    ...structure,
    facesX: withChars(structure.facesX, changes.x),
    facesZ: withChars(structure.facesZ, changes.z),
  };
}

/** The cell under a point of the floor, or null outside the flat. */
export function cellUnder({ x, z }: Vec2): number | null {
  const column = Math.floor((x - HOME_GRID.originX) / HOME_CELL);
  const row = Math.floor((z - HOME_GRID.originZ) / HOME_CELL);
  return column >= 0 && column < COLUMNS && row >= 0 && row < ROWS ? cellIndex(column, row) : null;
}

// ---------------------------------------------------------------------------
// Money
// ---------------------------------------------------------------------------

export type HomeWorkLine =
  | { readonly work: WorkKind; readonly units: number; readonly coins: number }
  | { readonly finish: FinishDefinition; readonly units: number; readonly coins: number };

/**
 * What it costs to go from one structure to another, never less than nothing: works are not sold
 * back. Must match `home_works_cost`, which is the one that charges.
 */
export function structureCost(before: HomeStructure, after: HomeStructure): HomeWorkLine[] {
  if (before === after) return [];
  const works: Record<WorkKind, number> = { demolish: 0, build: 0, door: 0 };
  for (const layer of ['wallsX', 'wallsZ'] as const) {
    for (let index = 0; index < after[layer].length; index += 1) {
      const [was, is] = [before[layer][index]!, after[layer][index]!];
      if (was === is) continue;
      if (is === '.') works.demolish += 1;
      else if (is === 'w' || was === '.') works.build += 1;
      if (is === 'D') works.door += 1;
    }
  }
  const lines: HomeWorkLine[] = (['demolish', 'build', 'door'] as const)
    .filter((work) => works[work] > 0)
    .map((work) => ({ work, units: works[work], coins: works[work] * WORK_PRICES[work] }));

  const units = new Map<FinishDefinition, number>();
  for (const finish of FINISHES) units.set(finish, 0);
  const count = (surface: FinishSurface, layer: 'floor' | 'facesX' | 'facesZ') => {
    const cells = new Map<string, number>();
    for (let index = 0; index < CELLS; index += 1) {
      const [was, is] = [before[layer][index]!, after[layer][index]!];
      // The white paint of a new wall is part of its price.
      if (was === is || is === '.' || (was === '.' && is === NEW_WALL_FINISH)) continue;
      cells.set(is, (cells.get(is) ?? 0) + 1);
    }
    for (const finish of FINISHES) {
      if (finish.surface !== surface) continue;
      units.set(finish, units.get(finish)! + (cells.get(finish.code) ?? 0));
    }
  };
  count('wall', 'facesX');
  count('wall', 'facesZ');
  count('floor', 'floor');
  for (const [finish, cells] of units) {
    if (cells > 0) lines.push({ finish, units: cells, coins: finishCost(finish, cells) });
  }
  return lines;
}

// ---------------------------------------------------------------------------
// The flat as the landlord leaves it
// ---------------------------------------------------------------------------

function starterStructure(): HomeStructure {
  const step = (next: HomeStructure | null): HomeStructure => {
    if (!next) throw new Error('The starter flat cannot be built');
    return next;
  };
  let flat = withFaces({
    wallsX: '.'.repeat(STRUCTURE_LAYERS.wallsX),
    wallsZ: '.'.repeat(STRUCTURE_LAYERS.wallsZ),
    floor: 'a'.repeat(CELLS),
    facesX: '.'.repeat(CELLS),
    facesZ: '.'.repeat(CELLS),
  });
  // Bathroom, on its east and south sides, and the bedroom below.
  flat = step(buildWall(flat, { axis: 'z', line: 9, from: 0, to: 9 }));
  flat = step(buildWall(flat, { axis: 'x', line: 9, from: 0, to: 14 }));
  flat = step(buildWall(flat, { axis: 'z', line: 14, from: 9, to: ROWS }));
  flat = step(openDoor(flat, 'z', 9, 5));
  flat = step(openDoor(flat, 'z', 14, 9));
  const { rooms, roomOf, faces } = homePlan(flat);
  const bathroom = roomOf[0]!;
  flat = coverFaces(flat, faces, 'b');
  flat = coverFaces(
    flat,
    faces.filter((face) => face.room === bathroom),
    'Y',
  );
  return coverFloor(flat, rooms[bathroom]!.cells, 'l');
}

/**
 * The database hands out the same one: `starter_structure()` in
 * `20261227000100_flats_without_ceilings.sql`, and `homeStructure.test.ts` fails on drift.
 */
export const STARTER_STRUCTURE: HomeStructure = starterStructure();
