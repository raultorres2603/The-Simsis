import {
  SIT_ENTER_PHASE,
  STAND_EXIT_PHASE,
  getInteractableById,
  getInteractableAt,
  getSeatPose,
  getSeatStaging,
} from '@the-simsis/game-config';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  completePendingSit,
  isObjectFull,
  occupiedMessageKey,
  requestEatHeldItem,
  requestObjectAction,
  requestStandUp,
  startServedMeal,
} from './actionExecutor';
import { resetLocalActionState } from './localActions';
import { useWorldStore } from '../../state/useWorldStore';
import { dropHeldItem } from '../world/heldItem';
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
    status: 'offline',
  },
  sendAction: vi.fn(() => true),
  seatedCircles: [] as { x: number; z: number; radius: number }[],
}));

vi.mock('../../state/useGameStore', () => ({
  useGameStore: { getState: () => mocks.gameStore, subscribe: vi.fn() },
}));

vi.mock('../../state/useRoomStore', () => ({
  useRoomStore: { getState: () => mocks.roomStore, subscribe: vi.fn() },
}));

vi.mock('../../net/runtime', () => ({
  getSeatedRemoteCircles: () => mocks.seatedCircles,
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

  it('dines only with an item in hand and eats it only once seated (TASK-070)', () => {
    mocks.roomStore.status = 'online';
    useWorldStore.setState({ mapId: 'mall', heldItem: null });
    const chair = getInteractableById('mall-mercat-chair-0-n')!;
    const pose = getSeatPose(chair, 0, 'dine')!;
    localPlayerRuntime.position = { ...getSeatStaging(chair, 0)[0]! };

    requestObjectAction(chair.id, 'dine');
    expect(localPlayerRuntime.pendingSit).toBeNull();
    expect(mocks.gameStore.showToast).toHaveBeenCalledTimes(1);

    const orderId = '11111111-1111-4111-8111-111111111111';
    useWorldStore.setState({
      heldItem: {
        kind: 'food',
        itemId: 'salad',
        orderId,
        expiresAt: Date.now() + 60_000,
        status: 'held',
      },
    });
    requestObjectAction(chair.id, 'dine');
    expect(localPlayerRuntime.pendingSit?.actionId).toBe('dine');

    localPlayerRuntime.clickTarget = null;
    localPlayerRuntime.position = { ...pose.approach };
    completePendingSit();
    expect(mocks.sendAction).toHaveBeenLastCalledWith({
      actionId: 'dine',
      objectId: chair.id,
      seatIndex: 0,
    });

    // Serving and sitting down: pressing Eat must not start the meal early.
    mocks.gameStore.showToast.mockClear();
    requestEatHeldItem();
    expect(mocks.sendAction).toHaveBeenCalledTimes(1);
    expect(mocks.gameStore.showToast).toHaveBeenCalledTimes(1);

    localPlayerRuntime.transition = null;
    // The room has not confirmed the seat yet, so the receipt is not spent.
    startServedMeal();
    expect(mocks.sendAction).toHaveBeenCalledTimes(1);
    mocks.roomStore.latestActions = {
      self: { seated: { objectId: chair.id, seatIndex: 0, actionId: 'dine' } },
    };
    startServedMeal();
    expect(mocks.sendAction).toHaveBeenLastCalledWith({ actionId: 'eat', orderId });
    startServedMeal();
    expect(mocks.sendAction).toHaveBeenCalledTimes(2);
    dropHeldItem();
    useWorldStore.setState({ mapId: 'plaza' });
  });

  it('does not serve an item that was eaten on the way to the table (TASK-070)', () => {
    useWorldStore.setState({ mapId: 'mall' });
    const chair = getInteractableById('mall-mercat-chair-0-n')!;
    localPlayerRuntime.position = { ...getSeatPose(chair, 0, 'dine')!.approach };
    localPlayerRuntime.pendingSit = {
      objectId: chair.id,
      seatIndex: 0,
      actionId: 'dine',
      approach: { ...localPlayerRuntime.position },
    };
    useWorldStore.setState({
      heldItem: {
        kind: 'food',
        itemId: 'salad',
        orderId: '11111111-1111-4111-8111-111111111111',
        expiresAt: Date.now() + 60_000,
        status: 'consumed',
      },
    });
    completePendingSit();
    expect(localPlayerRuntime.pendingSit).toBeNull();
    expect(localPlayerRuntime.seated).toBeNull();
    expect(mocks.sendAction).not.toHaveBeenCalled();
    dropHeldItem();
    useWorldStore.setState({ mapId: 'plaza' });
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
      actionId: 'sit',
    });
    expect(localPlayerRuntime.actionTrigger?.actionId).toBe('sit');
    expect(localPlayerRuntime.actionTrigger?.phase).toBe('enter');
    expect(localPlayerRuntime.transition).toBe('sitting-down');
    const sitPose = getSeatPose(bench, pending.seatIndex);
    expect(sitPose).not.toBeNull();
    if (!sitPose) return;
    expect(localPlayerRuntime.actionTrigger?.transition).toMatchObject({
      actionId: 'sit',
      phase: 'enter',
      startPosition: pending.approach,
      endPosition: sitPose.position,
      clipPhase: SIT_ENTER_PHASE,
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
    expect(localPlayerRuntime.actionTrigger?.actionId).toBe('sit');
    expect(localPlayerRuntime.actionTrigger?.phase).toBe('exit');
    expect(localPlayerRuntime.transition).toBe('standing-up');
    expect(localPlayerRuntime.actionTrigger?.transition).toMatchObject({
      actionId: 'sit',
      phase: 'exit',
      startPosition: sitPose.position,
      endPosition: sitPose.approach,
      clipPhase: STAND_EXIT_PHASE,
    });
    expect(mocks.sendAction).toHaveBeenLastCalledWith({ actionId: 'stand' });
    expect(localPlayerRuntime.position).toEqual(sitPose.position);
  });

  it('cancels a sit-down at the contact and walks to a new destination', () => {
    const bench = getInteractableById('bench-0');
    if (!bench) throw new Error('bench expected');
    requestObjectAction('bench-0', 'sit');
    const pending = localPlayerRuntime.pendingSit;
    if (!pending) throw new Error('pending sit expected');
    localPlayerRuntime.position = { x: pending.approach.x, z: pending.approach.z };
    completePendingSit();

    const current = { ...localPlayerRuntime.position };
    const target = { x: 2.5, z: 5.5 };

    requestStandUp(target);

    expect(localPlayerRuntime.transition).toBeNull();
    expect(localPlayerRuntime.seated).toBeNull();
    expect(localPlayerRuntime.clickTarget).toEqual(target);
    expect(localPlayerRuntime.recovery).toBeNull();
    expect(localPlayerRuntime.position).toEqual(current);
    expect(mocks.sendAction).toHaveBeenLastCalledWith({ actionId: 'stand' });
  });

  it('cancels inside the footprint onto a recovery segment without teleporting', () => {
    const bench = getInteractableById('bench-0');
    if (!bench) throw new Error('bench expected');
    requestObjectAction('bench-0', 'sit');
    const pending = localPlayerRuntime.pendingSit;
    if (!pending) throw new Error('pending sit expected');
    localPlayerRuntime.position = { x: pending.approach.x, z: pending.approach.z };
    completePendingSit();

    const pose = getSeatPose(bench, pending.seatIndex)!;
    localPlayerRuntime.position = {
      x: (pending.approach.x + pose.position.x) / 2,
      z: (pending.approach.z + pose.position.z) / 2,
    };
    const current = { ...localPlayerRuntime.position };
    const target = { x: 2.5, z: 5.5 };

    requestStandUp(target);

    expect(localPlayerRuntime.transition).toBeNull();
    expect(localPlayerRuntime.seated).toBeNull();
    expect(localPlayerRuntime.clickTarget).toBeNull();
    expect(localPlayerRuntime.position).toEqual(current);
    expect(localPlayerRuntime.recovery).toMatchObject({
      approach: pose.approach,
      destination: target,
      running: false,
    });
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

  it('queues a running target while standing up and preserves the gait', () => {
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
    const runTarget = { x: 4, z: 5 };
    requestStandUp(runTarget, true);
    expect(localPlayerRuntime.pendingStandMovement).toEqual({
      target: runTarget,
      running: true,
    });
    expect(localPlayerRuntime.clickTarget).toBeNull();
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

describe('state-aware beds and seats (TASK-055)', () => {
  it('reports a full bed with the bed message', () => {
    mocks.roomStore.latestActions = {
      other: { seated: { objectId: 'mall1-showroom-bed-0', seatIndex: 0, actionId: 'sleep' } },
    };
    expect(isObjectFull('mall1-showroom-bed-0')).toBe(true);
    expect(isObjectFull('mall1-showroom-bed-1')).toBe(false);
    expect(occupiedMessageKey('sleep')).toBe('action.bedOccupied');
    expect(occupiedMessageKey('sit')).toBe('action.seatOccupied');
    mocks.roomStore.latestActions = {};
  });

  it('does not count the local player as an occupant', () => {
    mocks.roomStore.latestActions = {
      self: { seated: { objectId: 'mall1-showroom-bed-0', seatIndex: 0, actionId: 'sleep' } },
    };
    expect(isObjectFull('mall1-showroom-bed-0')).toBe(false);
    mocks.roomStore.latestActions = {};
  });
});

describe('reaching a seat (TASK-056)', () => {
  beforeEach(() => {
    resetLocalActionState();
    localPlayerRuntime.position = { x: 0.8, z: 5.4 };
    localPlayerRuntime.clickTarget = null;
    localPlayerRuntime.seated = null;
    localPlayerRuntime.pendingSit = null;
    mocks.seatedCircles = [];
    mocks.gameStore.showToast.mockClear();
    mocks.roomStore.latestActions = {};
  });

  afterEach(() => {
    resetLocalActionState();
  });

  it('steps from the staging point to the contact and remembers the way out', () => {
    requestObjectAction('bench-0', 'sit');
    const pending = localPlayerRuntime.pendingSit;
    if (!pending) throw new Error('pending sit expected');
    const staging = getSeatStaging(getInteractableById('bench-0')!, pending.seatIndex)[0]!;
    localPlayerRuntime.clickTarget = null;
    localPlayerRuntime.position = { ...staging };

    completePendingSit();

    expect(localPlayerRuntime.recovery?.approach).toEqual(pending.approach);
    expect(localPlayerRuntime.seatExit).toEqual(staging);
    expect(mocks.gameStore.showToast).not.toHaveBeenCalled();
  });

  it('refuses a seat that no route reaches instead of walking into props', () => {
    const bench = getInteractableById('bench-0')!;
    mocks.seatedCircles = [{ x: bench.position.x, z: bench.position.z, radius: 2.5 }];

    requestObjectAction('bench-0', 'sit');

    expect(localPlayerRuntime.pendingSit).toBeNull();
    expect(localPlayerRuntime.clickTarget).toBeNull();
    expect(mocks.gameStore.showToast).toHaveBeenCalledTimes(1);
  });
});
