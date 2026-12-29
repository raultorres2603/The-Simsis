import type { Vec2 } from '@the-simsis/game-types';
import { requestStandUp } from '../interactions/actionExecutor';
import { cancelPendingSit } from '../interactions/localActions';
import { localPlayerRuntime } from '../systems/localPlayer';
import { stopAssembly } from './assembleFurniture';
import { stopActivity } from './homeActivity';
import { placeRuntime, type PlaceTarget } from './placeState';

/**
 * Takes the character to where something of the home is used, from a seat too. `completePendingPlace` does it on
 * arrival.
 */
export function goToPlace(target: PlaceTarget, approach: Vec2): void {
  stopActivity();
  stopAssembly();
  cancelPendingSit();
  placeRuntime.pending = { target, approach };
  if (localPlayerRuntime.seated || localPlayerRuntime.transition) {
    requestStandUp(approach);
    return;
  }
  localPlayerRuntime.clickTarget = { ...approach };
  localPlayerRuntime.running = false;
  localPlayerRuntime.activePath = null;
}
