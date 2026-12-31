import { mealProgress, type MealPlace } from '@the-simsis/game-config';
import type { Expression } from './faceShapes';

/** TASK-089: the face that goes with what the body is doing. */

export interface FaceMoment {
  /** Action clip that has the body, or null. */
  readonly clip: string | null;
  /** Variant of the moment (`characterVariants.ts`), or null. */
  readonly variant: string | null;
  readonly waving: boolean;
  readonly working: boolean;
  readonly asleep: boolean;
  /** Metres per second. */
  readonly speed: number;
}

const BY_CLIP: Readonly<Record<string, Expression>> = {
  LieDown: 'relieved',
  Sleeping: 'asleep',
  WakeUp: 'neutral',
  TalkHappy: 'happy',
  TalkLaugh: 'laughing',
  TalkShrug: 'unsure',
  TalkExplain: 'friendly',
  Talking: 'friendly',
  SittingTalking: 'friendly',
  SittingChat: 'friendly',
  Cheer: 'happy',
  Clap: 'happy',
};
const BY_VARIANT: Readonly<Record<string, Expression>> = { sigh: 'relieved' };
/** Running this fast shows on the face, in metres per second. */
const EFFORT_SPEED = 3;
const SPEECH = /^(Talk|SittingTalking|SittingChat)/;

export function expressionOf(moment: FaceMoment): Expression {
  if (moment.asleep) return 'asleep';
  if (moment.waving) return 'happy';
  if (moment.clip !== null) return BY_CLIP[moment.clip] ?? 'neutral';
  if (moment.working) return 'focused';
  if (moment.speed > EFFORT_SPEED) return 'effort';
  return (moment.variant !== null && BY_VARIANT[moment.variant]) || 'neutral';
}

/** Somebody who laughs or listens does not talk. */
export const isSpeaking = (clip: string | null): boolean =>
  clip !== null && SPEECH.test(clip) && clip !== 'TalkLaugh' && clip !== 'TalkingNod';

/** What the mouth has to do for the fork or the cup. */
export function mouthfulOf(
  itemId: string | null,
  meal: { readonly place: MealPlace; readonly elapsedMs: number } | null,
): { bite: number; chewing: boolean } {
  const progress = itemId && meal ? mealProgress(itemId, meal.place, meal.elapsedMs) : null;
  if (!progress || progress.done) return { bite: 0, chewing: false };
  return { bite: progress.reach, chewing: progress.chewing };
}
