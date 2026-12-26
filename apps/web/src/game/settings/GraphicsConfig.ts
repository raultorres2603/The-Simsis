/**
 * Per-quality-tier renderer configuration.
 *
 * Values follow the TASK-005 performance retune table in
 * `docs/specs/TASK-005-performance-optimization.md` §4.1. The returned objects
 * are frozen so a consumer cannot accidentally alter a shared tier at runtime.
 *
 * Key changes from TASK-003:
 * - DPR caps reduced to 1.0/1.25/1.5/1.5.
 * - Composer MSAA removed (0) on Medium/High/Ultra; canvas `antialias` covers Low.
 * - SSAO sample counts halved: medium 8, high 16.
 * - Ultra shadow map 4096 → 2048, shadow type pcss → pcf.
 * - Point-light shadow casters 2 → 0; maxPointLights 6 → 4 on Ultra.
 * - Character LOD distances tightened: 16/30, 18/32, 22/40.
 * - Anisotropy reduced: 2/4/8.
 *
 * TASK-043 (photoreal environments): `textureScale` now doubles as the texture
 * resolution selector (see `resolutionForTextureScale`): 0.5 = 512 set (Low),
 * 1 = 1K set (Medium), 2 = 2K set (High, Ultra). Procedural canvas textures
 * scale with it as well. Ultra raises anisotropy to 16.
 *
 * TASK-083: ambient occlusion runs at half resolution on every tier that has it
 * (`ssaoResolutionScale: 0.5`), and those tiers smooth edges with SMAA.
 *
 * TASK-058: High and Ultra render one planar reflection per map
 * (`planarReflectionSize`); Ultra also lets the polished mall floors sample it.
 */

export type GraphicsSetting = 'low' | 'medium' | 'high' | 'ultra';

/**
 * Graphics adapter preference. WebGL2 cannot enumerate or force a physical GPU;
 * `powerPreference` is a hint. The detected renderer string (see
 * `rendererInfo.ts`) is the only evidence of what the browser chose.
 */
export type GraphicsAdapterPreference = 'auto' | 'discrete' | 'integrated';

/**
 * How physically based the surfaces of a scene are.
 * - `basic`: flat-lit stylized materials (Low). Cheapest, readable.
 * - `standard`: PBR roughness/metalness with weave and grain detail (Medium).
 * - `physical`: clearcoat floors, glass, sheen fabric, env reflections (High, Ultra).
 */
export type MaterialQuality = 'basic' | 'standard' | 'physical';

/** How much clutter and small detail a scene places. Ascending cost. */
export type DetailLevel = 'low' | 'medium' | 'high' | 'ultra';

export interface GraphicsConfig {
  /** Surface realism: stylized on Low, photographic-style on High and Ultra. */
  materialQuality: MaterialQuality;
  /** Amount of small props, foliage density and furniture parts. */
  detail: DetailLevel;
  shadowMapSize: number;
  shadowType: 'hard' | 'pcf';
  /**
   * Texture resolution selector: 0.5 = 512 set, 1 = 1K set, 2 = 2K set. Also
   * scales procedural canvas textures (512 px x scale).
   */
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
  composerMultisampling: number;
  /**
   * Smooths edges in the finished picture (TASK-083). The canvas does it by itself only when the
   * scene is drawn straight to it, which is what Low does; with post-processing nothing did.
   */
  smaa: boolean;
  /**
   * Resolution of the ambient occlusion relative to the picture. The mean of 4 x 4 blocks that
   * takes its grain away is weighted by depth (`contactOcclusion.ts`). Ignored when it is off.
   */
  ssaoResolutionScale: number;
  postProcessing: boolean;
  /**
   * Bakes static plaza props into one draw per material and ground cell
   * (TASK-049). Off on Low: with no shadow, SSAO or composer pass a saved draw
   * is worth least there, and the matched benchmark measured Low about 5%
   * slower with the bake (larger batches lose the front-to-back sort and
   * per-part culling on a fill-bound iGPU).
   */
  staticMerge: boolean;
  /**
   * Longest side, in pixels, of the planar reflection target (TASK-058). 0
   * turns the planar pass off; surfaces then keep environment reflections.
   */
  planarReflectionSize: number;
  /** Frames between planar reflection updates (1 = every frame). */
  planarReflectionInterval: number;
  /** Polished mall floors also sample the planar reflection (needs a size above 0). */
  planarFloors: boolean;
  /** Stationary-camera interval for the mall's floor pass. */
  planarFloorReflectionInterval?: number;
  targetFps: number;
}

export const GRAPHICS_SETTINGS: readonly GraphicsSetting[] = ['low', 'medium', 'high', 'ultra'];

export const GRAPHICS_ADAPTER_PREFERENCES: readonly GraphicsAdapterPreference[] = [
  'auto',
  'discrete',
  'integrated',
];

/** Frozen tuple so the shared config cannot be mutated through a consumer. */
function lodPair(near: number, far: number): [number, number] {
  return Object.freeze([near, far]) as [number, number];
}

const LOW: GraphicsConfig = Object.freeze({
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
  lodDistances: lodPair(10, 20),
  // Capsule only: both thresholds at zero force the lowest character level.
  characterLodDistances: lodPair(0, 0),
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
});

const MEDIUM: GraphicsConfig = Object.freeze({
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
  lodDistances: lodPair(15, 30),
  characterLodDistances: lodPair(16, 30),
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
});

const HIGH: GraphicsConfig = Object.freeze({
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
  lodDistances: lodPair(20, 40),
  characterLodDistances: lodPair(18, 32),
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
});

const ULTRA: GraphicsConfig = Object.freeze({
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
  lodDistances: lodPair(25, 50),
  characterLodDistances: lodPair(22, 40),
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

/**
 * Validates a persisted adapter preference value. Only the three declared
 * strings are accepted; any other input falls back to `'auto'`.
 */
export function isGraphicsAdapterPreference(value: unknown): value is GraphicsAdapterPreference {
  return (
    typeof value === 'string' && (GRAPHICS_ADAPTER_PREFERENCES as readonly string[]).includes(value)
  );
}

/**
 * Maps a user adapter preference to a WebGL `powerPreference` hint.
 * `auto` and `discrete` both request `high-performance`; `integrated` requests
 * `low-power`. This is a hint only — the browser and OS may ignore it.
 */
export function getAdapterPowerPreference(
  preference: GraphicsAdapterPreference,
): 'high-performance' | 'low-power' {
  if (preference === 'integrated') return 'low-power';
  return 'high-performance';
}
