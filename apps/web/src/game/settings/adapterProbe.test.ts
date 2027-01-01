import { afterEach, describe, expect, it, vi } from 'vitest';
import { PROBE_LIMIT_MS, canDrawOnPage, type ProbedAdapter } from './adapterProbe';

const CARD = {} as ProbedAdapter;

describe('probe of a graphics card', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('tells whether the picture arrived', async () => {
    await expect(canDrawOnPage(CARD, () => Promise.resolve(true))).resolves.toBe(true);
    await expect(canDrawOnPage(CARD, () => Promise.resolve(false))).resolves.toBe(false);
  });

  it('takes an error as a card that cannot draw', async () => {
    const lost = () => Promise.reject(new Error('device lost'));
    await expect(canDrawOnPage(CARD, lost)).resolves.toBe(false);
  });

  it('does not wait for a card that never answers', async () => {
    vi.useFakeTimers();
    const answer = canDrawOnPage(CARD, () => new Promise(() => undefined));
    await vi.advanceTimersByTimeAsync(PROBE_LIMIT_MS);
    await expect(answer).resolves.toBe(false);
  });
});
