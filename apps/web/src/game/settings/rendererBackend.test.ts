import { Scene } from 'three';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  WebGPUFailure,
  changeRendererPreference,
  clampAnisotropy,
  getMaxAnisotropy,
  getWebGPUFallback,
  isWebGPURenderer,
  readForcedRenderer,
  recordWebGPUFallback,
  registerDisplayOutput,
  resetWebGPUFallback,
  resolveRendererBackend,
  subscribeWebGPUFallback,
  withDisplayOutput,
  type WebGPUFailureReason,
} from './rendererBackend';

describe('renderer back end', () => {
  it('forces an engine only with a known ?renderer=', () => {
    expect(readForcedRenderer('')).toBeNull();
    expect(readForcedRenderer('?renderer=webgl')).toBe('webgl');
    expect(readForcedRenderer('?graphics=high&renderer=webgpu')).toBe('webgpu');
    expect(readForcedRenderer('?renderer=WEBGPU')).toBeNull();
  });

  it('asks for WebGPU unless the player or the address wants WebGL', () => {
    const none = getWebGPUFallback();
    expect(resolveRendererBackend('', 'auto', none)).toBe('webgpu');
    expect(resolveRendererBackend('', 'webgpu', none)).toBe('webgpu');
    expect(resolveRendererBackend('', 'webgl', none)).toBe('webgl');
    expect(resolveRendererBackend('?renderer=webgl', 'webgpu', none)).toBe('webgl');
    expect(resolveRendererBackend('?renderer=webgpu', 'webgl', none)).toBe('webgpu');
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

    const record = (reason: WebGPUFailureReason, remount = false) => {
      vi.spyOn(console, 'warn').mockImplementation(() => {});
      recordWebGPUFallback(new WebGPUFailure(reason, 'test'), { remount });
    };

    it('switches to WebGL after a failure and keeps the first reason', () => {
      const listener = vi.fn();
      const unsubscribe = subscribeWebGPUFallback(listener);

      record('no-adapter');
      expect(getWebGPUFallback()).toEqual({ reason: 'no-adapter', remounts: 0 });
      expect(resolveRendererBackend('?renderer=webgpu', 'webgpu', getWebGPUFallback())).toBe(
        'webgl',
      );

      record('lost', true);
      expect(getWebGPUFallback()).toEqual({ reason: 'no-adapter', remounts: 1 });
      expect(listener).toHaveBeenCalledTimes(2);

      // Nothing changes, so React is not asked to re-render.
      record('failed');
      expect(listener).toHaveBeenCalledTimes(2);
      unsubscribe();
    });

    it('replaces the canvas only when the choice changes the engine', () => {
      changeRendererPreference('', 'auto', 'webgpu');
      expect(getWebGPUFallback()).toEqual({ reason: null, remounts: 0 });
      changeRendererPreference('', 'webgpu', 'webgl');
      expect(getWebGPUFallback()).toEqual({ reason: null, remounts: 1 });
      changeRendererPreference('?renderer=webgl', 'webgl', 'auto');
      expect(getWebGPUFallback()).toEqual({ reason: null, remounts: 1 });
    });

    it('tries WebGPU again when the player asks after a failure that may pass', () => {
      record('lost', true);
      changeRendererPreference('', 'auto', 'webgpu');
      expect(getWebGPUFallback()).toEqual({ reason: null, remounts: 2 });
    });

    it('stays with WebGL and its reason where WebGPU cannot work', () => {
      record('software');
      changeRendererPreference('', 'auto', 'webgpu');
      expect(getWebGPUFallback()).toEqual({ reason: 'software', remounts: 0 });
    });
  });
});
