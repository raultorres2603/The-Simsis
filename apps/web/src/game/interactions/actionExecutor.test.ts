import { getInteractableById, getInteractableAt, getSeatPose } from '@the-simsis/game-config';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { completePendingSit, requestObjectAction, requestStandUp } from './actionExecutor';
import { resetLocalActionState } from './localActions';
import { localPlayerRuntime } from '../systems/localPlayer';

const mocks = vi.hoisted(() => ({
  gameStore: {
    closeActionMenu: vi.fn(),
    showToast: vi.fn(),
    locale: 'en',
  },
  roomStore: {
    latestActions: {} as Record<string, unknown>,
    selfId: 'self',
  },
  sendAction: vi.fn(() => true),
}));

vi.mock('../../state/useGameStore', () => ({
  useGameStore: { getState: () => mocks.gameStore },
}));

vi.mock('../../state/useRoomStore', () => ({
  useRoomStore: { getState: () => mocks.roomStore },
}));

vi.mock('../../net/roomClient', () => ({
  roomClient: { sendAction: mocks.sendAction },
}));

describe('click-to-action integration flow', () => {
  beforeEach(() => {
    resetLocalActionState();
    localPlayerRuntime.position = { x: 0.8, z: 5.4 };
    localPlayerRuntime.rotation = 0;
    localPlayerRuntime.moving = false;
    localPlayerRuntime.clickTarget = null;
    localPlayerRuntime.running = false;
    localPlayerRuntime.activePath = null;
    localPlayerRuntime.seated = null;
    localPlayerRuntime.pendingSit = null;
    localPlayerRuntime.actionTrigger = null;
    localPlayerRuntime.standLockUntil = 0;
    mocks.gameStore.closeActionMenu.mockClear();
    mocks.gameStore.showToast.mockClear();
    mocks.sendAction.mockClear();
    mocks.roomStore.latestActions = {};
  });

  afterEach(() => {
    resetLocalActionState();
  });

  it('runs click hit-test → menu action → approach → sit → stand', () => {
    const bench = getInteractableById('bench-0');
    expect(bench).not.toBeNull();
    if (!bench) return;

    const hit = getInteractableAt(bench.position.x, bench.position.z);
    expect(hit?.id).toBe('bench-0');

    requestObjectAction('bench-0', 'sit');
    expect(mocks.gameStore.closeActionMenu).toHaveBeenCalledTimes(1);
    expect(localPlayerRuntime.pendingSit).not.toBeNull();
    const pending = localPlayerRuntime.pendingSit;
    if (!pending) throw new Error('pending sit expected');
    expect(localPlayerRuntime.clickTarget).toEqual(pending.approach);

    localPlayerRuntime.position = { x: pending.approach.x, z: pending.approach.z };
    completePendingSit();

    expect(localPlayerRuntime.seated).toEqual({
      objectId: 'bench-0',
      seatIndex: pending.seatIndex,
    });
    expect(localPlayerRuntime.actionTrigger?.kind).toBe('sit');
    expect(mocks.sendAction).toHaveBeenCalledWith({
      actionId: 'sit',
      objectId: 'bench-0',
      seatIndex: pending.seatIndex,
    });

    requestStandUp();
    expect(localPlayerRuntime.seated).toBeNull();
    expect(localPlayerRuntime.actionTrigger?.kind).toBe('stand');
    expect(mocks.sendAction).toHaveBeenLastCalledWith({ actionId: 'stand' });

    const seatPose = getSeatPose(bench, pending.seatIndex);
    expect(seatPose).not.toBeNull();
    if (seatPose) {
      expect(localPlayerRuntime.position.x).toBeCloseTo(seatPose.approach.x, 6);
      expect(localPlayerRuntime.position.z).toBeCloseTo(seatPose.approach.z, 6);
    }
  });

  it('skips an occupied seat and reports a full bench', () => {
    mocks.roomStore.latestActions = {
      other: {
        actionId: 'sit',
        at: 1000,
        revision: 1,
        seated: { objectId: 'bench-0', seatIndex: 0 },
      },
    };

    requestObjectAction('bench-0', 'sit');
    expect(localPlayerRuntime.pendingSit?.seatIndex).not.toBe(0);

    for (const seatIndex of [0, 1, 2]) {
      mocks.roomStore.latestActions[`other-${seatIndex}`] = {
        actionId: 'sit',
        at: 1000,
        revision: seatIndex + 1,
        seated: { objectId: 'bench-0', seatIndex },
      };
    }
    resetLocalActionState();
    requestObjectAction('bench-0', 'sit');
    expect(localPlayerRuntime.pendingSit).toBeNull();
    expect(mocks.gameStore.showToast).toHaveBeenCalled();
  });
});
