import { houseRoomOwner } from '@the-simsis/game-config';

/**
 * TASK-073: a home is private. Its room is named after the account that lives there, so the verified
 * account id alone decides, before the socket reaches the room. Every other room is public.
 */
export function mayEnterRoom(roomId: string, uid: string | undefined): boolean {
  const owner = houseRoomOwner(roomId);
  return owner === null || owner === uid;
}
