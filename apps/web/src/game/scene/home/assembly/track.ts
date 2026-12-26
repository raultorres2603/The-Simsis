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
const TURN_SECONDS = 0.8;
const RADIANS_PER_SECOND = 3.8;
/** The most of a step that goes in turning on the spot. */
const TURNING = 0.2;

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

/** Time to turn from one heading to another, even without a step. */
function turnTime(seconds: number, from: number, to: number): number {
  const angle = Math.abs(Math.atan2(Math.sin(to - from), Math.cos(to - from)));
  return Math.min(seconds * TURNING, angle / RADIANS_PER_SECOND);
}

/** The phases of putting a part in its place. */
export function partPhases(plan: StepPlan): Phase[] {
  const { seconds, before, toPile, toPlace, pileHeading, placeHeading, home } = plan;
  const lengths = [toPile, toPlace, home ?? []].map(pathLength);
  const [walk, walkBack, back] = walkTimes(seconds, lengths) as [number, number, number];
  const there = Math.max(walk, turnTime(seconds, before, pileHeading));
  const carry = Math.max(walkBack, turnTime(seconds, pileHeading, placeHeading));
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
  const walk = Math.max(there, turnTime(seconds, before, heading));
  return chain([
    { act: 'walk', seconds: walk, path: way, heading },
    { act: 'turn', seconds: seconds - walk - back, path: way.slice(-1), heading },
    ...(home ? [{ act: 'back' as const, seconds: back, path: home, heading }] : []),
  ]);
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
  if (length < 0.02) {
    const turn = ramp(seconds, from, from + Math.min(TURN_SECONDS, Math.max(0.01, to - from)));
    const heading = turned(start, phase.heading, turn);
    return { act, progress, position: path.at(-1)!, heading, speed: 0 };
  }
  const walked = length * progress;
  const ahead = headingAt(path, walked);
  const turning = Math.min(TURN_SECONDS, (to - from) / 2);
  const leaving = turned(start, ahead, ramp(seconds, from, from + turning));
  return {
    act,
    progress,
    position: pointAt(path, walked),
    heading: turned(leaving, phase.heading, ramp(seconds, to - turning, to)),
    speed: length / (to - from),
  };
}
