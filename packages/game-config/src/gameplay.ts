/** Metres a second of a character that walks: after a click, or with the keys (TASK-090). */
export const WALK_SPEED = 1.6;
/** After a double click, or with Shift and the keys. */
export const JOG_SPEED = 3.4;

export const ROOM_LIMITS = {
  maxPlayers: 10,
  maxPendingSockets: 5,
  maxSocketConnections: 20,
  /** Windows of one account in the same room, so nobody can fill it alone. */
  maxSocketsPerAccount: 3,
  /**
   * After this long without a message a connection gives way to a new one when there is no place left.
   * Browsers ping every few seconds, and once a minute from a tab in the background.
   */
  silentSocketMs: 75_000,
  /** Messages of any kind from one socket: this burst, and then this many a second. */
  messageBurst: 120,
  maxMessagesPerSecond: 60,
  /** Changes of name or look that are shown to the room. */
  profileBurst: 10,
  maxProfilesPerSecond: 1,
  maxMoveMessagesPerSecond: 25,
  /** Largest message a browser may send, in UTF-8 bytes. */
  maxMessageBytes: 8 * 1024,
  maxMoveElapsedSeconds: 0.5,
  minNameLength: 2,
  maxNameLength: 20,
  maxChatLength: 200,
  chatCooldownMs: 750,
  emoteCooldownMs: 2000,
  /**
   * Walking cap used when the `running` flag is absent or false. The server
   * clamps to `JOG_SPEED` when the client reports `running: true`, so this
   * value is the default step budget rather than an absolute ceiling.
   */
  maxMoveStepPerSecond: WALK_SPEED,
} as const;

/**
 * Converts two server timestamps into the movement budget a single message may
 * spend. The interval is capped so a client returning after a long pause cannot
 * teleport. Because every accepted message advances `lastAcceptedAt`, rapid
 * messages each receive only the time that actually elapsed between them.
 */
export function moveBudgetSeconds(lastAcceptedAt: number, now: number): number {
  if (!Number.isFinite(lastAcceptedAt) || !Number.isFinite(now) || lastAcceptedAt <= 0) {
    return 0;
  }

  const elapsed = (now - lastAcceptedAt) / 1000;
  if (!Number.isFinite(elapsed) || elapsed <= 0) return 0;

  return Math.min(elapsed, ROOM_LIMITS.maxMoveElapsedSeconds);
}

/**
 * Clamps a requested position to a circular distance budget around the current
 * position. Clamping the vector length instead of each axis means diagonal
 * movement cannot exceed the same speed limit as straight movement.
 *
 * `maxSpeed` defaults to the walking cap (`ROOM_LIMITS.maxMoveStepPerSecond`,
 * 1.6 units/s). The server passes `JOG_SPEED` (3.4 units/s) when the client
 * reports `running: true`.
 */
export function clampMoveStep(
  current: { x: number; z: number },
  desired: { x: number; z: number },
  elapsedSeconds: number,
  maxSpeed: number = ROOM_LIMITS.maxMoveStepPerSecond,
): { x: number; z: number } {
  const dx = desired.x - current.x;
  const dz = desired.z - current.z;
  if (!Number.isFinite(dx) || !Number.isFinite(dz)) {
    return { x: current.x, z: current.z };
  }

  const distance = Math.hypot(dx, dz);
  const seconds = Number.isFinite(elapsedSeconds) ? Math.max(0, elapsedSeconds) : 0;
  const budget = Math.max(0, maxSpeed) * seconds;

  if (distance <= budget) {
    return { x: desired.x, z: desired.z };
  }

  const scale = distance === 0 ? 0 : budget / distance;
  return { x: current.x + dx * scale, z: current.z + dz * scale };
}

export const CAMERA_LIMITS = {
  minZoomMultiplier: 0.72,
  maxZoomMultiplier: 1.9,
  defaultZoomMultiplier: 1,
} as const;

export const PLAYER_START = { x: 0.8, z: 5.4 } as const;

export const DEFAULT_PLAYER_NAME = 'RaulPlay';

export const PROFILE_XP = { current: 480, total: 1200, level: 12 } as const;

/**
 * Account starting balances. A guest sees these immediately and a signed-in
 * account reads its wallet row. The SQL defaults in the wallets migration must
 * match these values. Coins are euro cents (see money.ts): this is 2,000 €.
 */
export const STARTING_COINS = 200_000;
export const STARTING_GEMS = 0;

/**
 * Returns true when the player may send an emote. Allows the first emote
 * (lastEmoteAt <= 0), rejects within the cooldown window, and rejects
 * non-finite or backwards timestamps.
 */
export function canSendEmote(lastEmoteAt: number, now: number): boolean {
  if (!Number.isFinite(lastEmoteAt) || !Number.isFinite(now)) return false;
  if (lastEmoteAt <= 0) return true;
  if (now < lastEmoteAt) return false;
  return now - lastEmoteAt >= ROOM_LIMITS.emoteCooldownMs;
}
