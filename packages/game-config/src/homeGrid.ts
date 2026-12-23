import type { HomeItem, HomePlacement } from '@the-simsis/game-types';
import type { RectCollider } from './world';
import { HOME_CELL, getFurniture, type FurnitureDefinition } from './furniture';
import { fixture, fixtureCollider, type WorldFixture } from './worlds/fixtures';
import { SEATING_DEFINITIONS, seatingCollider, type SeatingSpec } from './worlds/seating';

// Where furniture stands in a home (TASK-076). Everything drawn or walked round is derived from the
// placements of `HomeItem`: whole cells of `HOME_CELL` and quarter turns.

/** Size of the grid in cells: the 10 x 6.5 m of `HOUSE_BOUNDS`. */
export const HOME_GRID = { originX: -5, originZ: -3.25, columns: 40, rows: 26 } as const;

/** Whole cells, or metres: `cellsToWorld` converts. */
export interface GridRect {
  readonly minX: number;
  readonly maxX: number;
  readonly minZ: number;
  readonly maxZ: number;
}

export function cellsToWorld(rect: GridRect): GridRect {
  return {
    minX: HOME_GRID.originX + rect.minX * HOME_CELL,
    maxX: HOME_GRID.originX + rect.maxX * HOME_CELL,
    minZ: HOME_GRID.originZ + rect.minZ * HOME_CELL,
    maxZ: HOME_GRID.originZ + rect.maxZ * HOME_CELL,
  };
}

/** Cells across x and z once turned. */
export function turnedSize(
  piece: Pick<FurnitureDefinition, 'width' | 'depth'>,
  rotation: number,
): { columns: number; rows: number } {
  return rotation % 2 === 0
    ? { columns: piece.width, rows: piece.depth }
    : { columns: piece.depth, rows: piece.width };
}

export function footprint(piece: FurnitureDefinition, at: HomePlacement): GridRect {
  const { columns, rows } = turnedSize(piece, at.rotation);
  return { minX: at.x, maxX: at.x + columns, minZ: at.z, maxZ: at.z + rows };
}

/** The strip of `depth` cells beside a footprint, on its front (0) or its back (2). */
function strip(rect: GridRect, rotation: number, depth: number, side: 0 | 2): GridRect {
  switch ((rotation + side) % 4) {
    case 0:
      return { ...rect, minZ: rect.maxZ, maxZ: rect.maxZ + depth };
    case 1:
      return { ...rect, minX: rect.maxX, maxX: rect.maxX + depth };
    case 2:
      return { ...rect, minZ: rect.minZ - depth, maxZ: rect.minZ };
    default:
      return { ...rect, minX: rect.minX - depth, maxX: rect.minX };
  }
}

/** Cells kept free in front of a piece, or null when it needs none. */
export function frontArea(piece: FurnitureDefinition, at: HomePlacement): GridRect | null {
  return piece.use > 0 ? strip(footprint(piece, at), at.rotation, piece.use, 0) : null;
}

/** The row of cells behind a piece. */
export function backArea(piece: FurnitureDefinition, at: HomePlacement): GridRect {
  return strip(footprint(piece, at), at.rotation, 1, 2);
}

/** Air between the back of a piece and the edge of its cells. */
const BACK_GAP = 0.01;

/** Half size of the real piece, looking at its front. */
function halfSize(piece: FurnitureDefinition): { halfX: number; halfZ: number } {
  if ('fixture' in piece.model) return piece.model;
  const { halfWidth, halfDepth } = SEATING_DEFINITIONS[piece.model.seating];
  return { halfX: halfWidth, halfZ: halfDepth };
}

/**
 * Centre of the drawn piece in metres. What is used from the front stands at the back of its cells,
 * against the wall; a bed also has its headboard, on local -x, at the end of them.
 */
export function pieceCentre(
  piece: FurnitureDefinition,
  at: HomePlacement,
): { x: number; z: number; rotation: number } {
  const area = cellsToWorld(footprint(piece, at));
  const { halfX, halfZ } = halfSize(piece);
  const bed =
    'seating' in piece.model &&
    (piece.model.seating === 'bed' || piece.model.seating === 'doubleBed');
  const backed = piece.backed || piece.use > 1 || piece.layer === 'wall';
  const localX = bed ? halfX + BACK_GAP - (piece.width * HOME_CELL) / 2 : 0;
  const localZ = backed ? halfZ + BACK_GAP - (piece.depth * HOME_CELL) / 2 : 0;
  const rotation = (at.rotation * Math.PI) / 2;
  const cos = Math.round(Math.cos(rotation));
  const sin = Math.round(Math.sin(rotation));
  return {
    x: (area.minX + area.maxX) / 2 + localX * cos + localZ * sin,
    z: (area.minZ + area.maxZ) / 2 - localX * sin + localZ * cos,
    rotation,
  };
}

/** The placed pieces as the seats, fixtures and colliders of a map. Unknown skus are left out. */
export function furnish(items: readonly HomeItem[]): {
  readonly seating: readonly SeatingSpec[];
  readonly fixtures: readonly WorldFixture[];
  readonly colliders: readonly RectCollider[];
} {
  const seating: SeatingSpec[] = [];
  const fixtures: WorldFixture[] = [];
  for (const item of items) {
    const piece = getFurniture(item.sku);
    if (!piece || !item.at) continue;
    const { x, z, rotation } = pieceCentre(piece, item.at);
    if ('seating' in piece.model) {
      seating.push({ id: item.id, kind: piece.model.seating, position: { x, z }, rotation });
      continue;
    }
    const { fixture: kind, halfX, halfZ } = piece.model;
    const turned = item.at.rotation % 2 === 1;
    fixtures.push({
      ...fixture(
        item.id,
        kind,
        x,
        z,
        turned ? halfZ : halfX,
        turned ? halfX : halfZ,
        piece.layer === 'floor',
      ),
      rotation,
    });
  }
  return {
    seating,
    fixtures,
    colliders: [
      ...fixtures.filter((item) => item.solid).map(fixtureCollider),
      ...seating.map(seatingCollider),
    ],
  };
}
