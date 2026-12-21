import type { RectCollider } from '../world';
import type { ShopId } from '../shop';
import { MALL_COUNTER_Z } from './mallLayout';

/**
 * Floor plans of the five ground-floor shops (TASK-069).
 *
 * Every shop keeps the same 10 by 8 unit, the same counter anchor, clerk spot, approach point and
 * entrance, but the furniture inside differs: where the counter ends, which walls carry racks or
 * cabins, what stands in the middle. The list is data first. The colliders (server and client) and
 * the rendered fit-out are both derived from it, so a piece you see is a piece that blocks you.
 *
 * `x` is an offset from the unit centre; `z` is a world coordinate (the unit spans z -20 to -12,
 * the counter line is `MALL_COUNTER_Z`, -16). `halfX` and `halfZ` are the world-axis half extents of the footprint.
 */

export const SHOP_PIECE_KINDS = [
  'counter',
  'rail',
  'table',
  'plinth',
  'bench',
  'cabin',
  'chair',
  'gondola',
  'basin',
  'pole',
  'ramp',
  'crates',
] as const;
export type ShopPieceKind = (typeof SHOP_PIECE_KINDS)[number];

/** Direction a piece faces: south is toward the entrance (+z), north toward the back wall. */
export type ShopFacing = 'n' | 's' | 'e' | 'w';

export interface ShopPiece {
  readonly id: string;
  readonly kind: ShopPieceKind;
  /** Offset from the unit centre. */
  readonly x: number;
  readonly z: number;
  readonly halfX: number;
  readonly halfZ: number;
  readonly facing: ShopFacing;
}

/** One bay of wall shelving on the back wall: centre offset and width. */
export interface ShopShelfBay {
  readonly x: number;
  readonly width: number;
}

export interface ShopLayout {
  readonly id: ShopId;
  readonly pieces: readonly ShopPiece[];
  readonly shelves: readonly ShopShelfBay[];
}

/** Usable interior of a unit, relative to its centre (the party walls sit at +-5). */
export const SHOP_INTERIOR = { halfX: 4.85, minZ: -19.8, maxZ: -12.6 } as const;
/** Clear lane from the door to the counter's approach point (offset x, z range). */
export const SHOP_ENTRY_LANE = { halfX: 1.2, minZ: -14.9, maxZ: -12 } as const;

function piece(
  id: string,
  kind: ShopPieceKind,
  x: number,
  z: number,
  halfX: number,
  halfZ: number,
  facing: ShopFacing = 's',
): ShopPiece {
  return { id, kind, x, z, halfX, halfZ, facing };
}

/** The counter every shop has, centred on the unit. */
function counter(halfX: number): ShopPiece {
  return piece('counter', 'counter', 0, MALL_COUNTER_Z, halfX, 0.5);
}

/** A garment rail along a side wall, the same footprint the old shops used (3.6 to 4.8). */
function sideRail(side: -1 | 1): ShopPiece {
  return piece(`rail-${side < 0 ? 'left' : 'right'}`, 'rail', side * 4.2, -16.5, 0.6, 2.9);
}

/** A mannequin or feature plinth. */
function plinth(id: string, x: number, z = -18.7): ShopPiece {
  return piece(id, 'plinth', x, z, 0.34, 0.34);
}

export const SHOP_LAYOUTS: Readonly<Record<ShopId, ShopLayout>> = {
  // Training studio: a wide pro-shop counter, a rail on each wall and two tee tables up front.
  kinetik: {
    id: 'kinetik',
    pieces: [
      counter(2.2),
      sideRail(-1),
      sideRail(1),
      plinth('plinth-left', -2.9),
      plinth('plinth-right', 2.9),
      piece('table-left', 'table', -2.1, -13.8, 0.7, 0.5),
      piece('table-right', 'table', 2.1, -13.8, 0.7, 0.5),
    ],
    shelves: [
      { x: -3.2, width: 2.9 },
      { x: 0, width: 2.9 },
      { x: 3.2, width: 2.9 },
    ],
  },
  // Sneaker bar: a compact counter, a double-sided shoe gondola on each side, try-on benches and
  // feature plinths between the gondolas and the clerk.
  strideLab: {
    id: 'strideLab',
    pieces: [
      counter(1.5),
      piece('gondola-left', 'gondola', -3.6, -16.2, 0.32, 2),
      piece('gondola-right', 'gondola', 3.6, -16.2, 0.32, 2),
      piece('bench-left', 'bench', -2, -13.4, 0.8, 0.3),
      piece('bench-right', 'bench', 2, -13.4, 0.8, 0.3),
      plinth('plinth-left', -2.2, -18.4),
      plinth('plinth-right', 2.2, -18.4),
    ],
    shelves: [
      { x: -3.6, width: 2.2 },
      { x: -1.2, width: 2.2 },
      { x: 1.2, width: 2.2 },
      { x: 3.6, width: 2.2 },
    ],
  },
  // Tailor: fitting cabins on the west wall, a rail on the east wall, a cutting table, a counter
  // with a return, and dress forms at the back.
  atelierNorte: {
    id: 'atelierNorte',
    pieces: [
      counter(1.8),
      piece('counter-return', 'counter', 1.55, -15.05, 0.25, 0.45),
      piece('cabin-front', 'cabin', -4, -14.4, 0.75, 0.65, 'e'),
      piece('cabin-back', 'cabin', -4, -17.2, 0.75, 0.65, 'e'),
      sideRail(1),
      plinth('plinth-left', -2.6),
      plinth('plinth-right', 2.6),
      piece('table-cutting', 'table', 2.4, -13.7, 1, 0.45),
    ],
    shelves: [
      { x: -3.2, width: 2.9 },
      { x: 3.2, width: 2.9 },
    ],
  },
  // Streetwear: a wide counter, a rail on the west wall, a skate ramp with decks on the east
  // wall, crates and one mannequin.
  olaStreet: {
    id: 'olaStreet',
    pieces: [
      counter(2),
      sideRail(-1),
      piece('ramp', 'ramp', 3.8, -17.4, 1, 1.4, 'w'),
      piece('crates-front', 'crates', 3.9, -14.1, 0.6, 0.6),
      piece('crates-mid', 'crates', -2.3, -13.7, 0.55, 0.55),
      plinth('plinth-left', -2.8),
    ],
    shelves: [
      { x: -3.2, width: 2.9 },
      { x: 0, width: 2.9 },
    ],
  },
  // Barber: a reception desk, two cutting stations facing mirrors on the back wall, a backwash
  // basin, a waiting bench and a barber pole by the door.
  barber: {
    id: 'barber',
    pieces: [
      counter(1.1),
      piece('chair-left', 'chair', -3.2, -18.5, 0.45, 0.5, 'n'),
      piece('chair-right', 'chair', 3.2, -18.5, 0.45, 0.5, 'n'),
      piece('basin', 'basin', -4.1, -14.8, 0.55, 0.65, 'e'),
      piece('bench-wait', 'bench', 4.2, -14.6, 0.45, 1.2, 'w'),
      piece('pole', 'pole', -4.4, -12.9, 0.2, 0.2),
    ],
    shelves: [{ x: 0, width: 2.9 }],
  },
};

/** World colliders of one shop, centred on `centerX`. Labels are unique across the mall. */
export function shopPieceColliders(id: ShopId, centerX: number): RectCollider[] {
  return SHOP_LAYOUTS[id].pieces.map((item) => ({
    minX: centerX + item.x - item.halfX,
    maxX: centerX + item.x + item.halfX,
    minZ: item.z - item.halfZ,
    maxZ: item.z + item.halfZ,
    label: `shop-${id}-${item.id}`,
  }));
}
