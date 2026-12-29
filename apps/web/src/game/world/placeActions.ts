import { APPROACH_ARRIVAL_TOLERANCE, translate, type WorldTarget } from '@the-simsis/game-config';
import type { Vec2 } from '@the-simsis/game-types';
import { useGameStore } from '../../state/useGameStore';
import { useWorldStore } from '../../state/useWorldStore';
import { localPlayerRuntime } from '../systems/localPlayer';
import { cancelPendingSit } from '../interactions/localActions';
import { beginAssembly } from './assembleFurniture';
import { beginBathroom } from './bathroom';
import { beginActivity } from './homeActivity';
import { placeRuntime } from './placeState';
import { openToWorkers } from './receiveDelivery';
import { travelThroughPortal } from './travel';

/** Slightly looser than a seat: nothing snaps to a contact plane here. */
const PLACE_ARRIVAL_TOLERANCE = Math.max(APPROACH_ARRIVAL_TOLERANCE, 0.45);

function approachOf(target: WorldTarget): Vec2 {
  if (target.kind === 'shop') return target.shop.approach;
  if (target.kind === 'cafe') return target.cafe.approach;
  return target.portal.approach;
}

/**
 * Right click on a shop counter or a portal: walk to its approach point first, then
 * act. The walk reuses the click-to-move follower; the avatar calls
 * `completePendingPlace` when that follower stops, the same way a seat does.
 */
export function requestWorldTarget(target: WorldTarget): void {
  if (useWorldStore.getState().busy) return;
  cancelPendingSit();
  const approach = approachOf(target);
  placeRuntime.pending = { target, approach: { x: approach.x, z: approach.z } };
  localPlayerRuntime.clickTarget = { x: approach.x, z: approach.z };
  localPlayerRuntime.running = false;
  localPlayerRuntime.activePath = null;
}

/** Runs when the follower has stopped: act if close enough, explain if not. */
export function completePendingPlace(): void {
  const pending = placeRuntime.pending;
  // Still standing up from a seat: the walk has not begun.
  if (!pending || localPlayerRuntime.transition) return;
  placeRuntime.pending = null;

  const distance = Math.hypot(
    localPlayerRuntime.position.x - pending.approach.x,
    localPlayerRuntime.position.z - pending.approach.z,
  );
  if (distance > PLACE_ARRIVAL_TOLERANCE) {
    const locale = useGameStore.getState().locale;
    useGameStore.getState().showToast(translate(locale, 'action.tooFar'));
    return;
  }

  if (pending.target.kind === 'delivery') {
    openToWorkers();
    return;
  }

  if (pending.target.kind === 'assembly') {
    beginAssembly(pending.target.itemId);
    return;
  }

  if (pending.target.kind === 'activity') {
    beginActivity(pending.target.request);
    return;
  }

  if (pending.target.kind === 'bathroom') {
    beginBathroom(pending.target.itemId);
    return;
  }

  if (pending.target.kind === 'cafe') {
    const { counter, id } = pending.target.cafe;
    localPlayerRuntime.rotation = Math.atan2(
      counter.x - localPlayerRuntime.position.x,
      counter.z - localPlayerRuntime.position.z,
    );
    useWorldStore.getState().openCafe(id);
    return;
  }

  if (pending.target.kind === 'shop') {
    // Face the counter before the dialog opens.
    const { counter } = pending.target.shop;
    localPlayerRuntime.rotation = Math.atan2(
      counter.x - localPlayerRuntime.position.x,
      counter.z - localPlayerRuntime.position.z,
    );
    useWorldStore.getState().openShop(pending.target.shop.id);
    return;
  }

  void travelThroughPortal(pending.target.portal);
}
