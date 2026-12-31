import type { WebGLRenderer } from 'three';
import { describe, expect, it, vi } from 'vitest';
import {
  getLiveEngine,
  parseRendererLabel,
  publishLiveEngine,
  readLiveEngine,
  subscribeLiveEngine,
} from './rendererInfo';

function makeGl(renderer: string, vendor: string) {
  return {
    getExtension: vi.fn().mockReturnValue({
      UNMASKED_RENDERER_WEBGL: 0x9246,
      UNMASKED_VENDOR_WEBGL: 0x9245,
    }),
    getParameter: vi.fn((pname: number) => {
      if (pname === 0x9246) return renderer;
      if (pname === 0x9245) return vendor;
      return null;
    }),
  };
}

describe('parseRendererLabel', () => {
  it('returns the unmasked renderer string', () => {
    const gl = makeGl('ANGLE (Intel, Mesa Intel(R) Graphics)', 'Google Inc. (Intel)');
    expect(parseRendererLabel(gl)).toBe('ANGLE (Intel, Mesa Intel(R) Graphics)');
  });

  it('trims whitespace from the renderer string', () => {
    const gl = makeGl('  ANGLE (NVIDIA RTX)  ', 'Google Inc. (NVIDIA)');
    expect(parseRendererLabel(gl)).toBe('ANGLE (NVIDIA RTX)');
  });

  it('falls back to the vendor string when renderer is empty', () => {
    const gl = makeGl('   ', 'Google Inc. (Intel)');
    expect(parseRendererLabel(gl)).toBe('Google Inc. (Intel)');
  });

  it('returns null when the renderer and vendor are both empty', () => {
    const gl = makeGl('', '');
    expect(parseRendererLabel(gl)).toBeNull();
  });

  it('returns null when the extension is absent', () => {
    const gl = {
      getExtension: vi.fn().mockReturnValue(null),
      getParameter: vi.fn(),
    };
    expect(parseRendererLabel(gl)).toBeNull();
  });

  it('returns null when the extension throws', () => {
    const gl = {
      getExtension: vi.fn().mockImplementation(() => {
        throw new Error('lost');
      }),
      getParameter: vi.fn(),
    };
    expect(parseRendererLabel(gl)).toBeNull();
  });

  it('returns null when gl is null', () => {
    expect(parseRendererLabel(null)).toBeNull();
  });

  it('returns null when getParameter returns a non-string value', () => {
    const gl = {
      getExtension: vi.fn().mockReturnValue({
        UNMASKED_RENDERER_WEBGL: 0x9246,
        UNMASKED_VENDOR_WEBGL: 0x9245,
      }),
      getParameter: vi.fn().mockReturnValue(42),
    };
    expect(parseRendererLabel(gl)).toBeNull();
  });
});

describe('live engine', () => {
  it('names the engine that draws, with what it knows of the card', () => {
    const adapterInfo = { vendor: 'intel', architecture: 'xe' };
    expect(
      readLiveEngine({ isWebGPURenderer: true, backend: { device: { adapterInfo } } }),
    ).toEqual({ backend: 'webgpu', adapter: adapterInfo });
    expect(readLiveEngine({ isWebGPURenderer: true, backend: {} })).toEqual({
      backend: 'webgpu',
      adapter: null,
    });
    const gl = { getContext: () => makeGl('Mali-G78', 'ARM') };
    expect(readLiveEngine(gl as unknown as WebGLRenderer)).toEqual({
      backend: 'webgl',
      label: 'Mali-G78',
    });
  });

  it('tells Settings when it changes', () => {
    const listener = vi.fn();
    const unsubscribe = subscribeLiveEngine(listener);
    publishLiveEngine({ backend: 'webgl', label: null });
    expect(listener).toHaveBeenCalledOnce();
    expect(getLiveEngine()).toEqual({ backend: 'webgl', label: null });
    unsubscribe();
    publishLiveEngine(null);
    expect(listener).toHaveBeenCalledOnce();
  });
});
