import type { Vec2 } from '@the-simsis/game-types';

/**
 * A movement requested while a stand-up transition is running. It is applied
 * only after the transition completes so the character cannot walk out of the
 * seat before the stand-up animation finishes.
 */
export interface PendingMovement {
  readonly target: Vec2;
  readonly running: boolean;
}

/**
 * Positional payload attached to a sit/stand action trigger. The shared action
 * catalog owns the seat and approach points; this payload captures the actual
 * start/end poses so local and remote characters can interpolate the same way.
 */
export interface CharacterActionTransition {
  readonly startPosition: Vec2;
  readonly endPosition: Vec2;
  readonly startRotation: number;
  readonly endRotation: number;
  readonly durationMs: number;
  readonly pendingMovement?: PendingMovement;
}

/** Transition state owned by the pure action reducer. */
export interface ActionTransitionState extends CharacterActionTransition {
  /** Animation-clock milliseconds, not wall-clock time. */
  readonly startedAt: number;
  /** 0..1, sampled from the animation clock. */
  readonly progress: number;
}

/** Emitted once when a positional transition reaches its end. */
export interface ActionTransitionCompletion {
  readonly kind: 'sit' | 'stand';
  readonly endPosition: Vec2;
  readonly endRotation: number;
  readonly pendingMovement?: PendingMovement;
}

export function clamp01(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.min(1, Math.max(0, value));
}

/** Smooth acceleration and deceleration for natural seat transitions. */
export function easeInOutCubic(progress: number): number {
  const t = clamp01(progress);
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

export function lerp(start: number, end: number, progress: number): number {
  return start + (end - start) * progress;
}

export function interpolatePosition(start: Vec2, end: Vec2, progress: number): Vec2 {
  const t = clamp01(progress);
  if (t === 0) return { x: start.x, z: start.z };
  if (t === 1) return { x: end.x, z: end.z };
  return {
    x: lerp(start.x, end.x, t),
    z: lerp(start.z, end.z, t),
  };
}

/** Shortest-arc angle interpolation, kept in [-PI, PI]. */
export function interpolateRotation(start: number, end: number, progress: number): number {
  const difference = Math.atan2(Math.sin(end - start), Math.cos(end - start));
  return start + difference * clamp01(progress);
}

export function transitionProgress(startedAt: number, durationMs: number, now: number): number {
  if (!Number.isFinite(durationMs) || durationMs <= 0) return 1;
  return clamp01((now - startedAt) / durationMs);
}
