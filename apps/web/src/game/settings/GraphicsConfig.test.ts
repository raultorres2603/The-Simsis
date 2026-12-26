import { describe, expect, it } from 'vitest';
import {
  GRAPHICS_ADAPTER_PREFERENCES,
  GRAPHICS_SETTINGS,
  getAdapterPowerPreference,
  getGraphicsConfig,
  isGraphicsAdapterPreference,
  isGraphicsSetting,
  type GraphicsAdapterPreference,
  type GraphicsConfig,
  type GraphicsSetting,
} from './GraphicsConfig';

/** Expected table from TASK-005 §4.1; keep it independent of production code. */
const EXPECTED: Record<GraphicsSetting, GraphicsConfig> = {
  low: {
    materialQuality: 'basic',
    detail: 'low',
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
    composerMultisampling: 4,
    smaa: false,
    ssaoResolutionScale: 1,
    postProcessing: false,
    staticMerge: false,
    planarReflectionSize: 0,
    planarReflectionInterval: 1,
    planarFloors: false,
    targetFps: 30,
  },
  medium: {
    materialQuality: 'standard',
    detail: 'medium',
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
    characterLodDistances: [16, 30],
    characterCountCap: 10,
    dprCap: 1.25,
    anisotropy: 2,
    composerMultisampling: 0,
    smaa: true,
    ssaoResolutionScale: 0.5,
    postProcessing: true,
    staticMerge: true,
    planarReflectionSize: 0,
    planarReflectionInterval: 1,
    planarFloors: false,
    targetFps: 30,
  },
  high: {
    materialQuality: 'physical',
    detail: 'high',
    shadowMapSize: 2048,
    shadowType: 'pcf',
    textureScale: 2.0,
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
    characterLodDistances: [18, 32],
    characterCountCap: 15,
    dprCap: 1.5,
    anisotropy: 4,
    composerMultisampling: 0,
    smaa: true,
    ssaoResolutionScale: 0.5,
    postProcessing: true,
    staticMerge: true,
    planarReflectionSize: 256,
    planarReflectionInterval: 1,
    planarFloors: false,
    targetFps: 60,
  },
  ultra: {
    materialQuality: 'physical',
    detail: 'ultra',
    shadowMapSize: 2048,
    shadowType: 'pcf',
    textureScale: 2.0,
    hdrEnabled: true,
    hdrResolution: '2k',
    ssao: 'high',
    bloom: 'full',
    vignette: 'medium',
    pointLights: true,
    maxPointLights: 4,
    shadowCastingPointLights: 0,
    fogFar: 130,
    lodDistances: [25, 50],
    characterLodDistances: [22, 40],
    characterCountCap: 20,
    dprCap: 1.5,
    anisotropy: 16,
    composerMultisampling: 0,
    smaa: true,
    ssaoResolutionScale: 0.5,
    postProcessing: true,
    staticMerge: true,
    planarReflectionSize: 512,
    planarReflectionInterval: 1,
    planarFloors: true,
    planarFloorReflectionInterval: 2,
    targetFps: 60,
  },
};

describe('graphics config', () => {
  it('exposes the four quality tiers in ascending order', () => {
    expect(GRAPHICS_SETTINGS).toEqual(['low', 'medium', 'high', 'ultra']);
  });

  it('matches the TASK-005 spec table for every tier', () => {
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

  it('uses the TASK-005 DPR caps 1.0 / 1.25 / 1.5 / 1.5', () => {
    expect(getGraphicsConfig('low').dprCap).toBe(1.0);
    expect(getGraphicsConfig('medium').dprCap).toBe(1.25);
    expect(getGraphicsConfig('high').dprCap).toBe(1.5);
    expect(getGraphicsConfig('ultra').dprCap).toBe(1.5);
  });

  it('removes composer MSAA on Medium/High/Ultra (canvas antialias covers Low)', () => {
    expect(getGraphicsConfig('low').composerMultisampling).toBe(4);
    expect(getGraphicsConfig('medium').composerMultisampling).toBe(0);
    expect(getGraphicsConfig('high').composerMultisampling).toBe(0);
    expect(getGraphicsConfig('ultra').composerMultisampling).toBe(0);
  });

  it('bakes static plaza props on Medium and above only (TASK-049)', () => {
    expect(GRAPHICS_SETTINGS.map((setting) => getGraphicsConfig(setting).staticMerge)).toEqual([
      false,
      true,
      true,
      true,
    ]);
  });

  it('runs ambient occlusion at half resolution wherever it runs (TASK-083)', () => {
    for (const setting of ['medium', 'high', 'ultra'] as const) {
      expect(getGraphicsConfig(setting).ssaoResolutionScale).toBe(0.5);
    }
  });

  it('smooths edges on every tier: the canvas on Low, SMAA after the effects on the rest', () => {
    expect(GRAPHICS_SETTINGS.map((setting) => getGraphicsConfig(setting).smaa)).toEqual([
      false,
      true,
      true,
      true,
    ]);
    expect(getGraphicsConfig('low').postProcessing).toBe(false);
  });

  it('renders planar reflections on High and Ultra only, and floors on Ultra only (TASK-058)', () => {
    expect(
      GRAPHICS_SETTINGS.map((setting) => getGraphicsConfig(setting).planarReflectionSize),
    ).toEqual([0, 0, 256, 512]);
    expect(
      GRAPHICS_SETTINGS.map((setting) => getGraphicsConfig(setting).planarReflectionInterval),
    ).toEqual([1, 1, 1, 1]);
    expect(GRAPHICS_SETTINGS.map((setting) => getGraphicsConfig(setting).planarFloors)).toEqual([
      false,
      false,
      false,
      true,
    ]);
  });

  it('disables point-light shadow casters on every tier', () => {
    for (const setting of GRAPHICS_SETTINGS) {
      expect(getGraphicsConfig(setting).shadowCastingPointLights).toBe(0);
    }
  });

  it('adapts realism to the tier: stylized on Low, physically based on High and Ultra', () => {
    expect(getGraphicsConfig('low').materialQuality).toBe('basic');
    expect(getGraphicsConfig('medium').materialQuality).toBe('standard');
    expect(getGraphicsConfig('high').materialQuality).toBe('physical');
    expect(getGraphicsConfig('ultra').materialQuality).toBe('physical');
    expect(GRAPHICS_SETTINGS.map((setting) => getGraphicsConfig(setting).detail)).toEqual([
      'low',
      'medium',
      'high',
      'ultra',
    ]);
  });

  it('uses pcf shadows on Ultra (pcss removed)', () => {
    expect(getGraphicsConfig('ultra').shadowType).toBe('pcf');
    expect(getGraphicsConfig('ultra').shadowMapSize).toBe(2048);
  });
});

describe('graphics adapter preference', () => {
  it('exposes the three adapter values in order', () => {
    expect(GRAPHICS_ADAPTER_PREFERENCES).toEqual(['auto', 'discrete', 'integrated']);
  });

  it('validates accepted adapter values', () => {
    for (const pref of GRAPHICS_ADAPTER_PREFERENCES) {
      expect(isGraphicsAdapterPreference(pref)).toBe(true);
    }
  });

  it('rejects invalid adapter values', () => {
    expect(isGraphicsAdapterPreference('turbo')).toBe(false);
    expect(isGraphicsAdapterPreference('')).toBe(false);
    expect(isGraphicsAdapterPreference(undefined)).toBe(false);
    expect(isGraphicsAdapterPreference(null)).toBe(false);
    expect(isGraphicsAdapterPreference(42)).toBe(false);
    expect(isGraphicsAdapterPreference({})).toBe(false);
  });

  it('maps auto and discrete to high-performance', () => {
    expect(getAdapterPowerPreference('auto')).toBe('high-performance');
    expect(getAdapterPowerPreference('discrete')).toBe('high-performance');
  });

  it('maps integrated to low-power', () => {
    expect(getAdapterPowerPreference('integrated')).toBe('low-power');
  });

  it('accepts only the declared adapter types', () => {
    const typed: GraphicsAdapterPreference = 'auto';
    expect(getAdapterPowerPreference(typed)).toBe('high-performance');
  });
});
