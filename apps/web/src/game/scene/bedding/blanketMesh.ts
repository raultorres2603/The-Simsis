import * as THREE from 'three';
import type { DetailLevel } from '../../settings/GraphicsConfig';
import {
  BLANKET_THICK,
  BlanketShape,
  blanketSize,
  closedEdge,
  type BedKind,
  type BlanketSize,
} from './blanketShape';

/** What a bed has over it, by the material of each part. */
export type BeddingSlot = 'cloth1' | 'cloth2' | 'ceramic';

/** The double bed has the sheet folded over its duvet, down to here. */
const SHEET_FOLD_TO = -0.2;

/** The columns of cells that show the sheet. */
function sheetCells(kind: BedKind, { head, foot, columns }: BlanketSize): number {
  if (kind === 'bed') return 0;
  return Math.round(((SHEET_FOLD_TO - head) / (foot - head)) * (columns - 1));
}

/** A blanket with its thickness, over the points of a `BlanketShape`. */
export class BlanketSurface {
  readonly geometry = new THREE.BufferGeometry();
  private readonly places: THREE.BufferAttribute;
  private readonly normals: THREE.BufferAttribute;

  /** `from` is where its fabric begins along the bed, when it is a part of a blanket. */
  constructor(
    private readonly size: BlanketSize,
    from = size.head,
  ) {
    const { columns, rows, head, foot, half, hang } = size;
    const count = columns * rows;
    const vertices = () => new THREE.BufferAttribute(new Float32Array(count * 6), 3);
    this.places = vertices().setUsage(THREE.DynamicDrawUsage);
    this.normals = vertices().setUsage(THREE.DynamicDrawUsage);
    const uvs = new Float32Array(count * 4);
    for (let i = 0; i < count * 2; i += 1) {
      const u = head - from + ((i % columns) / (columns - 1)) * (foot - head);
      const v = (Math.floor((i % count) / columns) / (rows - 1)) * 2 * (half + hang);
      uvs.set([u, v], i * 2);
    }
    this.geometry.setAttribute('position', this.places);
    this.geometry.setAttribute('normal', this.normals);
    this.geometry.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  }

  /** The triangles between two columns, as a list for `setIndex`. */
  cells(from: number, to: number): number[] {
    const { columns, rows } = this.size;
    const under = columns * rows;
    const index: number[] = [];
    const quad = (a: number, b: number, c: number, d: number): void => {
      index.push(a, b, c, c, b, d);
    };
    for (let row = 0; row + 1 < rows; row += 1) {
      for (let column = from; column < to; column += 1) {
        const a = row * columns + column;
        const c = a + columns;
        quad(a, c, a + 1, c + 1);
        quad(under + a + 1, under + c + 1, under + a, under + c);
      }
      const left = row * columns;
      const right = left + columns - 1;
      if (from === 0) quad(under + left, under + left + columns, left, left + columns);
      if (to === columns - 1) quad(right, right + columns, under + right, under + right + columns);
    }
    const last = (rows - 1) * columns;
    for (let column = from; column < to; column += 1) {
      quad(under + column + 1, under + column, column + 1, column);
      quad(under + last + column, under + last + column + 1, last + column, last + column + 1);
    }
    return index;
  }

  /** `lower` is the lower face, as `BlanketShape.places`. */
  write(lower: Float32Array): void {
    const { columns, rows } = this.size;
    const count = columns * rows * 3;
    const places = this.places.array as Float32Array;
    const normals = this.normals.array as Float32Array;
    writeNormals(this.size, lower, normals);
    for (let at = 0; at < count; at += 1) {
      const value = normals[at]!;
      places[at] = lower[at]! + value * BLANKET_THICK;
      places[count + at] = lower[at]!;
      normals[count + at] = -value;
    }
    this.places.needsUpdate = true;
    this.normals.needsUpdate = true;
  }
}

const across = new THREE.Vector3();
const down = new THREE.Vector3();

const difference = (from: Float32Array, a: number, b: number, out: THREE.Vector3): void => {
  out.set(
    from[a * 3]! - from[b * 3]!,
    from[a * 3 + 1]! - from[b * 3 + 1]!,
    from[a * 3 + 2]! - from[b * 3 + 2]!,
  );
};

/** The directions out of the upper face, for a lower face. */
export function writeNormals(
  { columns, rows }: BlanketSize,
  lower: Float32Array,
  out: Float32Array,
): void {
  for (let i = 0; i < columns * rows; i += 1) {
    const column = i % columns;
    const row = Math.floor(i / columns);
    difference(lower, column + 1 < columns ? i + 1 : i, column > 0 ? i - 1 : i, across);
    difference(lower, row + 1 < rows ? i + columns : i, row > 0 ? i - columns : i, down);
    down
      .cross(across)
      .normalize()
      .toArray(out, i * 3);
  }
}

/** One surface in the materials of its bed: the group 0 is the sheet and the group 1 the blanket. */
export function groupByMaterial(surface: BlanketSurface, kind: BedKind, size: BlanketSize): void {
  const fold = sheetCells(kind, size);
  const sheet = surface.cells(0, fold);
  const blanket = surface.cells(fold, size.columns - 1);
  surface.geometry.setIndex([...sheet, ...blanket]);
  surface.geometry.addGroup(0, sheet.length, 0);
  surface.geometry.addGroup(sheet.length, blanket.length, 1);
}

/**
 * The blanket of a bed that nobody uses, as it is drawn with the rest of the furniture. It is the same all along the
 * bed, so its two ends are enough.
 */
export function madeBlanket(
  kind: BedKind,
  detail: DetailLevel,
): readonly (readonly [BeddingSlot, THREE.BufferGeometry])[] {
  const size = blanketSize(kind, detail);
  const { head, foot, columns } = size;
  const part = (from: number, to: number): THREE.BufferGeometry => {
    const own = { ...size, head: from, foot: to, columns: 2 };
    const shape = new BlanketShape(own);
    shape.update(null, () => closedEdge(own));
    const surface = new BlanketSurface(own, head);
    surface.write(shape.places);
    surface.geometry.setIndex(surface.cells(0, 1));
    return surface.geometry;
  };
  const fold = head + (sheetCells(kind, size) / (columns - 1)) * (foot - head);
  const blanket = ['cloth2', part(fold, foot)] as const;
  return fold > head ? [['ceramic', part(head, fold)], blanket] : [blanket];
}
