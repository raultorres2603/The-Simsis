import { PLAYER_START } from '@the-simsis/game-config';
import type { ActionId, Vec2 } from '@the-simsis/game-types';
import type { LocalActionTrigger } from '../interactions/localActions';
import type { PendingMovement } from '../transitions';

export interface LocalSeat {
  objectId: string;
  seatIndex: number;
  actionId: ActionId;
}

export interface PendingSit {
  objectId: string;
  seatIndex: number;
  actionId: ActionId;
  approach: { x: number; z: number };
}

/** Scripted catalog recovery after a cancelled anchored enter. */
export interface RecoveryMovement {
  approach: { x: number; z: number };
  destination: { x: number; z: number } | null;
  running: boolean;
}

/**
 * Mutable runtime state for the local avatar. Kept outside React because it
 * changes every frame: the camera reads it, the minimap samples it slowly, and
 * the network layer sends throttled snapshots. Action changes are low
 * frequency and are mirrored through `interactions/localActions.ts` so the
 * character model can react without reading this object during render.
 */
export const localPlayerRuntime: {
  position: Vec2;
  rotation: number;
  moving: boolean;
  /** When non-null, the avatar moves toward this target each frame. */
  clickTarget: { x: number; z: number } | null;
  /** True while the avatar is running (set by double-click; cleared on arrival). */
  running: boolean;
  /** Active pathfinding waypoints (debug overlay reads this). Null when not pathfinding. */
  activePath: readonly Vec2[] | null;
  /** Times the current walk has re-planned because it stopped making progress. */
  walkRetries: number;
  /** Body-clear point beside the seat last used; leaving the contact goes back through it. */
  seatExit: Vec2 | null;
  /** Seat currently occupied by the local player, if any. */
  seated: LocalSeat | null;
  /** Walk-to-seat request that completes when the follower arrives. */
  pendingSit: PendingSit | null;
  /** Latest animation action trigger for the character overlay. */
  actionTrigger: LocalActionTrigger | null;
  /** Active smooth sit/stand transition, owned by the character overlay. */
  transition: 'sitting-down' | 'standing-up' | null;
  /** Scripted catalog recovery after a cancelled anchored enter. */
  recovery: RecoveryMovement | null;
  /** Visual-only Y offset that lowers the model onto the bench. */
  visualOffsetY: number;
  /** Latest click target requested while the stand-up transition is running. */
  pendingStandMovement: PendingMovement | null;
} = {
  position: { x: PLAYER_START.x, z: PLAYER_START.z },
  rotation: 0.35,
  moving: false,
  clickTarget: null,
  running: false,
  activePath: null,
  walkRetries: 0,
  seatExit: null,
  seated: null,
  pendingSit: null,
  actionTrigger: null,
  transition: null,
  recovery: null,
  visualOffsetY: 0,
  pendingStandMovement: null,
};
