import type { ErrandStep } from '@the-simsis/game-config';
import type { Vec2 } from '@the-simsis/game-types';
import { bodyAt } from '../assembly/track';
import { ramp, turned } from '../delivery/jobTimeline';

/** Where the body is in a plan of steps at home, and with what on, at any moment (TASK-091). Pure. */

/** Seconds to turn on the spot when nobody walks. */
const TURN_SECONDS = 0.9;

export interface ErrandMoment<Id extends string> {
  readonly step: ErrandStep<Id>;
  /** Of the act: 0 while walking there. */
  readonly t: number;
  readonly isWalking: boolean;
  readonly position: Vec2;
  readonly heading: number;
  readonly before: number;
  readonly speed: number;
}

/** What a step does with the body beyond standing where it is done. */
export interface ErrandMotion<Id extends string> {
  /** How much of its way it has gone. */
  readonly gone: (step: Id, t: number) => number;
  /** How much of the turn, when it is not the one everybody does. */
  readonly turn?: (step: Id, t: number) => number | null;
  readonly spin?: (step: Id, t: number) => number;
}

const stepAt = (steps: readonly ErrandStep<string>[], seconds: number): number => {
  const found = steps.findIndex(({ to }) => seconds < to);
  return found < 0 ? steps.length - 1 : found;
};

/** `heading` is where they looked before the first step. */
export function errandMoment<Id extends string>(
  steps: readonly ErrandStep<Id>[],
  heading: number,
  seconds: number,
  motion: ErrandMotion<Id>,
): ErrandMoment<Id> {
  const index = stepAt(steps, seconds);
  const step = steps[index]!;
  const before = index === 0 ? heading : steps[index - 1]!.heading;
  const { from, actsAt, to, path, way } = step;
  if (seconds < actsAt) {
    const walk = [{ act: 'walk', from, to: actsAt, path, heading: step.heading }] as const;
    const { position, heading: looks, speed } = bodyAt(walk, seconds, before);
    return { step, t: 0, isWalking: true, position, heading: looks, before, speed };
  }
  // Who sleeps has no end to go to.
  const t = to === Infinity ? 0 : Math.min(1, (seconds - actsAt) / (to - actsAt));
  const [start, end] = [way[0]!, way.at(-1)!];
  const gone = way.length > 1 ? motion.gone(step.id, t) : 0;
  const isTurned = actsAt > from;
  const turn = motion.turn?.(step.id, t) ?? ramp(seconds, from, from + TURN_SECONDS);
  const spin = motion.spin?.(step.id, t) ?? 0;
  return {
    step,
    t,
    isWalking: false,
    position: { x: start.x + (end.x - start.x) * gone, z: start.z + (end.z - start.z) * gone },
    heading: (isTurned ? step.heading : turned(before, step.heading, turn)) + spin,
    before,
    speed: 0,
  };
}

/** What changes of the clothes, and at which share of which step. The veil follows them (TASK-094). */
export type ClothesChanges<Id extends string, State> = readonly (readonly [Id, number, State])[];

export function clothesAt<Id extends string, State>(
  steps: readonly ErrandStep<Id>[],
  seconds: number,
  changes: ClothesChanges<Id, State>,
  first: State,
): State {
  let now = first;
  for (const { id, actsAt, to } of steps) {
    for (const [step, share, state] of changes) {
      if (step === id && seconds >= actsAt + (to - actsAt) * share) now = state;
    }
  }
  return now;
}

/** Seconds at which a step gets to a share of its act, or null without that step. */
export function secondsAt<Id extends string>(
  { steps }: { readonly steps: readonly ErrandStep<Id>[] },
  id: Id,
  share: number,
): number | null {
  const step = steps.find((entry) => entry.id === id);
  return step ? step.actsAt + (step.to - step.actsAt) * share : null;
}
