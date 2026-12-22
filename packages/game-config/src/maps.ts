/**
 * Map identifiers shared by the web client and the room server.
 *
 * `mall` is the ground floor of the shopping center and `mall1` its first floor. `street` is a
 * residential street and `house` the inside of one player's home (TASK-073).
 * A room id is `<map>:<NNN>`. The prefix picks the world the room simulates, so
 * the server never trusts the client about which map a socket is on.
 */
export const MAP_IDS = ['plaza', 'mall', 'mall1', 'street', 'house'] as const;
export type MapId = (typeof MAP_IDS)[number];

export const DEFAULT_MAP: MapId = 'plaza';

export function isMapId(value: unknown): value is MapId {
  return typeof value === 'string' && (MAP_IDS as readonly string[]).includes(value);
}

/**
 * Map simulated by a room id. The older `cafe` and `park` prefixes have
 * always run the plaza rules, so they keep doing so.
 */
export function mapIdForRoom(roomId: string): MapId {
  const prefix = roomId.split(':')[0];
  return isMapId(prefix) ? prefix : DEFAULT_MAP;
}

/** The first public room of a map, for example `mall:001`. */
export function roomIdForMap(map: MapId, instance = 1): string {
  return `${map}:${String(instance).padStart(3, '0')}`;
}

/** The private room of an account's home. Only that account may join it. */
export function houseRoomId(userId: string): string {
  return `house:${userId}`;
}

/** The account a house room belongs to, or null for any other room. */
export function houseRoomOwner(roomId: string): string | null {
  const [prefix, owner] = roomId.split(':');
  return prefix === 'house' && owner ? owner : null;
}
