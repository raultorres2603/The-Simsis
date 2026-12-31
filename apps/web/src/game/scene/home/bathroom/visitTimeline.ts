import type { BathroomPlan, BathroomStepId } from '@the-simsis/game-config';
import { MODESTY, type Modesty } from '../../modesty/modesty';
import {
  clothesAt,
  errandMoment,
  type ClothesChanges,
  type ErrandMoment,
} from '../activity/errandTimeline';
import { ramp } from '../delivery/jobTimeline';
import { SHOWER_TURNS, turnProgress } from './bathroomTurn';

/** Where the body is in a visit to the bathroom, and with what on, at any moment (TASK-091). Pure. */

/** When the body goes from one place to another in the steps that move it, as shares of the step. */
const MOVES: Partial<Readonly<Record<BathroomStepId, readonly [number, number]>>> = {
  'step-in': [0.22, 0.8],
  'step-out': [0.22, 0.8],
  'turn-back': [0.3, 1],
  'lie-down': [0.4, 1],
  'get-up': [0, 0.6],
};

export type VisitMoment = ErrandMoment<BathroomStepId>;

const showerTurn = (t: number): number =>
  SHOWER_TURNS.reduce((yaw, { start, end, from, to }) => {
    const phase = Math.min(1, Math.max(0, (t - start) / (end - start)));
    return yaw + (to - from) * turnProgress(phase);
  }, 0);

/** `heading` is where they looked before the first step. */
export const visitMoment = (plan: BathroomPlan, heading: number, seconds: number): VisitMoment =>
  errandMoment(plan.steps, heading, seconds, {
    gone: (id, t) => ramp(t, ...(MOVES[id] ?? [0, 1])),
    turn: (id, t) => (id === 'turn-back' ? turnProgress(t) : null),
    spin: (id, t) => (plan.act === 'shower' && id === 'wash' ? showerTurn(t) : 0),
  });

/**
 * What changes of the clothes, and at which share of which step. The veil follows them (TASK-094).
 */
const CHANGES: ClothesChanges<BathroomStepId, Modesty> = [
  ['open-fly', 0.3, MODESTY.flyOpen],
  ['close-fly', 0.75, MODESTY.dressed],
  ['trousers-down', 0.32, MODESTY.trousersDown],
  ['trousers-up', 0.62, MODESTY.dressed],
  ['shoes-off', 0.6, MODESTY.barefoot],
  ['top-off', 0.62, MODESTY.topless],
  ['bottom-off', 0.45, MODESTY.naked],
  ['bottom-on', 0.66, MODESTY.topless],
  ['top-on', 0.6, MODESTY.barefoot],
  ['shoes-on', 0.6, MODESTY.dressed],
];

export const modestyAt = (plan: BathroomPlan, seconds: number): Modesty =>
  clothesAt(plan.steps, seconds, CHANGES, MODESTY.dressed);
