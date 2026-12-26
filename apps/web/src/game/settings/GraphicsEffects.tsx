import {
  Bloom,
  EffectComposer,
  EffectComposerContext,
  SSAO,
  ToneMapping,
  Vignette,
} from '@react-three/postprocessing';
import { ToneMappingMode, type NormalPass } from 'postprocessing';
import { useFrame, useThree } from '@react-three/fiber';
import { Suspense, lazy, useCallback, useContext, useEffect, useLayoutEffect, useRef } from 'react';
import {
  BLOOM_PRESETS,
  CONTACT_OCCLUSION,
  SSAO_PRESETS,
  VIGNETTE_PRESETS,
  type SsaoPreset,
} from './effectPresets';
import { isWebGPURenderer, withDisplayOutput } from './rendererBackend';
import { softenOcclusion } from './softOcclusion';
import { useEffectiveGraphicsConfig } from './useEffectiveGraphicsConfig';

// The opt-in WebGPU chain (`docs/specs/webgpu-live-effects.md`); loaded only
// when the live renderer is `WebGPURenderer`.
const GraphicsEffectsWebGPU = lazy(() => import('../webgpu/GraphicsEffectsWebGPU'));

/** Renders the composer normal pass at `scale`; the returned function restores full size. */
function scaleNormalPass(normalPass: NormalPass, scale: number): () => void {
  normalPass.resolution.scale = scale;
  return () => {
    normalPass.resolution.scale = 1;
  };
}

/**
 * SSAO needs the composer's normal pass. The composer rebuilds asynchronously
 * when `enableNormalPass` flips, so wait for the buffer instead of constructing
 * the effect against a composer that does not have one yet.
 *
 * Below full resolution (TASK-050) the composer adds a depth-downsampling pass,
 * the SSAO effect inherits the composer `resolutionScale` and upsamples
 * depth-aware. The normal pass is a second full scene render, so it is scaled
 * down to the same resolution: the downsampling pass only samples it at the
 * reduced size.
 */
function SsaoEffect({ preset, resolutionScale }: { preset: SsaoPreset; resolutionScale: number }) {
  const { normalPass, downSamplingPass } = useContext(EffectComposerContext);

  useEffect(() => {
    if (!normalPass) return;
    return scaleNormalPass(normalPass, resolutionScale);
  }, [normalPass, resolutionScale]);

  if (!normalPass && !downSamplingPass) return null;

  return (
    <SSAO
      ref={softenOcclusion}
      samples={preset.samples}
      intensity={preset.strength}
      {...CONTACT_OCCLUSION}
    />
  );
}

/**
 * Marks the composer ready in layout-effect setup and not-ready in cleanup.
 * It lives inside EffectComposer, whose children mount only after the composer
 * has been constructed for the first time or rebuilt.
 */
function ComposerReadySignal({ onReady }: { onReady: (ready: boolean) => void }) {
  useLayoutEffect(() => {
    onReady(true);
    return () => onReady(false);
  }, [onReady]);

  return null;
}

/**
 * Post-processing pipeline for Medium and above.
 *
 * Rendering ownership is explicit and total: the priority-1 base render draws
 * exactly one frame while the composer is absent or not ready, and the
 * priority-2 composer draws exactly one frame once it is ready. This closes the
 * cold-mount/rebuild window in `@react-three/postprocessing` where its positive
 * render priority disables R3F's automatic render before a composer exists.
 *
 * Every value is static: no bloom pulse, exposure adaptation, or vignette
 * animation, so `prefers-reduced-motion` needs no extra branch. The composer
 * disables the renderer's built-in tone mapping, so the ACES ToneMapping effect
 * stays in the pipeline for every tier that mounts a composer. Bloom, SSAO, and
 * Vignette are driven directly by the per-tier config values; Low has
 * `postProcessing: false` and mounts no composer.
 */
export function GraphicsEffects() {
  // Adaptive quality may drop SSAO and bloom below the preset. Toggling SSAO
  // rebuilds the composer; the readiness gate below covers that frame.
  const config = useEffectiveGraphicsConfig();
  const webgpu = isWebGPURenderer(useThree((state) => state.gl));
  const composerReady = useRef(false);
  const setComposerReady = useCallback((ready: boolean) => {
    composerReady.current = ready;
  }, []);

  // Registered before the Low-tier return so hook order never changes with the
  // tier. Priority 1 owns the frame until the composer's readiness signal runs.
  useFrame(({ gl, scene, camera }) => {
    if (composerReady.current) return;
    withDisplayOutput(gl, config.postProcessing, scene, () => gl.render(scene, camera));
  }, 1);

  if (!config.postProcessing) return null;

  if (webgpu) {
    // Same readiness contract: the base render owns the frame until the
    // node pipeline has been built.
    return (
      <Suspense fallback={null}>
        <GraphicsEffectsWebGPU onReady={setComposerReady} />
      </Suspense>
    );
  }

  const bloom = config.bloom === 'off' ? null : BLOOM_PRESETS[config.bloom];
  const ssao = config.ssao === 'off' ? null : SSAO_PRESETS[config.ssao];
  const vignette = config.vignette === 'off' ? null : VIGNETTE_PRESETS[config.vignette];
  // `undefined` keeps the full-resolution path without a downsampling pass.
  const ssaoScale =
    ssao !== null && config.ssaoResolutionScale < 1 ? config.ssaoResolutionScale : 1;

  return (
    <EffectComposer
      enableNormalPass={ssao !== null}
      multisampling={config.composerMultisampling}
      resolutionScale={ssaoScale < 1 ? ssaoScale : undefined}
      renderPriority={2}
    >
      <ComposerReadySignal onReady={setComposerReady} />
      {bloom ? (
        <Bloom
          luminanceThreshold={bloom.luminanceThreshold}
          intensity={bloom.intensity}
          mipmapBlur
        />
      ) : null}
      {ssao ? <SsaoEffect preset={ssao} resolutionScale={ssaoScale} /> : null}
      {vignette ? <Vignette offset={vignette.offset} darkness={vignette.darkness} /> : null}
      <ToneMapping mode={ToneMappingMode.ACES_FILMIC} />
    </EffectComposer>
  );
}
