import {
  APPROACH_ARRIVAL_TOLERANCE,
  chooseFreeSeat,
  getAnchoredExecution,
  getMealSpot,
  getSeatPose,
  getSeatStaging,
  CONTACT_STEP_MAX,
  canStepToContact,
  planRoute,
  plateInTheWay,
  seatKey,
  translate,
  type ActionId,
  type InteractableObject,
  type InteractableSeat,
} from '@the-simsis/game-config';
import type { Vec2 } from '@the-simsis/game-types';
import { useGameStore } from '../../state/useGameStore';
import { useRoomStore } from '../../state/useRoomStore';
import { getSeatedRemoteCircles } from '../../net/runtime';
import { roomClient } from '../../net/roomClient';
import { useWorldStore } from '../../state/useWorldStore';
import { goToBed, isSettled, occupiedBeds, ownBed, requestGetUp } from '../world/bed';
import { requestConsume } from '../world/heldItem';
import { localPlayerRuntime } from '../systems/localPlayer';
import { findInteractable, getActiveNavGrid, getActiveWorld } from '../world/activeWorld';
import {
  beginAnchored,
  cancelAnchoredEntry,
  cancelPendingSit,
  setPendingAction,
  standUpLocal,
} from './localActions';

function toast(key: Parameters<typeof translate>[1]): void {
  useGameStore.getState().showToast(translate(useGameStore.getState().locale, key));
}

/** Seat keys occupied by other players according to the latest broadcasts. */
function getOccupiedSeatKeys(): Set<string> {
  const { latestActions, selfId } = useRoomStore.getState();
  const occupied = new Set(occupiedBeds());
  for (const [playerId, action] of Object.entries(latestActions)) {
    if (playerId === selfId || !action.seated) continue;
    occupied.add(seatKey(action.seated.objectId, action.seated.seatIndex));
  }
  return occupied;
}

/** Toast key for an object whose seats are all taken; a bed says so in its own words. */
export function occupiedMessageKey(
  actionId: ActionId,
): 'action.bedOccupied' | 'action.seatOccupied' {
  return getAnchoredExecution(actionId)?.pose === 'lying'
    ? 'action.bedOccupied'
    : 'action.seatOccupied';
}

/** True when every seat of the object is held by another player (display hint only). */
export function isObjectFull(objectId: string, occupied = getOccupiedSeatKeys()): boolean {
  const object = findInteractable(objectId);
  if (!object || object.seats.length === 0) return false;
  return object.seats.every((_, index) => occupied.has(seatKey(object.id, index)));
}

/** Dining needs an item in hand that is not being consumed already. */
function canDine(): boolean {
  return useWorldStore.getState().heldItem?.status === 'held';
}

/** Asks the room to consume the held item; it plays only after the room confirms. */
export function requestEatHeldItem(): void {
  const item = useWorldStore.getState().heldItem;
  if (!item) return;
  if (
    item.status !== 'held' ||
    ownBed() !== null ||
    // While the plate is still on its way to the table, the meal starts once seated.
    isServing()
  ) {
    toast('needs.error.busy');
    return;
  }
  if (useRoomStore.getState().status !== 'online') {
    toast('needs.error.unavailable');
    return;
  }
  const expired = item.expiresAt <= Date.now();
  const sent = requestConsume((actionId, orderId) => roomClient.sendAction({ actionId, orderId }));
  if (!sent && !expired) toast('needs.error.unavailable');
}

/** The dish is being served or the diner is still sitting down. */
export function isServing(): boolean {
  return localPlayerRuntime.seated?.actionId === 'dine' && localPlayerRuntime.transition !== null;
}

/** Starts the meal once seated, only when the room also has the player at that table. */
export function startServedMeal(): void {
  const { latestActions, selfId } = useRoomStore.getState();
  const confirmed = selfId ? latestActions[selfId]?.seated : null;
  if (localPlayerRuntime.seated?.actionId !== 'dine' || confirmed?.actionId !== 'dine') return;
  if (canDine()) requestEatHeldItem();
}

/** Where a route starts: beside the last seat when still standing at its contact. */
function walkOrigin(): Vec2 {
  const { position, seatExit } = localPlayerRuntime;
  if (
    seatExit &&
    Math.hypot(seatExit.x - position.x, seatExit.z - position.z) <= CONTACT_STEP_MAX
  ) {
    return seatExit;
  }
  return position;
}

/** The nearest free seat that can actually be walked to; null when none can. */
function chooseReachableSeat(
  object: InteractableObject,
  occupied: ReadonlySet<string>,
): InteractableSeat | null {
  const skipped = new Set(occupied);
  const from = walkOrigin();
  const blockers = getSeatedRemoteCircles();
  for (;;) {
    const seat = chooseFreeSeat(object, localPlayerRuntime.position, skipped);
    if (!seat) return null;
    const staging = getSeatStaging(object, seat.index);
    if (planRoute(getActiveNavGrid(), from, staging, { blockers })) return seat;
    skipped.add(seatKey(object.id, seat.index));
  }
}

/**
 * Menu action entry point for any anchored action. The client picks the nearest
 * free seat, walks to its approach point, and only then starts the enter
 * transition; the server revalidates the object, seat, occupancy, and distance.
 */
export function requestObjectAction(objectId: string, actionId: ActionId): void {
  if (isSettled()) return;

  const object = findInteractable(objectId);
  const nothingToEat = actionId === 'dine' && !canDine();
  if (
    !object ||
    !object.actions.includes(actionId) ||
    !getAnchoredExecution(actionId) ||
    nothingToEat
  ) {
    toast('action.failed');
    return;
  }

  // Both hands are needed to change and for the blanket.
  if (actionId === 'sleep' && useWorldStore.getState().heldItem) {
    toast('kitchen.handsFull');
    return;
  }

  const occupied = getOccupiedSeatKeys();
  if (!chooseFreeSeat(object, localPlayerRuntime.position, occupied)) {
    toast(occupiedMessageKey(actionId));
    return;
  }
  const seat = chooseReachableSeat(object, occupied);
  if (!seat) {
    toast('action.unreachable');
    return;
  }

  // Nobody puts a dish down on a dirty plate (TASK-087).
  const plates = useWorldStore.getState().kitchen?.plates ?? [];
  const setting = actionId === 'dine' ? getMealSpot(object, seat.index) : null;
  if (setting && plateInTheWay(plates, setting)) {
    toast('kitchen.plateInTheWay');
    return;
  }

  const pose = getSeatPose(object, seat.index, actionId);
  if (!pose) {
    toast('action.failed');
    return;
  }

  useGameStore.getState().closeActionMenu();
  setPendingAction(object.id, seat.index, actionId, pose.approach);
  localPlayerRuntime.clickTarget = { x: pose.approach.x, z: pose.approach.z };
  localPlayerRuntime.running = false;
  localPlayerRuntime.activePath = null;
}

/**
 * Called by the avatar when the walk-to-anchor follower has stopped. The clip
 * starts only after the follower is within the arrival tolerance; a failed
 * arrival cancels and explains why.
 */
export function completePendingSit(): void {
  const pending = localPlayerRuntime.pendingSit;
  if (!pending) return;
  // The item was eaten or expired on the way: there is nothing to serve.
  if (pending.actionId === 'dine' && !canDine()) {
    cancelPendingSit();
    return;
  }

  const { position } = localPlayerRuntime;
  const distance = Math.hypot(position.x - pending.approach.x, position.z - pending.approach.z);
  if (distance > APPROACH_ARRIVAL_TOLERANCE) {
    // The walk ends at a body-clear staging point; walk the short catalog
    // contact segment at normal Walk speed, then start the clip at the shin
    // contact instead of sliding in from the staging point.
    if (canStepToContact(position, pending.approach, getActiveWorld().geometry)) {
      localPlayerRuntime.seatExit = { ...localPlayerRuntime.position };
      localPlayerRuntime.recovery = {
        approach: { x: pending.approach.x, z: pending.approach.z },
        destination: null,
        running: false,
      };
      return;
    }
    cancelPendingSit();
    toast('action.tooFar');
    return;
  }

  if (pending.actionId === 'sleep') {
    goToBed(pending.objectId, pending.seatIndex);
    return;
  }
  if (!beginAnchored(pending.objectId, pending.seatIndex, pending.actionId)) {
    toast('action.failed');
    return;
  }

  roomClient.sendAction({
    actionId: pending.actionId,
    objectId: pending.objectId,
    seatIndex: pending.seatIndex,
  });
}

/**
 * Cancels an anchored enter, frees the server seat through its release action,
 * and leaves the recovery/destination handling to the local runtime.
 */
export function cancelSitDown(target?: Vec2, running = false): boolean {
  const releaseActionId = cancelAnchoredEntry({ target, running });
  if (!releaseActionId) return false;
  roomClient.sendAction({ actionId: releaseActionId });
  return true;
}

/**
 * Requests standing. While sitting down this cancels the transition and frees
 * the seat; while standing up it only queues a new click target. A target is
 * applied after the exit transition completes.
 */
export function requestStandUp(target?: Vec2, running = false): void {
  if (requestGetUp(target && { target: { x: target.x, z: target.z }, running })) return;
  if (localPlayerRuntime.transition === 'sitting-down') {
    cancelSitDown(target, running);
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

  const seated = localPlayerRuntime.seated;
  if (!seated) return;
  const releaseActionId = getAnchoredExecution(seated.actionId)?.releaseActionId ?? 'stand';
  const pending = target ? { target: { x: target.x, z: target.z }, running } : undefined;
  if (!standUpLocal(pending)) return;
  roomClient.sendAction({ actionId: releaseActionId });
}
