import { SSAOEffect } from 'postprocessing';
import { OrthographicCamera, Texture } from 'three';
import { describe, expect, it, vi } from 'vitest';
import { occlusionAngles, softenOcclusion } from './softOcclusion';

const SIDE = 64;

describe('occlusionAngles', () => {
  it('holds the sixteen angles once in every 4 x 4 block, wherever it starts', () => {
    const pixels = occlusionAngles();
    for (const [x, y] of [
      [0, 0],
      [1, 2],
      [59, 60],
    ] as const) {
      const angles = new Set<number>();
      for (let index = 0; index < 16; index += 1) {
        const row = (y + (index >> 2)) % SIDE;
        const column = (x + (index & 3)) % SIDE;
        angles.add(pixels[(row * SIDE + column) * 4]!);
      }
      expect(angles.size).toBe(16);
    }
  });
});

describe('softenOcclusion', () => {
  it('gives the effect the pattern and the averaging shader, and frees the pattern', () => {
    const effect = new SSAOEffect(new OrthographicCamera(), new Texture());
    const before = effect.getFragmentShader();
    const release = softenOcclusion(effect);
    expect(effect.getFragmentShader()).not.toBe(before);
    // The uniforms the shader reads are the ones the effect fills in.
    for (const name of ['aoBuffer', 'normalDepthBuffer', 'luminanceInfluence', 'intensity']) {
      expect(effect.getFragmentShader()).toContain(name);
      expect(effect.uniforms.has(name)).toBe(true);
    }
    const angles = effect.ssaoMaterial.uniforms.noiseTexture!.value as Texture;
    const disposed = vi.fn();
    angles.addEventListener('dispose', disposed);
    release();
    expect(disposed).toHaveBeenCalledOnce();
  });
});
