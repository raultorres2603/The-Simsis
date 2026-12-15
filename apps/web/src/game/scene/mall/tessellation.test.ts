import { describe, expect, it } from 'vitest';
import {
  MAX_CHORD_ERROR_PX,
  MAX_DEVICE_PIXELS_PER_METRE,
  adaptiveCornerSegments,
  adaptiveSides,
  roundness,
  sidesForChordError,
} from './geometryKit';

function chordErrorPx(radius: number, sides: number): number {
  return radius * MAX_DEVICE_PIXELS_PER_METRE * (1 - Math.cos(Math.PI / sides));
}

describe('adaptive mall tessellation (TASK-049)', () => {
  it('keeps the silhouette error under the bound at the closest zoom', () => {
    for (const radius of [0.01, 0.03, 0.05, 0.1, 0.2, 0.35, 0.5]) {
      const sides = sidesForChordError(radius);
      expect(sides % 2).toBe(0);
      expect(chordErrorPx(radius, sides)).toBeLessThanOrEqual(MAX_CHORD_ERROR_PX + 1e-9);
    }
  });

  it('never exceeds the tier count and leaves Low and Medium unchanged', () => {
    expect(adaptiveSides('ultra', 5)).toBe(roundness('ultra').sides);
    expect(adaptiveSides('high', 5)).toBe(roundness('high').sides);
    expect(adaptiveSides('ultra', 0.03)).toBeLessThan(roundness('ultra').sides);
    expect(adaptiveSides('low', 0.03)).toBe(roundness('low').sides);
    expect(adaptiveSides('medium', 0.03)).toBe(roundness('medium').sides);
  });

  it('caps rounded-box corners by the corner radius', () => {
    expect(adaptiveCornerSegments('ultra', 0.02)).toBe(2);
    expect(adaptiveCornerSegments('ultra', 1)).toBe(roundness('ultra').segments);
    expect(adaptiveCornerSegments('medium', 0.02)).toBe(roundness('medium').segments);
  });
});
