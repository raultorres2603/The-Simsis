import { describe, expect, it } from 'vitest';
import { actionBlockDurationMs, isActionBlocked, type LocalActionTrigger } from './localActions';

function trigger(actionId: LocalActionTrigger['actionId'], receivedAt: number): LocalActionTrigger {
  return {
    actionId,
    phase: actionId === 'talk' ? 'overlay' : actionId === 'sit' ? 'enter' : 'exit',
    revision: 1,
    receivedAt,
  };
}

describe('local action blocking', () => {
  it('keeps the wave blocked while seated', () => {
    expect(actionBlockDurationMs('sit', true)).toBe(Infinity);
    expect(isActionBlocked(null, true, Date.now())).toBe(true);
  });

  it('blocks for the talk profile guard', () => {
    const talk = trigger('talk', 1000);
    expect(actionBlockDurationMs('talk', false)).toBe(3100);
    expect(isActionBlocked(talk, false, 4099)).toBe(true);
    expect(isActionBlocked(talk, false, 4100)).toBe(false);
  });

  it('blocks stand and sit transitions from their catalog guards', () => {
    expect(actionBlockDurationMs('stand', false)).toBe(5000);
    expect(actionBlockDurationMs('sit', false)).toBe(600);
    expect(isActionBlocked(trigger('stand', 1000), false, 5999)).toBe(true);
    expect(isActionBlocked(trigger('stand', 1000), false, 6000)).toBe(false);
    expect(isActionBlocked(trigger('sit', 1000), false, 1599)).toBe(true);
    expect(isActionBlocked(trigger('sit', 1000), false, 1600)).toBe(false);
  });

  it('does not block without a trigger and has no guard for Wave', () => {
    expect(isActionBlocked(null, false, 1000)).toBe(false);
    expect(actionBlockDurationMs('wave', false)).toBe(0);
    expect(actionBlockDurationMs('cheer', false)).toBe(0);
  });
});
