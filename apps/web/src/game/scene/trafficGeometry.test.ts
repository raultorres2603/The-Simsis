import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import {
  TRAFFIC_BATCH_KEYS,
  TRAFFIC_DEFINITIONS,
  TRAFFIC_SHADOW_CASTERS,
  TRAFFIC_TRIANGLE_CAPS,
  TRAFFIC_PATH_HALF,
  TRAFFIC_PATH_LENGTH,
  createTrafficGeometry,
  createTrafficMaterials,
  sampleTrafficSnapshot,
  sampleTrafficTransform,
  trafficProgress,
} from './trafficGeometry';

const BLUE = TRAFFIC_DEFINITIONS[0]!;
const CORAL = TRAFFIC_DEFINITIONS[1]!;
const GOLD = TRAFFIC_DEFINITIONS[2]!;
const SAGE = TRAFFIC_DEFINITIONS[3]!;

describe('traffic motion', () => {
  it('preserves the four legacy lane definitions and paint colors', () => {
    expect(TRAFFIC_DEFINITIONS).toHaveLength(4);
    expect(TRAFFIC_DEFINITIONS.map((definition) => definition.color)).toEqual([
      '#5e8fb7',
      '#c96f5b',
      '#d6b45e',
      '#7a9e7e',
    ]);
    expect(TRAFFIC_DEFINITIONS.map((definition) => definition.lane)).toEqual([
      17.6, 20.8, 17.6, 20.8,
    ]);
    expect(TRAFFIC_DEFINITIONS.map((definition) => definition.axis)).toEqual(['x', 'x', 'z', 'z']);
    expect(TRAFFIC_DEFINITIONS.map((definition) => definition.direction)).toEqual([1, -1, 1, -1]);
    expect(TRAFFIC_DEFINITIONS.map((definition) => definition.speed)).toEqual([3.6, 2.9, 3.2, 3.4]);
    expect(TRAFFIC_DEFINITIONS.map((definition) => definition.offset)).toEqual([14, 42, 30, 5]);
    expect(TRAFFIC_PATH_LENGTH).toBe(74);
    expect(TRAFFIC_PATH_HALF).toBe(37);
  });

  it('matches the legacy progress formula at fixed samples', () => {
    expect(trafficProgress(BLUE, 0)).toBe(-23);
    expect(trafficProgress(BLUE, 5)).toBe(-5);
    expect(trafficProgress(CORAL, 0)).toBe(5);
    expect(trafficProgress(GOLD, 0)).toBe(-7);
    expect(trafficProgress(SAGE, 0)).toBe(-32);
  });

  it('wraps at exactly 74 world units with the legacy loop reset', () => {
    // 3.6 * (50 / 3) + 14 = 74 -> one full lap: phase resets from +37 to -37.
    const beforeWrap = sampleTrafficTransform(BLUE, 50 / 3 - 1e-9);
    const atWrap = sampleTrafficTransform(BLUE, 50 / 3);
    expect(beforeWrap.x).toBeCloseTo(TRAFFIC_PATH_HALF, 6);
    expect(beforeWrap.x).toBeLessThan(TRAFFIC_PATH_HALF);
    expect(atWrap.x).toBeCloseTo(-TRAFFIC_PATH_HALF, 6);
    // 3.6 * (134 / 3.6) + 14 = 148 -> two laps, same phase.
    const twoLaps = sampleTrafficTransform(BLUE, 134 / 3.6);
    expect(twoLaps.x).toBeCloseTo(-TRAFFIC_PATH_HALF, 6);
    expect(twoLaps.z).toBe(atWrap.z);
  });

  it('maps axis X cars along X at their lane Z', () => {
    expect(sampleTrafficTransform(BLUE, 0)).toEqual({
      x: -23,
      y: 0,
      z: 17.6,
      rotationY: 0,
    });
    expect(sampleTrafficTransform(CORAL, 0)).toEqual({
      x: -5,
      y: 0,
      z: 20.8,
      rotationY: Math.PI,
    });
  });

  it('maps axis Z cars along Z at their lane X', () => {
    expect(sampleTrafficTransform(GOLD, 0)).toEqual({
      x: 17.6,
      y: 0,
      z: -7,
      rotationY: -Math.PI / 2,
    });
    expect(sampleTrafficTransform(SAGE, 0)).toEqual({
      x: 20.8,
      y: 0,
      z: 32,
      rotationY: Math.PI / 2,
    });
  });

  it('keeps every car inside the 74-unit loop for a long clock sample', () => {
    for (let step = 0; step < 400; step += 1) {
      const elapsed = step * 0.731;
      for (const definition of TRAFFIC_DEFINITIONS) {
        const transform = sampleTrafficTransform(definition, elapsed);
        expect(Number.isFinite(transform.x)).toBe(true);
        expect(Number.isFinite(transform.z)).toBe(true);
        const laneCoordinate = definition.axis === 'x' ? transform.z : transform.x;
        expect(laneCoordinate).toBe(definition.lane);
        const travel = definition.axis === 'x' ? transform.x : transform.z;
        expect(travel).toBeGreaterThanOrEqual(-TRAFFIC_PATH_HALF);
        expect(travel).toBeLessThan(TRAFFIC_PATH_HALF);
      }
    }
  });

  it('exposes the four transforms for screenshot alignment', () => {
    const snapshot = sampleTrafficSnapshot(12.5);
    expect(snapshot).toHaveLength(4);
    expect(snapshot.map((entry) => entry.id)).toEqual(['blue', 'coral', 'gold', 'sage']);
    for (const entry of snapshot) {
      expect(typeof entry.x).toBe('number');
      expect(typeof entry.z).toBe('number');
      expect(Number.isFinite(entry.rotationY)).toBe(true);
    }
    expect(snapshot[0]).toMatchObject({ color: '#5e8fb7' });
  });
});

describe('traffic car geometry', () => {
  it('builds exactly six merged batches with finite attributes', () => {
    const geometry = createTrafficGeometry('high');
    try {
      const batches = TRAFFIC_BATCH_KEYS.map((key) => geometry[key]);
      expect(batches).toHaveLength(6);
      for (const batch of batches) {
        expect(batch).toBeInstanceOf(THREE.BufferGeometry);
        expect(batch.getAttribute('position')).toBeDefined();
        expect(batch.getAttribute('normal')).toBeDefined();
        expect(batch.getAttribute('uv')).toBeDefined();
        expect(batch.getAttribute('position').count).toBeGreaterThan(0);
        expect(batch.getAttribute('position').count % 3).toBe(0);
        for (const value of batch.getAttribute('position').array) {
          expect(Number.isFinite(value)).toBe(true);
        }
        expect(batch.boundingBox).not.toBeNull();
      }
    } finally {
      geometry.dispose();
    }
  });

  it('keeps every tier inside its per-car triangle cap', () => {
    for (const tier of ['low', 'medium', 'high', 'ultra'] as const) {
      const geometry = createTrafficGeometry(tier);
      try {
        expect(geometry.totalTriangles).toBeGreaterThan(0);
        expect(geometry.totalTriangles).toBeLessThanOrEqual(TRAFFIC_TRIANGLE_CAPS[tier]);
        expect(geometry.totalTriangles).toBe(
          Object.values(geometry.triangles).reduce((total, count) => total + count, 0),
        );
      } finally {
        geometry.dispose();
      }
    }
  });

  it('is deterministic across factory calls', () => {
    const first = createTrafficGeometry('medium');
    const second = createTrafficGeometry('medium');
    try {
      expect(first.totalTriangles).toBe(second.totalTriangles);
      expect(first.triangles).toEqual(second.triangles);
    } finally {
      first.dispose();
      second.dispose();
    }
  });

  it('adds bevel detail on Medium+ and spokes only above Low', () => {
    const low = createTrafficGeometry('low');
    const medium = createTrafficGeometry('medium');
    try {
      expect(medium.triangles.paint).toBeGreaterThan(low.triangles.paint);
      expect(medium.triangles.chrome).toBeGreaterThan(low.triangles.chrome);
      // Low keeps four rims: 4 rims x 12 segments x 4 triangles.
      expect(low.triangles.chrome).toBe(4 * 12 * 4);
      // Medium+ adds five spokes per wheel.
      expect(medium.triangles.chrome - low.triangles.chrome).toBe(4 * 5 * 12);
    } finally {
      low.dispose();
      medium.dispose();
    }
  });

  it('covers the authored car bounds and keeps the wheels on the ground plane', () => {
    const geometry = createTrafficGeometry('high');
    try {
      const paint = geometry.paint.boundingBox;
      const dark = geometry.dark.boundingBox;
      const chrome = geometry.chrome.boundingBox;
      expect(paint).not.toBeNull();
      expect(dark).not.toBeNull();
      expect(chrome).not.toBeNull();
      if (!paint || !dark || !chrome) return;
      // Shaped body with mirrors: about 2.5 long, 1.22 wide including mirrors.
      expect(paint.max.x - paint.min.x).toBeGreaterThan(2.3);
      expect(paint.max.z - paint.min.z).toBeGreaterThan(1.1);
      expect(paint.max.y).toBeGreaterThan(1.1);
      // Wheels: radius 0.245 around y=0.28 -> bottom at 0.035, top at 0.525.
      expect(dark.min.y).toBeGreaterThan(0);
      expect(dark.min.y).toBeLessThan(0.05);
      expect(chrome.min.y).toBeCloseTo(0.28 - 0.135, 3);
    } finally {
      geometry.dispose();
    }
  });

  it('defines six material batches with the approved light and glass values', () => {
    const materials = createTrafficMaterials();
    try {
      expect(TRAFFIC_BATCH_KEYS).toEqual([
        'paint',
        'glazing',
        'dark',
        'chrome',
        'headlights',
        'taillights',
      ]);
      expect(materials.glazing.transparent).toBe(false);
      expect(materials.glazing.roughness).toBeCloseTo(0.18, 6);
      expect(materials.glazing.metalness).toBeCloseTo(0.2, 6);
      expect(materials.headlights.emissiveIntensity).toBeLessThanOrEqual(0.8);
      expect(materials.taillights.emissiveIntensity).toBeLessThanOrEqual(0.5);
      expect(`#${materials.dark.color.getHexString()}`).toBe('#2f3338');
      expect(`#${materials.chrome.color.getHexString()}`).toBe('#b6b9bc');
    } finally {
      materials.dispose();
    }
  });

  it('casts car shadows only from the painted body batch', () => {
    expect(TRAFFIC_SHADOW_CASTERS.paint).toBe(true);
    for (const key of TRAFFIC_BATCH_KEYS.filter((batch) => batch !== 'paint')) {
      expect(TRAFFIC_SHADOW_CASTERS[key]).toBe(false);
    }
  });
});
