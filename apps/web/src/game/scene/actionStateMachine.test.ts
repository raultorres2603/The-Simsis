import { describe, expect, it } from 'vitest';
import {
  easeInOutCubic,
  interpolatePosition,
  interpolateRotation,
  transitionProgress,
} from '../transitions';
import {
  actionClipForKind,
  advanceActionMachine,
  createActionMachineState,
  type ActionMachineInput,
  type ActionMachineState,
} from './actionStateMachine';
import type { CharacterActionTrigger, CharacterClipRole } from './characterAnimation';

const ALL_CLIPS: readonly CharacterClipRole[] = [
  'SitDown',
  'Sitting',
  'StandUp',
  'Talking',
  'SittingTalking',
];

function input(overrides: Partial<ActionMachineInput> = {}): ActionMachineInput {
  return {
    trigger: null,
    seated: false,
    moving: false,
    delta: 0.05,
    now: 0,
    clipDuration: 4.4,
    hasClip: (role) => ALL_CLIPS.includes(role),
    ...overrides,
  };
}

function trigger(
  kind: CharacterActionTrigger['kind'],
  revision: number,
  transition?: CharacterActionTrigger['transition'],
): CharacterActionTrigger {
  return { kind, revision, ...(transition ? { transition } : {}) };
}

const SIT_TRANSITION = {
  startPosition: { x: 0, z: 0.8 },
  endPosition: { x: 0, z: 0 },
  startRotation: 0,
  endRotation: Math.PI,
  durationMs: 2900,
} as const;

const STAND_TRANSITION = {
  startPosition: { x: 0, z: 0 },
  endPosition: { x: 0, z: 0.8 },
  startRotation: Math.PI,
  endRotation: 0,
  durationMs: 2400,
  pendingMovement: { target: { x: 2, z: 2 }, running: true },
} as const;

function run(
  state: ActionMachineState,
  steps: number,
  overrides: Partial<ActionMachineInput> = {},
): ActionMachineState {
  let current = state;
  for (let index = 0; index < steps; index += 1) {
    current = advanceActionMachine(current, input(overrides)).state;
  }
  return current;
}

describe('action state machine', () => {
  it('runs idle → sitDown → sitting → standUp → idle', () => {
    let state = createActionMachineState(0);

    const sittingDown = advanceActionMachine(
      state,
      input({ seated: true, trigger: trigger('sit', 1) }),
    );
    expect(sittingDown.state.state).toBe('sitDown');
    expect(sittingDown.transition).toEqual({
      type: 'enter',
      clip: 'SitDown',
      state: 'sitDown',
    });
    state = sittingDown.state;

    const stillSittingDown = advanceActionMachine(state, input({ seated: true }));
    expect(stillSittingDown.state.state).toBe('sitDown');
    state = run(state, 88, { seated: true });

    const seated = advanceActionMachine(state, input({ seated: true }));
    expect(seated.state.state).toBe('sitting');
    expect(seated.transition).toEqual({
      type: 'enter',
      clip: 'Sitting',
      state: 'sitting',
    });
    state = seated.state;

    const standing = advanceActionMachine(
      state,
      input({ seated: false, trigger: trigger('stand', 2) }),
    );
    expect(standing.state.state).toBe('standUp');
    expect(standing.transition).toEqual({
      type: 'enter',
      clip: 'StandUp',
      state: 'standUp',
    });
    state = standing.state;

    state = run(state, 88, { seated: false });
    const idle = advanceActionMachine(state, input({ seated: false }));
    expect(idle.state.state).toBe('none');
    expect(idle.transition).toEqual({ type: 'exit' });
  });

  it('talks while standing for the catalog duration and exits', () => {
    let decision = advanceActionMachine(
      createActionMachineState(0),
      input({ trigger: trigger('talk', 1) }),
    );
    expect(decision.state.state).toBe('talking');
    expect(decision.transition).toEqual({ type: 'enter', clip: 'Talking', state: 'talking' });

    decision = advanceActionMachine(run(decision.state, 59), input({ delta: 0.05 }));
    expect(decision.state.state).toBe('talking');
    decision = advanceActionMachine(decision.state, input({ delta: 0.05 }));
    expect(decision.state.state).toBe('none');
    expect(decision.transition).toEqual({ type: 'exit' });
  });

  it('talks while seated with the seated clip and returns to sitting', () => {
    let decision = advanceActionMachine(
      createActionMachineState(0),
      input({ seated: true, trigger: trigger('talk', 1) }),
    );
    expect(decision.state.state).toBe('talking');
    expect(decision.transition).toEqual({
      type: 'enter',
      clip: 'SittingTalking',
      state: 'talking',
    });

    decision = advanceActionMachine(
      run(decision.state, 59, { seated: true }),
      input({ seated: true }),
    );
    expect(decision.state.state).toBe('talking');
    decision = advanceActionMachine(decision.state, input({ seated: true }));
    expect(decision.state.state).toBe('sitting');
    expect(decision.transition).toEqual({
      type: 'enter',
      clip: 'Sitting',
      state: 'sitting',
    });
  });

  it('rejects movement while seated but cancels talk and stand overlays', () => {
    let decision = advanceActionMachine(
      createActionMachineState(0),
      input({ seated: true, trigger: trigger('sitting', 1) }),
    );
    expect(decision.state.state).toBe('sitting');

    const seatedMove = advanceActionMachine(decision.state, input({ seated: true, moving: true }));
    expect(seatedMove.state.state).toBe('sitting');
    expect(seatedMove.transition).toEqual({ type: 'none' });

    decision = advanceActionMachine(
      decision.state,
      input({ seated: true, trigger: trigger('talk', 2) }),
    );
    const talkMove = advanceActionMachine(decision.state, input({ seated: true, moving: true }));
    expect(talkMove.state.state).toBe('none');
    expect(talkMove.transition).toEqual({ type: 'exit' });
  });

  it('guards revisions and does not replay an old trigger', () => {
    const initial = createActionMachineState(7);
    const old = advanceActionMachine(initial, input({ trigger: trigger('sit', 7) }));
    expect(old.state.state).toBe('none');
    expect(old.transition).toEqual({ type: 'none' });

    const next = advanceActionMachine(initial, input({ seated: true, trigger: trigger('sit', 8) }));
    expect(next.state.state).toBe('sitDown');
    expect(next.state.lastRevision).toBe(8);
  });

  it('does not consume a talk trigger whose clip is unavailable', () => {
    const decision = advanceActionMachine(
      createActionMachineState(0),
      input({
        trigger: trigger('talk', 1),
        hasClip: () => false,
      }),
    );
    expect(decision.state.state).toBe('none');
    expect(decision.state.lastRevision).toBe(0);
    expect(decision.transition).toEqual({ type: 'none' });
  });

  it('ignores a sit trigger after the local seat was cancelled', () => {
    const decision = advanceActionMachine(
      createActionMachineState(0),
      input({
        seated: false,
        now: 0,
        trigger: trigger('sit', 1, SIT_TRANSITION),
      }),
    );
    expect(decision.state.state).toBe('none');
    expect(decision.state.transition).toBeUndefined();
    expect(decision.transition).toEqual({ type: 'none' });
  });

  it('still runs a sit positional transition when the clip is unavailable', () => {
    const started = advanceActionMachine(
      createActionMachineState(0),
      input({
        seated: true,
        now: 0,
        trigger: trigger('sit', 1, SIT_TRANSITION),
        hasClip: () => false,
      }),
    );
    expect(started.state.state).toBe('sitDown');
    expect(started.state.transition?.progress).toBe(0);

    const completed = advanceActionMachine(
      started.state,
      input({ seated: true, now: 2900, hasClip: () => false }),
    );
    expect(completed.state.state).toBe('none');
    expect(completed.completed?.kind).toBe('sit');
  });

  it('resumes sitting after a remount and stands up on a lost seat', () => {
    const resumed = advanceActionMachine(createActionMachineState(3), input({ seated: true }));
    expect(resumed.state.state).toBe('sitting');
    expect(resumed.transition).toEqual({
      type: 'enter',
      clip: 'Sitting',
      state: 'sitting',
    });

    const stand = advanceActionMachine(resumed.state, input({ seated: false }));
    expect(stand.state.state).toBe('standUp');
    expect(stand.transition).toEqual({
      type: 'enter',
      clip: 'StandUp',
      state: 'standUp',
    });

    const fallback = advanceActionMachine(
      resumed.state,
      input({ seated: false, hasClip: () => false }),
    );
    expect(fallback.state.state).toBe('none');
    expect(fallback.transition).toEqual({ type: 'exit' });
  });

  it('maps every trigger kind through the action catalog', () => {
    expect(actionClipForKind('sit', false)).toBe('SitDown');
    expect(actionClipForKind('sitting', true)).toBe('Sitting');
    expect(actionClipForKind('stand', false)).toBe('StandUp');
    expect(actionClipForKind('talk', false)).toBe('Talking');
    expect(actionClipForKind('talk', true)).toBe('SittingTalking');
  });

  it('interpolates a sit transition and completes into sitting', () => {
    const started = advanceActionMachine(
      createActionMachineState(0),
      input({
        seated: true,
        now: 1000,
        trigger: trigger('sit', 1, SIT_TRANSITION),
      }),
    );
    expect(started.state.state).toBe('sitDown');
    expect(started.state.transition).toMatchObject({
      progress: 0,
      durationMs: 2900,
      startPosition: SIT_TRANSITION.startPosition,
      endPosition: SIT_TRANSITION.endPosition,
    });

    const halfway = advanceActionMachine(started.state, input({ seated: true, now: 2450 }));
    expect(halfway.state.state).toBe('sitDown');
    expect(halfway.state.transition?.progress).toBeCloseTo(0.5);

    const completed = advanceActionMachine(halfway.state, input({ seated: true, now: 3900 }));
    expect(completed.state.state).toBe('sitting');
    expect(completed.state.transition).toBeUndefined();
    expect(completed.completed).toEqual({
      kind: 'sit',
      endPosition: { x: 0, z: 0 },
      endRotation: Math.PI,
    });
  });

  it('interpolates a stand transition, preserving pending movement', () => {
    const seated = advanceActionMachine(
      createActionMachineState(0),
      input({ seated: true, trigger: trigger('sitting', 1) }),
    );

    const started = advanceActionMachine(
      seated.state,
      input({
        seated: false,
        now: 1000,
        trigger: trigger('stand', 2, STAND_TRANSITION),
      }),
    );
    expect(started.state.state).toBe('standUp');
    expect(started.state.transition).toMatchObject({
      progress: 0,
      pendingMovement: STAND_TRANSITION.pendingMovement,
    });

    const halfway = advanceActionMachine(started.state, input({ seated: false, now: 2200 }));
    expect(halfway.state.state).toBe('standUp');
    expect(halfway.state.transition?.progress).toBeCloseTo(0.5);

    const completed = advanceActionMachine(halfway.state, input({ seated: false, now: 3400 }));
    expect(completed.state.state).toBe('none');
    expect(completed.transition).toEqual({ type: 'exit' });
    expect(completed.completed).toEqual({
      kind: 'stand',
      endPosition: { x: 0, z: 0.8 },
      endRotation: 0,
      pendingMovement: STAND_TRANSITION.pendingMovement,
    });
  });

  it('cancels sit-down when the seat is released, without a stand clip', () => {
    const started = advanceActionMachine(
      createActionMachineState(0),
      input({ seated: true, now: 0, trigger: trigger('sit', 1, SIT_TRANSITION) }),
    );
    const cancelled = advanceActionMachine(started.state, input({ seated: false, now: 100 }));

    expect(cancelled.state.state).toBe('none');
    expect(cancelled.transition).toEqual({ type: 'exit' });
    expect(cancelled.completed).toBeUndefined();
  });

  it('queues movement during stand-up instead of cancelling it', () => {
    const seated = advanceActionMachine(
      createActionMachineState(0),
      input({ seated: true, trigger: trigger('sitting', 1) }),
    );
    const standing = advanceActionMachine(
      seated.state,
      input({
        seated: false,
        moving: true,
        now: 0,
        trigger: trigger('stand', 2, STAND_TRANSITION),
      }),
    );
    const stillStanding = advanceActionMachine(
      standing.state,
      input({ seated: false, moving: true, now: 500 }),
    );

    expect(stillStanding.state.state).toBe('standUp');
    expect(stillStanding.state.transition?.progress).toBeCloseTo(500 / 2400);
    expect(stillStanding.transition).toEqual({ type: 'none' });
  });

  it('eases position and rotation with monotonic progress', () => {
    expect(easeInOutCubic(0)).toBe(0);
    expect(easeInOutCubic(0.5)).toBe(0.5);
    expect(easeInOutCubic(1)).toBe(1);
    expect(easeInOutCubic(-1)).toBe(0);
    expect(easeInOutCubic(2)).toBe(1);

    const start = { x: 0, z: 0.8 };
    const end = { x: 0.4, z: -0.2 };
    let previousX = -Infinity;
    for (const progress of [0, 0.15, 0.35, 0.5, 0.75, 1]) {
      const position = interpolatePosition(start, end, easeInOutCubic(progress));
      expect(position.x).toBeGreaterThanOrEqual(previousX);
      previousX = position.x;
      expect(position.x).toBeCloseTo(start.x + (end.x - start.x) * easeInOutCubic(progress));
      expect(position.z).toBeCloseTo(start.z + (end.z - start.z) * easeInOutCubic(progress));
    }
    expect(interpolatePosition(start, end, 1)).toEqual(end);
    expect(interpolateRotation(0, Math.PI, 0.5)).toBeCloseTo(Math.PI / 2);
  });

  it('computes progress from the caller-supplied clock only', () => {
    expect(transitionProgress(1000, 2000, 1000)).toBe(0);
    expect(transitionProgress(1000, 2000, 2000)).toBe(0.5);
    expect(transitionProgress(1000, 2000, 3000)).toBe(1);
    expect(transitionProgress(1000, 0, 1000)).toBe(1);
    expect(transitionProgress(1000, 2000, Number.NaN)).toBe(0);
  });
});
