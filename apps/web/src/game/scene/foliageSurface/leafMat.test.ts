import { describe, expect, it } from 'vitest';
import { leafMatTexture } from './leafMat';
import { leafLayers, packMat, wrappedCentres } from './leafMatDrawing';
import { LEAF_MAT_MEAN, LEAF_MAT_SIDE as SIDE } from './leafMatSize';

describe('leafLayers', () => {
  it('lays the same leaves every time, all inside the mat', () => {
    const layers = leafLayers();
    expect(leafLayers()).toEqual(layers);
    for (const leaf of layers.flat()) {
      expect(leaf.cell).toBeLessThan(6);
      expect(Math.max(leaf.x, leaf.y)).toBeLessThan(SIDE);
      expect(Math.hypot(...leaf.lean)).toBeLessThan(1);
    }
  });
});

describe('wrappedCentres', () => {
  it('repeats a leaf on the other side of each edge that it crosses', () => {
    expect(wrappedCentres(256, 256, 60)).toEqual([[256, 256]]);
    expect(wrappedCentres(10, 256, 60)).toEqual([
      [10, 256],
      [522, 256],
    ]);
    expect(wrappedCentres(10, 505, 60)).toHaveLength(4);
  });
});

describe('packMat', () => {
  it('brings the brightness to one mean and keeps the lean of flat leaves', () => {
    const light = new Uint8ClampedArray(4 * 4 * 4).fill(60);
    const lean = new Uint8ClampedArray(4 * 4 * 4).fill(200);
    const pixels = packMat(light, lean, 4);
    expect(pixels[0]! / 255).toBeCloseTo(LEAF_MAT_MEAN, 1);
    expect([pixels[1], pixels[2]]).toEqual([200, 200]);
  });
});

describe('leafMatTexture', () => {
  it('is one shared texture that can be drawn before the photograph has loaded', () => {
    const texture = leafMatTexture();
    expect(leafMatTexture()).toBe(texture);
    // The size of the finished mat, so it never has to be made again on the GPU.
    expect(texture.image.width).toBe(SIDE);
    // Middle grey, leaning nowhere.
    expect([...(texture.image.data as Uint8Array).slice(-4)]).toEqual([128, 128, 128, 255]);
  });
});
