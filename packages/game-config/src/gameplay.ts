export const PLAYER_SPEED = 3.4;

export const ROOM_LIMITS = {
  maxPlayers: 10,
  maxPendingSockets: 5,
  maxSocketConnections: 20,
  maxMoveMessagesPerSecond: 25,
  maxMoveElapsedSeconds: 0.5,
  minNameLength: 2,
  maxNameLength: 20,
  maxChatLength: 200,
  chatCooldownMs: 750,
  maxMoveStepPerSecond: PLAYER_SPEED,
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
 */
export function clampMoveStep(
  current: { x: number; z: number },
  desired: { x: number; z: number },
  elapsedSeconds: number,
  maxSpeed = ROOM_LIMITS.maxMoveStepPerSecond,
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
export const PROFILE_COINS = 12450;
export const PROFILE_GEMS = 320;
