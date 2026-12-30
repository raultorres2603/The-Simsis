import type { Fabric } from './fabrics';
import type { ClothModel } from './xpbdSolver';

/** Particles in rows from where the cloth hangs to its loose edge. */
export interface GridShape {
  readonly columns: number;
  readonly rows: number;
  /** The last column is next to the first: a skirt, not a sheet. */
  readonly isRing: boolean;
}

export interface GridCloth extends GridShape {
  /** Rest places in metres, row by row. */
  readonly places: Float32Array;
  /** Metres each particle may leave its animated place, and go behind it. 0 sews it. */
  readonly reach: Float32Array;
  readonly backstop: Float32Array;
  readonly margin: Float32Array;
  readonly fabric: Fabric;
}

/** How much longer than at rest the way to the anchor may get. */
const TETHER_SLACK = 1.03;
/** The same for one thread. */
const THREAD_SLACK = 1.06;

interface Constraint {
  readonly of: readonly number[];
  readonly rest: number;
  readonly compliance: number;
}

/**
 * The constraints in batches where no two share a particle. None has to wait for the one before, so
 * the processor overlaps them, and the cloth does not lean to the side where the list starts.
 */
function inBatches(constraints: readonly Constraint[], count: number): Constraint[] {
  const batches: Constraint[][] = [];
  const taken = Array.from({ length: count }, () => new Set<number>());
  for (const constraint of constraints) {
    let batch = 0;
    while (constraint.of.some((particle) => taken[particle]!.has(batch))) batch += 1;
    for (const particle of constraint.of) taken[particle]!.add(batch);
    (batches[batch] ??= []).push(constraint);
  }
  return batches.flat();
}

/** Joins a grid of particles with the constraints of its fabric (TASK-096). */
export function createClothModel(cloth: GridCloth): ClothModel {
  const { columns, rows, isRing, places, reach, backstop, margin, fabric } = cloth;
  const count = columns * rows;
  const distance = (a: number, b: number) =>
    Math.hypot(
      places[a * 3]! - places[b * 3]!,
      places[a * 3 + 1]! - places[b * 3 + 1]!,
      places[a * 3 + 2]! - places[b * 3 + 2]!,
    );
  /** The particle at a row and a column, or -1 outside the grid. */
  const at = (row: number, column: number): number => {
    if (row < 0 || row >= rows) return -1;
    if (isRing) return row * columns + ((column + columns) % columns);
    return column < 0 || column >= columns ? -1 : row * columns + column;
  };

  const links: Constraint[] = [];
  const bends: Constraint[] = [];
  const link = (a: number, b: number, strength: number) => {
    if (b < 0 || (reach[a] === 0 && reach[b] === 0)) return;
    links.push({ of: [a, b], rest: distance(a, b), compliance: 1 / strength });
  };
  const bend = (a: number, b: number, c: number) => {
    if (a < 0 || c < 0 || (reach[a] === 0 && reach[b] === 0 && reach[c] === 0)) return;
    const middle = [0, 1, 2].map((k) => (places[a * 3 + k]! + places[c * 3 + k]!) / 2);
    const rest = Math.hypot(...middle.map((value, k) => places[b * 3 + k]! - value));
    // A square cell bent by a height stores 2·bending·height² / side²: a spring on the height.
    const side = (distance(a, b) + distance(b, c)) / 2;
    bends.push({ of: [a, b, c], rest, compliance: (side * side) / (4 * fabric.bending) });
  };
  for (let row = 0; row < rows; row += 1) {
    for (let column = 0; column < columns; column += 1) {
      const here = at(row, column);
      // The strip a thread stands for is as wide as its cell: strength per metre is all it needs.
      link(here, at(row + 1, column), fabric.stretch);
      link(here, at(row, column + 1), fabric.stretch);
      if (at(row, column + 1) >= 0) {
        link(here, at(row + 1, column + 1), fabric.shear);
        link(at(row, column + 1), at(row + 1, column), fabric.shear);
      }
      bend(at(row - 1, column), here, at(row + 1, column));
      bend(at(row, column - 1), here, at(row, column + 1));
    }
  }

  const inverseMass = new Float32Array(count);
  const tether = new Uint16Array(count);
  const tetherLength = new Float32Array(count);
  const hangsFrom = new Uint16Array(count);
  const aboveLength = new Float32Array(count);
  for (let row = 0; row < rows; row += 1) {
    for (let column = 0; column < columns; column += 1) {
      const here = at(row, column);
      const across = (at(row, column - 1) < 0 ? 0 : distance(here, at(row, column - 1))) / 2;
      const beside = (at(row, column + 1) < 0 ? 0 : distance(here, at(row, column + 1))) / 2;
      const above = at(row - 1, column);
      const height = above < 0 ? distance(here, at(row + 1, column)) : distance(here, above);
      inverseMass[here] = 1 / (fabric.weight * (across + beside) * height);
      const isAnchor = reach[here] === 0 || above < 0;
      hangsFrom[here] = isAnchor ? here : above;
      aboveLength[here] = isAnchor ? 0 : distance(here, above) * THREAD_SLACK;
      tether[here] = isAnchor ? here : tether[above]!;
      tetherLength[here] = isAnchor
        ? 0
        : tetherLength[above]! + distance(here, above) * TETHER_SLACK;
    }
  }
  const orderedLinks = inBatches(links, count);
  const orderedBends = inBatches(bends, count);
  return {
    count,
    inverseMass,
    links: Uint16Array.from(orderedLinks.flatMap(({ of }) => of)),
    linkLength: Float32Array.from(orderedLinks, ({ rest }) => rest),
    linkCompliance: Float32Array.from(orderedLinks, ({ compliance }) => compliance),
    bends: Uint16Array.from(orderedBends.flatMap(({ of }) => of)),
    bendHeight: Float32Array.from(orderedBends, ({ rest }) => rest),
    bendCompliance: Float32Array.from(orderedBends, ({ compliance }) => compliance),
    tether,
    tetherLength,
    above: hangsFrom,
    aboveLength,
    reach,
    backstop,
    margin,
  };
}
