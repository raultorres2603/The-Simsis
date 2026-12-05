import { useRoomConnection } from './useRoomConnection';

/**
 * Hosts the room connection subscription below the app shell so profile edits
 * re-render only this component instead of `App`.
 */
export function RoomConnection(): null {
  useRoomConnection();
  return null;
}
