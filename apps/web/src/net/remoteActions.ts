import {
  getActionAnchor,
  getAnchoredExecution,
  getSeatPose,
  type AnchoredActionExecution,
} from '@the-simsis/game-config';
import type { ActionId, PlayerState, Vec2 } from '@the-simsis/game-types';
import { findInteractable } from '../game/world/activeWorld';
import { useRoomStore, type ActionSeatInput } from '../state/useRoomStore';
import {
  beginRemoteTransition,
  cancelRemoteTransition,
  remoteRuntime,
  type RemoteRuntime,
} from './runtime';

/**
 * How other players sit down and stand up. The server sends ids only: the phases and the anchor come
 * from the shared catalog, so no timing or geometry crosses the wire.
 */

/** Where somebody sits and how, or null when the seat is not on this map. */
function seatOf({ objectId, seatIndex }: ActionSeatInput, actionId: ActionId) {
  const object = findInteractable(objectId);
  const pose = object ? getSeatPose(object, seatIndex, actionId) : null;
  const anchor = object ? getActionAnchor(object, seatIndex, actionId) : null;
  return pose && anchor ? { pose, anchor } : null;
}

export function sitDownRemote(
  playerId: string,
  actionId: ActionId,
  seat: ActionSeatInput,
  { enterPhase }: AnchoredActionExecution,
): void {
  const place = seatOf(seat, actionId);
  if (!place) return;
  const { pose, anchor } = place;
  const from: { position?: Vec2; rotation?: number } | undefined =
    remoteRuntime.get(playerId) ??
    useRoomStore.getState().players.find((entry: PlayerState) => entry.id === playerId);
  beginRemoteTransition(
    playerId,
    {
      actionId,
      phase: 'enter',
      startPosition: from?.position ?? pose.position,
      endPosition: pose.position,
      startRotation: from?.rotation ?? pose.rotation,
      endRotation: pose.rotation,
      clipPhase: enterPhase,
      anchor,
    },
    true,
  );
}

/** What a remote player was doing on their seat, as far as this browser knows. */
function seatedAction(playerId: string, runtime: RemoteRuntime | undefined) {
  const previous = useRoomStore.getState().latestActions[playerId];
  return {
    previous,
    actionId: runtime?.actionId ?? previous?.seated?.actionId ?? previous?.actionId ?? 'sit',
    objectId: runtime?.anchor?.objectId ?? previous?.seated?.objectId,
    seatIndex: runtime?.anchor?.seatIndex ?? previous?.seated?.seatIndex,
  };
}

export function standUpRemote(playerId: string, seat: ActionSeatInput | null): void {
  const runtime = remoteRuntime.get(playerId);
  const { previous, actionId, ...known } = seatedAction(playerId, runtime);
  const execution = getAnchoredExecution(actionId);
  const objectId = seat?.objectId ?? known.objectId;
  const seatIndex = seat?.seatIndex ?? known.seatIndex;
  if (!execution || objectId === undefined || seatIndex === undefined) return;

  // Still upright, before the body has begun to go down: there is nothing to undo.
  const leadInMs = (execution.enterPhase.leadInSeconds ?? 0) * 1000;
  if (
    runtime?.transition === 'sitting-down' &&
    previous?.actionId === actionId &&
    Date.now() - previous.receivedAt < leadInMs
  ) {
    cancelRemoteTransition(playerId);
    return;
  }

  const place = seatOf({ objectId, seatIndex }, actionId);
  if (!place) return;
  const { pose, anchor } = place;
  beginRemoteTransition(
    playerId,
    {
      actionId,
      phase: 'exit',
      startPosition: runtime?.position ?? pose.position,
      endPosition: pose.approach,
      startRotation: runtime?.rotation ?? pose.rotation,
      endRotation: pose.approachRotation,
      clipPhase: execution.exitPhase,
      anchor,
    },
    false,
  );
}
