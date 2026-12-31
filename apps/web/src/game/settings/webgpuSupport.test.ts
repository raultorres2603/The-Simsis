import { describe, expect, it, vi } from 'vitest';
import { assertWebGPUSupport, type GpuLike } from './webgpuSupport';

const withAdapter = (adapter: unknown) =>
  ({ requestAdapter: vi.fn(() => Promise.resolve(adapter)) }) as unknown as GpuLike;

describe('WebGPU support', () => {
  it('rejects a browser without WebGPU', async () => {
    await expect(assertWebGPUSupport('high-performance', undefined)).rejects.toMatchObject({
      reason: 'no-webgpu',
    });
  });

  it('rejects when there is no adapter, or asking for it fails', async () => {
    await expect(assertWebGPUSupport('low-power', withAdapter(null))).rejects.toMatchObject({
      reason: 'no-adapter',
    });
    const blocked = { requestAdapter: () => Promise.reject(new Error('blocked')) };
    await expect(assertWebGPUSupport('low-power', blocked)).rejects.toMatchObject({
      reason: 'no-adapter',
    });
  });

  it('rejects an adapter that draws without a graphics card', async () => {
    const current = withAdapter({ info: { isFallbackAdapter: true } });
    const older = withAdapter({ isFallbackAdapter: true });
    await expect(assertWebGPUSupport('low-power', current)).rejects.toMatchObject({
      reason: 'software',
    });
    await expect(assertWebGPUSupport('low-power', older)).rejects.toMatchObject({
      reason: 'software',
    });
  });

  it('accepts a graphics card and passes the power preference', async () => {
    const gpu = withAdapter({ info: { isFallbackAdapter: false } });
    await expect(assertWebGPUSupport('high-performance', gpu)).resolves.toBeUndefined();
    expect(gpu.requestAdapter).toHaveBeenCalledWith(
      expect.objectContaining({ powerPreference: 'high-performance' }),
    );
  });
});
