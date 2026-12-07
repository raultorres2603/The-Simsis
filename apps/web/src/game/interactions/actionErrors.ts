import { translate } from '@the-simsis/game-config';
import { useGameStore } from '../../state/useGameStore';
import { localPlayerRuntime } from '../systems/localPlayer';
import { standUpLocal } from './localActions';

function toast(key: Parameters<typeof translate>[1]): void {
  useGameStore.getState().showToast(translate(useGameStore.getState().locale, key));
}

/**
 * Server-side action rejection recovery. Kept free of the room client so the
 * client can call it from the message handler without an import cycle; the
 * caller supplies the stand request used by the already-seated case.
 */
export function handleActionError(code: string, sendStand: () => void): void {
  if (code === 'not-seated') {
    if (localPlayerRuntime.seated) standUpLocal();
    return;
  }

  const wasSeated = localPlayerRuntime.seated !== null;
  if (wasSeated) standUpLocal();

  if (code === 'already-seated') {
    sendStand();
    toast('action.failed');
    return;
  }
  if (code === 'seat-occupied') {
    toast('action.seatOccupied');
    return;
  }
  if (code === 'too-far') {
    toast('action.tooFar');
    return;
  }
  if (code === 'invalid-object' || code === 'invalid-action') {
    toast('action.failed');
  }
}
