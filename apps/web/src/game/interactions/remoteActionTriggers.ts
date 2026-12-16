import {
  ACTIONS,
  defaultAnchoredActionId,
  getActionAnchor,
  getInteractableById,
  type ResolvedActionAnchor,
} from '@the-simsis/game-config';
import type { ActionId } from '@the-simsis/game-types';
import type { PlayerActionState, PlayerOccupancy } from '../../state/useRoomStore';
import type { RemoteRuntime } from '../../net/runtime';
import type { CharacterActionTrigger } from '../scene/characterAnimation';

/** How long a chat-derived Talk stays eligible after the client observes it. */
export const TALK_FRESH_MS = 3000;

export interface RemoteTriggerInput {
  readonly action: PlayerActionState | undefined;
  readonly runtime: RemoteRuntime | undefined;
}

function occupantActionId(occupancy: PlayerOccupancy | null): ActionId {
  return occupancy?.actionId ?? defaultAnchoredActionId();
}

function anchorForOccupancy(occupancy: PlayerOccupancy | null): ResolvedActionAnchor | null {
  if (!occupancy) return null;
  const object = getInteractableById(occupancy.objectId);
  if (!object) return null;
  return getActionAnchor(object, occupancy.seatIndex, occupantActionId(occupancy));
}

/**
 * Builds the render trigger for one remote player from trusted catalog data.
 *
 * The builder is the single place that maps store/runtime state to a character
 * trigger. It never branches on a furniture id: the action's execution mode and
 * the runtime transition decide which phase is shown. A stale exit action with
 * no active runtime transition returns null, so a remount cannot replay a
 * stand-up clip; a seated player resumes the configured occupied loop instead.
 */
export function buildRemoteActionTrigger(input: RemoteTriggerInput): CharacterActionTrigger | null {
  const { action, runtime } = input;
  if (!action) return null;

  const definition = ACTIONS[action.actionId];
  if (!definition) return null;
  const execution = definition.execution;

  if (execution.mode === 'anchored') {
    if (
      runtime?.transition === 'sitting-down' &&
      runtime.actionTransition &&
      runtime.actionTransition.actionId === action.actionId
    ) {
      return {
        actionId: action.actionId,
        phase: 'enter',
        revision: action.revision,
        receivedAt: action.receivedAt,
        transition: runtime.actionTransition,
      };
    }

    // No active enter transition: only a settled seat resumes its loop. A sit
    // trigger with no occupancy is a stale request and must not start a clip.
    if (!action.seated) return null;
    return {
      actionId: occupantActionId(action.seated),
      phase: 'occupied',
      revision: action.revision,
      receivedAt: action.receivedAt,
      anchor: runtime?.anchor ?? anchorForOccupancy(action.seated) ?? undefined,
    };
  }

  if (execution.mode === 'release') {
    if (runtime?.transition === 'standing-up' && runtime.actionTransition) {
      return {
        actionId: runtime.actionTransition.actionId,
        phase: 'exit',
        revision: action.revision,
        receivedAt: action.receivedAt,
        transition: runtime.actionTransition,
      };
    }
    // A stale stand action without a live transition does not replay.
    return null;
  }

  // Overlays: chat-derived Talk and confirmed eat/drink gestures are rendered, and its remaining lifetime is
  // computed from the observation timestamp by the state machine.
  // Eat/drink play the licensed Eat/Drink clip (SittingDrink when seated), or the hand-to-mouth gesture
  // while that clip is not loaded (TASK-055).
  if (
    execution.idleClip === 'Talking' ||
    execution.occupiedClip === 'SittingTalking' ||
    execution.gesture === 'handToMouth'
  ) {
    return {
      actionId: action.actionId,
      phase: 'overlay',
      revision: action.revision,
      receivedAt: action.receivedAt,
    };
  }

  return null;
}
