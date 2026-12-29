import type { WorldTarget } from '@the-simsis/game-config';
import type { Vec2 } from '@the-simsis/game-types';
import type { ActivityRequest } from './homeActivity';

/**
 * What a walk can end in: a place of the map, opening the door to the workers (TASK-082), putting a piece
 * of furniture together (TASK-084), using one (TASK-087) or going to the bathroom (TASK-091).
 */
export type PlaceTarget =
  | WorldTarget
  | { readonly kind: 'delivery' }
  | { readonly kind: 'assembly'; readonly itemId: string }
  | { readonly kind: 'activity'; readonly request: ActivityRequest }
  | { readonly kind: 'bathroom'; readonly itemId: string };

/** Walk-to-act request (see `placeActions.ts`, `receiveDelivery.ts`, `assembleFurniture.ts` and
 * `homeActivity.ts`). */
export interface PendingPlace {
  target: PlaceTarget;
  approach: Vec2;
}

export const placeRuntime: { pending: PendingPlace | null } = { pending: null };

export function cancelPendingPlace(): void {
  placeRuntime.pending = null;
}
