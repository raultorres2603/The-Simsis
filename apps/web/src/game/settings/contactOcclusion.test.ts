import { BlendFunction, EffectAttribute } from 'postprocessing';
import {
  DepthTexture,
  OrthographicCamera,
  type ShaderMaterial,
  type WebGLRenderTarget,
  type WebGLRenderer,
} from 'three';
import { describe, expect, it, vi } from 'vitest';
import { ContactOcclusionEffect } from './contactOcclusion';

const OPTIONS = { samples: 8, strength: 2, resolutionScale: 0.5 } as const;

/** Stands in for the renderer: remembers what was drawn and into which target. */
function fakeRenderer() {
  const draws: { target: WebGLRenderTarget; material: ShaderMaterial }[] = [];
  let target: WebGLRenderTarget;
  const renderer = {
    setRenderTarget: (next: WebGLRenderTarget) => {
      target = next;
    },
    render: (scene: { children: { material: ShaderMaterial }[] }) => {
      draws.push({ target, material: scene.children[0]!.material });
    },
  } as unknown as WebGLRenderer;
  return { renderer, draws };
}

describe('ContactOcclusionEffect', () => {
  it('needs the depth of the picture and only darkens it', () => {
    const effect = new ContactOcclusionEffect(new OrthographicCamera(), OPTIONS);
    expect(effect.getAttributes()).toBe(EffectAttribute.DEPTH);
    expect(effect.blendMode.blendFunction).toBe(BlendFunction.MULTIPLY);
  });

  it('draws once a frame, into a target of the size of the tier', () => {
    const effect = new ContactOcclusionEffect(new OrthographicCamera(), OPTIONS);
    const depth = new DepthTexture(1, 1);
    effect.setDepthTexture(depth);
    effect.setSize(1801, 1125);
    const { renderer, draws } = fakeRenderer();
    effect.update(renderer);
    expect(draws).toHaveLength(1);
    const { target, material } = draws[0]!;
    expect([target.width, target.height]).toEqual([901, 563]);
    expect(material.defines!.SAMPLES).toBe(8);
    expect(material.uniforms.depthBuffer!.value).toBe(depth);
    expect(effect.uniforms.get('occlusion')!.value).toBe(target.texture);
  });

  it('follows the zoom of the camera without being told', () => {
    const camera = new OrthographicCamera(-10, 10, 5, -5, 0.1, 200);
    const effect = new ContactOcclusionEffect(camera, OPTIONS);
    const { renderer, draws } = fakeRenderer();
    camera.zoom = 3;
    camera.updateProjectionMatrix();
    effect.update(renderer);
    const { projection, projectionInverse } = draws[0]!.material.uniforms;
    expect(projection!.value).toEqual(camera.projectionMatrix);
    expect(projectionInverse!.value).toEqual(camera.projectionMatrixInverse);
  });

  it('frees its target and its pass', () => {
    const effect = new ContactOcclusionEffect(new OrthographicCamera(), OPTIONS);
    const { renderer, draws } = fakeRenderer();
    effect.update(renderer);
    const freed = { target: vi.fn(), material: vi.fn() };
    draws[0]!.target.addEventListener('dispose', freed.target);
    draws[0]!.material.addEventListener('dispose', freed.material);
    effect.dispose();
    expect(freed.target).toHaveBeenCalled();
    expect(freed.material).toHaveBeenCalled();
  });
});
