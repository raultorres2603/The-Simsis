import { describe, expect, it } from 'vitest';
import {
  GRAPHICS_SETTINGS,
  getGraphicsConfig,
  isGraphicsSetting,
  type GraphicsConfig,
  type GraphicsSetting,
} from './GraphicsConfig';

/** Expected table copied from spec §4.4.1; keep it independent of production code. */
const EXPECTED: Record<GraphicsSetting, GraphicsConfig> = {
  low: {
    shadowMapSize: 512,
    shadowType: 'hard',
    textureScale: 0.5,
    hdrEnabled: false,
    hdrResolution: '1k',
    ssao: 'off',
    bloom: 'off',
    vignette: 'off',
    pointLights: false,
    maxPointLights: 0,
    shadowCastingPointLights: 0,
    fogFar: 80,
    lodDistances: [10, 20],
    characterLodDistances: [0, 0],
    characterCountCap: 5,
    dprCap: 1.0,
    anisotropy: 1,
    postProcessing: false,
    targetFps: 30,
  },
  medium: {
    shadowMapSize: 1024,
    shadowType: 'pcf',
    textureScale: 1.0,
    hdrEnabled: true,
    hdrResolution: '1k',
    ssao: 'low',
    bloom: 'subtle',
    vignette: 'off',
    pointLights: false,
    maxPointLights: 0,
    shadowCastingPointLights: 0,
    fogFar: 100,
    lodDistances: [15, 30],
    characterLodDistances: [20, 35],
    characterCountCap: 10,
    dprCap: 1.5,
    anisotropy: 4,
    postProcessing: true,
    targetFps: 30,
  },
  high: {
    shadowMapSize: 2048,
    shadowType: 'pcf',
    textureScale: 1.0,
    hdrEnabled: true,
    hdrResolution: '2k',
    ssao: 'medium',
    bloom: 'medium',
    vignette: 'subtle',
    pointLights: true,
    maxPointLights: 4,
    shadowCastingPointLights: 0,
    fogFar: 115,
    lodDistances: [20, 40],
    characterLodDistances: [20, 35],
    characterCountCap: 15,
    dprCap: 1.75,
    anisotropy: 8,
    postProcessing: true,
    targetFps: 60,
  },
  ultra: {
    shadowMapSize: 4096,
    shadowType: 'pcss',
    textureScale: 1.0,
    hdrEnabled: true,
    hdrResolution: '2k',
    ssao: 'high',
    bloom: 'full',
    vignette: 'medium',
    pointLights: true,
    maxPointLights: 6,
    shadowCastingPointLights: 2,
    fogFar: 130,
    lodDistances: [25, 50],
    characterLodDistances: [25, 45],
    characterCountCap: 20,
    dprCap: 1.75,
    anisotropy: 16,
    postProcessing: true,
    targetFps: 60,
  },
};

describe('graphics config', () => {
  it('exposes the four quality tiers in ascending order', () => {
    expect(GRAPHICS_SETTINGS).toEqual(['low', 'medium', 'high', 'ultra']);
  });

  it('matches the spec table for every tier', () => {
    for (const setting of GRAPHICS_SETTINGS) {
      expect(getGraphicsConfig(setting)).toEqual(EXPECTED[setting]);
    }
  });

  it('returns frozen configs and frozen LOD tuples', () => {
    for (const setting of GRAPHICS_SETTINGS) {
      const config = getGraphicsConfig(setting);
      expect(Object.isFrozen(config)).toBe(true);
      expect(Object.isFrozen(config.lodDistances)).toBe(true);
      expect(Object.isFrozen(config.characterLodDistances)).toBe(true);
    }
  });

  it('validates persisted values before hydration', () => {
    for (const setting of GRAPHICS_SETTINGS) {
      expect(isGraphicsSetting(setting)).toBe(true);
    }
    expect(isGraphicsSetting('extreme')).toBe(false);
    expect(isGraphicsSetting(undefined)).toBe(false);
    expect(isGraphicsSetting(null)).toBe(false);
    expect(isGraphicsSetting(2)).toBe(false);
  });
});
