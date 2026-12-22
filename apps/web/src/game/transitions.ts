import type { ClipPhaseProfile, ResolvedActionAnchor } from '@the-simsis/game-config';
import type { ActionId, Vec2 } from '@the-simsis/game-types';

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
 * Positional payload attached to an anchored action trigger. The shared action
 * catalog owns the seat, approach, phase profile, and anchor; this payload
 * captures the actual start/end poses so local and remote characters sample the
 * exact same window.
 */
export interface CharacterActionTransition {
  readonly actionId: ActionId;
  readonly phase: 'enter' | 'exit';
  readonly startPosition: Vec2;
  readonly endPosition: Vec2;
  readonly startRotation: number;
  readonly endRotation: number;
  /** Source-clip phase measured from the shipped GLB. */
  readonly clipPhase: ClipPhaseProfile;
  /** Resolved seat/object geometry so a released anchor still has its pose. */
  readonly anchor: ResolvedActionAnchor;
  readonly pendingMovement?: PendingMovement;
}

/** Transition state owned by the pure action reducer. */
export interface ActionTransitionState extends CharacterActionTransition {
  /** Animation-clock milliseconds, not wall-clock time. */
  readonly startedAt: number;
  /** 0..1 progress over the visible transition, sampled from the animation clock. */
  readonly progress: number;
}

/** Emitted once when a positional transition reaches its end. */
export interface ActionTransitionCompletion {
  readonly actionId: ActionId;
  readonly phase: 'enter' | 'exit';
  readonly endPosition: Vec2;
  readonly endRotation: number;
  readonly pendingMovement?: PendingMovement;
}

/**
 * Source seconds converted into the live clip's real-time seconds. With the
 * shipped clips `scale` is 1 because the prepared animation keeps the source
 * duration; replacing an asset with a different length scales every window by
 * the same factor.
 */
export interface ResolvedPhaseTiming {
  readonly scale: number;
  /** Real seconds before the clip starts; the windows below already include it. */
  readonly leadInSeconds: number;
  readonly visibleSeconds: number;
  readonly settleStartSeconds: number;
  readonly settleEndSeconds: number;
  readonly verticalStartSeconds: number;
  readonly verticalEndSeconds: number;
}

export function resolvePhaseTiming(
  phase: ClipPhaseProfile,
  clipDurationSeconds: number,
): ResolvedPhaseTiming {
  const [settleStart, settleEnd] = phase.settleWindowSourceSeconds;
  const [verticalStart, verticalEnd] = phase.verticalWindowSourceSeconds;
  const scale =
    Number.isFinite(clipDurationSeconds) &&
    clipDurationSeconds > 0 &&
    Number.isFinite(phase.sourceDurationSeconds) &&
    phase.sourceDurationSeconds > 0
      ? clipDurationSeconds / phase.sourceDurationSeconds
      : 1;

  const leadIn = phase.leadInSeconds ?? 0;

  return {
    scale,
    leadInSeconds: leadIn,
    visibleSeconds: leadIn + phase.visibleEndSourceSeconds * scale,
    settleStartSeconds: leadIn + settleStart * scale,
    settleEndSeconds: leadIn + settleEnd * scale,
    verticalStartSeconds: leadIn + verticalStart * scale,
    verticalEndSeconds: leadIn + verticalEnd * scale,
  };
}

export function clamp01(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.min(1, Math.max(0, value));
}

/**
 * Smooth cubic ease with zero end velocity and a peak velocity factor of 1.5.
 * The settle-speed validation and the 0.17-unit per-50 ms step budget rely on
 * that peak factor; a sharper curve would exceed the normal walk speed on the
 * worst-case bench.
 */
export function easeInOutCubic(progress: number): number {
  const t = clamp01(progress);
  return t * t * (3 - 2 * t);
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

/** 0..1 progress inside a source-time window, clamped at both ends. */
export function windowProgress(
  elapsedSeconds: number,
  startSeconds: number,
  endSeconds: number,
): number {
  if (!Number.isFinite(elapsedSeconds)) return 0;
  if (!(endSeconds > startSeconds)) return elapsedSeconds >= endSeconds ? 1 : 0;
  return clamp01((elapsedSeconds - startSeconds) / (endSeconds - startSeconds));
}

/**
 * Samples only the settle window. Before the window the position is exactly the
 * start; after it, exactly the end. There is no full-clip lerp.
 */
export function sampleWindowedPosition(
  start: Vec2,
  end: Vec2,
  elapsedSeconds: number,
  settleStartSeconds: number,
  settleEndSeconds: number,
): Vec2 {
  const u = easeInOutCubic(windowProgress(elapsedSeconds, settleStartSeconds, settleEndSeconds));
  return interpolatePosition(start, end, u);
}

/** Vertical factor 0..1 sampled from its independent window. */
export function sampleWindowedVertical(
  elapsedSeconds: number,
  verticalStartSeconds: number,
  verticalEndSeconds: number,
): number {
  return easeInOutCubic(windowProgress(elapsedSeconds, verticalStartSeconds, verticalEndSeconds));
}

export interface ActionTransitionSample {
  readonly position: Vec2;
  readonly rotation: number;
  /** 0..1 over the visible transition; drives completion. */
  readonly progress: number;
  /** Source-clip seconds, useful for debug traces and source-time assertions. */
  readonly sourceTimeSeconds: number;
  /** 0..1 vertical factor inside the vertical window. */
  readonly verticalProgress: number;
}

/**
 * Samples one transition from its start, using the same elapsed animation clock
 * that advances the mixer. `elapsedSeconds` is real clip time, not source time;
 * it is converted back to source seconds for the reported trace.
 */
export function sampleActionTransition(
  transition: Pick<
    CharacterActionTransition,
    'startPosition' | 'endPosition' | 'startRotation' | 'endRotation' | 'clipPhase'
  >,
  elapsedSeconds: number,
  clipDurationSeconds: number,
): ActionTransitionSample {
  const timing = resolvePhaseTiming(transition.clipPhase, clipDurationSeconds);
  const progress = timing.visibleSeconds > 0 ? clamp01(elapsedSeconds / timing.visibleSeconds) : 1;
  const sourceTimeSeconds =
    Math.max(0, elapsedSeconds - timing.leadInSeconds) / (timing.scale > 0 ? timing.scale : 1);
  // With a lead-in the body turns first, so it faces the table while serving.
  const turnProgress =
    timing.leadInSeconds > 0
      ? windowProgress(elapsedSeconds, 0, timing.leadInSeconds * 0.3)
      : progress;

  return {
    position: sampleWindowedPosition(
      transition.startPosition,
      transition.endPosition,
      elapsedSeconds,
      timing.settleStartSeconds,
      timing.settleEndSeconds,
    ),
    rotation: interpolateRotation(
      transition.startRotation,
      transition.endRotation,
      easeInOutCubic(turnProgress),
    ),
    progress,
    sourceTimeSeconds,
    verticalProgress: sampleWindowedVertical(
      elapsedSeconds,
      timing.verticalStartSeconds,
      timing.verticalEndSeconds,
    ),
  };
}

/** Visible duration in milliseconds for a phase and loaded clip duration. */
export function resolveVisibleDurationMs(
  phase: ClipPhaseProfile,
  clipDurationSeconds: number,
): number {
  return resolvePhaseTiming(phase, clipDurationSeconds).visibleSeconds * 1000;
}

export function transitionProgress(startedAt: number, durationMs: number, now: number): number {
  if (!Number.isFinite(durationMs) || durationMs <= 0) return 1;
  return clamp01((now - startedAt) / durationMs);
}
