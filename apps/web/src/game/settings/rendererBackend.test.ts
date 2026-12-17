import { describe, expect, it } from 'vitest';
import {
  clampAnisotropy,
  getMaxAnisotropy,
  isWebGPURenderer,
  readRendererRequest,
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
});
