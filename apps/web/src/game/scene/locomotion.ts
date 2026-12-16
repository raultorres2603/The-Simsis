/** Movement feel (TASK-057): speed ramps, gait cadence and body lean. Pure numbers, no state. */

/** Units per second squared when speeding up. */
export const ACCELERATION = 12;
/** Braking after the movement keys are released. Short, so controls stay direct. */
export const RELEASE_DECELERATION = 24;
/** Gentler braking into a click destination, where the distance is known. */
export const ARRIVAL_DECELERATION = 10;
/** Slowest approach speed, far above the walker's stuck detection threshold. */
export const MIN_ARRIVAL_SPEED = 1.2;

/** Moves `current` towards `target` without passing it. */
export function rampSpeed(current: number, target: number, delta: number): number {
  const step = Math.max(0, delta);
  return target >= current
    ? Math.min(target, current + ACCELERATION * step)
    : Math.max(target, current - RELEASE_DECELERATION * step);
}

/** Fastest speed that can still brake smoothly over `remaining` units. */
export function arrivalSpeed(remaining: number, cruise: number): number {
  const braking = Math.sqrt(2 * ARRIVAL_DECELERATION * Math.max(0, remaining));
  return Math.min(cruise, Math.max(MIN_ARRIVAL_SPEED, braking));
}

/**
 * The gait clips were authored for slower movement than the game's, so matching the stride exactly
 * would double the cadence. The cadence follows the ground speed within these limits instead.
 */
const GAIT = {
  Walk: { reference: 2.6, min: 0.7, max: 1.45 },
  Run: { reference: 4.8, min: 0.8, max: 1.35 },
} as const;

export function gaitTimeScale(clip: keyof typeof GAIT, speed: number): number {
  const { reference, min, max } = GAIT[clip];
  const scale = speed / reference;
  return Number.isFinite(scale) ? Math.min(max, Math.max(min, scale)) : 1;
}

/** Time in the next gait clip at the same step phase, so the feet do not jump. */
export function stepPhaseTime(time: number, duration: number, nextDuration: number): number {
  return duration > 0 ? ((time / duration) % 1) * nextDuration : 0;
}

const clamp = (value: number, limit: number): number => Math.min(limit, Math.max(-limit, value));

/** Forward lean in radians: forward while speeding up, back while braking. */
export function leanPitch(acceleration: number): number {
  return clamp(acceleration * 0.006, 0.1);
}

/** Side lean in radians into a turn. A left turn (yaw growing) leans left, which is negative. */
export function leanRoll(turnRate: number, speed: number): number {
  return clamp(-turnRate * speed * 0.006, 0.12);
}

export interface RemoteGait {
  speed: number;
  running: boolean;
}

/**
 * Speed of a remote avatar from how far it moved on screen. The room only sends `moving`, and the
 * raw value wobbles between position messages, so running has its own hysteresis.
 */
export function updateRemoteGait(
  gait: RemoteGait,
  distance: number,
  delta: number,
  moving: boolean,
): number {
  if (!moving || delta <= 0) {
    gait.speed = 0;
    gait.running = false;
    return 0;
  }
  gait.speed += (distance / delta - gait.speed) * Math.min(1, delta * 6);
  if (gait.speed > 4.6) gait.running = true;
  else if (gait.speed < 3.8) gait.running = false;
  return gait.running
    ? Math.max(4.4, Math.min(5.8, gait.speed))
    : Math.min(4, Math.max(MIN_ARRIVAL_SPEED, gait.speed));
}
