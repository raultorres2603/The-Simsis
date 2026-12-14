import { describe, expect, it } from 'vitest';
import { clothPatternValue, getClothPattern, getGrainNormal, getWeaveNormal } from './surfaceMaps';

describe('surface maps', () => {
  it('builds unit-length tiling normal maps that are not flat', () => {
    for (const texture of [getWeaveNormal(), getGrainNormal()]) {
      const data = texture.image.data as Uint8Array;
      let minX = 255;
      let maxX = 0;
      for (let index = 0; index < data.length; index += 4) {
        const x = (data[index]! / 255) * 2 - 1;
        const y = (data[index + 1]! / 255) * 2 - 1;
        const z = (data[index + 2]! / 255) * 2 - 1;
        expect(Math.hypot(x, y, z)).toBeGreaterThan(0.95);
        expect(Math.hypot(x, y, z)).toBeLessThan(1.05);
        minX = Math.min(minX, data[index]!);
        maxX = Math.max(maxX, data[index]!);
      }
      expect(maxX - minX).toBeGreaterThan(20);
    }
  });

  it('shares each texture', () => {
    expect(getWeaveNormal()).toBe(getWeaveNormal());
    expect(getClothPattern('plaid')).toBe(getClothPattern('plaid'));
  });

  it('keeps every pattern a darkening multiply map with visible variation', () => {
    for (const pattern of ['stripes', 'checker', 'plaid', 'dots', 'splatter'] as const) {
      let low = 1;
      let high = 0;
      for (let y = 0; y < 128; y += 3) {
        for (let x = 0; x < 128; x += 3) {
          const value = clothPatternValue(pattern, x, y);
          expect(value).toBeGreaterThanOrEqual(0.7);
          expect(value).toBeLessThanOrEqual(1);
          low = Math.min(low, value);
          high = Math.max(high, value);
        }
      }
      expect(high - low, pattern).toBeGreaterThan(0.1);
    }
  });
});
