import { Bloom, EffectComposer, SMAA, ToneMapping, Vignette } from '@react-three/postprocessing';
import { ToneMappingMode, type BloomEffect } from 'postprocessing';
import { useFrame, useThree } from '@react-three/fiber';
import { Suspense, lazy, useCallback, useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { ContactOcclusionEffect, type ContactOcclusionOptions } from './contactOcclusion';
import { BLOOM_PRESETS, SSAO_PRESETS, VIGNETTE_PRESETS } from './effectPresets';
import { isWebGPURenderer, withDisplayOutput } from './rendererBackend';
import { useEffectiveGraphicsConfig } from './useEffectiveGraphicsConfig';

// The opt-in WebGPU chain (`docs/specs/webgpu-live-effects.md`); loaded only
// when the live renderer is `WebGPURenderer`.
const GraphicsEffectsWebGPU = lazy(() => import('../webgpu/GraphicsEffectsWebGPU'));

/**
 * What glows is looked for at half size. The blur starts from a picture of that size anyway, so
 * the only thing lost is the time of a full-screen pass.
 */
function findGlowAtHalfSize(bloom: BloomEffect | null): void {
  if (bloom) bloom.luminancePass.resolution.scale = 0.5;
}

function ContactOcclusion({ samples, strength, resolutionScale }: ContactOcclusionOptions) {
  const camera = useThree((state) => state.camera);
  const effect = useMemo(
    () => new ContactOcclusionEffect(camera, { samples, strength, resolutionScale }),
    [camera, samples, strength, resolutionScale],
  );
  useEffect(() => () => effect.dispose(), [effect]);
  return <primitive object={effect} dispose={null} />;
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
  // Adaptive quality may drop SSAO and bloom below the preset.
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
  return (
    <EffectComposer multisampling={config.composerMultisampling} renderPriority={2}>
      <ComposerReadySignal onReady={setComposerReady} />
      {bloom ? (
        <Bloom
          ref={findGlowAtHalfSize}
          luminanceThreshold={bloom.luminanceThreshold}
          intensity={bloom.intensity}
          mipmapBlur
        />
      ) : null}
      {ssao ? (
        <ContactOcclusion
          samples={ssao.samples}
          strength={ssao.strength}
          resolutionScale={config.ssaoResolutionScale}
        />
      ) : null}
      {vignette ? <Vignette offset={vignette.offset} darkness={vignette.darkness} /> : null}
      <ToneMapping mode={ToneMappingMode.ACES_FILMIC} />
      {config.smaa ? <SMAA /> : null}
    </EffectComposer>
  );
}
