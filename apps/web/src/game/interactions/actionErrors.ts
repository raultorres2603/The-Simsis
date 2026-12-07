import { translate } from '@the-simsis/game-config';
import { useGameStore } from '../../state/useGameStore';
import { localPlayerRuntime } from '../systems/localPlayer';
import { cancelSittingDown, standUpLocal } from './localActions';

function toast(key: Parameters<typeof translate>[1]): void {
  useGameStore.getState().showToast(translate(useGameStore.getState().locale, key));
}

/**
 * Server-side action rejection recovery. Kept free of the room client so the
 * client can call it from the message handler without an import cycle; the
 * caller supplies the stand request used by the already-seated case.
 */
export function handleActionError(code: string, sendStand: () => void): void {
  // A rejected sit never reached the server seat. Cancel the optimistic
  // sit-down in place instead of playing a stand-up or snapping to the seat.
  if (localPlayerRuntime.transition === 'sitting-down') {
    cancelSittingDown();
    if (code === 'already-seated') {
      // A stale server seat still exists; release it.
      sendStand();
      toast('action.failed');
    } else if (code === 'seat-occupied') {
      toast('action.seatOccupied');
    } else if (code === 'too-far') {
      toast('action.tooFar');
    } else if (code !== 'not-seated') {
      toast('action.failed');
    }
    return;
  }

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
