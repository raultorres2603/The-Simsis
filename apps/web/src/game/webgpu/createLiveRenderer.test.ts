import { describe, expect, it, vi } from 'vitest';
import { WebGPUUnavailableError } from '../settings/rendererBackend';
import {
  assertWebGPUAvailable,
  releaseCanvasOnDispose,
  restoreOnDispose,
  trackWidenedVertexArrays,
} from './createLiveRenderer';

describe('WebGPU availability check', () => {
  it('rejects a browser without navigator.gpu', async () => {
    await expect(assertWebGPUAvailable('high-performance', undefined)).rejects.toBeInstanceOf(
      WebGPUUnavailableError,
    );
  });

  it('rejects when no adapter is available', async () => {
    const gpu = { requestAdapter: async () => null };
    await expect(assertWebGPUAvailable('low-power', gpu)).rejects.toThrow(
      'No WebGPU adapter is available.',
    );
  });

  it('rejects when the adapter request throws', async () => {
    const gpu = {
      requestAdapter: async () => {
        throw new Error('blocked');
      },
    };
    await expect(assertWebGPUAvailable('low-power', gpu)).rejects.toBeInstanceOf(
      WebGPUUnavailableError,
    );
  });

  it('passes with an adapter and asks with three’s options', async () => {
    let asked: unknown;
    const gpu = {
      requestAdapter: async (options: unknown) => {
        asked = options;
        return {};
      },
    };
    await expect(assertWebGPUAvailable('high-performance', gpu)).resolves.toBeUndefined();
    expect(asked).toEqual({ powerPreference: 'high-performance', featureLevel: 'compatibility' });
  });
});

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

describe('vertex-array restore on dispose', () => {
  it('restores after the renderer finished disposing', async () => {
    const order: string[] = [];
    const renderer = {
      dispose: vi.fn(async () => {
        await Promise.resolve();
        order.push('dispose');
      }),
    };
    restoreOnDispose(renderer, () => order.push('restore'));

    await renderer.dispose();

    expect(order).toEqual(['dispose', 'restore']);
  });

  it('still restores when dispose fails', async () => {
    const restore = vi.fn();
    const renderer = { dispose: vi.fn(async () => Promise.reject(new Error('lost'))) };
    restoreOnDispose(renderer, restore);

    await expect(renderer.dispose()).rejects.toThrow('lost');
    expect(restore).toHaveBeenCalledTimes(1);
  });

  it('lets the next renderer widen and record the original arrays again', () => {
    const attribute = { array: new Uint16Array([1, 2, 65535]) as ArrayLike<number> };
    const widen = () => {
      const backend = {
        attributeUtils: {
          createAttribute: (target: unknown) => {
            const owner = target as typeof attribute;
            if (owner.array instanceof Uint16Array) owner.array = new Uint32Array(owner.array);
          },
        },
        getBufferAttribute: (target: unknown) => target as typeof attribute,
      };
      const restore = trackWidenedVertexArrays(backend);
      backend.attributeUtils.createAttribute(attribute);
      return restore;
    };

    widen()(); // first renderer: widened, then restored on dispose
    expect(attribute.array).toBeInstanceOf(Uint16Array);
    widen()(); // second renderer: sees the original type, so it can restore it too
    expect(attribute.array).toBeInstanceOf(Uint16Array);
    expect(Array.from(attribute.array)).toEqual([1, 2, 65535]);
  });
});

describe('widened vertex arrays', () => {
  /** Mimics three r187: non-normalized 16 bit integer arrays become 32 bit on upload. */
  function fakeBackend() {
    return {
      attributeUtils: {
        createAttribute(attribute: unknown) {
          const owner = attribute as { array: ArrayLike<number> };
          if (owner.array instanceof Uint16Array) owner.array = new Uint32Array(owner.array);
        },
      },
      getBufferAttribute: (attribute: unknown) => attribute as { array: ArrayLike<number> },
    };
  }

  it('puts the original integer type back', () => {
    const backend = fakeBackend();
    const restore = trackWidenedVertexArrays(backend);
    const skinIndex = { array: new Uint16Array([0, 3, 65535, 7]) };
    const position = { array: new Float32Array([1, 2, 3]) };

    backend.attributeUtils.createAttribute(skinIndex);
    backend.attributeUtils.createAttribute(position);
    expect(skinIndex.array).toBeInstanceOf(Uint32Array);

    restore();

    expect(skinIndex.array).toBeInstanceOf(Uint16Array);
    expect([...skinIndex.array]).toEqual([0, 3, 65535, 7]);
    expect(position.array).toBeInstanceOf(Float32Array);
  });

  it('leaves an array that was replaced after the upload alone', () => {
    const backend = fakeBackend();
    const restore = trackWidenedVertexArrays(backend);
    const attribute: { array: ArrayLike<number> } = { array: new Uint16Array([1, 2]) };
    backend.attributeUtils.createAttribute(attribute);
    const replacement = new Uint32Array([9, 9]);
    attribute.array = replacement;

    restore();

    expect(attribute.array).toBe(replacement);
  });

  it('does nothing for a back end without attribute utilities', () => {
    const restore = trackWidenedVertexArrays({
      getBufferAttribute: (attribute: unknown) => attribute as { array: ArrayLike<number> },
    });
    expect(restore).not.toThrow();
  });
});
