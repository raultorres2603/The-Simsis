import { describe, expect, it } from 'vitest';
import { advanceActionMachine, createActionMachineState } from '../scene/actionStateMachine';
import { localPlayerRuntime } from '../systems/localPlayer';
import {
  actionBlockDurationMs,
  beginAnchored,
  isActionBlocked,
  resetLocalActionState,
  type LocalActionTrigger,
} from './localActions';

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

describe('sitting after a reset', () => {
  const sit = (lastRevision: number) => {
    beginAnchored('mall1-terraza-chair-0-n', 0, 'sit');
    return advanceActionMachine(createActionMachineState(lastRevision), {
      trigger: localPlayerRuntime.actionTrigger,
      seated: true,
      moving: false,
      delta: 0.016,
      now: 0,
      wallClockMs: Date.now(),
      clipDuration: 1,
      hasClip: () => true,
    }).state;
  };

  it('still turns into the seat when the mounted avatar saw earlier actions', () => {
    const before = sit(0);
    // A floor change or reconnect resets the local state but keeps the avatar mounted.
    resetLocalActionState();
    const after = sit(before.lastRevision);
    resetLocalActionState();

    expect(after.state).toBe('sitDown');
    expect(after.transition?.endRotation).toBe(0);
  });
});
