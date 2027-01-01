import { describe, expect, it, vi } from 'vitest';
import { chooseWebGPUCard, type GpuLike } from './webgpuSupport';

const INTEL = { info: { vendor: 'intel', architecture: 'gen-12lp' } };
const NVIDIA = { info: { vendor: 'nvidia', architecture: 'blackwell' } };

/** A browser that answers each power preference with a card. */
const withCards = (fast: unknown, frugal: unknown = fast) =>
  ({
    requestAdapter: vi.fn(({ powerPreference }: { powerPreference: string }) =>
      Promise.resolve(powerPreference === 'low-power' ? frugal : fast),
    ),
  }) as unknown as GpuLike;

const draws = (answer: boolean) => vi.fn(() => Promise.resolve(answer));

describe('a device where WebGPU cannot be used', () => {
  it('rejects a browser without WebGPU', async () => {
    await expect(chooseWebGPUCard('high-performance', undefined)).rejects.toMatchObject({
      reason: 'no-webgpu',
    });
  });

  it.each(['high-performance', 'low-power'] as const)(
    'rejects when there is no adapter, or asking for it fails: %s',
    async (wanted) => {
      await expect(chooseWebGPUCard(wanted, withCards(null))).rejects.toMatchObject({
        reason: 'no-adapter',
      });
      const blocked = { requestAdapter: () => Promise.reject(new Error('blocked')) };
      await expect(chooseWebGPUCard(wanted, blocked)).rejects.toMatchObject({
        reason: 'no-adapter',
      });
    },
  );

  it('rejects an adapter that draws without a graphics card', async () => {
    const current = withCards({ info: { isFallbackAdapter: true } });
    const older = withCards({ isFallbackAdapter: true });
    for (const gpu of [current, older]) {
      await expect(chooseWebGPUCard('high-performance', gpu)).rejects.toMatchObject({
        reason: 'software',
      });
    }
  });
});

describe('the choice between two cards', () => {
  it('takes the dedicated one when it can draw on the page', async () => {
    const canDraw = draws(true);
    const gpu = withCards(NVIDIA, INTEL);
    await expect(chooseWebGPUCard('high-performance', gpu, canDraw)).resolves.toBe(
      'high-performance',
    );
    expect(canDraw).toHaveBeenCalledWith(NVIDIA);
  });

  it('takes the integrated one when the dedicated one cannot', async () => {
    const gpu = withCards(NVIDIA, INTEL);
    await expect(chooseWebGPUCard('high-performance', gpu, draws(false))).resolves.toBe(
      'low-power',
    );
  });

  it('tries nothing when there is one card or the integrated one was chosen', async () => {
    const canDraw = draws(false);
    await expect(chooseWebGPUCard('high-performance', withCards(INTEL), canDraw)).resolves.toBe(
      'high-performance',
    );
    await expect(chooseWebGPUCard('low-power', withCards(NVIDIA, INTEL), canDraw)).resolves.toBe(
      'low-power',
    );
    expect(canDraw).not.toHaveBeenCalled();
  });

  it('uses the only one that is a graphics card', async () => {
    const software = { info: { isFallbackAdapter: true } };
    await expect(chooseWebGPUCard('high-performance', withCards(software, INTEL))).resolves.toBe(
      'low-power',
    );
    await expect(chooseWebGPUCard('high-performance', withCards(NVIDIA, null))).resolves.toBe(
      'high-performance',
    );
  });
});
