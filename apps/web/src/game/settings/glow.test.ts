import { describe, expect, it } from 'vitest';
import { BLOOM_PRESETS } from './effectPresets';
import { HalfSizeBloomEffect } from './glow';

describe('HalfSizeBloomEffect', () => {
  it('looks for light and blurs it at half the size of the picture', () => {
    const { luminanceThreshold, intensity } = BLOOM_PRESETS.full;
    const glow = new HalfSizeBloomEffect(luminanceThreshold, intensity);
    glow.setSize(1801, 1125);
    const { width, height } = glow.luminancePass.texture.image as { width: number; height: number };
    expect([width, height]).toEqual([901, 563]);
    // The first step of the blur halves what it is given.
    expect(glow.texture.image).toMatchObject({ width: 451, height: 282 });
    expect(glow.luminanceMaterial.threshold).toBe(luminanceThreshold);
    expect(glow.intensity).toBe(intensity);
  });

  it('leaves white walls alone on every tier', () => {
    for (const preset of Object.values(BLOOM_PRESETS)) {
      expect(preset.luminanceThreshold).toBeGreaterThan(1);
    }
  });
});
