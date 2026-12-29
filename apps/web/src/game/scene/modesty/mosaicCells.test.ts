import { describe, expect, it } from 'vitest';
import {
  MAX_MOSAIC_CELLS,
  MOSAIC_CELL,
  cellShade,
  coverWithCells,
  createMosaicCells,
  type SeenCapsule,
} from './mosaicCells';

const TRUNK: SeenCapsule = { u0: 0, v0: 1, d0: 5, u1: 0.03, v1: 1.5, d1: 5.1, radius: 0.18 };

const keysOf = (capsules: readonly SeenCapsule[]) => {
  const cells = createMosaicCells();
  coverWithCells(capsules, cells);
  const keys = new Map<string, number>();
  for (let index = 0; index < cells.count; index += 1) {
    keys.set(`${cells.column[index]}:${cells.row[index]}`, cells.depth[index]!);
  }
  return keys;
};

describe('the squares over a body (TASK-091)', () => {
  it('leave nothing of it in sight, and are before all of it', () => {
    const keys = keysOf([TRUNK]);
    for (let along = 0; along <= 1; along += 0.05) {
      for (let angle = 0; angle < Math.PI * 2; angle += 0.2) {
        const u = 0.03 * along + Math.cos(angle) * TRUNK.radius;
        const v = 1 + 0.5 * along + Math.sin(angle) * TRUNK.radius;
        const depth = keys.get(`${Math.floor(u / MOSAIC_CELL)}:${Math.floor(v / MOSAIC_CELL)}`);
        expect(depth).toBeDefined();
        // The edge of the body is as far as its middle.
        expect(depth!).toBeLessThan(5 + 0.1 * along);
      }
    }
  });

  it('show the nearest of two limbs', () => {
    const leg = { ...TRUNK, d0: 4, d1: 4, radius: 0.1 };
    const [column, row] = [0, Math.floor(1.2 / MOSAIC_CELL)];
    expect(keysOf([TRUNK, leg]).get(`${column}:${row}`)!).toBeLessThan(4);
  });

  it('stay where they are while the body moves less than one of them', () => {
    const before = [...keysOf([TRUNK]).keys()];
    const after = keysOf([{ ...TRUNK, u0: TRUNK.u0 + 0.01, u1: TRUNK.u1 + 0.01 }]);
    const same = before.filter((key) => after.has(key));
    expect(same.length / before.length).toBeGreaterThan(0.85);
  });

  it('are never more than there is room for', () => {
    const cells = createMosaicCells();
    coverWithCells([{ ...TRUNK, radius: 3 }], cells);
    expect(cells.count).toBe(MAX_MOSAIC_CELLS);
    coverWithCells([], cells);
    expect(cells.count).toBe(0);
  });

  it('have one shade each, always the same', () => {
    expect(cellShade(3, 9)).toBe(cellShade(3, 9));
    const shades = new Set(Array.from({ length: 20 }, (_, column) => cellShade(column, 4)));
    expect(shades.size).toBeGreaterThan(10);
  });
});
