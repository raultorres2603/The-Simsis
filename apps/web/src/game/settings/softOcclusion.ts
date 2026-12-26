/**
 * Contact shadows from the composer's ambient occlusion (TASK-083).
 *
 * `SSAOEffect` takes a handful of samples per pixel, turned by a random angle, and has no blur: at a
 * strength that can be seen, every corner is full of grain. Here the angle comes from a 4 x 4
 * pattern instead, so the average of any 4 x 4 block holds sixteen times the samples and no grain,
 * and the fragment that applies the occlusion takes that average. It needs four reads of the
 * occlusion and four of the depth, as many as the depth-aware upsampling it replaces.
 */
import type { SSAOEffect } from 'postprocessing';
import { DataTexture, RepeatWrapping } from 'three';

/** Ordered (Bayer) pattern: neighbouring pixels look in directions as different as possible. */
const ANGLE_ORDER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5] as const;
const PATTERN_SIDE = 4;
/** The effect lays its noise in tiles of this many pixels. */
const NOISE_SIDE = 64;

/** Sixteen angles in a 4 x 4 pattern, repeated over the noise tile the effect expects. */
export function occlusionAngles(): Uint8Array {
  const pixels = new Uint8Array(NOISE_SIDE * NOISE_SIDE * 4);
  for (let y = 0; y < NOISE_SIDE; y += 1) {
    for (let x = 0; x < NOISE_SIDE; x += 1) {
      const order = ANGLE_ORDER[(y % PATTERN_SIDE) * PATTERN_SIDE + (x % PATTERN_SIDE)]!;
      pixels[(y * NOISE_SIDE + x) * 4] = (order * 256) / ANGLE_ORDER.length;
    }
  }
  return pixels;
}

/**
 * Averages the 4 x 4 block around the pixel, except the parts that belong to something else: a
 * quarter counts less the further its depth is from the pixel's, so a chair does not darken the
 * floor far behind it. Each read sits on a corner between texels, where the filter of the texture
 * returns the mean of four of them.
 */
const APPLY_OCCLUSION = /* glsl */ `
uniform lowp sampler2D aoBuffer;
uniform highp sampler2D normalDepthBuffer;
uniform float luminanceInfluence;
uniform float intensity;

const float DEPTH_REJECTION = 400.0;

void mainImage(const in vec4 inputColor, const in vec2 uv, const in float depth, out vec4 outputColor) {
  vec2 size = vec2(textureSize(aoBuffer, 0));
  vec2 corner = floor(uv * size + 0.5);
  float occlusion = 0.0;
  float total = 0.0;
  for (int i = 0; i < 4; i++) {
    vec2 at = (corner + vec2(i & 1, i >> 1) * 2.0 - 1.0) / size;
    float away = abs(texture2D(normalDepthBuffer, at).a - depth);
    float weight = 1.0 / (0.05 + DEPTH_REJECTION * away);
    occlusion += texture2D(aoBuffer, at).r * weight;
    total += weight;
  }
  occlusion /= total;
  occlusion = mix(occlusion, 0.0, saturate(luminance(inputColor.rgb) * luminanceInfluence));
  outputColor = vec4(vec3(1.0 - saturate(occlusion * intensity)), inputColor.a);
}
`;

/** Makes one effect use the pattern and the average; the texture lives as long as the effect. */
export function softenOcclusion(effect: SSAOEffect): () => void {
  const angles = new DataTexture(occlusionAngles(), NOISE_SIDE, NOISE_SIDE);
  angles.wrapS = RepeatWrapping;
  angles.wrapT = RepeatWrapping;
  angles.needsUpdate = true;
  effect.ssaoMaterial.noiseTexture = angles;
  // The effect rebuilds its pass when its shader changes.
  (effect as unknown as { setFragmentShader: (source: string) => void }).setFragmentShader(
    APPLY_OCCLUSION,
  );
  return () => angles.dispose();
}
