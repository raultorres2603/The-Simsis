import {
  chooseFreeSeat,
  getInteractableById,
  getSeatPose,
  seatKey,
  translate,
  type ActionId,
} from '@the-simsis/game-config';
import type { Vec2 } from '@the-simsis/game-types';
import { useGameStore } from '../../state/useGameStore';
import { useRoomStore } from '../../state/useRoomStore';
import { roomClient } from '../../net/roomClient';
import { localPlayerRuntime } from '../systems/localPlayer';
import {
  beginSit,
  cancelPendingSit,
  cancelSittingDown,
  setPendingSit,
  standUpLocal,
} from './localActions';

function toast(key: Parameters<typeof translate>[1]): void {
  useGameStore.getState().showToast(translate(useGameStore.getState().locale, key));
}

/** Seat keys occupied by other players according to the latest broadcasts. */
export function getOccupiedSeatKeys(): Set<string> {
  const { latestActions, selfId } = useRoomStore.getState();
  const occupied = new Set<string>();
  for (const [playerId, action] of Object.entries(latestActions)) {
    if (playerId === selfId || !action.seated) continue;
    occupied.add(seatKey(action.seated.objectId, action.seated.seatIndex));
  }
  return occupied;
}

/**
 * Menu action entry point. The client picks the nearest free seat, walks to its
 * approach point, and only then starts the sit transition; the server
 * revalidates the object, seat, occupancy, and distance.
 */
export function requestObjectAction(objectId: string, actionId: ActionId): void {
  if (localPlayerRuntime.seated) return;

  const object = getInteractableById(objectId);
  if (!object || !object.actions.includes(actionId) || actionId !== 'sit') {
    toast('action.failed');
    return;
  }

  const seat = chooseFreeSeat(object, localPlayerRuntime.position, getOccupiedSeatKeys());
  if (!seat) {
    toast('action.seatOccupied');
    return;
  }

  const pose = getSeatPose(object, seat.index);
  if (!pose) {
    toast('action.failed');
    return;
  }

  useGameStore.getState().closeActionMenu();
  setPendingSit(object.id, seat.index, pose.approach);
  localPlayerRuntime.clickTarget = { x: pose.approach.x, z: pose.approach.z };
  localPlayerRuntime.running = false;
  localPlayerRuntime.activePath = null;
}

/**
 * Called by the avatar when the walk-to-seat follower has stopped. A close
 * arrival starts the sit; a failed arrival cancels and explains why.
 */
export function completePendingSit(): void {
  const pending = localPlayerRuntime.pendingSit;
  if (!pending) return;

  const distance = Math.hypot(
    localPlayerRuntime.position.x - pending.approach.x,
    localPlayerRuntime.position.z - pending.approach.z,
  );
  if (distance > 0.45) {
    cancelPendingSit();
    toast('action.tooFar');
    return;
  }

  if (!beginSit(pending.objectId, pending.seatIndex)) {
    toast('action.failed');
    return;
  }

  roomClient.sendAction({
    actionId: 'sit',
    objectId: pending.objectId,
    seatIndex: pending.seatIndex,
  });
}

/** Cancels a sit-down, frees the server seat, and leaves movement to the caller. */
export function cancelSitDown(): boolean {
  if (!cancelSittingDown()) return false;
  roomClient.sendAction({ actionId: 'stand' });
  return true;
}

/**
 * Requests standing. While sitting down this cancels the transition and frees
 * the seat; while standing up it only queues a new click target. A target is
 * applied after the stand-up transition completes.
 */
export function requestStandUp(target?: Vec2, running = false): void {
  if (localPlayerRuntime.transition === 'sitting-down') {
    if (!cancelSitDown()) return;
    if (target) {
      localPlayerRuntime.clickTarget = { x: target.x, z: target.z };
      localPlayerRuntime.running = running;
    }
    return;
  }

  if (localPlayerRuntime.transition === 'standing-up') {
    if (target) {
      localPlayerRuntime.pendingStandMovement = {
        target: { x: target.x, z: target.z },
        running,
      };
    }
    return;
  }

  const pending = target ? { target: { x: target.x, z: target.z }, running } : undefined;
  if (!standUpLocal(pending)) return;
  roomClient.sendAction({ actionId: 'stand' });
}
