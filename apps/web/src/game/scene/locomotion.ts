import { JOG_SPEED, WALK_SPEED } from '@the-simsis/game-config';

/**
 * Movement feel (TASK-057): speed ramps and body lean. Pure numbers, no state. What the legs do about
 * a speed is in `motion/gaitController.ts`.
 */

/** Metres a second squared at a walk and at a jog; between them, in proportion. */
interface Pace {
  readonly walk: number;
  readonly jog: number;
}
/** Setting off. A walk takes a step to get to its speed. */
const ACCELERATION: Pace = { walk: 4.5, jog: 12 };
/** Braking once the movement keys are let go. Short, so controls stay direct. */
const RELEASE: Pace = { walk: 9, jog: 20 };
/** Gentler braking into a destination, where the distance is known. */
const ARRIVAL: Pace = { walk: 4, jog: 10 };
/** Slowest approach speed: the walker takes less than this for being stuck. */
const MIN_ARRIVAL_SPEED = 0.55;

/** What a pace has at a speed. */
function atSpeed({ walk, jog }: Pace, speed: number): number {
  const share = (speed - WALK_SPEED) / (JOG_SPEED - WALK_SPEED);
  return walk + (jog - walk) * Math.min(1, Math.max(0, share));
}

/** Moves `current` towards `target` without passing it. */
export function rampSpeed(current: number, target: number, delta: number): number {
  const step = Math.max(0, delta);
  return target >= current
    ? Math.min(target, current + atSpeed(ACCELERATION, target) * step)
    : Math.max(target, current - atSpeed(RELEASE, current) * step);
}

/** Fastest speed that can still brake smoothly over `remaining` units. */
export function arrivalSpeed(remaining: number, cruise: number): number {
  const braking = Math.sqrt(2 * atSpeed(ARRIVAL, cruise) * Math.max(0, remaining));
  return Math.min(cruise, Math.max(MIN_ARRIVAL_SPEED, braking));
}

/** What is left of a difference after `delta` seconds when half of it goes every `halfLife`. */
export const fadeOf = (halfLife: number, delta: number): number => Math.pow(0.5, delta / halfLife);

const clamp = (value: number, limit: number): number => Math.min(limit, Math.max(-limit, value));

/** Forward lean in radians: forward while speeding up, back while braking. */
export function leanPitch(acceleration: number): number {
  return clamp(acceleration * 0.006, 0.1);
}

/** Side lean in radians into a turn. A left turn (yaw growing) leans left, which is negative. */
export function leanRoll(turnRate: number, speed: number): number {
  return clamp(-turnRate * speed * 0.006, 0.12);
}

/**
 * Speed of a remote avatar from how far it moved on screen. The room only sends `moving`, and the
 * raw value wobbles between position messages.
 */
export function updateRemoteSpeed(
  speed: number,
  distance: number,
  delta: number,
  moving: boolean,
): number {
  if (!moving || delta <= 0) return 0;
  const seen = speed + (distance / delta - speed) * Math.min(1, delta * 4);
  return Math.min(JOG_SPEED * 1.1, Math.max(MIN_ARRIVAL_SPEED, seen));
}
