import { describe, expect, it } from 'vitest';
import { advanceTo, advanceToClose, isFinished, type Assembling } from './assembling';

const work: Assembling = { itemId: 'a', steps: 6, done: 1, startedAt: 10_000, seenAt: 10_000 };

describe('the steps of the player (TASK-084)', () => {
  it('are whole ones, and what is left of the time counts for the next', () => {
    expect(advanceTo(work, 17_499)).toMatchObject({ done: 1, startedAt: 10_000 });
    const later = advanceTo(work, 26_000);
    expect(later).toEqual({ ...work, done: 3, startedAt: 25_000, seenAt: 26_000 });
    expect(advanceTo(later, 32_500).done).toBe(4);
  });

  it('never go past the last one, nor back', () => {
    const end = advanceTo(work, 10_000_000);
    expect(end.done).toBe(6);
    expect(isFinished(end)).toBe(true);
    expect(advanceTo(work, 0).done).toBe(1);
    expect(isFinished(work)).toBe(false);
  });

  it('stop a little after the last sign of a connection that was lost', () => {
    expect(advanceToClose(work, 18_000).done).toBe(2);
    expect(advanceToClose(work, 10_000_000).done).toBe(3);
  });
});
