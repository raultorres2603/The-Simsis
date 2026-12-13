import { describe, expect, it } from 'vitest';
import { PLAYER_START } from './gameplay';
import {
  BENCH_COLLIDERS,
  BENCH_TRANSFORMS,
  COLLIDERS,
  FOUNTAIN,
  PLAYER_COLLISION_RADIUS,
  PLAYER_RADIUS,
  PLAZA_GEOMETRY,
  WORLD_BOUNDS,
  benchColliderFor,
  clampToWorld,
  isWalkable,
  moveWithCollision,
  segmentDistanceSq,
  stepEntersSeatedCircle,
} from './world';

describe('world rules', () => {
  it('keeps the player inside the plaza bounds', () => {
    const clamped = clampToWorld({ x: 200, z: -200 });
    expect(clamped.x).toBe(WORLD_BOUNDS.maxX - PLAYER_RADIUS);
    expect(clamped.z).toBe(WORLD_BOUNDS.minZ + PLAYER_RADIUS);
  });

  it('rejects the fountain and building footprints', () => {
    expect(isWalkable({ x: FOUNTAIN.x, z: FOUNTAIN.z })).toBe(false);
    expect(isWalkable({ x: -9, z: -7 })).toBe(false);
    expect(isWalkable({ x: 0.8, z: 5.4 })).toBe(true);
  });

  it('keeps the player start and every room spawn point walkable', () => {
    expect(isWalkable(PLAYER_START)).toBe(true);
    for (let index = 0; index < 8; index += 1) {
      const angle = ((index % 8) / 8) * Math.PI * 2;
      const spawn = {
        x: PLAYER_START.x + Math.cos(angle) * 0.8,
        z: PLAYER_START.z + Math.sin(angle) * 0.8,
      };
      expect(isWalkable(spawn), `spawn ${index}`).toBe(true);
    }
  });

  it('covers every solid prop group with a collider', () => {
    const labels = new Set(COLLIDERS.map((collider) => collider.label));
    for (const label of [
      'bench-0',
      'bench-1',
      'bench-2',
      'lamp-sw',
      'lamp-se',
      'lamp-nw',
      'lamp-ne',
      'flower-bed-sw',
      'flower-bed-se',
      'flower-bed-nw',
      'flower-bed-ne',
      'cafe-table-0',
      'cafe-table-1',
      'menu-board',
      'bush-0',
      'bush-1',
      'bush-2',
      'bush-3',
      'bush-4',
      'bush-5',
      'bush-6',
    ]) {
      expect(labels.has(label), label).toBe(true);
    }
  });

  it('blocks movement through benches, lamps, flower beds, tables, and bushes', () => {
    const samples: readonly { x: number; z: number; label: string }[] = [
      { x: 0.2, z: 7.7, label: 'bench-0' },
      { x: 7.6, z: 1.9, label: 'bench-1' },
      { x: -4.9, z: 6.5, label: 'bench-2' },
      { x: 8.8, z: 8.8, label: 'lamp-ne' },
      { x: 4.8, z: -4.8, label: 'flower-bed' },
      { x: -5.9, z: -2.6, label: 'menu-board' },
      { x: 6.2, z: 4.1, label: 'bush' },
    ];
    for (const sample of samples) {
      expect(isWalkable(sample), sample.label).toBe(false);
    }
  });

  it('derives every bench collider from the shared transform', () => {
    for (const transform of BENCH_TRANSFORMS) {
      const derived = benchColliderFor(transform);
      expect(derived.label).toBe(transform.id);
      expect(COLLIDERS.find((collider) => collider.label === transform.id)).toEqual(derived);
      expect(BENCH_COLLIDERS.find((collider) => collider.label === transform.id)).toEqual(derived);
    }
  });

  it('covers both café tabletops and their chair footprints', () => {
    const tables = [
      { x: -7.4, z: -1.6 },
      { x: -10.7, z: -0.9 },
    ] as const;

    for (const table of tables) {
      // Four tabletop rim points plus the two west-side probes from review.
      const probes = [
        { x: table.x - 0.72, z: table.z },
        { x: table.x + 0.72, z: table.z },
        { x: table.x, z: table.z - 0.72 },
        { x: table.x, z: table.z + 0.72 },
        { x: table.x - 0.6, z: table.z },
      ];
      for (const probe of probes) {
        expect(isWalkable(probe), `${table.x},${table.z} probe ${probe.x},${probe.z}`).toBe(false);
      }

      // The east chair sits at +0.92 with a 0.23 half-width.
      expect(isWalkable({ x: table.x + 1.15, z: table.z })).toBe(false);
      expect(isWalkable({ x: table.x + 0.92, z: table.z })).toBe(false);
    }

    // Explicit west-half regressions from the review.
    expect(isWalkable({ x: -8.0, z: -1.6 })).toBe(false);
    expect(isWalkable({ x: -11.3, z: -0.9 })).toBe(false);
  });

  it('slides along the café east wall instead of stopping in both directions', () => {
    const cafe = COLLIDERS.find((collider) => collider.label === 'cafe');
    expect(cafe).toBeDefined();
    if (!cafe) throw new Error('The cafe collider must exist');

    // Just outside the cafe's east wall. Moving west is blocked; moving south
    // along the wall remains walkable, so the z axis must still advance.
    const current = { x: cafe.maxX + PLAYER_RADIUS + 0.05, z: cafe.minZ + 2 };
    expect(isWalkable(current)).toBe(true);

    const next = moveWithCollision(current, -2, 1.5);
    expect(next.x).toBe(current.x);
    expect(next.z).toBe(current.z + 1.5);
  });
});

describe('seated-player collision helpers', () => {
  it('computes the distance from a point to a segment', () => {
    expect(segmentDistanceSq({ x: 0, z: 1 }, { x: -1, z: 0 }, { x: 1, z: 0 })).toBe(1);
    expect(segmentDistanceSq({ x: 3, z: 0 }, { x: -1, z: 0 }, { x: 1, z: 0 })).toBe(4);
    expect(segmentDistanceSq({ x: 0, z: 0 }, { x: 0, z: 0 }, { x: 0, z: 0 })).toBe(0);
  });

  it('rejects a step that enters a seated circle', () => {
    const seated = { x: 0, z: 0 };
    expect(stepEntersSeatedCircle({ x: -1, z: 0 }, { x: 1, z: 0 }, seated)).toBe(true);
    expect(stepEntersSeatedCircle({ x: -1, z: 0 }, { x: -0.9, z: 0 }, seated)).toBe(false);
  });

  it('blocks reverse crossing through a seated player from inside the circle', () => {
    const seated = { x: 0, z: 0 };
    const inside = { x: PLAYER_COLLISION_RADIUS * 0.4, z: 0 };

    expect(stepEntersSeatedCircle(inside, { x: -0.9, z: 0 }, seated)).toBe(true);
    expect(stepEntersSeatedCircle(inside, { x: 2, z: 0 }, seated)).toBe(false);
    expect(stepEntersSeatedCircle(inside, { x: inside.x, z: 0.2 }, seated)).toBe(false);
  });
});

describe('world geometry parameter', () => {
  it('defaults to the plaza so explicit plaza geometry is identical', () => {
    for (let x = -14; x <= 14; x += 0.7) {
      for (let z = -14; z <= 14; z += 0.7) {
        expect(isWalkable({ x, z }, PLAYER_RADIUS, PLAZA_GEOMETRY)).toBe(isWalkable({ x, z }));
      }
    }
    expect(clampToWorld({ x: 99, z: -99 }, PLAYER_RADIUS, PLAZA_GEOMETRY)).toEqual(
      clampToWorld({ x: 99, z: -99 }),
    );
  });

  it('applies another geometry instead of the plaza rules', () => {
    const room = {
      bounds: { minX: 0, maxX: 10, minZ: 0, maxZ: 10 },
      colliders: [{ minX: 4, maxX: 6, minZ: 4, maxZ: 6, label: 'pillar' }],
      benches: [],
      fountain: null,
    };
    expect(isWalkable({ x: 5, z: 5 }, PLAYER_RADIUS, room)).toBe(false);
    expect(isWalkable({ x: 1, z: 1 }, PLAYER_RADIUS, room)).toBe(true);
    // The plaza fountain is not part of this room.
    expect(isWalkable({ x: 0, z: 0.5 }, PLAYER_RADIUS, PLAZA_GEOMETRY)).toBe(false);
    expect(clampToWorld({ x: 99, z: 99 }, PLAYER_RADIUS, room)).toEqual({
      x: 10 - PLAYER_RADIUS,
      z: 10 - PLAYER_RADIUS,
    });
  });
});
