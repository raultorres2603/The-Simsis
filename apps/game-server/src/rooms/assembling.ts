import { PLAYER_STEP_SECONDS } from '@the-simsis/game-config';

const STEP_MS = PLAYER_STEP_SECONDS * 1000;
/** A closed game stops the work: what counts after the last sign of a connection that was lost. */
const LOST_CONNECTION_MS = 15_000;

/**
 * A box that a player is putting together (TASK-084), kept with their socket so that it survives when the
 * room hibernates. The room counts the steps with its own clock.
 */
export interface Assembling {
  readonly itemId: string;
  /** All the steps of the piece. */
  readonly steps: number;
  /** Finished when `startedAt` was. */
  readonly done: number;
  /** When the step after `done` began. */
  readonly startedAt: number;
  /** The last sign that the game was open. */
  readonly seenAt: number;
}

/** The work at a later moment: the steps there has been time for, and when the next one began. */
export function advanceTo(work: Assembling, now: number): Assembling {
  const finished = Math.min(
    work.steps - work.done,
    Math.max(0, Math.floor((now - work.startedAt) / STEP_MS)),
  );
  return {
    ...work,
    done: work.done + finished,
    startedAt: work.startedAt + finished * STEP_MS,
    seenAt: now,
  };
}

/** The work when the connection of the player ended. */
export function advanceToClose(work: Assembling, now: number): Assembling {
  return advanceTo(work, Math.min(now, work.seenAt + LOST_CONNECTION_MS));
}

export const isFinished = ({ done, steps }: Assembling): boolean => done >= steps;
