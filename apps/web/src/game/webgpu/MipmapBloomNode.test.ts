import { BlendFunction } from 'postprocessing';
import { describe, expect, it } from 'vitest';
import { HalfSizeBloomEffect } from '../settings/glow';
import {
  BLOOM_LEVELS,
  BLOOM_SMOOTHING,
  BLOOM_SPREAD,
  DOWNSAMPLE_TAPS,
  UPSAMPLE_TAPS,
  mipmapSizes,
} from './MipmapBloomNode';

const total = (taps: readonly (readonly [number, number, number])[]): number =>
  taps.reduce((sum, [, , weight]) => sum + weight, 0);

describe('mipmap bloom kernels', () => {
  // Three's own BloomNode adds about three times the light, which put a haze
  // over everything next to a bright wall.
  it('neither adds nor removes light', () => {
    expect(total(DOWNSAMPLE_TAPS)).toBeCloseTo(1, 3);
    expect(total(UPSAMPLE_TAPS)).toBeCloseTo(1, 10);
  });

  it('is symmetric, so the glow does not drift', () => {
    for (const taps of [DOWNSAMPLE_TAPS, UPSAMPLE_TAPS]) {
      expect(taps.reduce((sum, [x, , weight]) => sum + x * weight, 0)).toBeCloseTo(0, 10);
      expect(taps.reduce((sum, [, y, weight]) => sum + y * weight, 0)).toBeCloseTo(0, 10);
    }
  });
});

describe('parity with the WebGL bloom effect', () => {
  const effect = new HalfSizeBloomEffect(1.2, 0.3);

  it('uses the defaults the composer runs with', () => {
    expect(effect.mipmapBlurPass.levels).toBe(BLOOM_LEVELS);
    expect(effect.mipmapBlurPass.radius).toBe(BLOOM_SPREAD);
    expect(effect.luminanceMaterial.smoothing).toBe(BLOOM_SMOOTHING);
    expect(effect.blendMode.blendFunction).toBe(BlendFunction.SCREEN);
  });

  it('uses the same buffer sizes, also for odd and tiny canvases', () => {
    for (const [width, height] of [
      [1440, 900],
      [391, 845],
      [3, 1],
    ] as const) {
      effect.mipmapBlurPass.setSize(width, height);
      const pass = effect.mipmapBlurPass as unknown as {
        downsamplingMipmaps: { width: number; height: number }[];
      };
      expect(mipmapSizes(width, height)).toEqual(
        pass.downsamplingMipmaps.map((mipmap) => [mipmap.width, mipmap.height]),
      );
    }
  });
});
