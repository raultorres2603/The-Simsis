import {
  Bloom,
  EffectComposer,
  EffectComposerContext,
  SSAO,
  ToneMapping,
  Vignette,
} from '@react-three/postprocessing';
import { ToneMappingMode } from 'postprocessing';
import { useContext } from 'react';
import { useGameStore } from '../../state/useGameStore';
import { getGraphicsConfig } from './GraphicsConfig';

const BLOOM_PRESETS = {
  subtle: { luminanceThreshold: 0.9, intensity: 0.15 },
  medium: { luminanceThreshold: 0.85, intensity: 0.2 },
  full: { luminanceThreshold: 0.8, intensity: 0.25 },
} as const;

const SSAO_PRESETS = {
  low: { samples: 8, radius: 0.3, intensity: 0.5 },
  medium: { samples: 8, radius: 0.5, intensity: 0.7 },
  high: { samples: 16, radius: 0.5, intensity: 0.8 },
} as const;

const VIGNETTE_PRESETS = {
  subtle: { offset: 0.3, darkness: 0.4 },
  medium: { offset: 0.25, darkness: 0.5 },
} as const;

type SsaoPreset = (typeof SSAO_PRESETS)[keyof typeof SSAO_PRESETS];

/**
 * SSAO needs the composer's normal pass. The composer rebuilds asynchronously
 * when `enableNormalPass` flips, so wait for the buffer instead of constructing
 * the effect against a composer that does not have one yet.
 */
function SsaoEffect({ preset }: { preset: SsaoPreset }) {
  const { normalPass, downSamplingPass } = useContext(EffectComposerContext);

  if (!normalPass && !downSamplingPass) return null;

  return (
    <SSAO samples={preset.samples} rings={4} radius={preset.radius} intensity={preset.intensity} />
  );
}

/**
 * Post-processing pipeline for Medium and above.
 *
 * Every value is static: no bloom pulse, exposure adaptation, or vignette
 * animation, so `prefers-reduced-motion` needs no extra branch. The composer
 * disables the renderer's built-in tone mapping, so the ACES ToneMapping effect
 * stays in the pipeline for every tier that mounts a composer. Bloom, SSAO, and
 * Vignette are driven directly by the per-tier config values; Low has
 * `postProcessing: false` and mounts no composer.
 */
export function GraphicsEffects() {
  const graphics = useGameStore((state) => state.graphics);
  const config = getGraphicsConfig(graphics);

  if (!config.postProcessing) return null;

  const bloom = config.bloom === 'off' ? null : BLOOM_PRESETS[config.bloom];
  const ssao = config.ssao === 'off' ? null : SSAO_PRESETS[config.ssao];
  const vignette = config.vignette === 'off' ? null : VIGNETTE_PRESETS[config.vignette];

  return (
    <EffectComposer enableNormalPass={ssao !== null} multisampling={config.composerMultisampling}>
      {bloom ? (
        <Bloom
          luminanceThreshold={bloom.luminanceThreshold}
          intensity={bloom.intensity}
          mipmapBlur
        />
      ) : null}
      {ssao ? <SsaoEffect preset={ssao} /> : null}
      {vignette ? <Vignette offset={vignette.offset} darkness={vignette.darkness} /> : null}
      <ToneMapping mode={ToneMappingMode.ACES_FILMIC} />
    </EffectComposer>
  );
}
