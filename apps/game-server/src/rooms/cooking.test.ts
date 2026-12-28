import { describe, expect, it } from 'vitest';
import { cookedMs, endedAt, goOn, isCooked, keptMs, type Cooking } from './cooking';

// 9.5 s of ingredients, 7.5 of tools, 10 of cutting, 14 on the hob and 5 to finish.
const PASTA: Cooking = { recipeId: 'tomato-pasta', doneMs: 9_500, startedAt: 1_000, seenAt: 1_000 };

describe('the time of a dish', () => {
  it('counts from the work that was done, up to the whole recipe', () => {
    expect(cookedMs(PASTA, 1_000)).toBe(9_500);
    expect(cookedMs(PASTA, 500)).toBe(9_500);
    expect(cookedMs(PASTA, 5_000)).toBe(13_500);
    expect(isCooked(PASTA, 37_499)).toBe(false);
    expect(isCooked(PASTA, 37_500)).toBe(true);
    expect(cookedMs(PASTA, 900_000)).toBe(46_000);
  });

  it('keeps whole steps, and goes on from them without losing time', () => {
    expect(keptMs(PASTA, 8_499)).toBe(9_500);
    const next = goOn(PASTA, 11_000);
    expect(next).toEqual({ ...PASTA, doneMs: 17_000, startedAt: 8_500, seenAt: 11_000 });
    expect(cookedMs(next, 11_000)).toBe(cookedMs(PASTA, 11_000));
  });

  it('ends a little after the last sign of a connection that was lost', () => {
    expect(endedAt(PASTA, 10_000)).toBe(10_000);
    expect(endedAt(PASTA, 100_000)).toBe(16_000);
  });
});
