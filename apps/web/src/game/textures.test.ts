import { describe, expect, it } from 'vitest';
import { createWaterTexture, waterCaustics } from './textures';

const mean = (values: Iterable<number>) => {
  const all = [...values];
  return all.reduce((sum, value) => sum + value, 0) / all.length;
};

describe('waterCaustics', () => {
  it('spreads the light evenly under still water', () => {
    const light = waterCaustics(new Float32Array(16 * 16).fill(0.5), 16);
    for (const part of light) expect(part).toBeCloseTo(0.25);
  });

  it('gathers light under a crest without making any', () => {
    const size = 32;
    const height = new Float32Array(size * size).map(
      (_, index) => 1.5 * Math.cos(((index % size) / size) * Math.PI * 2),
    );
    const light = waterCaustics(height, size);
    expect(light[0]!).toBeGreaterThan(light[size / 2]! * 1.5);
    expect(mean(light)).toBeCloseTo(0.25, 2);
  });
});

describe('createWaterTexture', () => {
  it('holds the normal of the waves and the net of light on the bottom', () => {
    const texture = createWaterTexture(64);
    const pixels = texture.image.data as Uint8Array;
    const channel = (offset: number) => pixels.filter((_, index) => index % 4 === offset);
    // On average the water is flat.
    expect(mean(channel(0)) / 255).toBeCloseTo(0.5, 1);
    expect(mean(channel(1)) / 255).toBeCloseTo(0.5, 1);
    expect(Math.min(...channel(2))).toBeGreaterThan(127);
    expect(Math.max(...channel(3))).toBeGreaterThan(Math.min(...channel(3)) + 60);
  });
});
