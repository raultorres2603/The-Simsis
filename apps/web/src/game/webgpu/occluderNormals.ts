/**
 * The normal buffer that GTAO reads next to the scene depth.
 *
 * Glass does not write depth, so the depth under it belongs to what is behind.
 * Its normal must not be written either: GTAO would pair it with that depth and
 * darken the whole pane. Alpha 0 with normal blending keeps the normal below.
 */
import { BlendMode, NormalBlending, type Material, type NodeBuilder } from 'three/webgpu';
import { Fn, float, mrt, normalView, output, packNormalToRGB, vec4 } from 'three/tsl';

/** 1 for a surface that the depth buffer contains, 0 for one it does not. */
export function occluderAlpha(material: Pick<Material, 'transparent' | 'depthWrite'>): 0 | 1 {
  return material.transparent && !material.depthWrite ? 0 : 1;
}

const occluderAlphaNode = Fn((_inputs: [], builder: NodeBuilder) => {
  const { material } = builder as unknown as { material: Material };
  return float(occluderAlpha(material));
});

/** The scene pass targets: the colour, plus normals that only occluders overwrite. */
export function createOccluderNormalTargets(): ReturnType<typeof mrt> {
  const normal = vec4(packNormalToRGB(normalView), occluderAlphaNode());
  return mrt({ output, normal }).setBlendMode('normal', new BlendMode(NormalBlending));
}

const GTAO_MAX_SAMPLES = 8;
const GTAO_MAX_SCALE = 0.5;

/**
 * Caps the SSAO preset for GTAO. GTAO costs far more per sample than the
 * composer's SSAO: at Ultra's full resolution and 16 samples it took over 10 ms
 * per frame on an integrated GPU, with no visible gain over these caps.
 */
export function gtaoQuality(samples: number, scale: number): { samples: number; scale: number } {
  return { samples: Math.min(samples, GTAO_MAX_SAMPLES), scale: Math.min(scale, GTAO_MAX_SCALE) };
}
