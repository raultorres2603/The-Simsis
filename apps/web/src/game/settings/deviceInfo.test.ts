import { describe, expect, it, vi } from 'vitest';
import { readGpu, readProcessor, readWebGLCard } from './deviceInfo';

const DEBUG_INFO = { UNMASKED_RENDERER_WEBGL: 1, UNMASKED_VENDOR_WEBGL: 2 };

describe('graphics card', () => {
  it('reads the name in a context of 1 × 1 and releases it', () => {
    const loseContext = vi.fn();
    const getContext = vi.fn(() => ({
      getExtension: (name: string) =>
        name === 'WEBGL_lose_context' ? { loseContext } : DEBUG_INFO,
      getParameter: () => 'Apple GPU',
    }));
    const canvas = { width: 300, height: 150, getContext };
    expect(readWebGLCard('low-power', canvas as never)).toBe('Apple GPU');
    expect([canvas.width, canvas.height]).toEqual([1, 1]);
    expect(getContext).toHaveBeenCalledWith('webgl2', { powerPreference: 'low-power' });
    expect(loseContext).toHaveBeenCalledOnce();
  });

  it('has no name without WebGL 2', () => {
    expect(readWebGLCard('low-power', { getContext: () => null } as never)).toBeNull();
    const blocked = {
      getContext: () => {
        throw new Error('blocked');
      },
    };
    expect(readWebGLCard('low-power', blocked as never)).toBeNull();
  });

  it('opens no other context when the game draws with WebGL', () => {
    const readWebGL = vi.fn();
    const engine = { backend: 'webgl', label: 'Mali-G78' } as const;
    expect(readGpu(engine, 'high-performance', readWebGL)?.name).toBe('Mali-G78');
    expect(readWebGL).not.toHaveBeenCalled();
  });

  it('is unknown until an engine draws', () => {
    expect(readGpu(null, 'high-performance')).toBeNull();
  });
});

describe('processor', () => {
  it('reads what Chrome gives', async () => {
    const info = await readProcessor({
      hardwareConcurrency: 16,
      cpuPerformance: 4,
      userAgentData: {
        getHighEntropyValues: async () => ({ architecture: 'x86', bitness: '64' }),
      },
    });
    expect(info).toEqual({ cores: 16, architecture: 'x86', bits: 64, tier: 4 });
  });

  it('leaves out what a browser does not have, hides or rejects', async () => {
    const nothing = { cores: null, architecture: null, bits: null, tier: null };
    expect(await readProcessor({})).toEqual(nothing);
    expect(
      await readProcessor({
        cpuPerformance: 0,
        userAgentData: { getHighEntropyValues: () => Promise.reject(new Error('denied')) },
      }),
    ).toEqual(nothing);
  });
});
