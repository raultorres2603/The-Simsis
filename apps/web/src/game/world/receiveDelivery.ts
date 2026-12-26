import { DELIVERY_DOOR_SPOT, HOUSE_BOUNDS, HOUSE_DOOR_X, translate } from '@the-simsis/game-config';
import type { HomeDelivery } from '@the-simsis/game-types';
import { refreshHome } from '../../home/homeApi';
import { setHomeDelivery } from '../../home/homeDelivery';
import { roomClient } from '../../net/roomClient';
import { useGameStore } from '../../state/useGameStore';
import { useWorldStore } from '../../state/useWorldStore';
import { requestStandUp } from '../interactions/actionExecutor';
import { cancelPendingSit } from '../interactions/localActions';
import { localPlayerRuntime } from '../systems/localPlayer';
import { placeRuntime } from './placeState';

/** Opening the front door to the workers (TASK-082). */

/** The character greets once the door is open. */
const GREET_AFTER_MS = 1_000;

/** This window asked to open, so it is this character who greets. */
let asked = false;

/** Takes the character to the door, from a seat too; `openToWorkers` runs on arrival. */
export function requestDelivery(): void {
  const { mapId, busy, homeEditor, delivery } = useWorldStore.getState();
  if (mapId !== 'house' || busy || homeEditor || delivery?.stage !== 'waiting') return;
  cancelPendingSit();
  const approach = { ...DELIVERY_DOOR_SPOT };
  placeRuntime.pending = { target: { kind: 'delivery' }, approach };
  if (localPlayerRuntime.seated || localPlayerRuntime.transition) {
    requestStandUp(approach);
    return;
  }
  localPlayerRuntime.clickTarget = approach;
  localPlayerRuntime.running = false;
  localPlayerRuntime.activePath = null;
}

export function openToWorkers(): void {
  const { x, z } = localPlayerRuntime.position;
  localPlayerRuntime.rotation = Math.atan2(HOUSE_DOOR_X - x, HOUSE_BOUNDS.minZ - z);
  // The room keeps the last position it was told, and it may still be a step behind.
  roomClient.sendPosition(localPlayerRuntime.position, localPlayerRuntime.rotation, false);
  asked = roomClient.sendDeliveryOpen();
  if (!asked) {
    const { locale, showToast } = useGameStore.getState();
    showToast(translate(locale, 'editor.offline'));
  }
}

/** The room has let the workers in. */
export function deliveryStarted(delivery: HomeDelivery): void {
  setHomeDelivery(delivery);
  if (asked) window.setTimeout(() => roomClient.sendEmote('wave'), GREET_AFTER_MS);
  asked = false;
}

export function deliveryRefused(): void {
  asked = false;
  const { locale, showToast } = useGameStore.getState();
  showToast(translate(locale, 'delivery.refused'));
  void refreshHome();
}
