import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import { compileForPipeline } from './SceneCompiler';

function fakeRenderer() {
  let bound: THREE.WebGLRenderTarget | null = null;
  const seen: Array<THREE.WebGLRenderTarget | null> = [];
  const gl = {
    getRenderTarget: () => bound,
    setRenderTarget: (target: THREE.WebGLRenderTarget | null) => {
      bound = target;
    },
    compileAsync: vi.fn(() => {
      seen.push(bound);
      return Promise.resolve();
    }),
  };
  return { gl: gl as unknown as THREE.WebGLRenderer, seen, bound: () => bound };
}

describe('compileForPipeline (TASK-049)', () => {
  it('compiles against the canvas when no composer is mounted', async () => {
    const { gl, seen } = fakeRenderer();
    await compileForPipeline(gl, new THREE.Scene(), new THREE.Camera(), null);
    expect(seen).toEqual([null]);
  });

  it('binds the scratch target for the synchronous compile and restores the previous one', async () => {
    const { gl, seen, bound } = fakeRenderer();
    const scratch = new THREE.WebGLRenderTarget(1, 1);
    await compileForPipeline(gl, new THREE.Scene(), new THREE.Camera(), scratch);
    expect(seen).toEqual([scratch]);
    expect(bound()).toBeNull();
  });
});
