import type { BedtimePlan, BedtimeStepId } from '@the-simsis/game-config';
import { BED_MODESTY, MODESTY, type Modesty } from '../../modesty/modesty';
import {
  clothesAt,
  errandMoment,
  type ClothesChanges,
  type ErrandMoment,
} from '../activity/errandTimeline';
import { ramp } from '../delivery/jobTimeline';

/** Where somebody is in going to bed or getting up, and with what on, at any moment (TASK-098). Pure. */

export type BedMoment = ErrandMoment<BedtimeStepId>;

export const bedMoment = (plan: BedtimePlan, heading: number, seconds: number): BedMoment =>
  errandMoment(plan.steps, heading, seconds, { gone: (_id, t) => ramp(t, 0, 1) });

/** What changes of the clothes, and at which share of which step, as in the bathroom. */
const AT_HOME: ClothesChanges<BedtimeStepId, Modesty> = [
  ['shoes-off', 0.6, BED_MODESTY.barefoot],
  ['top-off', 0.62, BED_MODESTY.topless],
  ['bottom-off', 0.45, BED_MODESTY.naked],
  ['pyjama-bottom-on', 0.66, BED_MODESTY.halfPyjama],
  ['pyjama-top-on', 0.6, BED_MODESTY.pyjama],
  ['pyjama-top-off', 0.62, BED_MODESTY.halfPyjama],
  ['pyjama-bottom-off', 0.45, BED_MODESTY.naked],
  ['bottom-on', 0.66, BED_MODESTY.topless],
  ['top-on', 0.6, BED_MODESTY.barefoot],
  ['shoes-on', 0.6, BED_MODESTY.dressed],
];
/** Where others buy beds, only the shoes come off. */
const IN_PUBLIC: ClothesChanges<BedtimeStepId, Modesty> = [
  ['shoes-off', 0.6, MODESTY.barefoot],
  ['shoes-on', 0.6, MODESTY.dressed],
];

export const bedModestyAt = (plan: BedtimePlan, isPublic: boolean, seconds: number): Modesty =>
  isPublic
    ? clothesAt(plan.steps, seconds, IN_PUBLIC, MODESTY.dressed)
    : clothesAt(plan.steps, seconds, AT_HOME, BED_MODESTY.dressed);

/**
 * Whether something lies where a step has left it, and no later one has taken it. While those steps last, their
 * act shows it.
 */
export function isLeft(
  { steps }: BedtimePlan,
  seconds: number,
  left: readonly BedtimeStepId[],
  taken: readonly BedtimeStepId[],
): boolean {
  let isThere = false;
  for (const { id, actsAt, to } of steps) {
    if (left.includes(id) && seconds >= to) isThere = true;
    if (taken.includes(id) && seconds >= actsAt) isThere = false;
  }
  return isThere;
}
