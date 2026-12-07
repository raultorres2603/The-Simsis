import { describe, expect, it } from 'vitest';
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
    clipDuration: 4.4,
    hasClip: (role) => ALL_CLIPS.includes(role),
    ...overrides,
  };
}

function trigger(kind: CharacterActionTrigger['kind'], revision: number): CharacterActionTrigger {
  return { kind, revision };
}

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

    const next = advanceActionMachine(initial, input({ trigger: trigger('sit', 8) }));
    expect(next.state.state).toBe('sitDown');
    expect(next.state.lastRevision).toBe(8);
  });

  it('does not consume a trigger whose clip is unavailable', () => {
    const decision = advanceActionMachine(
      createActionMachineState(0),
      input({
        trigger: trigger('sit', 1),
        hasClip: () => false,
      }),
    );
    expect(decision.state.state).toBe('none');
    expect(decision.state.lastRevision).toBe(0);
    expect(decision.transition).toEqual({ type: 'none' });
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
});
