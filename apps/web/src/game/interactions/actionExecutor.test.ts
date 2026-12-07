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
    expect(localPlayerRuntime.transition).toBe('sitting-down');
    const sitPose = getSeatPose(bench, pending.seatIndex);
    expect(sitPose).not.toBeNull();
    if (!sitPose) return;
    expect(localPlayerRuntime.actionTrigger?.transition).toMatchObject({
      startPosition: pending.approach,
      endPosition: sitPose.position,
      durationMs: 2900,
    });
    expect(mocks.sendAction).toHaveBeenCalledWith({
      actionId: 'sit',
      objectId: 'bench-0',
      seatIndex: pending.seatIndex,
    });

    // The overlay completion owns this in the app; simulate it here.
    localPlayerRuntime.transition = null;
    localPlayerRuntime.position = {
      x: sitPose.position.x,
      z: sitPose.position.z,
    };

    requestStandUp();
    expect(localPlayerRuntime.seated).toBeNull();
    expect(localPlayerRuntime.actionTrigger?.kind).toBe('stand');
    expect(localPlayerRuntime.transition).toBe('standing-up');
    expect(localPlayerRuntime.actionTrigger?.transition).toMatchObject({
      startPosition: sitPose.position,
      endPosition: sitPose.approach,
      durationMs: 2400,
    });
    expect(mocks.sendAction).toHaveBeenLastCalledWith({ actionId: 'stand' });
    expect(localPlayerRuntime.position).toEqual(sitPose.position);
  });

  it('cancels a sit-down and resumes walking from the current position', () => {
    const bench = getInteractableById('bench-0');
    if (!bench) throw new Error('bench expected');
    requestObjectAction('bench-0', 'sit');
    const pending = localPlayerRuntime.pendingSit;
    if (!pending) throw new Error('pending sit expected');
    localPlayerRuntime.position = { x: pending.approach.x, z: pending.approach.z };
    completePendingSit();

    localPlayerRuntime.position = {
      x: (pending.approach.x + getSeatPose(bench, pending.seatIndex)!.position.x) / 2,
      z: (pending.approach.z + getSeatPose(bench, pending.seatIndex)!.position.z) / 2,
    };
    const current = { ...localPlayerRuntime.position };
    const target = { x: 2.5, z: 5.5 };

    requestStandUp(target);

    expect(localPlayerRuntime.transition).toBeNull();
    expect(localPlayerRuntime.seated).toBeNull();
    expect(localPlayerRuntime.clickTarget).toEqual(target);
    expect(localPlayerRuntime.position).toEqual(current);
    expect(mocks.sendAction).toHaveBeenLastCalledWith({ actionId: 'stand' });
  });

  it('queues a click target while standing up and applies it on completion', () => {
    const bench = getInteractableById('bench-0');
    if (!bench) throw new Error('bench expected');
    requestObjectAction('bench-0', 'sit');
    const pending = localPlayerRuntime.pendingSit;
    if (!pending) throw new Error('pending sit expected');
    localPlayerRuntime.position = { x: pending.approach.x, z: pending.approach.z };
    completePendingSit();

    const seatPose = getSeatPose(bench, pending.seatIndex)!;
    localPlayerRuntime.transition = null;
    localPlayerRuntime.position = { x: seatPose.position.x, z: seatPose.position.z };
    requestStandUp();
    const firstTarget = { x: 3, z: 6 };
    requestStandUp(firstTarget);
    expect(localPlayerRuntime.pendingStandMovement).toEqual({
      target: firstTarget,
      running: false,
    });
    expect(localPlayerRuntime.clickTarget).toBeNull();

    // The overlay completion applies the queued target (simulated here).
    localPlayerRuntime.transition = null;
    const queued = localPlayerRuntime.pendingStandMovement;
    localPlayerRuntime.pendingStandMovement = null;
    localPlayerRuntime.position = { x: seatPose.approach.x, z: seatPose.approach.z };
    if (queued) {
      localPlayerRuntime.clickTarget = { ...queued.target };
      localPlayerRuntime.running = queued.running;
    }
    expect(localPlayerRuntime.clickTarget).toEqual(firstTarget);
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
