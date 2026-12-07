import {
  ACTIONS,
  SEATED_TALK_CLIP,
  STANDING_TALK_CLIP,
  TALK_ACTION_SECONDS,
} from '@the-simsis/game-config';
import type { CharacterActionTrigger, CharacterClipRole } from './characterAnimation';

export type ActionOverlayState = 'none' | 'sitDown' | 'sitting' | 'standUp' | 'talking';

export interface ActionMachineState {
  readonly state: ActionOverlayState;
  readonly lastRevision: number;
  readonly elapsed: number;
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
  readonly clipDuration: number;
  readonly hasClip: (role: CharacterClipRole) => boolean;
}

export interface ActionMachineDecision {
  readonly state: ActionMachineState;
  readonly transition: ActionMachineTransition;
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
): ActionMachineDecision {
  return {
    state: { state, lastRevision, elapsed: 0 },
    transition: { type: 'enter', clip, state },
  };
}

function exit(lastRevision: number): ActionMachineDecision {
  return {
    state: { state: 'none', lastRevision, elapsed: 0 },
    transition: EXIT_TRANSITION,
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
 * after a remount, recover from a lost seat, cancel talk/stand on movement,
 * then advance the current one-shot or talk timer. Reducer state is immutable so
 * tests can replay transitions without a mixer.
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
    if (input.hasClip(clip)) {
      lastRevision = trigger.revision;
      if (trigger.kind === 'sit') {
        if (state !== 'sitDown') {
          return enter('sitDown', clip, lastRevision);
        }
      } else if (trigger.kind === 'sitting') {
        return enter('sitting', clip, lastRevision);
      } else if (trigger.kind === 'stand') {
        return enter('standUp', clip, lastRevision);
      } else {
        return enter('talking', clip, lastRevision);
      }
    }
  }

  const pendingTrigger = trigger !== null && trigger.revision > lastRevision;

  // Resume a seated pose after a remount or an LOD return, but never before an
  // unprocessed trigger.
  if (state === 'none' && input.seated && !pendingTrigger) {
    const clip = sittingClip();
    if (input.hasClip(clip)) return enter('sitting', clip, lastRevision);
  }

  // A seat lost without a transition (server correction or disconnect).
  if (!input.seated && (state === 'sitting' || state === 'sitDown')) {
    const clip = standClip();
    if (input.hasClip(clip)) return enter('standUp', clip, lastRevision);
    return exit(lastRevision);
  }

  // Movement cancels the talk and stand overlays.
  if (input.moving && (state === 'talking' || state === 'standUp')) {
    return exit(lastRevision);
  }

  if (state === 'sitDown') {
    elapsed += delta;
    if (elapsed >= input.clipDuration) {
      const clip = sittingClip();
      if (input.hasClip(clip)) return enter('sitting', clip, lastRevision);
      return exit(lastRevision);
    }
    return { state: { state, lastRevision, elapsed }, transition: NONE_TRANSITION };
  }

  if (state === 'standUp') {
    elapsed += delta;
    if (elapsed >= input.clipDuration) return exit(lastRevision);
    return { state: { state, lastRevision, elapsed }, transition: NONE_TRANSITION };
  }

  if (state === 'talking') {
    elapsed += delta;
    if (elapsed >= TALK_ACTION_SECONDS) {
      if (input.seated) {
        const clip = sittingClip();
        if (input.hasClip(clip)) return enter('sitting', clip, lastRevision);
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
