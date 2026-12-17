/**
 * WebGPU post-processing for the opt-in renderer (`docs/specs/webgpu-live-effects.md`).
 *
 * Mirrors `settings/GraphicsEffects.tsx` with Three.js's own node effects
 * instead of the WebGL-only `postprocessing` composer:
 * - one scene pass with MSAA from `composerMultisampling`; on SSAO tiers it
 *   also writes view normals (MRT) for GTAO, which replaces the composer's
 *   normal pass and runs at `ssaoResolutionScale`,
 * - SSAO darkens the frame by `mix(1, ao, intensity)`, as the composer's
 *   multiply blend does,
 * - bloom keeps the per-tier threshold and intensity,
 * - the vignette is the `postprocessing` default technique, line for line,
 * - the renderer's ACES tone mapping and sRGB conversion run last
 *   (`outputColorTransform`), where the composer's ToneMapping effect sits.
 *
 * The settings come from the same presets and adaptive config; Low mounts no
 * pipeline. Loaded lazily with the WebGPU renderer only.
 */
import { useFrame, useThree } from '@react-three/fiber';
import { useLayoutEffect, useMemo } from 'react';
import { bloom } from 'three/addons/tsl/display/BloomNode.js';
import { ao } from 'three/addons/tsl/display/GTAONode.js';
import {
  unpackRGBToNormal,
  packNormalToRGB,
  distance,
  mix,
  mrt,
  normalView,
  output,
  pass,
  sample,
  screenUV,
  smoothstep,
  uniform,
  vec2,
  vec4,
} from 'three/tsl';
import { RenderPipeline, UnsignedByteType, type WebGPURenderer } from 'three/webgpu';
import {
  BLOOM_PRESETS,
  SSAO_PRESETS,
  VIGNETTE_PRESETS,
  resolveEffectSettings,
  type EffectSettings,
} from '../settings/effectPresets';
import { useEffectiveGraphicsConfig } from '../settings/useEffectiveGraphicsConfig';

/** GTAO radius is in world units; the composer's SSAO radius maps onto it 1:1. */
const AO_THICKNESS = 1;
/** The bloom blur spread that best matched the composer's mipmap blur. */
const BLOOM_RADIUS = 0.4;

function buildPipeline(
  renderer: WebGPURenderer,
  scene: Parameters<typeof pass>[0],
  camera: Parameters<typeof pass>[1],
  settings: EffectSettings,
): { pipeline: RenderPipeline; dispose: () => void } {
  // RenderPipeline.dispose() frees only its own quad material, so the passes
  // that own render targets are disposed here.
  const owned: { dispose: () => void }[] = [];
  const scenePass = pass(scene, camera, { samples: settings.samples });
  owned.push(scenePass);
  const sceneColor = scenePass.getTextureNode('output');
  let rgb = sceneColor.rgb;

  // Same order as the composer chain: bloom, SSAO, vignette, tone mapping.
  if (settings.bloom) {
    const preset = BLOOM_PRESETS[settings.bloom];
    const glow = bloom(sceneColor, preset.intensity, BLOOM_RADIUS, preset.luminanceThreshold);
    owned.push(glow);
    rgb = rgb.add(glow.rgb);
  }

  if (settings.ssao) {
    const preset = SSAO_PRESETS[settings.ssao];
    scenePass.setMRT(mrt({ output, normal: packNormalToRGB(normalView) }));
    // GTAO samples the normal input at its own UVs, so decode per sample.
    // 8-bit normals are enough for AO and halve the MRT bandwidth.
    scenePass.getTexture('normal').type = UnsignedByteType;
    const normalTexture = scenePass.getTextureNode('normal');
    const aoPass = ao(
      scenePass.getTextureNode('depth'),
      sample((at) => unpackRGBToNormal(normalTexture.sample(at))),
      camera,
    );
    owned.push(aoPass);
    aoPass.resolutionScale = settings.ssaoScale;
    aoPass.samples.value = preset.samples;
    aoPass.radius.value = preset.radius;
    aoPass.thickness.value = AO_THICKNESS;
    const occlusion = aoPass.getTextureNode().sample(screenUV).r;
    rgb = rgb.mul(mix(1, occlusion, preset.intensity));
  }

  if (settings.vignette) {
    const preset = VIGNETTE_PRESETS[settings.vignette];
    const offset = uniform(preset.offset);
    const darkness = uniform(preset.darkness);
    const d = distance(screenUV, vec2(0.5));
    rgb = rgb.mul(smoothstep(0.8, offset.mul(0.799), d.mul(darkness.add(offset))));
  }

  const color = vec4(rgb, sceneColor.a);
  const pipeline = new RenderPipeline(renderer, color);
  pipeline.outputColorTransform = true;
  return {
    pipeline,
    dispose: () => {
      pipeline.dispose();
      for (const node of owned) node.dispose();
    },
  };
}

export default function GraphicsEffectsWebGPU({ onReady }: { onReady: (ready: boolean) => void }) {
  const config = useEffectiveGraphicsConfig();
  const gl = useThree((state) => state.gl) as unknown as WebGPURenderer;
  const scene = useThree((state) => state.scene);
  const camera = useThree((state) => state.camera);

  const { samples, bloom: glow, ssao, ssaoScale, vignette } = resolveEffectSettings(config);
  const effects = useMemo(
    () => buildPipeline(gl, scene, camera, { samples, bloom: glow, ssao, ssaoScale, vignette }),
    [gl, scene, camera, samples, glow, ssao, ssaoScale, vignette],
  );

  useLayoutEffect(() => {
    onReady(true);
    return () => {
      onReady(false);
      effects.dispose();
    };
  }, [effects, onReady]);

  useFrame(() => {
    effects.pipeline.render();
  }, 2);

  return null;
}
