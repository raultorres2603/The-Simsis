import { useGameStore } from '../../state/useGameStore';
import { useRoomStore } from '../../state/useRoomStore';
import { remoteRuntime } from '../../net/runtime';
import { localPlayerRuntime } from '../systems/localPlayer';
import { triggerLocalTalk } from './localActions';

/** Bubble owner id used when the room is offline and there is no server id. */
export const LOCAL_SPEECH_BUBBLE_ID = 'local';

/**
 * Chat is already networked, so every client derives the talk overlay and the
 * speech bubble from the same broadcast. The server never sends a `talk`
 * action; the author's own client handles its local runtime here too.
 */
export function receiveChatMessage(playerId: string, text: string): void {
  const room = useRoomStore.getState();
  const selfId = room.selfId;
  const isLocal = selfId === null ? playerId === LOCAL_SPEECH_BUBBLE_ID : playerId === selfId;

  const position = isLocal
    ? localPlayerRuntime.position
    : (remoteRuntime.get(playerId)?.position ??
      room.players.find((player) => player.id === playerId)?.position);

  if (!position) return;

  useGameStore.getState().addSpeechBubble({
    playerId,
    message: text,
    position: { x: position.x, y: 0, z: position.z },
  });

  if (isLocal) {
    triggerLocalTalk();
    return;
  }

  room.setPlayerAction(playerId, 'talk', Date.now());
}
