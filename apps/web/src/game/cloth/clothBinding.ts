import * as THREE from 'three';
import type { ClothFile, ClothGrid, ClothPartKind } from './clothFile';

/**
 * TASK-096: ties a garment to the particles that move it.
 *
 * The particles are extra joints. A loose vertex is skinned to the four around it, as every vertex
 * already is to its bones, so the graphics card moves the garment in both renderers and in the
 * shadows without a line of shader. What is close-fitting keeps its bones.
 */

/** Columns and rows of the particles of each kind of part. */
export type GridSizes = Readonly<Record<ClothPartKind, readonly [number, number]>>;

export interface BoundPart {
  readonly kind: ClothPartKind;
  readonly isRing: boolean;
  readonly columns: number;
  readonly rows: number;
  /** The first of its particles among those of the garment. */
  readonly first: number;
  /** Rest places in bind units, and metres-free gaps to the body. */
  readonly places: Float32Array;
  readonly gaps: Float32Array;
  /** Four bones and weights for each particle: where the animation takes it. */
  readonly bones: Uint16Array;
  readonly weights: Float32Array;
}

export interface ClothBinding {
  readonly parts: readonly BoundPart[];
  readonly count: number;
  readonly skinIndex: THREE.BufferAttribute;
  readonly skinWeight: THREE.BufferAttribute;
}

/** Row and column of the grid under `u` and `v`, and how far to the next ones. */
function locate(isRing: boolean, columns: number, rows: number, u: number, v: number) {
  const across = u * (isRing ? columns : columns - 1);
  const down = v * (rows - 1);
  const row = Math.min(rows - 2, Math.floor(down));
  const low = Math.min(isRing ? columns : columns - 2, Math.floor(across));
  const left = isRing ? low % columns : low;
  const right = isRing ? (low + 1) % columns : low + 1;
  const x = across - low;
  const y = down - row;
  return {
    at: [
      row * columns + left,
      row * columns + right,
      (row + 1) * columns + left,
      (row + 1) * columns + right,
    ],
    share: [(1 - x) * (1 - y), x * (1 - y), (1 - x) * y, x * y],
  };
}

/** The same surface with another number of columns and rows. */
function resample(grid: ClothGrid, columns: number, rows: number) {
  const places = new Float32Array(columns * rows * 3);
  const gaps = new Float32Array(columns * rows);
  for (let i = 0; i < gaps.length; i += 1) {
    const u = (i % columns) / (grid.isOpen ? columns - 1 : columns);
    const v = Math.floor(i / columns) / (rows - 1);
    const { at, share } = locate(!grid.isOpen, grid.columns, grid.rows, u, v);
    at.forEach((from, k) => {
      for (let axis = 0; axis < 3; axis += 1)
        places[i * 3 + axis]! += grid.places[from * 3 + axis]! * share[k]!;
      gaps[i]! += grid.gaps[from]! * share[k]!;
    });
  }
  return { places, gaps };
}

/** Rounds of averaging with the neighbours: the cloth between two legs follows both. */
const WEIGHT_ROUNDS = 2;

/** The bones of each particle, from the vertices around it. */
function particleBones(
  part: { isRing: boolean; columns: number; rows: number },
  sums: Map<number, number>[],
): Pick<BoundPart, 'bones' | 'weights'> {
  const { isRing, columns, rows } = part;
  const around = (i: number): number[] => {
    const [row, column] = [Math.floor(i / columns), i % columns];
    const beside = [column - 1, column + 1]
      .filter((c) => isRing || (c >= 0 && c < columns))
      .map((c) => row * columns + ((c + columns) % columns));
    return [...beside, ...(row > 0 ? [i - columns] : []), ...(row < rows - 1 ? [i + columns] : [])];
  };
  const normal = (sum: Map<number, number>) => {
    const total = [...sum.values()].reduce((a, b) => a + b, 0);
    return new Map(total > 0 ? [...sum].map(([bone, w]) => [bone, w / total]) : []);
  };
  let current = sums.map(normal);
  // At least the rounds, and as many as it takes to reach the places without vertices.
  for (
    let round = 0;
    round < WEIGHT_ROUNDS || (round < 64 && current.some((s) => s.size === 0));
    round += 1
  ) {
    current = current.map((own, i) => {
      const next = new Map([...own].map(([bone, w]) => [bone, w * 2]));
      for (const j of around(i))
        for (const [bone, w] of current[j]!) next.set(bone, (next.get(bone) ?? 0) + w);
      return normal(next);
    });
  }
  const bones = new Uint16Array(current.length * 4);
  const weights = new Float32Array(current.length * 4);
  current.forEach((sum, i) => {
    const best = [...sum].sort((a, b) => b[1] - a[1]).slice(0, 4);
    const total = best.reduce((a, [, w]) => a + w, 0);
    best.forEach(([bone, w], k) => {
      bones[i * 4 + k] = bone;
      weights[i * 4 + k] = w / total;
    });
  });
  return { bones, weights };
}

/** `boneCount` is how many joints the body has: the particles come after them. */
export function bindCloth(
  geometry: THREE.BufferGeometry,
  file: ClothFile,
  sizes: GridSizes,
  boneCount: number,
): ClothBinding {
  const sourceIndex = geometry.getAttribute('skinIndex');
  const sourceWeight = geometry.getAttribute('skinWeight');
  const { vertexCount } = file;
  if (sourceIndex.count !== vertexCount) throw new Error('the cloth file is of another garment');
  const index = new Uint16Array(vertexCount * 4);
  const weight = new Float32Array(vertexCount * 4);
  const shapes = file.parts.map((grid) => {
    const [columns, rows] = sizes[grid.kind];
    const sums = Array.from({ length: columns * rows }, () => new Map<number, number>());
    return { grid, isRing: !grid.isOpen, columns, rows, sums };
  });
  const firsts = shapes.map((_, i) =>
    shapes.slice(0, i).reduce((sum, { columns, rows }) => sum + columns * rows, 0),
  );
  for (let i = 0; i < vertexCount; i += 1) {
    const part = file.partOf[i]! - 1;
    const shape = shapes[part];
    if (!shape) {
      for (let k = 0; k < 4; k += 1) {
        index[i * 4 + k] = sourceIndex.getComponent(i, k);
        weight[i * 4 + k] = sourceWeight.getComponent(i, k);
      }
      continue;
    }
    const { at, share } = locate(
      shape.isRing,
      shape.columns,
      shape.rows,
      file.coordinates[i * 2]! / 65535,
      file.coordinates[i * 2 + 1]! / 65535,
    );
    for (let k = 0; k < 4; k += 1) {
      index[i * 4 + k] = boneCount + firsts[part]! + at[k]!;
      weight[i * 4 + k] = share[k]!;
      const sum = shape.sums[at[k]!]!;
      for (let b = 0; b < 4; b += 1) {
        const bone = sourceIndex.getComponent(i, b);
        const w = sourceWeight.getComponent(i, b) * share[k]!;
        if (w > 0) sum.set(bone, (sum.get(bone) ?? 0) + w);
      }
    }
  }
  const parts = shapes.map((shape, i): BoundPart => {
    const { grid, isRing, columns, rows, sums } = shape;
    return {
      kind: grid.kind,
      isRing,
      columns,
      rows,
      first: firsts[i]!,
      ...resample(grid, columns, rows),
      ...particleBones(shape, sums),
    };
  });
  return {
    parts,
    count: parts.reduce((sum, { columns, rows }) => sum + columns * rows, 0),
    skinIndex: new THREE.BufferAttribute(index, 4),
    skinWeight: new THREE.BufferAttribute(weight, 4),
  };
}
