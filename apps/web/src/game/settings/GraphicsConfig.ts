/**
 * Per-quality-tier renderer configuration for TASK-003 Phase 3.4.
 *
 * Values follow the graphics settings table in
 * `docs/specs/TASK-003-visual-upgrade.md` §4.4.1. The returned objects are
 * frozen so a consumer cannot accidentally alter a shared tier at runtime.
 */

export type GraphicsSetting = 'low' | 'medium' | 'high' | 'ultra';

export interface GraphicsConfig {
  shadowMapSize: number;
  shadowType: 'hard' | 'pcf' | 'pcss';
  textureScale: number;
  hdrEnabled: boolean;
  hdrResolution: '1k' | '2k';
  ssao: 'off' | 'low' | 'medium' | 'high';
  bloom: 'off' | 'subtle' | 'medium' | 'full';
  vignette: 'off' | 'subtle' | 'medium';
  pointLights: boolean;
  maxPointLights: number;
  shadowCastingPointLights: number;
  fogFar: number;
  lodDistances: [number, number];
  characterLodDistances: [number, number];
  characterCountCap: number;
  dprCap: number;
  anisotropy: number;
  postProcessing: boolean;
  targetFps: number;
}

export const GRAPHICS_SETTINGS: readonly GraphicsSetting[] = ['low', 'medium', 'high', 'ultra'];

/** Frozen tuple so the shared config cannot be mutated through a consumer. */
function lodPair(near: number, far: number): [number, number] {
  return Object.freeze([near, far]) as [number, number];
}

const LOW: GraphicsConfig = Object.freeze({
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
  lodDistances: lodPair(10, 20),
  // Capsule only: both thresholds at zero force the lowest character level.
  characterLodDistances: lodPair(0, 0),
  characterCountCap: 5,
  dprCap: 1.0,
  anisotropy: 1,
  postProcessing: false,
  targetFps: 30,
});

const MEDIUM: GraphicsConfig = Object.freeze({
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
  lodDistances: lodPair(15, 30),
  characterLodDistances: lodPair(20, 35),
  characterCountCap: 10,
  dprCap: 1.5,
  anisotropy: 4,
  postProcessing: true,
  targetFps: 30,
});

const HIGH: GraphicsConfig = Object.freeze({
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
  lodDistances: lodPair(20, 40),
  characterLodDistances: lodPair(20, 35),
  characterCountCap: 15,
  dprCap: 1.75,
  anisotropy: 8,
  postProcessing: true,
  targetFps: 60,
});

const ULTRA: GraphicsConfig = Object.freeze({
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
  lodDistances: lodPair(25, 50),
  characterLodDistances: lodPair(25, 45),
  characterCountCap: 20,
  dprCap: 1.75,
  anisotropy: 16,
  postProcessing: true,
  targetFps: 60,
});

const CONFIGS: Record<GraphicsSetting, GraphicsConfig> = {
  low: LOW,
  medium: MEDIUM,
  high: HIGH,
  ultra: ULTRA,
};

export function getGraphicsConfig(setting: GraphicsSetting): GraphicsConfig {
  return CONFIGS[setting];
}

export function isGraphicsSetting(value: unknown): value is GraphicsSetting {
  return typeof value === 'string' && (GRAPHICS_SETTINGS as readonly string[]).includes(value);
}
