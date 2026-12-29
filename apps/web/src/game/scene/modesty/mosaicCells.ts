/**
 * The mosaic over a body (TASK-091): which squares of a grid that faces the camera it covers, how far each one is
 * and which way what is behind it looks. The body is a few capsules between its joints. Pure numbers, written
 * into arrays that are kept: it runs once a frame for each character that washes.
 */

/** Side of a square, in metres of the world. */
export const MOSAIC_CELL = 0.062;
/** Enough for a body that stands, and for one that lies. */
export const MAX_MOSAIC_CELLS = 640;
/** How far before the skin a square is. */
const BEFORE_SKIN = 0.08;

/** A limb or half of the trunk, as the camera sees it: across, up and away from it, in metres. */
export interface SeenCapsule {
  u0: number;
  v0: number;
  d0: number;
  u1: number;
  v1: number;
  d1: number;
  radius: number;
}

export interface MosaicCells {
  count: number;
  /** Of each square: its column and row, and how far it is. */
  readonly column: Int32Array;
  readonly row: Int32Array;
  readonly depth: Float32Array;
  /** What it looks at, across and up: 0 straight at the camera and 1 at its edge. */
  readonly across: Float32Array;
  readonly up: Float32Array;
}

export function createMosaicCells(): MosaicCells {
  return {
    count: 0,
    column: new Int32Array(MAX_MOSAIC_CELLS),
    row: new Int32Array(MAX_MOSAIC_CELLS),
    depth: new Float32Array(MAX_MOSAIC_CELLS),
    across: new Float32Array(MAX_MOSAIC_CELLS),
    up: new Float32Array(MAX_MOSAIC_CELLS),
  };
}

const clamp = (value: number, from: number, to: number): number =>
  Math.min(to, Math.max(from, value));

/** Half the diagonal of a square: with it, a square that the body only touches is covered whole. */
const HALF_DIAGONAL = MOSAIC_CELL * Math.SQRT1_2;

/** Covers the capsules with squares. The grid does not move with the body, as the one of a picture. */
export function coverWithCells(capsules: readonly SeenCapsule[], out: MosaicCells): void {
  out.count = 0;
  if (capsules.length === 0) return;
  let [minU, maxU, minV, maxV] = [Infinity, -Infinity, Infinity, -Infinity];
  for (const { u0, u1, v0, v1, radius } of capsules) {
    minU = Math.min(minU, u0 - radius, u1 - radius);
    maxU = Math.max(maxU, u0 + radius, u1 + radius);
    minV = Math.min(minV, v0 - radius, v1 - radius);
    maxV = Math.max(maxV, v0 + radius, v1 + radius);
  }
  const columns = [Math.floor(minU / MOSAIC_CELL) - 1, Math.floor(maxU / MOSAIC_CELL) + 1] as const;
  const rows = [Math.floor(minV / MOSAIC_CELL) - 1, Math.floor(maxV / MOSAIC_CELL) + 1] as const;
  for (let row = rows[0]; row <= rows[1]; row += 1) {
    for (let column = columns[0]; column <= columns[1]; column += 1) {
      if (out.count === MAX_MOSAIC_CELLS) return;
      coverCell(capsules, column, row, out);
    }
  }
}

function coverCell(
  capsules: readonly SeenCapsule[],
  column: number,
  row: number,
  out: MosaicCells,
): void {
  const u = (column + 0.5) * MOSAIC_CELL;
  const v = (row + 0.5) * MOSAIC_CELL;
  const index = out.count;
  let nearest = Infinity;
  for (const { u0, v0, d0, u1, v1, d1, radius } of capsules) {
    const [alongU, alongV] = [u1 - u0, v1 - v0];
    const length = alongU * alongU + alongV * alongV;
    const share = length > 1e-9 ? clamp(((u - u0) * alongU + (v - v0) * alongV) / length, 0, 1) : 0;
    const offU = u - (u0 + alongU * share);
    const offV = v - (v0 + alongV * share);
    const away = Math.hypot(offU, offV);
    if (away > radius + HALF_DIAGONAL) continue;
    // The end that is nearer when both are behind the same square, as a thigh seen from the knee.
    const middle = length > 1e-9 ? d0 + (d1 - d0) * share : Math.min(d0, d1);
    const inside = Math.min(away, radius);
    const depth = middle - Math.sqrt(radius * radius - inside * inside) - BEFORE_SKIN;
    if (depth >= nearest) continue;
    nearest = depth;
    out.across[index] = clamp(offU / radius, -0.9, 0.9);
    out.up[index] = clamp(offV / radius, -0.9, 0.9);
  }
  if (nearest === Infinity) return;
  out.column[index] = column;
  out.row[index] = row;
  out.depth[index] = nearest;
  out.count += 1;
}

/** How light a square is: the same one is always the same, and beside it there is another. */
export function cellShade(column: number, row: number): number {
  const hash = (Math.imul(column + 911, 73856093) ^ Math.imul(row + 357, 19349663)) >>> 0;
  return 0.84 + ((hash % 97) / 97) * 0.26;
}
