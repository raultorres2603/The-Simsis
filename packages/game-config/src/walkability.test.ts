import { describe, expect, it } from 'vitest';
import { BENCH_TRANSFORMS, WORLD_BOUNDS, isWalkable } from './world';
import { GRID_COLUMNS, GRID_ROWS, walkabilityGrid } from './pathfinding';

/**
 * TASK-021 section 4.9.2 frozen walkability fixture, captured at the branch
 * cut of `feature/glb-ground-modules` (post-TASK-023/024 baseline `d9b5bf4`).
 * The ground modules are purely additive decorative geometry, so every value
 * here must keep matching while `world.ts`, `pathfinding.ts`, and the
 * interactable catalog stay byte-identical. Any drift means a gameplay
 * contract changed and fails this suite.
 */

/** FNV-1a over a bit sequence; short, order-sensitive, and dependency-free. */
function fnv1a(bits: readonly number[]): string {
  let hash = 0x811c9dc5;
  for (const bit of bits) {
    hash ^= bit;
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash.toString(16).padStart(8, '0');
}

const FIXTURE = {
  /** 0.25-unit isWalkable sweep inside WORLD_BOUNDS (109 x 109 samples). */
  sweep: { step: 0.25, samplesPerAxis: 109, walkable: 6967, digest: 'a99ed78c' },
  /** The 54 x 54 navigation grid contents. */
  grid: { walkableCells: 1771, digest: 'afb07b00' },
  /**
   * The five Ground.tsx PathSegment centre lines sampled at <= 0.25 units.
   * `steps` is the sample count, `walkable` the walkable samples.
   */
  pathSegments: [
    { start: [0, 12.3], end: [0, 16.9], steps: 20, walkable: 5, digest: 'd78efe78' },
    { start: [12.3, 0], end: [16.9, 0], steps: 20, walkable: 5, digest: 'd78efe78' },
    { start: [-2.2, -2.4], end: [-8.9, -3.0], steps: 28, walkable: 17, digest: 'ec8e3878' },
    { start: [-3.6, 3.4], end: [-8.9, 5.2], steps: 24, walkable: 7, digest: 'cf1a1bf8' },
    { start: [3.2, 5.0], end: [6.9, 6.5], steps: 17, walkable: 7, digest: '6c6095a6' },
  ],
  /**
   * Bench centres are inside their colliders (not walkable); the plaza-facing
   * approach point of bench-0 and bench-1 is walkable, and the pre-existing
   * bench-2 approach keeps its recorded non-walkable state.
   */
  benches: [
    { id: 'bench-0', approach: [0.158456, 6.100539], approachWalkable: true },
    { id: 'bench-1', approach: [6.047772, 1.511943], approachWalkable: true },
    { id: 'bench-2', approach: [-3.936858, 5.222363], approachWalkable: false },
  ],
} as const;

describe('TASK-021 frozen walkability fixture', () => {
  it('keeps the 0.25-unit isWalkable sweep identical', () => {
    const bits: number[] = [];
    let walkable = 0;
    for (let z = WORLD_BOUNDS.minZ; z <= WORLD_BOUNDS.maxZ + 1e-9; z += FIXTURE.sweep.step) {
      for (let x = WORLD_BOUNDS.minX; x <= WORLD_BOUNDS.maxX + 1e-9; x += FIXTURE.sweep.step) {
        const ok = isWalkable({ x, z }) ? 1 : 0;
        bits.push(ok);
        walkable += ok;
      }
    }
    expect(bits).toHaveLength(FIXTURE.sweep.samplesPerAxis ** 2);
    expect(walkable).toBe(FIXTURE.sweep.walkable);
    expect(fnv1a(bits)).toBe(FIXTURE.sweep.digest);
  });

  it('keeps the 54 x 54 grid contents identical', () => {
    const bits: number[] = [];
    let walkableCells = 0;
    for (let row = 0; row < GRID_ROWS; row += 1) {
      for (let col = 0; col < GRID_COLUMNS; col += 1) {
        const ok = walkabilityGrid.cells[row * GRID_COLUMNS + col] ? 1 : 0;
        bits.push(ok);
        walkableCells += ok;
      }
    }
    expect(GRID_COLUMNS).toBe(54);
    expect(GRID_ROWS).toBe(54);
    expect(walkableCells).toBe(FIXTURE.grid.walkableCells);
    expect(fnv1a(bits)).toBe(FIXTURE.grid.digest);
  });

  it('keeps every PathSegment centre line identical', () => {
    expect(FIXTURE.pathSegments).toHaveLength(5);
    for (const segment of FIXTURE.pathSegments) {
      const dx = segment.end[0] - segment.start[0];
      const dz = segment.end[1] - segment.start[1];
      const steps = Math.ceil(Math.hypot(dx, dz) / FIXTURE.sweep.step);
      expect(steps + 1).toBe(segment.steps);
      const bits: number[] = [];
      let walkable = 0;
      for (let index = 0; index <= steps; index += 1) {
        const t = index / steps;
        const ok = isWalkable({
          x: segment.start[0] + dx * t,
          z: segment.start[1] + dz * t,
        })
          ? 1
          : 0;
        bits.push(ok);
        walkable += ok;
      }
      expect(walkable).toBe(segment.walkable);
      expect(fnv1a(bits)).toBe(segment.digest);
    }
  });

  it('keeps every bench centre and plaza-facing approach point identical', () => {
    expect(BENCH_TRANSFORMS.map((bench) => bench.id)).toEqual(
      FIXTURE.benches.map((bench) => bench.id),
    );
    for (const [index, bench] of BENCH_TRANSFORMS.entries()) {
      const fixture = FIXTURE.benches[index];
      if (!fixture) throw new Error('bench fixture mismatch');
      expect(isWalkable(bench.position)).toBe(false);
      // The centre itself is not walkable; the seated body check needs a pose
      // rotation, which is runtime state, so only the XZ result is frozen.
      const length = Math.hypot(bench.position.x, bench.position.z) || 1;
      const approach = {
        x: bench.position.x - (bench.position.x / length) * 1.6,
        z: bench.position.z - (bench.position.z / length) * 1.6,
      };
      expect(approach.x).toBeCloseTo(fixture.approach[0], 6);
      expect(approach.z).toBeCloseTo(fixture.approach[1], 6);
      expect(isWalkable(approach)).toBe(fixture.approachWalkable);
      // The seated/standing body envelope is pose-dependent runtime state;
      // the frozen contract is the exact `isWalkable` XZ result per §4.9.2.
    }
  });
});
