/** TASK-096: reads what `scripts/makehuman/build-cloth.mjs` writes about a garment and a body. */

const FABRIC_IDS = ['cotton', 'denim', 'silk', 'wool', 'knit'] as const;
export type FabricId = (typeof FABRIC_IDS)[number];

/** `coat` and `ends` (of a scarf) hang over other clothes. */
const PART_KINDS = [
  'skirt',
  'coat',
  'hem',
  'ends',
  'legLeft',
  'legRight',
  'sleeveLeft',
  'sleeveRight',
] as const;
export type ClothPartKind = (typeof PART_KINDS)[number];

/** A loose part of a garment as a grid of places, in bind units, from its top to its hem. */
export interface ClothGrid {
  readonly kind: ClothPartKind;
  /** The two sides of the grid do not meet: the front of a coat. */
  readonly isOpen: boolean;
  readonly columns: number;
  readonly rows: number;
  /** Row by row, three numbers for each place. */
  readonly places: Float32Array;
  /** From each place to the body. */
  readonly gaps: Float32Array;
}

export interface ClothFile {
  readonly fabric: FabricId;
  readonly vertexCount: number;
  readonly parts: readonly ClothGrid[];
  /** For each vertex, the part it follows counted from 1; 0 where it follows the bones. */
  readonly partOf: Uint8Array;
  /** `u` around and `v` down the grid of its part for each vertex, 0..65535. */
  readonly coordinates: Uint16Array;
  /** Body vertices under the loose parts: the skin that shows when the cloth lifts. */
  readonly bare: Uint8Array;
}

const VERSION = 2;
const HEADER = 8;
const MAGIC = [0x43, 0x4c, 0x4f, VERSION];
/** Bind units in one step of a stored place. */
const PLACE_UNIT = 0.01;

/** Throws on a file that is not one of these, so a stale cache cannot tear a garment. */
export function decodeClothFile(buffer: ArrayBuffer): ClothFile {
  const view = new DataView(buffer);
  if (buffer.byteLength < HEADER || MAGIC.some((byte, i) => view.getUint8(i) !== byte))
    throw new Error('not a cloth file of this version');
  const fabric = FABRIC_IDS[view.getUint8(4)];
  const partCount = view.getUint8(5);
  const vertexCount = view.getUint16(6, true);
  let at = HEADER + partCount * 4;
  const parts = Array.from({ length: partCount }, (_, i): ClothGrid => {
    const head = HEADER + i * 4;
    const kind = PART_KINDS[view.getUint8(head)];
    if (!kind) throw new Error('unknown part in a cloth file');
    const [columns, rows] = [view.getUint8(head + 2), view.getUint8(head + 3)];
    const places = new Float32Array(columns * rows * 3);
    const gaps = new Float32Array(columns * rows);
    for (let p = 0; p < gaps.length; p += 1, at += 8) {
      for (let k = 0; k < 3; k += 1)
        places[p * 3 + k] = view.getInt16(at + k * 2, true) * PLACE_UNIT;
      gaps[p] = view.getInt16(at + 6, true) * PLACE_UNIT;
    }
    return { kind, isOpen: view.getUint8(head + 1) === 1, columns, rows, places, gaps };
  });
  if (!fabric) throw new Error('unknown fabric in a cloth file');
  // Two vertices in each byte; only those with a part have coordinates.
  const partOf = new Uint8Array(vertexCount);
  for (let i = 0; i < vertexCount; i += 1)
    partOf[i] = (view.getUint8(at + (i >> 1)) >> ((i & 1) * 4)) & 15;
  at += Math.ceil(vertexCount / 2);
  const coordinates = new Uint16Array(vertexCount * 2);
  for (let i = 0; i < coordinates.length; i += 1) {
    if (partOf[i >> 1] === 0) continue;
    coordinates[i] = view.getUint16(at, true);
    at += 2;
  }
  if (buffer.byteLength <= at) throw new Error('broken cloth file');
  const bare = new Uint8Array(buffer, at);
  return { fabric, vertexCount, parts, partOf, coordinates, bare };
}
