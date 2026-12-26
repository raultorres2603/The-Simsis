import type { WorldTarget } from '@the-simsis/game-config';
import type { Vec2 } from '@the-simsis/game-types';

/** What a walk can end in: a place of the map, or opening the door to the workers (TASK-082). */
export type PlaceTarget = WorldTarget | { readonly kind: 'delivery' };

/** Walk-to-act request (see `placeActions.ts` and `receiveDelivery.ts`). */
export interface PendingPlace {
  target: PlaceTarget;
  approach: Vec2;
}

export const placeRuntime: { pending: PendingPlace | null } = { pending: null };

export function cancelPendingPlace(): void {
  placeRuntime.pending = null;
}
