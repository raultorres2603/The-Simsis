import type { WorldTarget } from '@the-simsis/game-config';
import type { Vec2 } from '@the-simsis/game-types';

/** Walk-to-act request for a shop counter or a portal (see `placeActions.ts`). */
export interface PendingPlace {
  target: WorldTarget;
  approach: Vec2;
}

export const placeRuntime: { pending: PendingPlace | null } = { pending: null };

export function cancelPendingPlace(): void {
  placeRuntime.pending = null;
}
