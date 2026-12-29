import type { BathroomPlan, BathroomStep, BathroomStepId } from '@the-simsis/game-config';
import type { Vec2 } from '@the-simsis/game-types';
import { ramp, turned } from '../delivery/jobTimeline';
import { bodyAt } from '../assembly/track';
import { MODESTY, type Modesty } from '../../modesty/modesty';

/** Where the body is in a visit to the bathroom, and with what on, at any moment (TASK-091). Pure. */

/** Seconds to turn on the spot when nobody walks. */
const TURN_SECONDS = 0.9;

/** When the body goes from one place to another in the steps that move it, as shares of the step. */
const MOVES: Partial<Readonly<Record<BathroomStepId, readonly [number, number]>>> = {
  'step-in': [0.22, 0.8],
  'step-out': [0.22, 0.8],
  'turn-back': [0.3, 1],
  'lie-down': [0.4, 1],
  'get-up': [0, 0.6],
};

export interface VisitMoment {
  readonly step: BathroomStep;
  /** Of the act: 0 while walking there. */
  readonly t: number;
  readonly isWalking: boolean;
  readonly position: Vec2;
  readonly heading: number;
  readonly speed: number;
}

const stepAt = ({ steps }: BathroomPlan, seconds: number): number => {
  const found = steps.findIndex(({ to }) => seconds < to);
  return found < 0 ? steps.length - 1 : found;
};

/** Who showers turns the back to the wall for a while: from and to which shares of the washing. */
const TURNS = [
  [0.42, 0.5],
  [0.78, 0.86],
] as const;

const showerTurn = (t: number): number => Math.PI * (ramp(t, ...TURNS[0]) - ramp(t, ...TURNS[1]));

/** `heading` is where they looked before the first step. */
export function visitMoment(plan: BathroomPlan, heading: number, seconds: number): VisitMoment {
  const index = stepAt(plan, seconds);
  const step = plan.steps[index]!;
  const before = index === 0 ? heading : plan.steps[index - 1]!.heading;
  const { from, actsAt, to, path, way } = step;
  if (seconds < actsAt) {
    const walk = [{ act: 'walk', from, to: actsAt, path, heading: step.heading }] as const;
    const { position, heading: looks, speed } = bodyAt(walk, seconds, before);
    return { step, t: 0, isWalking: true, position, heading: looks, speed };
  }
  const t = Math.min(1, (seconds - actsAt) / (to - actsAt));
  const [start, end] = [way[0]!, way.at(-1)!];
  const gone = way.length > 1 ? ramp(t, ...(MOVES[step.id] ?? [0, 1])) : 0;
  const isTurned = actsAt > from;
  const spin = plan.act === 'shower' && step.id === 'wash' ? showerTurn(t) : 0;
  return {
    step,
    t,
    isWalking: false,
    position: { x: start.x + (end.x - start.x) * gone, z: start.z + (end.z - start.z) * gone },
    heading: isTurned
      ? step.heading
      : turned(before, step.heading, ramp(seconds, from, from + TURN_SECONDS)) + spin,
    speed: 0,
  };
}

/** What changes of the clothes and of the mosaic, and at which share of which step. */
const CHANGES: readonly (readonly [BathroomStepId, number, Modesty])[] = [
  ['open-fly', 0.3, MODESTY.groin],
  ['close-fly', 0.75, MODESTY.dressed],
  ['trousers-down', 0.12, MODESTY.hips],
  ['trousers-down', 0.32, MODESTY.trousersDown],
  ['trousers-up', 0.62, MODESTY.hips],
  ['trousers-up', 0.9, MODESTY.dressed],
  ['shoes-off', 0.6, MODESTY.barefoot],
  ['top-off', 0.3, MODESTY.barefootHidden],
  ['top-off', 0.62, MODESTY.topless],
  ['bottom-off', 0.45, MODESTY.naked],
  ['lie-down', 0.82, MODESTY.inWater],
  ['get-up', 0.12, MODESTY.naked],
  ['bottom-on', 0.66, MODESTY.topless],
  ['top-on', 0.6, MODESTY.barefootHidden],
  ['top-on', 0.92, MODESTY.barefoot],
  ['shoes-on', 0.6, MODESTY.dressed],
];

export function modestyAt(plan: BathroomPlan, seconds: number): Modesty {
  let now: Modesty = MODESTY.dressed;
  for (const { id, actsAt, to } of plan.steps) {
    for (const [step, share, modesty] of CHANGES) {
      if (step === id && seconds >= actsAt + (to - actsAt) * share) now = modesty;
    }
  }
  return now;
}

/** Seconds at which a step gets to a share of its act, or null without that step. */
export function secondsAt(plan: BathroomPlan, id: BathroomStepId, share: number): number | null {
  const step = plan.steps.find((entry) => entry.id === id);
  return step ? step.actsAt + (step.to - step.actsAt) * share : null;
}
