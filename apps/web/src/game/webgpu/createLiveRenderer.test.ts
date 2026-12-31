import { describe, expect, it, vi } from 'vitest';
import { releaseCanvasOnDispose } from './createLiveRenderer';

describe('WebGPU renderer disposal', () => {
  it('unconfigures the canvas before the renderer destroys the device', async () => {
    const order: string[] = [];
    const renderer = {
      dispose: vi.fn(async () => {
        order.push('dispose');
      }),
    };
    const canvas = {
      getContext: vi.fn(() => ({ unconfigure: () => order.push('unconfigure') })),
    };
    releaseCanvasOnDispose(renderer, canvas as unknown as HTMLCanvasElement);

    await renderer.dispose();

    expect(order).toEqual(['unconfigure', 'dispose']);
    expect(canvas.getContext).toHaveBeenCalledWith('webgpu');
  });

  it('still disposes when the canvas context cannot be released', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const original = vi.fn(async () => {});
    const renderer = { dispose: original };
    const canvas = {
      getContext: () => {
        throw new Error('gone');
      },
    };
    releaseCanvasOnDispose(renderer, canvas as unknown as HTMLCanvasElement);

    await renderer.dispose();

    expect(original).toHaveBeenCalledOnce();
    expect(warn).toHaveBeenCalledOnce();
    warn.mockRestore();
  });
});
