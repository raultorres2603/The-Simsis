import { describe, expect, it } from 'vitest';
import { resolveEffectSettings } from './effectPresets';

const ULTRA = {
  composerMultisampling: 4,
  ssao: 'high',
  ssaoResolutionScale: 1,
  bloom: 'full',
  vignette: 'medium',
  smaa: false,
} as const;

describe('resolveEffectSettings', () => {
  it('keeps every stage and its preset on a full tier', () => {
    expect(resolveEffectSettings(ULTRA)).toEqual({
      samples: 4,
      bloom: 'full',
      ssao: 'high',
      ssaoScale: 1,
      vignette: 'medium',
      smaa: false,
    });
  });

  it('drops the stages a tier turns off', () => {
    const settings = resolveEffectSettings({
      ...ULTRA,
      ssao: 'off',
      bloom: 'off',
      vignette: 'off',
      ssaoResolutionScale: 0.5,
    });
    expect(settings).toMatchObject({ bloom: null, ssao: null, vignette: null });
    // The scale only matters with SSAO; a fixed value avoids pipeline rebuilds.
    expect(settings.ssaoScale).toBe(1);
  });

  it('runs SSAO at the configured scale, never above full resolution', () => {
    expect(resolveEffectSettings({ ...ULTRA, ssaoResolutionScale: 0.5 }).ssaoScale).toBe(0.5);
    expect(resolveEffectSettings({ ...ULTRA, ssaoResolutionScale: 2 }).ssaoScale).toBe(1);
  });
});
