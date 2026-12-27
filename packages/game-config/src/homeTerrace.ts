import type { Vec2 } from '@the-simsis/game-types';
import { HOME_CELL } from './furniture';
import { HOME_GRID, cellsToWorld, type GridRect } from './homeGrid';
import type { RectCollider } from './world';

/**
 * The terrace of a home (TASK-086). The rule for any home model: a terrace has a door to a living room
 * or a bedroom, ground to walk on and, when it is deep enough, room for furniture. None is only scenery.
 *
 * Its cells are the ones of `HOME_GRID` going on to the west, over the street. Column -1 is the wall
 * between the flat and the terrace.
 */
export const TERRACE: GridRect = { minX: -8, maxX: -1, minZ: 2, maxZ: 24 };

/** Rows of the door, opposite the one from the living room to the bedroom. */
export const TERRACE_DOOR = { from: 9, to: 13 } as const;

/** From this depth in cells, somebody can walk past a chair. A narrower one is only walked on. */
const FURNISHED_DEPTH = 5;

export function canFurnishTerrace({ minX, maxX }: GridRect): boolean {
  return maxX - minX >= FURNISHED_DEPTH;
}

const FLAT: GridRect = { minX: 0, maxX: HOME_GRID.columns, minZ: 0, maxZ: HOME_GRID.rows };

/** The parts of the grid where furniture may stand. Each piece is whole in one of them. */
export const HOME_AREAS: readonly GridRect[] = canFurnishTerrace(TERRACE)
  ? [FLAT, TERRACE]
  : [FLAT];

/** Whether some cells are whole in others. */
export function isWithin(inner: GridRect, outer: GridRect): boolean {
  return (
    inner.minX >= outer.minX &&
    inner.maxX <= outer.maxX &&
    inner.minZ >= outer.minZ &&
    inner.maxZ <= outer.maxZ
  );
}

/** The part of the home that holds some cells, or null when none has them all. */
export function homeAreaOf(cells: GridRect): GridRect | null {
  return HOME_AREAS.find((area) => isWithin(cells, area)) ?? null;
}

/** The part of the home nearest to a column of cells, which may be out of all of them. */
export function homeAreaBeside(column: number): GridRect {
  const away = ({ minX, maxX }: GridRect) => Math.max(minX - column, column - maxX, 0);
  return HOME_AREAS.reduce((nearest, area) => (away(area) < away(nearest) ? area : nearest));
}

/** Whether a point is on the terrace, in the door or beyond. */
export const isOutside = ({ x }: Vec2): boolean => x < HOME_GRID.originX;

/** No inner wall stands in these cells of the flat: the way to the door. */
export const TERRACE_WAY: GridRect = {
  minX: 0,
  maxX: 4,
  minZ: TERRACE_DOOR.from,
  maxZ: TERRACE_DOOR.to,
};

/** Kept free of furniture, in metres, on both sides of the door. */
export const TERRACE_DOOR_ZONE: GridRect = cellsToWorld({ ...TERRACE_WAY, minX: TERRACE.maxX - 3 });

const metresOfRow = (row: number): number => HOME_GRID.originZ + row * HOME_CELL;

/** The gap of the door in metres, as the ones of the inner doors. */
export const TERRACE_DOORWAY = {
  axis: 'z',
  across: HOME_GRID.originX - HOME_CELL / 2,
  min: metresOfRow(TERRACE_DOOR.from),
  max: metresOfRow(TERRACE_DOOR.to),
} as const;

/** The home and its terrace, to its railing. */
export const HOME_BOUNDS: GridRect = cellsToWorld({ ...FLAT, minX: TERRACE.minX });

/** What the bounds take in and nobody can walk through: the wall of the façade and the air beside it. */
export const TERRACE_WALLS: readonly RectCollider[] = (
  [
    ['facade-north', { ...FLAT, minX: TERRACE.maxX, maxX: 0, maxZ: TERRACE_DOOR.from }],
    ['facade-south', { ...FLAT, minX: TERRACE.maxX, maxX: 0, minZ: TERRACE_DOOR.to }],
    ['beside-terrace-north', { ...TERRACE, minZ: FLAT.minZ, maxZ: TERRACE.minZ }],
    ['beside-terrace-south', { ...TERRACE, minZ: TERRACE.maxZ, maxZ: FLAT.maxZ }],
  ] as const
).map(([label, cells]) => ({ ...cellsToWorld(cells), label }));
