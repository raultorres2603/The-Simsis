import { cookSeconds, getRecipe, keptSeconds } from '@the-simsis/game-config';
import type { RecipeId } from '@the-simsis/game-types';

/** A closed game stops the work: what counts after the last sign of a connection that was lost. */
const LOST_CONNECTION_MS = 15_000;

/**
 * A dish that a player is cooking (TASK-087), kept with their socket so that it survives when the room
 * hibernates. The room counts the time with its own clock.
 */
export interface Cooking {
  readonly recipeId: RecipeId;
  /** Work that was finished at `startedAt`, in milliseconds. */
  readonly doneMs: number;
  readonly startedAt: number;
  /** The last sign that the game was open. */
  readonly seenAt: number;
}

const totalMs = ({ recipeId }: Cooking): number => cookSeconds(getRecipe(recipeId)!) * 1000;

/** The work done at a moment, in the middle of a step too. */
export function cookedMs(work: Cooking, now: number): number {
  return Math.min(totalMs(work), work.doneMs + Math.max(0, now - work.startedAt));
}

export const isCooked = (work: Cooking, now: number): boolean =>
  cookedMs(work, now) === totalMs(work);

/** What is kept of the work at a moment: whole steps, or all of it. */
export function keptMs(work: Cooking, now: number): number {
  return Math.round(keptSeconds(getRecipe(work.recipeId)!, cookedMs(work, now) / 1000) * 1000);
}

/** The work after a sign of the player, counted from the last finished step. */
export function goOn(work: Cooking, now: number): Cooking {
  const doneMs = keptMs(work, now);
  return { ...work, doneMs, startedAt: work.startedAt + doneMs - work.doneMs, seenAt: now };
}

/** When the work of a connection that has ended stopped. */
export const endedAt = ({ seenAt }: Cooking, now: number): number =>
  Math.min(now, seenAt + LOST_CONNECTION_MS);
