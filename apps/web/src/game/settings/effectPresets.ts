/**
 * Per-tier post-processing values shared by the WebGL composer
 * (`GraphicsEffects.tsx`) and the WebGPU pipeline
 * (`webgpu/GraphicsEffectsWebGPU.tsx`). Plain data only, so neither bundle
 * pulls in the other back end.
 */
import type { GraphicsConfig } from './GraphicsConfig';

/**
 * Only what shines by itself glows (TASK-083). A white wall in the sun reaches about 1 before tone
 * mapping, so the threshold is over it: lamps, signs, sparkles on water and polished metal pass.
 */
const GLOW_THRESHOLD = 1.2;

export const BLOOM_PRESETS = {
  subtle: { luminanceThreshold: GLOW_THRESHOLD, intensity: 0.2 },
  medium: { luminanceThreshold: GLOW_THRESHOLD, intensity: 0.28 },
  full: { luminanceThreshold: GLOW_THRESHOLD, intensity: 0.35 },
} as const;

export type BloomPreset = (typeof BLOOM_PRESETS)[keyof typeof BLOOM_PRESETS];

/** Contact shadows (`contactOcclusion.ts`): reads of the depth for each pixel, and how dark. */
export const SSAO_PRESETS = {
  low: { reads: 6, strength: 1.6 },
  medium: { reads: 6, strength: 2 },
  high: { reads: 10, strength: 2 },
} as const;

/** The same in every tier, in metres. */
export const CONTACT_OCCLUSION = {
  /** Around a point, how far something can shade it. */
  reach: 1,
  /** Over a surface before something counts, against stripes on flat ground. */
  bias: 0.012,
  /** In depth, where a neighbour counts half as much in the mean. */
  depthTolerance: 0.12,
} as const;

export const VIGNETTE_PRESETS = {
  subtle: { offset: 0.3, darkness: 0.4 },
  medium: { offset: 0.25, darkness: 0.5 },
} as const;

/** The resolved effect chain for one frame configuration. */
export interface EffectSettings {
  samples: number;
  bloom: keyof typeof BLOOM_PRESETS | null;
  ssao: keyof typeof SSAO_PRESETS | null;
  /** SSAO resolution scale, 1 = full resolution. */
  ssaoScale: number;
  vignette: keyof typeof VIGNETTE_PRESETS | null;
  smaa: boolean;
}

type EffectConfig = Pick<
  GraphicsConfig,
  'composerMultisampling' | 'ssao' | 'ssaoResolutionScale' | 'bloom' | 'vignette' | 'smaa'
>;

/** Maps a (possibly adaptive) graphics config to the effect chain; `'off'` drops a stage. */
export function resolveEffectSettings(config: EffectConfig): EffectSettings {
  const ssao = config.ssao === 'off' ? null : config.ssao;
  return {
    samples: config.composerMultisampling,
    bloom: config.bloom === 'off' ? null : config.bloom,
    ssao,
    // Upsampling AO above the frame size costs time and adds nothing.
    ssaoScale: ssao ? Math.min(1, config.ssaoResolutionScale) : 1,
    vignette: config.vignette === 'off' ? null : config.vignette,
    smaa: config.smaa,
  };
}
