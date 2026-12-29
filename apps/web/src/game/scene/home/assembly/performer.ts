import type { Vec2 } from '@the-simsis/game-types';
import type { Performance } from './AssemblyStage';

/**
 * The player who is putting something together, in this window or in another one (TASK-084). Mutable: the
 * scene writes it once a frame and the avatars read it.
 */
export const performer: {
  playerId: string | null;
  isMine: boolean;
  performance: Performance | null;
  /** Where they stood when they began, which is where the room has them. */
  from: Vec2 | null;
} = { playerId: null, isMine: false, performance: null, from: null };

export function clearPerformer(): void {
  performer.playerId = null;
  performer.isMine = false;
  performer.performance = null;
  performer.from = null;
}

/** What a player does now, if they are the one who builds. */
export function performanceOf(playerId: string | null): Performance | null {
  return playerId !== null && performer.playerId === playerId ? performer.performance : null;
}

/** What the player of this window does. */
export const ownPerformance = (): Performance | null =>
  performer.isMine ? performer.performance : null;
