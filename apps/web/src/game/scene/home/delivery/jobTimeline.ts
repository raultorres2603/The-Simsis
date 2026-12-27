import {
  GREETING_SECONDS,
  HOUSE_DOOR_X,
  LOADED_SPEED,
  pathLength,
  type DeliveryJob,
  type FurnitureDefinition,
} from '@the-simsis/game-config';
import type { Vec2 } from '@the-simsis/game-types';

/** What a worker is doing at each moment of a job (TASK-082). Pure: the scene only draws it. */
type JobStage = 'greeting' | 'carrying' | 'dropping' | 'unpacking' | 'leaving' | 'gone';

export interface JobMoment {
  readonly stage: JobStage;
  /** How far the stage has got, 0 to 1. */
  readonly progress: number;
  /** Seconds since the box was put down: for who puts the piece together (TASK-084). */
  readonly working: number;
  readonly position: Vec2;
  readonly heading: number;
  /** Metres a second. */
  readonly speed: number;
  /** Out of sight, on the landing. */
  readonly hidden: boolean;
}

/** Metres of the route where the worker comes out from behind the wall. */
const SEEN_FROM = 0.3;
/** The first worker waits behind the door, steps in to greet, and goes back for the load. */
export const GREETING = {
  behind: { x: HOUSE_DOOR_X, z: -3.55 },
  inside: { x: 3.65, z: -2.6 },
  outside: { x: HOUSE_DOOR_X, z: -3.95 },
  /** Towards the player, who stands on the other side of the way in. */
  heading: 1.35,
  steps: [0.9, 1.7],
  back: 2.5,
} as const;
/** Seconds to turn round on arriving or before leaving. */
const TURN_SECONDS = 0.5;

const clamp01 = (value: number): number => Math.min(1, Math.max(0, value));

/** 0 before `from`, 1 after `to`, and smooth between them. */
export function ramp(value: number, from: number, to: number): number {
  const t = clamp01((value - from) / (to - from));
  return t * t * (3 - 2 * t);
}

export const turned = (from: number, to: number, amount: number): number =>
  from + Math.atan2(Math.sin(to - from), Math.cos(to - from)) * amount;

export function pointAt(route: readonly Vec2[], distance: number): Vec2 {
  let left = Math.max(0, distance);
  for (let index = 1; index < route.length; index += 1) {
    const [from, to] = [route[index - 1]!, route[index]!];
    const length = Math.hypot(to.x - from.x, to.z - from.z);
    if (left <= length && length > 0) {
      const t = left / length;
      return { x: from.x + (to.x - from.x) * t, z: from.z + (to.z - from.z) * t };
    }
    left -= length;
  }
  return route.at(-1)!;
}

/** Looks a little ahead and behind, so corners are turned and not snapped. */
export function headingAt(route: readonly Vec2[], distance: number): number {
  const [from, to] = [pointAt(route, distance - 0.15), pointAt(route, distance + 0.3)];
  return Math.atan2(to.x - from.x, to.z - from.z);
}

function greetingMoment(seconds: number): JobMoment {
  const { outside, behind, inside, heading, steps, back } = GREETING;
  const leaving = ramp(seconds, back + 0.3, GREETING_SECONDS);
  const arriving = ramp(seconds, ...steps);
  const at = (axis: 'x' | 'z') => {
    const near = behind[axis] + (inside[axis] - behind[axis]) * arriving;
    return near + (outside[axis] - near) * leaving;
  };
  return {
    stage: 'greeting',
    working: 0,
    progress: clamp01(seconds / GREETING_SECONDS),
    position: { x: at('x'), z: at('z') },
    heading: heading * arriving + (Math.PI - heading) * ramp(seconds, back, back + 0.5),
    speed: (seconds > steps[0] && seconds < steps[1]) || leaving > 0 ? LOADED_SPEED : 0,
    hidden: leaving === 1,
  };
}

/** Where a worker is `seconds` after the door was opened. `first` is the one who greets. */
export function jobMoment(job: DeliveryJob, seconds: number, first: boolean): JobMoment {
  const { startsAt, arrivesAt, opensAt, installedAt, goneAt, route, facing } = job;
  const length = pathLength(route);
  const stand = route.at(-1)!;
  if (first && seconds < GREETING_SECONDS) return greetingMoment(seconds);
  if (seconds < arrivesAt) {
    const walked = Math.max(0, (seconds - startsAt) * LOADED_SPEED);
    return {
      stage: 'carrying',
      working: 0,
      progress: walked / length,
      position: pointAt(route, walked),
      heading: headingAt(route, walked),
      speed: LOADED_SPEED,
      hidden: walked < SEEN_FROM,
    };
  }
  const arrival = headingAt(route, length - 0.01);
  if (seconds < installedAt) {
    const working = seconds >= opensAt;
    return {
      stage: working ? 'unpacking' : 'dropping',
      working: Math.max(0, seconds - opensAt),
      progress: working
        ? (seconds - opensAt) / (installedAt - opensAt)
        : (seconds - arrivesAt) / (opensAt - arrivesAt),
      position: stand,
      heading: turned(arrival, facing, ramp(seconds, arrivesAt, arrivesAt + TURN_SECONDS)),
      speed: 0,
      hidden: false,
    };
  }
  const back = [...route].reverse();
  const speed = length / (goneAt - installedAt);
  const walked = (seconds - installedAt) * speed;
  return {
    stage: seconds < goneAt ? 'leaving' : 'gone',
    working: installedAt - opensAt,
    progress: clamp01(walked / length),
    position: pointAt(back, walked),
    heading: turned(
      facing,
      headingAt(back, walked),
      ramp(seconds, installedAt, installedAt + TURN_SECONDS),
    ),
    speed,
    hidden: walked > length - SEEN_FROM,
  };
}

/** How far each step of opening a box has got, 0 to 1. */
export interface Opening {
  readonly cut: number;
  /** Front, back, left and right. */
  readonly flaps: readonly [number, number, number, number];
  /** The protection comes out. */
  readonly foam: number;
  /** The cardboard goes down around the piece. */
  readonly fold: number;
  /** A hanging piece goes up to its place. */
  readonly lift: number;
  /** The folded cardboard is picked up. */
  readonly gather: number;
}

const flapsBetween = (at: number, from: number, to: number): Opening['flaps'] => {
  const step = (to - from) / 5;
  const flap = (index: number) => ramp(at, from + step * index, from + step * (index + 2));
  return [flap(0), flap(1), flap(2), flap(3)];
};

export function openingAt(piece: FurnitureDefinition, progress: number): Opening {
  if (piece.layer === 'wall') {
    return {
      cut: ramp(progress, 0.03, 0.14),
      flaps: flapsBetween(progress, 0.15, 0.32),
      foam: ramp(progress, 0.32, 0.42),
      fold: ramp(progress, 0.42, 0.56),
      lift: ramp(progress, 0.58, 0.86),
      gather: ramp(progress, 0.9, 1),
    };
  }
  return {
    cut: ramp(progress, 0.04, 0.2),
    flaps: flapsBetween(progress, 0.21, 0.48),
    foam: ramp(progress, 0.48, 0.62),
    fold: ramp(progress, 0.63, 0.86),
    lift: 0,
    gather: ramp(progress, 0.89, 1),
  };
}

/** A rug is unrolled instead. */
export const unrolledAt = (progress: number): number => ramp(progress, 0.15, 0.85);
