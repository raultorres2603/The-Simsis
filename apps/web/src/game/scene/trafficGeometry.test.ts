import { describe, expect, it } from 'vitest';
import {
  TRAFFIC_DEFINITIONS,
  TRAFFIC_PATH_HALF,
  TRAFFIC_PATH_LENGTH,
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
