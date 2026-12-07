import {
  ACTIONS,
  SEATED_TALK_CLIP,
  STANDING_TALK_CLIP,
  TALK_ACTION_SECONDS,
} from '@the-simsis/game-config';
import type {
  ActionTransitionCompletion,
  ActionTransitionState,
  CharacterActionTransition,
} from '../transitions';
import { transitionProgress } from '../transitions';
import type { CharacterActionTrigger, CharacterClipRole } from './characterAnimation';

export type ActionOverlayState = 'none' | 'sitDown' | 'sitting' | 'standUp' | 'talking';

export interface ActionMachineState {
  readonly state: ActionOverlayState;
  readonly lastRevision: number;
  readonly elapsed: number;
  /** Positional transition for `sitDown`/`standUp`, including 0..1 progress. */
  readonly transition?: ActionTransitionState;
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
  readonly moving: boolean;
  readonly delta: number;
  /**
   * Milliseconds on the character animation clock. The caller advances this
   * with the same clamped delta that drives the mixer, so low frame rates do
   * not finish the interpolation before the visible clip reaches its pose.
   */
  readonly now: number;
  readonly clipDuration: number;
  readonly hasClip: (role: CharacterClipRole) => boolean;
}

export interface ActionMachineDecision {
  readonly state: ActionMachineState;
  readonly transition: ActionMachineTransition;
  /** Present on the frame a sit/stand positional transition reaches 1. */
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
  kind: CharacterActionTrigger['kind'],
  seated: boolean,
): CharacterClipRole {
  switch (kind) {
    case 'sit':
      return ACTIONS.sit.animation.transition?.in ?? 'SitDown';
    case 'sitting':
      return ACTIONS.sit.animation.idle ?? 'Sitting';
    case 'stand':
      return ACTIONS.stand.animation.transition?.in ?? 'StandUp';
    case 'talk':
      return seated ? SEATED_TALK_CLIP : STANDING_TALK_CLIP;
  }
}

function enter(
  state: Exclude<ActionOverlayState, 'none'>,
  clip: CharacterClipRole,
  lastRevision: number,
  now: number,
  positionTransition?: CharacterActionTransition,
): ActionMachineDecision {
  const transition: ActionTransitionState | undefined = positionTransition
    ? { ...positionTransition, startedAt: now, progress: 0 }
    : undefined;

  return {
    state: {
      state,
      lastRevision,
      elapsed: 0,
      ...(transition ? { transition } : {}),
    },
    transition: { type: 'enter', clip, state },
  };
}

function exit(lastRevision: number): ActionMachineDecision {
  return {
    state: { state: 'none', lastRevision, elapsed: 0 },
    transition: EXIT_TRANSITION,
  };
}

function sampleTransition(transition: ActionTransitionState, now: number): ActionTransitionState {
  return {
    ...transition,
    progress: transitionProgress(transition.startedAt, transition.durationMs, now),
  };
}

function completedTransition(
  transition: ActionTransitionState,
  kind: 'sit' | 'stand',
): ActionTransitionCompletion {
  return {
    kind,
    endPosition: { ...transition.endPosition },
    endRotation: transition.endRotation,
    ...(transition.pendingMovement ? { pendingMovement: transition.pendingMovement } : {}),
  };
}

function sittingClip(): CharacterClipRole {
  return ACTIONS.sit.animation.idle ?? 'Sitting';
}

function standClip(): CharacterClipRole {
  return ACTIONS.sit.animation.transition?.out ?? 'StandUp';
}

/**
 * Pure sit/stand/talk state machine.
 *
 * Order of precedence matches the runtime: a new trigger, resume a seated pose
 * after a remount, recover a lost seat/cancel a sit, cancel talk on movement,
 * then advance the current positional transition, one-shot, or talk timer.
 * Positional progress uses the caller-provided animation clock (`now`); the
 * reducer never reads a wall clock.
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
  if (trigger && trigger.revision > lastRevision) {
    const clip = actionClipForKind(trigger.kind, input.seated);
    // A sit cancelled before the overlay consumed its trigger must not start
    // the transition after the local seat was released.
    const invalidSeatState =
      (trigger.kind === 'sit' || trigger.kind === 'sitting') && !input.seated;
    // Sit/stand also carry a positional transition; consume them even if the
    // animation clip is unavailable so the owner can still move smoothly and
    // finish the action. Talk/resume states require their clip.
    const requiresClip = trigger.kind === 'talk' || trigger.kind === 'sitting';
    if (!invalidSeatState && (input.hasClip(clip) || !requiresClip)) {
      lastRevision = trigger.revision;
      if (trigger.kind === 'sit') {
        if (state !== 'sitDown') {
          return enter('sitDown', clip, lastRevision, input.now, trigger.transition);
        }
      } else if (trigger.kind === 'sitting') {
        return enter('sitting', clip, lastRevision, input.now);
      } else if (trigger.kind === 'stand') {
        return enter('standUp', clip, lastRevision, input.now, trigger.transition);
      } else {
        return enter('talking', clip, lastRevision, input.now);
      }
    }
  }

  const pendingTrigger = trigger !== null && trigger.revision > lastRevision;

  // Resume a seated pose after a remount or an LOD return, but never before an
  // unprocessed trigger.
  if (state === 'none' && input.seated && !pendingTrigger) {
    const clip = sittingClip();
    if (input.hasClip(clip)) return enter('sitting', clip, lastRevision, input.now);
  }

  // A seat lost without a transition (server correction or disconnect) stands
  // up. A cancelled sit-down exits without playing StandUp; the owner has
  // already resumed walking from the current interpolated position.
  if (!input.seated) {
    if (state === 'sitting') {
      const clip = standClip();
      if (input.hasClip(clip)) return enter('standUp', clip, lastRevision, input.now);
      return exit(lastRevision);
    }
    if (state === 'sitDown') {
      return exit(lastRevision);
    }
  }

  // Movement cancels talk. Stand-up movement is queued by the owner and must
  // not cancel the transition.
  if (input.moving && state === 'talking') {
    return exit(lastRevision);
  }

  if (state === 'sitDown') {
    if (previous.transition) {
      const transition = sampleTransition(previous.transition, input.now);
      if (transition.progress >= 1) {
        const clip = sittingClip();
        const completion = completedTransition(transition, 'sit');
        if (input.hasClip(clip)) {
          return {
            ...enter('sitting', clip, lastRevision, input.now),
            completed: completion,
          };
        }
        return { ...exit(lastRevision), completed: completion };
      }
      return {
        state: { state, lastRevision, elapsed, transition },
        transition: NONE_TRANSITION,
      };
    }

    elapsed += delta;
    if (elapsed >= input.clipDuration) {
      const clip = sittingClip();
      if (input.hasClip(clip)) return enter('sitting', clip, lastRevision, input.now);
      return exit(lastRevision);
    }
    return { state: { state, lastRevision, elapsed }, transition: NONE_TRANSITION };
  }

  if (state === 'standUp') {
    if (previous.transition) {
      const transition = sampleTransition(previous.transition, input.now);
      if (transition.progress >= 1) {
        return {
          ...exit(lastRevision),
          completed: completedTransition(transition, 'stand'),
        };
      }
      return {
        state: { state, lastRevision, elapsed, transition },
        transition: NONE_TRANSITION,
      };
    }

    elapsed += delta;
    if (elapsed >= input.clipDuration) return exit(lastRevision);
    return { state: { state, lastRevision, elapsed }, transition: NONE_TRANSITION };
  }

  if (state === 'talking') {
    elapsed += delta;
    if (elapsed >= TALK_ACTION_SECONDS) {
      if (input.seated) {
        const clip = sittingClip();
        if (input.hasClip(clip)) return enter('sitting', clip, lastRevision, input.now);
      }
      return exit(lastRevision);
    }
    return { state: { state, lastRevision, elapsed }, transition: NONE_TRANSITION };
  }

  return {
    state: { state, lastRevision, elapsed: state === 'none' ? 0 : elapsed },
    transition: NONE_TRANSITION,
  };
}
