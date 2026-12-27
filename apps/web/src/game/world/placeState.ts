import type { WorldTarget } from '@the-simsis/game-config';
import type { Vec2 } from '@the-simsis/game-types';

/**
 * What a walk can end in: a place of the map, opening the door to the workers (TASK-082) or putting a
 * piece of furniture together (TASK-084).
 */
export type PlaceTarget =
  | WorldTarget
  | { readonly kind: 'delivery' }
  | { readonly kind: 'assembly'; readonly itemId: string };

/** Walk-to-act request (see `placeActions.ts`, `receiveDelivery.ts` and `assembleFurniture.ts`). */
export interface PendingPlace {
  target: PlaceTarget;
  approach: Vec2;
}

export const placeRuntime: { pending: PendingPlace | null } = { pending: null };

export function cancelPendingPlace(): void {
  placeRuntime.pending = null;
}
