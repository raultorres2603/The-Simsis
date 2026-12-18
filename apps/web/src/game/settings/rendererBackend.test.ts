import { Scene } from 'three';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  clampAnisotropy,
  getMaxAnisotropy,
  getWebGPUFallback,
  isWebGPURenderer,
  readRendererRequest,
  recordWebGPUFallback,
  registerDisplayOutput,
  resetWebGPUFallback,
  resolveRendererBackend,
  subscribeWebGPUFallback,
  withDisplayOutput,
} from './rendererBackend';

describe('renderer back end', () => {
  it('opts into WebGPU only with ?renderer=webgpu', () => {
    expect(readRendererRequest('')).toBe('webgl');
    expect(readRendererRequest('?renderer=webgl')).toBe('webgl');
    expect(readRendererRequest('?graphics=high&renderer=webgpu')).toBe('webgpu');
    expect(readRendererRequest('?renderer=WEBGPU')).toBe('webgl');
  });

  it('recognises the WebGPU renderer by its flag', () => {
    expect(isWebGPURenderer({ isWebGPURenderer: true })).toBe(true);
    expect(isWebGPURenderer({ isWebGLRenderer: true })).toBe(false);
    expect(isWebGPURenderer(null)).toBe(false);
  });

  it('reads the anisotropy limit from either renderer', () => {
    const webgl = { capabilities: { getMaxAnisotropy: () => 16 } };
    const webgpu = { isWebGPURenderer: true, getMaxAnisotropy: () => 8 };
    expect(getMaxAnisotropy(webgl)).toBe(16);
    expect(getMaxAnisotropy(webgpu)).toBe(8);
    expect(getMaxAnisotropy({})).toBe(1);
    expect(clampAnisotropy(12, webgpu)).toBe(8);
    expect(clampAnisotropy(0, webgl)).toBe(1);
  });

  it('draws directly to the display only on tiers without post-processing', () => {
    const scene = new Scene();
    const webgl = {};
    expect(withDisplayOutput(webgl, false, scene, () => 'drawn')).toBe('drawn');

    const webgpu = {};
    const modes: boolean[] = [];
    registerDisplayOutput(webgpu, {
      run: (direct, _scene, draw) => {
        modes.push(direct);
        return draw();
      },
    });
    expect(withDisplayOutput(webgpu, false, scene, () => 'low')).toBe('low');
    expect(withDisplayOutput(webgpu, true, scene, () => 'high')).toBe('high');
    expect(modes).toEqual([true, false]);
  });

  describe('WebGPU fallback', () => {
    afterEach(() => {
      resetWebGPUFallback();
      vi.restoreAllMocks();
    });

    it('switches a WebGPU request to WebGL after a failure and keeps the first reason', () => {
      vi.spyOn(console, 'warn').mockImplementation(() => {});
      const listener = vi.fn();
      const unsubscribe = subscribeWebGPUFallback(listener);
      expect(resolveRendererBackend('?renderer=webgpu', getWebGPUFallback())).toBe('webgpu');

      recordWebGPUFallback('no adapter', { remount: false });
      expect(getWebGPUFallback()).toEqual({ reason: 'no adapter', remounts: 0 });
      expect(resolveRendererBackend('?renderer=webgpu', getWebGPUFallback())).toBe('webgl');

      recordWebGPUFallback('device lost', { remount: true });
      expect(getWebGPUFallback()).toEqual({ reason: 'no adapter', remounts: 1 });
      expect(listener).toHaveBeenCalledTimes(2);

      // Nothing changes, so React is not asked to re-render.
      recordWebGPUFallback('again', { remount: false });
      expect(listener).toHaveBeenCalledTimes(2);
      unsubscribe();
    });

    it('never turns a WebGL page into WebGPU', () => {
      expect(resolveRendererBackend('', getWebGPUFallback())).toBe('webgl');
    });
  });
});
