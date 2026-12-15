import {
  defaultAnchoredActionId,
  getAnchoredExecution,
  getOverlayExecution,
  type ActionId,
} from '@the-simsis/game-config';
import type {
  ActionTransitionCompletion,
  ActionTransitionState,
  CharacterActionTransition,
} from '../transitions';
import { clamp01, resolveVisibleDurationMs } from '../transitions';
import type {
  CharacterActionPhase,
  CharacterActionTrigger,
  CharacterClipRole,
} from './characterAnimation';

export type ActionOverlayState = 'none' | 'sitDown' | 'sitting' | 'standUp' | 'talking';

export interface ActionMachineState {
  readonly state: ActionOverlayState;
  readonly lastRevision: number;
  /** Milliseconds; talk/fallback clip timing. */
  readonly elapsed: number;
  /** Anchored action that owns the current pose, when any. */
  readonly actionId?: ActionId;
  /** Positional transition for `sitDown`/`standUp`, including 0..1 progress. */
  readonly transition?: ActionTransitionState;
  /** Remaining talk time captured when the overlay started. */
  readonly talkDurationMs?: number;
}

export type ActionMachineTransition =
  | {
      readonly type: 'enter';
      readonly clip: CharacterClipRole;
      readonly state: Exclude<ActionOverlayState, 'none'>;
    }
  | { readonly type: 'exit' }
  | { readonly type: 'none' };

export interface ActionMachineInput {
  readonly trigger: CharacterActionTrigger | null;
  readonly seated: boolean;
  /** Anchored action that owns the current seat, when the trigger omits it. */
  readonly seatedActionId?: ActionId | null;
  readonly moving: boolean;
  readonly delta: number;
  /**
   * Milliseconds on the character animation clock. The caller advances this
   * with the same clamped delta that drives the mixer, so low frame rates do
   * not finish the interpolation before the visible clip reaches its pose.
   */
  readonly now: number;
  /** Wall clock milliseconds for Talk freshness; never read inside the reducer. */
  readonly wallClockMs: number;
  readonly clipDuration: number;
  readonly hasClip: (role: CharacterClipRole) => boolean;
}

export interface ActionMachineDecision {
  readonly state: ActionMachineState;
  readonly transition: ActionMachineTransition;
  /** Present on the frame a positional transition reaches 1. */
  readonly completed?: ActionTransitionCompletion;
}

const NONE_TRANSITION: ActionMachineTransition = { type: 'none' };
const EXIT_TRANSITION: ActionMachineTransition = { type: 'exit' };
const MAX_STEP_SECONDS = 0.05;

export function createActionMachineState(lastRevision = 0): ActionMachineState {
  return { state: 'none', lastRevision, elapsed: 0 };
}

/** Clip selected by a trigger; the catalog, not the overlay, owns the mapping. */
export function actionClipForKind(
  actionId: ActionId,
  phase: CharacterActionPhase,
  seated: boolean,
): CharacterClipRole | null {
  if (phase === 'overlay') {
    const overlay = getOverlayExecution(actionId);
    if (!overlay) return null;
    return seated ? (overlay.occupiedClip ?? overlay.idleClip ?? null) : (overlay.idleClip ?? null);
  }

  const anchored = getAnchoredExecution(actionId);
  if (!anchored) return null;
  if (phase === 'enter') return anchored.clips.enter;
  if (phase === 'occupied') return anchored.clips.occupied;
  return anchored.clips.exit;
}

function enter(
  state: Exclude<ActionOverlayState, 'none'>,
  clip: CharacterClipRole,
  lastRevision: number,
  now: number,
  actionId: ActionId,
  positionTransition?: CharacterActionTransition,
  talkDurationMs?: number,
): ActionMachineDecision {
  const transition: ActionTransitionState | undefined = positionTransition
    ? { ...positionTransition, startedAt: now, progress: 0 }
    : undefined;

  return {
    state: {
      state,
      lastRevision,
      elapsed: 0,
      actionId,
      ...(transition ? { transition } : {}),
      ...(talkDurationMs !== undefined ? { talkDurationMs } : {}),
    },
    transition: { type: 'enter', clip, state },
  };
}

function exit(lastRevision: number, actionId?: ActionId): ActionMachineDecision {
  return {
    state: { state: 'none', lastRevision, elapsed: 0, ...(actionId ? { actionId } : {}) },
    transition: EXIT_TRANSITION,
  };
}

/** Progress over the visible transition, scaled from the loaded clip length. */
function sampleTransitionProgress(
  transition: ActionTransitionState,
  now: number,
  clipDuration: number,
): number {
  const durationMs = resolveVisibleDurationMs(transition.clipPhase, clipDuration);
  if (!Number.isFinite(durationMs) || durationMs <= 0) return 1;
  return clamp01((now - transition.startedAt) / durationMs);
}

function completedTransition(transition: ActionTransitionState): ActionTransitionCompletion {
  return {
    actionId: transition.actionId,
    phase: transition.phase,
    endPosition: { ...transition.endPosition },
    endRotation: transition.endRotation,
    ...(transition.pendingMovement ? { pendingMovement: transition.pendingMovement } : {}),
  };
}

function occupiedClip(actionId: ActionId): CharacterClipRole | null {
  return getAnchoredExecution(actionId)?.clips.occupied ?? null;
}

function exitClip(actionId: ActionId): CharacterClipRole | null {
  return getAnchoredExecution(actionId)?.clips.exit ?? null;
}

function resolveAnchoredAction(
  input: ActionMachineInput,
  trigger: CharacterActionTrigger,
): ActionId {
  return trigger.actionId ?? input.seatedActionId ?? defaultAnchoredActionId();
}

/**
 * Pure anchored/overlay state machine.
 *
 * Order of precedence matches the runtime: a new trigger, resume a seated pose
 * after a remount, recover a lost seat/cancel an enter, cancel talk on movement,
 * then advance the current positional transition, one-shot, or talk timer.
 * Positional progress uses the caller-provided animation clock (`now`); Talk
 * freshness uses the caller-provided wall clock. The reducer never reads a
 * clock itself.
 */
export function advanceActionMachine(
  previous: ActionMachineState,
  input: ActionMachineInput,
): ActionMachineDecision {
  const rawDelta = Number.isFinite(input.delta) ? input.delta : 0;
  const delta = Math.min(Math.max(0, rawDelta), MAX_STEP_SECONDS);
  const state = previous.state;
  let lastRevision = previous.lastRevision;
  let elapsed = previous.elapsed;

  const trigger = input.trigger;
  const inObjectTransition = state === 'sitDown' || state === 'standUp';

  if (trigger && trigger.revision > lastRevision) {
    // Chat may create a speech bubble and a pending Talk, but it must not
    // replace an active anchored enter/exit. The same trigger revision is
    // re-evaluated after the object transition completes.
    if (trigger.phase === 'overlay' && inObjectTransition) {
      // Deferred: leave lastRevision untouched so the trigger survives.
    } else {
      const anchoredActionId = resolveAnchoredAction(input, trigger);
      const clip = actionClipForKind(anchoredActionId, trigger.phase, input.seated);

      if (
        trigger.phase === 'overlay' &&
        input.seated &&
        getAnchoredExecution(input.seatedActionId ?? previous.actionId ?? 'sit')?.pose === 'lying'
      ) {
        // TASK-055: a sleeper never plays a talk/gesture clip; the room rejects actions while
        // asleep and a chat bubble alone keeps the lying pose.
        return {
          state: { ...previous, lastRevision: trigger.revision },
          transition: NONE_TRANSITION,
        };
      }
      if (trigger.phase === 'overlay') {
        const overlay = getOverlayExecution(trigger.actionId);
        const durationMs = (overlay?.durationSeconds ?? 0) * 1000;
        const remaining = durationMs - Math.max(0, input.wallClockMs - trigger.receivedAt);
        const hasClip = clip !== null && input.hasClip(clip);

        // Expired while blocked or remounting: consume without playing.
        if (remaining <= 0) {
          return {
            state: { ...previous, lastRevision: trigger.revision, elapsed: 0 },
            transition: NONE_TRANSITION,
          };
        }
        // Keep a fresh Talk pending when its clip is not ready yet; it expires
        // naturally when the remaining lifetime reaches zero.
        if (clip && hasClip) {
          lastRevision = trigger.revision;
          const stateActionId = input.seated
            ? (input.seatedActionId ?? defaultAnchoredActionId())
            : trigger.actionId;
          return enter(
            'talking',
            clip,
            lastRevision,
            input.now,
            stateActionId,
            undefined,
            remaining,
          );
        }
      } else {
        // Anchored enter/occupied require a seat; a cancelled local seat or a
        // stale request is consumed without starting a clip.
        const invalidSeatState =
          (trigger.phase === 'enter' || trigger.phase === 'occupied') && !input.seated;
        const requiresClip = trigger.phase === 'occupied';
        if (!invalidSeatState && clip && (input.hasClip(clip) || !requiresClip)) {
          lastRevision = trigger.revision;
          if (trigger.phase === 'enter') {
            if (state !== 'sitDown') {
              return enter(
                'sitDown',
                clip,
                lastRevision,
                input.now,
                anchoredActionId,
                trigger.transition,
              );
            }
          } else if (trigger.phase === 'occupied') {
            return enter('sitting', clip, lastRevision, input.now, anchoredActionId);
          } else {
            return enter(
              'standUp',
              clip,
              lastRevision,
              input.now,
              anchoredActionId,
              trigger.transition,
            );
          }
        } else if (invalidSeatState) {
          lastRevision = trigger.revision;
        }
      }
    }
  }

  const pendingTrigger = trigger !== null && trigger.revision > lastRevision;

  // Resume a seated pose after a remount or an LOD return, but never before an
  // unprocessed trigger.
  if (state === 'none' && input.seated && !pendingTrigger) {
    const actionId = input.seatedActionId ?? previous.actionId ?? defaultAnchoredActionId();
    const clip = occupiedClip(actionId);
    if (clip && input.hasClip(clip))
      return enter('sitting', clip, lastRevision, input.now, actionId);
  }

  // A seat lost without a transition (server correction or disconnect) stands
  // up. A cancelled enter exits without playing the exit clip; the owner has
  // already resumed walking from the current position.
  if (!input.seated) {
    if (state === 'sitting') {
      const actionId = previous.actionId ?? input.seatedActionId ?? defaultAnchoredActionId();
      const clip = exitClip(actionId);
      if (clip && input.hasClip(clip)) {
        return enter('standUp', clip, lastRevision, input.now, actionId);
      }
      return exit(lastRevision, actionId);
    }
    if (state === 'sitDown') {
      return exit(lastRevision, previous.actionId);
    }
  }

  // Movement cancels talk. Exit movement is queued and must not cancel.
  if (input.moving && state === 'talking') {
    return exit(lastRevision, previous.actionId);
  }

  if (state === 'sitDown') {
    if (previous.transition) {
      const progress = sampleTransitionProgress(previous.transition, input.now, input.clipDuration);
      const transition = { ...previous.transition, progress };
      if (progress >= 1) {
        const actionId = previous.transition.actionId;
        const clip = occupiedClip(actionId);
        const completion = completedTransition(transition);
        if (clip && input.hasClip(clip)) {
          return {
            ...enter('sitting', clip, lastRevision, input.now, actionId),
            completed: completion,
          };
        }
        return { ...exit(lastRevision, actionId), completed: completion };
      }
      return {
        state: { ...previous, lastRevision, transition },
        transition: NONE_TRANSITION,
      };
    }

    elapsed += delta * 1000;
    const actionId = previous.actionId ?? defaultAnchoredActionId();
    if (
      elapsed >=
      resolveVisibleDurationMs(
        getAnchoredExecution(actionId)?.enterPhase ?? fallbackPhase(),
        input.clipDuration,
      )
    ) {
      const clip = occupiedClip(actionId);
      if (clip && input.hasClip(clip)) {
        return enter('sitting', clip, lastRevision, input.now, actionId);
      }
      return exit(lastRevision, actionId);
    }
    return { state: { ...previous, lastRevision, elapsed }, transition: NONE_TRANSITION };
  }

  if (state === 'standUp') {
    if (previous.transition) {
      const progress = sampleTransitionProgress(previous.transition, input.now, input.clipDuration);
      const transition = { ...previous.transition, progress };
      if (progress >= 1) {
        return {
          ...exit(lastRevision, previous.transition.actionId),
          completed: completedTransition(transition),
        };
      }
      return {
        state: { ...previous, lastRevision, transition },
        transition: NONE_TRANSITION,
      };
    }

    elapsed += delta * 1000;
    const actionId = previous.actionId ?? defaultAnchoredActionId();
    if (
      elapsed >=
      resolveVisibleDurationMs(
        getAnchoredExecution(actionId)?.exitPhase ?? fallbackPhase(),
        input.clipDuration,
      )
    ) {
      return exit(lastRevision, actionId);
    }
    return { state: { ...previous, lastRevision, elapsed }, transition: NONE_TRANSITION };
  }

  if (state === 'talking') {
    elapsed += delta * 1000;
    const duration = previous.talkDurationMs ?? 0;
    if (elapsed >= duration) {
      if (input.seated) {
        const actionId = input.seatedActionId ?? previous.actionId ?? defaultAnchoredActionId();
        const clip = occupiedClip(actionId);
        if (clip && input.hasClip(clip))
          return enter('sitting', clip, lastRevision, input.now, actionId);
        return exit(lastRevision, actionId);
      }
      return exit(lastRevision, previous.actionId);
    }
    return { state: { ...previous, lastRevision, elapsed }, transition: NONE_TRANSITION };
  }

  return {
    state: { ...previous, lastRevision, elapsed: state === 'none' ? 0 : elapsed },
    transition: NONE_TRANSITION,
  };
}

/** Defensive profile used only if a catalog entry loses its phase data. */
function fallbackPhase() {
  return {
    sourceDurationSeconds: 1,
    visibleEndSourceSeconds: 1,
    settleWindowSourceSeconds: [0, 1] as const,
    verticalWindowSourceSeconds: [0, 1] as const,
  };
}
