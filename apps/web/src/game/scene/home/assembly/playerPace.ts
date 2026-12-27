import { PLAYER_STEP_SECONDS, WORKER_STEP_SECONDS } from '@the-simsis/game-config';
import type { AssemblyStage, Performance } from './AssemblyStage';

/** Seconds of the first step of the player that go in opening the box: it is part of the approved time. */
export const PLAYER_OPENING_SECONDS = 4.5;

/** How long the player takes to put each part in its place. */
export const playerSecondsOf = (step: number): number =>
  step === 0 ? PLAYER_STEP_SECONDS - PLAYER_OPENING_SECONDS : PLAYER_STEP_SECONDS;

export const workerSecondsOf = (): number => WORKER_STEP_SECONDS;

/** What the player does `elapsed` seconds after step `done` began. Null when everything is built. */
export function playerPerformance(
  stage: AssemblyStage,
  done: number,
  steps: number,
  elapsed: number,
): Performance | null {
  const step = done + Math.floor(Math.max(0, elapsed) / PLAYER_STEP_SECONDS);
  if (step >= steps) {
    stage.rest(steps);
    return null;
  }
  const seconds = Math.max(0, elapsed) - (step - done) * PLAYER_STEP_SECONDS;
  if (step > 0) return stage.build(step, seconds);
  return seconds < PLAYER_OPENING_SECONDS
    ? stage.open(seconds / PLAYER_OPENING_SECONDS)
    : stage.build(0, seconds - PLAYER_OPENING_SECONDS);
}
