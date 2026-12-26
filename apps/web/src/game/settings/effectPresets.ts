/**
 * Per-tier post-processing values shared by the WebGL composer
 * (`GraphicsEffects.tsx`) and the opt-in WebGPU pipeline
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

/**
 * `samples`, `radius` (metres) and `intensity` (share of the light removed) belong to the WebGPU
 * pass; `reads` of the depth for each pixel and `strength` to the WebGL one (`contactOcclusion.ts`).
 */
export const SSAO_PRESETS = {
  low: { samples: 8, reads: 6, radius: 0.3, intensity: 0.5, strength: 1.6 },
  medium: { samples: 8, reads: 6, radius: 0.5, intensity: 0.7, strength: 2 },
  high: { samples: 16, reads: 10, radius: 0.5, intensity: 0.8, strength: 2 },
} as const;

export const VIGNETTE_PRESETS = {
  subtle: { offset: 0.3, darkness: 0.4 },
  medium: { offset: 0.25, darkness: 0.5 },
} as const;

export type SsaoPreset = (typeof SSAO_PRESETS)[keyof typeof SSAO_PRESETS];

/** The resolved effect chain for one frame configuration. */
export interface EffectSettings {
  samples: number;
  bloom: keyof typeof BLOOM_PRESETS | null;
  ssao: keyof typeof SSAO_PRESETS | null;
  /** SSAO resolution scale, 1 = full resolution. */
  ssaoScale: number;
  vignette: keyof typeof VIGNETTE_PRESETS | null;
}

type EffectConfig = Pick<
  GraphicsConfig,
  'composerMultisampling' | 'ssao' | 'ssaoResolutionScale' | 'bloom' | 'vignette'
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
  };
}
