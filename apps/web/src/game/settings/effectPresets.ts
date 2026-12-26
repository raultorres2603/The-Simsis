/**
 * Per-tier post-processing values shared by the WebGL composer
 * (`GraphicsEffects.tsx`) and the opt-in WebGPU pipeline
 * (`webgpu/GraphicsEffectsWebGPU.tsx`). Plain data only, so neither bundle
 * pulls in the other back end.
 */
import type { GraphicsConfig } from './GraphicsConfig';

export const BLOOM_PRESETS = {
  subtle: { luminanceThreshold: 0.9, intensity: 0.15 },
  medium: { luminanceThreshold: 0.85, intensity: 0.2 },
  full: { luminanceThreshold: 0.8, intensity: 0.25 },
} as const;

/**
 * `radius` (metres) and `intensity` (share of the light removed) belong to the WebGPU pass;
 * `strength` multiplies the occlusion of the WebGL one, whose reach is in `CONTACT_OCCLUSION`.
 */
export const SSAO_PRESETS = {
  low: { samples: 8, radius: 0.3, intensity: 0.5, strength: 2.4 },
  medium: { samples: 8, radius: 0.5, intensity: 0.7, strength: 3.4 },
  high: { samples: 16, radius: 0.5, intensity: 0.8, strength: 3.8 },
} as const;

/**
 * What the WebGL occlusion looks for on every tier (TASK-083): the dark line where things touch.
 * The defaults of the component ignore anything nearer than half a metre and fade out on light
 * surfaces, so until then nothing of it could be seen.
 */
export const CONTACT_OCCLUSION = {
  /** Turns of the sampling spiral. Prime, so no sample count makes the directions repeat. */
  rings: 5,
  /** Reach, as a share of the height of the picture: about a metre at the usual zoom. */
  radius: 0.06,
  minRadiusScale: 1,
  /** Metres over the surface before something counts, against stripes on flat ground. */
  bias: 0.02,
  fade: 0.02,
  /** Metres in depth between which an occluder stops counting: a roof leaves no halo below. */
  worldProximityThreshold: 0.9,
  worldProximityFalloff: 0.7,
  /** Light already bounces out of corners of white things. */
  luminanceInfluence: 0.2,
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
