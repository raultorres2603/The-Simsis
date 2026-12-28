import { describe, expect, it } from 'vitest';
import { cookedMs, endedAt, goOn, isCooked, keptMs, type Cooking } from './cooking';

// 8 s of ingredients, 8 of tools, 11 of cutting, 14 on the hob and 5 to finish.
const PASTA: Cooking = { recipeId: 'tomato-pasta', doneMs: 8_000, startedAt: 1_000, seenAt: 1_000 };

describe('the time of a dish', () => {
  it('counts from the work that was done, up to the whole recipe', () => {
    expect(cookedMs(PASTA, 1_000)).toBe(8_000);
    expect(cookedMs(PASTA, 500)).toBe(8_000);
    expect(cookedMs(PASTA, 5_000)).toBe(12_000);
    expect(isCooked(PASTA, 38_999)).toBe(false);
    expect(isCooked(PASTA, 39_000)).toBe(true);
    expect(cookedMs(PASTA, 900_000)).toBe(46_000);
  });

  it('keeps whole steps, and goes on from them without losing time', () => {
    expect(keptMs(PASTA, 8_999)).toBe(8_000);
    const next = goOn(PASTA, 11_000);
    expect(next).toEqual({ ...PASTA, doneMs: 16_000, startedAt: 9_000, seenAt: 11_000 });
    expect(cookedMs(next, 11_000)).toBe(cookedMs(PASTA, 11_000));
  });

  it('ends a little after the last sign of a connection that was lost', () => {
    expect(endedAt(PASTA, 10_000)).toBe(10_000);
    expect(endedAt(PASTA, 100_000)).toBe(16_000);
  });
});
