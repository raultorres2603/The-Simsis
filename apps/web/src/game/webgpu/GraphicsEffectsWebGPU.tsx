/**
 * WebGPU post-processing (`docs/specs/webgpu-live-effects.md`).
 *
 * Mirrors `settings/GraphicsEffects.tsx` with nodes instead of the WebGL-only
 * `postprocessing` composer:
 * - one scene pass with MSAA from `composerMultisampling`,
 * - `ContactOcclusionNode` repeats the contact shadows of the composer,
 * - bloom keeps the per-tier threshold and intensity, and `MipmapBloomNode`
 *   repeats the composer's blur and screen blend,
 * - the vignette is the `postprocessing` default technique,
 * - the renderer's ACES tone mapping and sRGB conversion come next, where the
 *   composer's ToneMapping effect sits, and SMAA smooths the finished picture.
 *
 * The settings come from the same presets and adaptive config; Low mounts no
 * pipeline. Loaded lazily with the WebGPU renderer only.
 */
import { useFrame, useThree } from '@react-three/fiber';
import { useLayoutEffect, useMemo } from 'react';
import { smaa } from 'three/addons/tsl/display/SMAANode.js';
import {
  convertToTexture,
  distance,
  pass,
  renderOutput,
  screenUV,
  smoothstep,
  uniform,
  vec2,
  vec4,
} from 'three/tsl';
import {
  RenderPipeline,
  UnsignedByteType,
  type Node,
  type RenderTarget,
  type WebGPURenderer,
} from 'three/webgpu';
import {
  BLOOM_PRESETS,
  SSAO_PRESETS,
  VIGNETTE_PRESETS,
  resolveEffectSettings,
  type EffectSettings,
} from '../settings/effectPresets';
import { withDisplayOutput } from '../settings/rendererBackend';
import { useEffectiveGraphicsConfig } from '../settings/useEffectiveGraphicsConfig';
import { ContactOcclusionNode } from './ContactOcclusionNode';
import { MipmapBloomNode, blendBloom } from './MipmapBloomNode';

interface SmoothingTargets {
  readonly _renderTargetEdges: RenderTarget;
  readonly _renderTargetWeights: RenderTarget;
  readonly _renderTargetBlend: RenderTarget;
}

/**
 * SMAA of a finished picture. That picture is already screen colour, so 8 bits per channel hold all
 * of it, as in the composer; three keeps every step in half floats, with a depth buffer.
 */
function smoothEdges(picture: Node, owned: { dispose: () => void }[]): Node {
  const finished = convertToTexture(picture, null, null, {
    type: UnsignedByteType,
    depthBuffer: false,
  });
  const edges = smaa(finished);
  const targets = edges as unknown as SmoothingTargets;
  targets._renderTargetEdges.texture.type = UnsignedByteType;
  targets._renderTargetWeights.texture.type = UnsignedByteType;
  targets._renderTargetBlend.texture.type = UnsignedByteType;
  owned.push(edges, finished);
  return edges;
}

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

  // Same order as the composer chain: bloom, contact shadows, vignette, tone mapping, edges.
  if (settings.bloom) {
    const preset = BLOOM_PRESETS[settings.bloom];
    const glow = new MipmapBloomNode(sceneColor, preset.luminanceThreshold);
    owned.push(glow);
    rgb = blendBloom(rgb, glow.rgb.mul(preset.intensity));
  }

  if (settings.ssao) {
    const preset = SSAO_PRESETS[settings.ssao];
    const contact = new ContactOcclusionNode(scenePass.getTextureNode('depth'), camera, {
      samples: preset.reads,
      strength: preset.strength,
      resolutionScale: settings.ssaoScale,
    });
    owned.push(contact);
    rgb = rgb.mul(contact.lightAt(screenUV));
  }

  if (settings.vignette) {
    const preset = VIGNETTE_PRESETS[settings.vignette];
    const offset = uniform(preset.offset);
    const darkness = uniform(preset.darkness);
    const d = distance(screenUV, vec2(0.5));
    // The GLSL has the two edges the other way round, which WGSL does not allow.
    const shade = smoothstep(offset.mul(0.799), 0.8, d.mul(darkness.add(offset)));
    rgb = rgb.mul(shade.oneMinus());
  }

  const picture: Node = renderOutput(vec4(rgb, sceneColor.a));
  const pipeline = new RenderPipeline(
    renderer,
    settings.smaa ? smoothEdges(picture, owned) : picture,
  );
  // `renderOutput` has already done it, before the edges.
  pipeline.outputColorTransform = false;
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

  const settings = resolveEffectSettings(config);
  const { samples, bloom, ssao, ssaoScale, vignette, smaa: hasSmaa } = settings;
  const effects = useMemo(
    () =>
      buildPipeline(gl, scene, camera, {
        samples,
        bloom,
        ssao,
        ssaoScale,
        vignette,
        smaa: hasSmaa,
      }),
    [gl, scene, camera, samples, bloom, ssao, ssaoScale, vignette, hasSmaa],
  );

  useLayoutEffect(() => {
    onReady(true);
    return () => {
      onReady(false);
      effects.dispose();
    };
  }, [effects, onReady]);

  useFrame(() => {
    // A warm-up that began on Low can still switch to direct output after the tier change.
    withDisplayOutput(gl, true, scene, () => effects.pipeline.render());
  }, 2);

  return null;
}
