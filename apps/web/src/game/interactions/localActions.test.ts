import { describe, expect, it } from 'vitest';
import { actionBlockDurationMs, isActionBlocked, type LocalActionTrigger } from './localActions';

function trigger(kind: LocalActionTrigger['kind'], at: number): LocalActionTrigger {
  return { kind, revision: 1, at };
}

describe('local action blocking', () => {
  it('keeps the wave blocked while seated', () => {
    expect(actionBlockDurationMs('sit', true)).toBe(Infinity);
    expect(isActionBlocked(null, true, Date.now())).toBe(true);
  });

  it('blocks for the talk duration plus a small guard', () => {
    const talk = trigger('talk', 1000);
    expect(actionBlockDurationMs('talk', false)).toBe(3100);
    expect(isActionBlocked(talk, false, 4099)).toBe(true);
    expect(isActionBlocked(talk, false, 4100)).toBe(false);
  });

  it('blocks stand and sit transitions', () => {
    expect(isActionBlocked(trigger('stand', 1000), false, 5999)).toBe(true);
    expect(isActionBlocked(trigger('stand', 1000), false, 6000)).toBe(false);
    expect(isActionBlocked(trigger('sit', 1000), false, 1599)).toBe(true);
    expect(isActionBlocked(trigger('sit', 1000), false, 1600)).toBe(false);
  });

  it('does not block without a trigger or for a standing sitting resume', () => {
    expect(isActionBlocked(null, false, 1000)).toBe(false);
    expect(actionBlockDurationMs('sitting', false)).toBe(0);
  });
});
