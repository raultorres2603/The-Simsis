import {
  ACTIONS,
  defaultAnchoredActionId,
  getActionAnchor,
  type ResolvedActionAnchor,
} from '@the-simsis/game-config';
import { findInteractable } from '../world/activeWorld';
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
  const object = findInteractable(occupancy.objectId);
  if (!object) return null;
  return getActionAnchor(object, occupancy.seatIndex, occupantActionId(occupancy));
}

/** Enter while the runtime transition is pending, the occupied loop once settled. */
function seatTrigger(
  action: PlayerActionState,
  runtime: RemoteRuntime | undefined,
  actionId: ActionId,
): CharacterActionTrigger | null {
  if (
    runtime?.transition === 'sitting-down' &&
    runtime.actionTransition &&
    runtime.actionTransition.actionId === actionId
  ) {
    return {
      actionId,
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

  if (execution.mode === 'anchored') return seatTrigger(action, runtime, action.actionId);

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

  // Eat and drink have no clip: the meal layer poses them (TASK-070). A seated diner keeps the seat
  // trigger, so an observer who was too far away to see them sit still gets the anchor.
  if (execution.consumes) {
    return action.seated ? seatTrigger(action, runtime, action.seated.actionId) : null;
  }

  // Chat-derived Talk; the state machine computes its remaining lifetime from the observation
  // timestamp. A seated author keeps the seat, for an observer who never saw them sit down.
  if (execution.idleClip === 'Talking' || execution.occupiedClip === 'SittingTalking') {
    if (action.seated && runtime?.transition === 'sitting-down') {
      return seatTrigger(action, runtime, action.seated.actionId);
    }
    const anchor = action.seated ? (runtime?.anchor ?? anchorForOccupancy(action.seated)) : null;
    return {
      actionId: action.actionId,
      phase: 'overlay',
      revision: action.revision,
      receivedAt: action.receivedAt,
      ...(anchor ? { anchor } : {}),
    };
  }

  return null;
}
