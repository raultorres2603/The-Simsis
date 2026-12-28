import type { Vec2 } from '@the-simsis/game-types';
import { pathLength } from '@the-simsis/game-config';
import { headingAt, pointAt, ramp, turned } from '../delivery/jobTimeline';

/**
 * What somebody who builds does in each step, and when (TASK-084): to the pile, pick, carry, place and
 * fix. Pure: `AssemblyStage` moves the parts and the hands by it.
 */

export type Act = 'walk' | 'pick' | 'carry' | 'place' | 'fix' | 'turn' | 'back';

export interface Phase {
  readonly act: Act;
  /** Seconds from the beginning of the step. */
  readonly from: number;
  readonly to: number;
  /** A single point when they stay. */
  readonly path: readonly Vec2[];
  /** Where they look at the end. */
  readonly heading: number;
}

export interface BodyMoment {
  readonly act: Act;
  /** Of the act, 0 to 1. */
  readonly progress: number;
  readonly position: Vec2;
  readonly heading: number;
  /** Metres a second. */
  readonly speed: number;
}

/** Shares of a step without walking. */
const PICK = 0.14;
const PLACE = 0.17;
/** The most of a step that goes in walking, and the pace when there is time. */
const WALKING = 0.44;
const PACE = 1.15;
/** Turning round while they walk takes this long, and on the spot it goes by the angle. */
const TURN_SECONDS = 0.95;
const RADIANS_PER_SECOND = 3.4;
/** A way shorter than this, in metres, is done sideways: they turn straight to what comes next. */
const SIDESTEP = 0.7;
/** The most of a step that goes in turning on the spot. */
const TURNING = 0.24;

/** Lengths of time one after another, as phases. */
function chain(parts: readonly (Omit<Phase, 'from' | 'to'> & { seconds: number })[]): Phase[] {
  let clock = 0;
  return parts.map(({ seconds, ...phase }) => {
    const from = clock;
    clock += seconds;
    return { ...phase, from, to: clock };
  });
}

interface StepPlan {
  readonly seconds: number;
  /** Where they look when it begins. */
  readonly before: number;
  /** To the pile and from there to where the part goes. */
  readonly toPile: readonly Vec2[];
  readonly toPlace: readonly Vec2[];
  readonly pileHeading: number;
  readonly placeHeading: number;
  /** Back to where the work began, after the last one. */
  readonly home: readonly Vec2[] | null;
}

/** Walking times that fit in a step, whatever the distance. */
function walkTimes(seconds: number, lengths: readonly number[]): number[] {
  const total = lengths.reduce((sum, length) => sum + length, 0);
  const budget = Math.min(total / PACE, seconds * WALKING);
  return lengths.map((length) => (total > 0 ? (budget * length) / total : 0));
}

const angleBetween = (from: number, to: number): number =>
  Math.abs(Math.atan2(Math.sin(to - from), Math.cos(to - from)));

/** Time to turn towards a path and then to where they look at its end, even without a step. */
function turnTime(seconds: number, path: readonly Vec2[], from: number, to: number): number {
  const isDirect = pathLength(path) < SIDESTEP;
  const angle = isDirect
    ? angleBetween(from, to)
    : angleBetween(from, headingAt(path, 0)) + angleBetween(headingAt(path, pathLength(path)), to);
  return Math.min(seconds * TURNING, angle / RADIANS_PER_SECOND);
}

/** The phases of putting a part in its place. */
export function partPhases(plan: StepPlan): Phase[] {
  const { seconds, before, toPile, toPlace, pileHeading, placeHeading, home } = plan;
  const lengths = [toPile, toPlace, home ?? []].map(pathLength);
  const [walk, walkBack, back] = walkTimes(seconds, lengths) as [number, number, number];
  const there = Math.max(walk, turnTime(seconds, toPile, before, pileHeading));
  const carry = Math.max(walkBack, turnTime(seconds, toPlace, pileHeading, placeHeading));
  const pick = seconds * PICK;
  const place = seconds * PLACE;
  const [atPile, atPlace] = [toPile.slice(-1), toPlace.slice(-1)];
  return chain([
    { act: 'walk', seconds: there, path: toPile, heading: pileHeading },
    { act: 'pick', seconds: pick, path: atPile, heading: pileHeading },
    { act: 'carry', seconds: carry, path: toPlace, heading: placeHeading },
    { act: 'place', seconds: place, path: atPlace, heading: placeHeading },
    {
      act: 'fix',
      seconds: seconds - there - pick - carry - place - back,
      path: atPlace,
      heading: placeHeading,
    },
    ...(home ? [{ act: 'back' as const, seconds: back, path: home, heading: placeHeading }] : []),
  ]);
}

/** The phases of turning over what is done. */
export function turnPhases(
  seconds: number,
  way: readonly Vec2[],
  before: number,
  heading: number,
  home: readonly Vec2[] | null,
): Phase[] {
  const lengths = [way, home ?? []].map(pathLength);
  const [there, back] = walkTimes(seconds, lengths) as [number, number];
  const walk = Math.max(there, turnTime(seconds, way, before, heading));
  return chain([
    { act: 'walk', seconds: walk, path: way, heading },
    { act: 'turn', seconds: seconds - walk - back, path: way.slice(-1), heading },
    ...(home ? [{ act: 'back' as const, seconds: back, path: home, heading }] : []),
  ]);
}

/** Seconds to get to the pace of a walk, and the same to stop, but never more than this share of the way. */
const GATHER_PACE = { seconds: 0.45, most: 0.4 } as const;

/** How far along a way somebody is at a share of its time, and how fast, over the pace of the whole way. */
function strideAt(progress: number, seconds: number): { done: number; pace: number } {
  const ramp = Math.min(GATHER_PACE.most, GATHER_PACE.seconds / Math.max(0.01, seconds));
  const top = 1 / (1 - ramp);
  const left = 1 - progress;
  if (progress < ramp)
    return { done: (top * progress * progress) / (2 * ramp), pace: (top * progress) / ramp };
  if (left < ramp) return { done: 1 - (top * left * left) / (2 * ramp), pace: (top * left) / ramp };
  return { done: top * (progress - ramp / 2), pace: top };
}

/** Where the body is `seconds` after a step began. `before` is where it looked then. */
export function bodyAt(phases: readonly Phase[], seconds: number, before: number): BodyMoment {
  const found = phases.findIndex((entry) => seconds < entry.to);
  const index = found < 0 ? phases.length - 1 : found;
  const phase = phases[index]!;
  const { act, from, to, path } = phase;
  const progress = to > from ? Math.min(1, Math.max(0, (seconds - from) / (to - from))) : 1;
  const start = index === 0 ? before : phases[index - 1]!.heading;
  const length = pathLength(path);
  if (length < SIDESTEP) {
    const until = length < 0.02 ? from + Math.min(TURN_SECONDS, to - from) : to;
    const heading = turned(start, phase.heading, ramp(seconds, from, Math.max(from + 0.01, until)));
    const { done, pace } = strideAt(progress, to - from);
    const speed = length < 0.02 ? 0 : (pace * length) / (to - from);
    return { act, progress, position: pointAt(path, length * done), heading, speed };
  }
  const { done, pace } = strideAt(progress, to - from);
  const walked = length * done;
  const ahead = headingAt(path, walked);
  const turning = Math.min(TURN_SECONDS, (to - from) / 2);
  // One turn after the other, each to a direction that does not change: the shortest way round to one
  // that does could change side in the middle.
  const isLeaving = seconds < (from + to) / 2;
  const along = headingAt(path, isLeaving ? 0 : length);
  const turn = isLeaving
    ? turned(start, along, ramp(seconds, from, from + turning))
    : turned(along, phase.heading, ramp(seconds, to - turning, to));
  const corner = Math.atan2(Math.sin(ahead - along), Math.cos(ahead - along));
  return {
    act,
    progress,
    position: pointAt(path, walked),
    heading: turn + corner,
    speed: (pace * length) / (to - from),
  };
}
