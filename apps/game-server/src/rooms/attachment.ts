import { ROOM_LIMITS } from '@the-simsis/game-config';
import type { PlayerState } from '@the-simsis/game-types';
import type { ActionId } from '@the-simsis/game-types';
import type { Vec2 } from '@the-simsis/game-types';
import type { NeedsSessionState } from '../needs/needsSession';
import type { Assembling } from './assembling';
import type { Bathing } from './bathing';
import type { Resting } from './Beds';
import type { Cooking } from './cooking';

/** TASK-060: `equipment-changed` per socket: this burst, then one per second. */
export const EQUIPMENT_REFRESH_BURST = 5;

export interface SeatedState {
  /** Original anchored action that owns this seat. */
  actionId: ActionId;
  objectId: string;
  seatIndex: number;
  position: Vec2;
  rotation: number;
}

export interface SocketAttachment {
  playerId: string;
  roomId: string;
  /** Verified Supabase account id; absent for guest sockets. */
  authUid?: string;
  player: PlayerState | null;
  lastMoveAt: number;
  lastChatAt: number;
  lastEmoteAt: number;
  lastActionAt: number;
  moveTokens: number;
  moveTokensUpdatedAt: number;
  seat: SeatedState | null;
  /** TASK-084: the box they are putting together. */
  assembling: Assembling | null;
  /** TASK-087: the dish they are cooking. */
  cooking: Cooking | null;
  /** TASK-091: the toilet, shower or bathtub they are using. */
  bathing: Bathing | null;
  /** TASK-098: the bed they are going to, asleep in or getting up from. */
  resting: Resting | null;
  /** TASK-055: owner needs; null for guests and before join. */
  needs: NeedsSessionState | null;
  /** TASK-060: token bucket of `equipment-changed`. */
  equipmentTokens: number;
  equipmentTokensUpdatedAt: number;
  /** TASK-080: token bucket of `profile`. */
  profileTokens: number;
  profileTokensUpdatedAt: number;
  /** TASK-071: last time the database counted this account's work. */
  workCheckedAt: number;
  /** TASK-087: last time the database counted the time this account has been connected. */
  clockTickedAt: number;
}

// `playerId` stays the per-socket random identity, so two tabs of one account
// remain two players. `authUid` is the verified account behind the socket.
export function createSocketAttachment(
  roomId: string,
  playerId: string,
  authUid?: string,
): SocketAttachment {
  return {
    playerId,
    roomId,
    ...(authUid ? { authUid } : {}),
    player: null,
    lastMoveAt: 0,
    lastChatAt: 0,
    lastEmoteAt: 0,
    lastActionAt: 0,
    moveTokens: ROOM_LIMITS.maxMoveMessagesPerSecond,
    moveTokensUpdatedAt: 0,
    seat: null,
    assembling: null,
    cooking: null,
    bathing: null,
    resting: null,
    needs: null,
    equipmentTokens: EQUIPMENT_REFRESH_BURST,
    equipmentTokensUpdatedAt: 0,
    profileTokens: ROOM_LIMITS.profileBurst,
    profileTokensUpdatedAt: 0,
    workCheckedAt: 0,
    clockTickedAt: 0,
  };
}
