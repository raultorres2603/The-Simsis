import {
  SIT_ENTER_PHASE,
  STAND_EXIT_PHASE,
  type ResolvedActionAnchor,
} from '@the-simsis/game-config';
import { describe, expect, it } from 'vitest';
import {
  easeInOutCubic,
  interpolatePosition,
  interpolateRotation,
  resolveVisibleDurationMs,
  sampleActionTransition,
  transitionProgress,
} from '../transitions';
import {
  actionClipForKind,
  advanceActionMachine,
  createActionMachineState,
  type ActionMachineInput,
  type ActionMachineState,
} from './actionStateMachine';
import type {
  CharacterActionPhase,
  CharacterActionTrigger,
  CharacterClipRole,
} from './characterAnimation';

const ALL_CLIPS: readonly CharacterClipRole[] = [
  'SitDown',
  'Sitting',
  'StandUp',
  'Talking',
  'SittingTalking',
];

const ANCHOR: ResolvedActionAnchor = {
  actionId: 'sit',
  objectId: 'bench-0',
  seatIndex: 0,
  surfaceHeight: 0.56,
  hipClearance: 0.06,
  collisionExemption: 'scripted-anchor-segment',
};

function input(overrides: Partial<ActionMachineInput> = {}): ActionMachineInput {
  return {
    trigger: null,
    seated: false,
    seatedActionId: null,
    moving: false,
    delta: 0.05,
    now: 0,
    wallClockMs: 1000,
    clipDuration: 4.4,
    hasClip: (role) => ALL_CLIPS.includes(role),
    ...overrides,
  };
}

function trigger(
  actionId: CharacterActionTrigger['actionId'],
  phase: CharacterActionPhase,
  revision: number,
  extra: Partial<CharacterActionTrigger> = {},
): CharacterActionTrigger {
  return { actionId, phase, revision, receivedAt: 1000, ...extra };
}

const SIT_TRANSITION = {
  actionId: 'sit',
  phase: 'enter',
  startPosition: { x: 0, z: 0.8 },
  endPosition: { x: 0, z: 0 },
  startRotation: 0,
  endRotation: Math.PI,
  clipPhase: SIT_ENTER_PHASE,
  anchor: ANCHOR,
} as const;

const STAND_TRANSITION = {
  actionId: 'sit',
  phase: 'exit',
  startPosition: { x: 0, z: 0 },
  endPosition: { x: 0, z: 0.8 },
  startRotation: Math.PI,
  endRotation: 0,
  clipPhase: STAND_EXIT_PHASE,
  anchor: ANCHOR,
  pendingMovement: { target: { x: 2, z: 2 }, running: true },
} as const;

/** Runs with a 50 ms clock that advances identically to the mixer. */
function run(
  state: ActionMachineState,
  steps: number,
  overrides: Partial<ActionMachineInput> = {},
): ActionMachineState {
  let current = state;
  let now = overrides.now ?? 0;
  for (let index = 0; index < steps; index += 1) {
    current = advanceActionMachine(current, input({ ...overrides, now })).state;
    now += 50;
  }
  return current;
}

describe('action state machine', () => {
  it('runs idle → sitDown → sitting → standUp → idle', () => {
    let state = createActionMachineState(0);

    const sittingDown = advanceActionMachine(
      state,
      input({ seated: true, trigger: trigger('sit', 'enter', 1) }),
    );
    expect(sittingDown.state.state).toBe('sitDown');
    expect(sittingDown.transition).toEqual({
      type: 'enter',
      clip: 'SitDown',
      state: 'sitDown',
    });
    state = sittingDown.state;

    state = run(state, 57, { seated: true });
    const seated = advanceActionMachine(state, input({ seated: true }));
    expect(seated.state.state).toBe('sitting');
    expect(seated.transition).toEqual({ type: 'enter', clip: 'Sitting', state: 'sitting' });
    state = seated.state;

    const standing = advanceActionMachine(
      state,
      input({ seated: false, trigger: trigger('sit', 'exit', 2) }),
    );
    expect(standing.state.state).toBe('standUp');
    expect(standing.transition).toEqual({ type: 'enter', clip: 'StandUp', state: 'standUp' });
    state = standing.state;

    state = run(state, 43, { seated: false });
    const idle = advanceActionMachine(state, input({ seated: false }));
    expect(idle.state.state).toBe('none');
    expect(idle.transition).toEqual({ type: 'exit' });
  });

  it('talks while standing for the catalog duration and exits', () => {
    let decision = advanceActionMachine(
      createActionMachineState(0),
      input({ trigger: trigger('talk', 'overlay', 1) }),
    );
    expect(decision.state.state).toBe('talking');
    expect(decision.state.talkDurationMs).toBe(3000);
    expect(decision.transition).toEqual({ type: 'enter', clip: 'Talking', state: 'talking' });

    decision = advanceActionMachine(run(decision.state, 58), input({ delta: 0.05 }));
    expect(decision.state.state).toBe('talking');
    decision = advanceActionMachine(decision.state, input({ delta: 0.05 }));
    expect(decision.state.state).toBe('none');
    expect(decision.transition).toEqual({ type: 'exit' });
  });

  it('talks while seated and returns to sitting', () => {
    let decision = advanceActionMachine(
      createActionMachineState(0),
      input({ seated: true, trigger: trigger('talk', 'overlay', 1) }),
    );
    expect(decision.state.state).toBe('talking');
    expect(decision.transition).toEqual({
      type: 'enter',
      clip: 'SittingTalking',
      state: 'talking',
    });

    decision = advanceActionMachine(
      run(decision.state, 58, { seated: true }),
      input({ seated: true }),
    );
    expect(decision.state.state).toBe('talking');
    decision = advanceActionMachine(decision.state, input({ seated: true }));
    expect(decision.state.state).toBe('sitting');
    expect(decision.transition).toEqual({ type: 'enter', clip: 'Sitting', state: 'sitting' });
  });

  it('computes Talk remaining from the observed age on a delayed mount', () => {
    const decision = advanceActionMachine(
      createActionMachineState(0),
      input({
        trigger: trigger('talk', 'overlay', 1, { receivedAt: 1000 }),
        wallClockMs: 2200,
      }),
    );
    expect(decision.state.state).toBe('talking');
    expect(decision.state.talkDurationMs).toBe(1800);

    const completed = advanceActionMachine(run(decision.state, 37), input({ delta: 0.05 }));
    expect(completed.state.state).toBe('none');
  });

  it('consumes a stale Talk without playing or replaying', () => {
    const decision = advanceActionMachine(
      createActionMachineState(0),
      input({
        trigger: trigger('talk', 'overlay', 1, { receivedAt: 1000 }),
        wallClockMs: 4500,
      }),
    );
    expect(decision.state.state).toBe('none');
    expect(decision.state.lastRevision).toBe(1);

    const again = advanceActionMachine(decision.state, input({ wallClockMs: 5000 }));
    expect(again.state.state).toBe('none');
  });

  it('keeps a fresh Talk pending while its clip is unavailable, then expires', () => {
    const pending = advanceActionMachine(
      createActionMachineState(0),
      input({
        trigger: trigger('talk', 'overlay', 1, { receivedAt: 1000 }),
        wallClockMs: 1500,
        hasClip: () => false,
      }),
    );
    expect(pending.state.state).toBe('none');
    expect(pending.state.lastRevision).toBe(0);

    const expired = advanceActionMachine(
      pending.state,
      input({
        trigger: trigger('talk', 'overlay', 1, { receivedAt: 1000 }),
        wallClockMs: 4500,
        hasClip: () => false,
      }),
    );
    expect(expired.state.state).toBe('none');
    expect(expired.state.lastRevision).toBe(1);
  });

  it('defers Talk until an anchored transition completes', () => {
    const sit = advanceActionMachine(
      createActionMachineState(0),
      input({
        seated: true,
        now: 1000,
        trigger: trigger('sit', 'enter', 1, { transition: SIT_TRANSITION }),
      }),
    );
    expect(sit.state.state).toBe('sitDown');

    // Chat arrives during the transition: the talk revision is higher but the
    // object transition keeps the body and the revision is not consumed.
    const during = advanceActionMachine(
      sit.state,
      input({
        seated: true,
        now: 1500,
        trigger: trigger('talk', 'overlay', 2),
      }),
    );
    expect(during.state.state).toBe('sitDown');
    expect(during.state.lastRevision).toBe(1);

    const duration = resolveVisibleDurationMs(SIT_ENTER_PHASE, 4.4);
    const completed = advanceActionMachine(
      during.state,
      input({ seated: true, now: 1000 + duration + 10 }),
    );
    expect(completed.state.state).toBe('sitting');

    const talk = advanceActionMachine(
      completed.state,
      input({ seated: true, now: 1000 + duration + 60, trigger: trigger('talk', 'overlay', 2) }),
    );
    expect(talk.state.state).toBe('talking');
    expect(talk.transition).toEqual({
      type: 'enter',
      clip: 'SittingTalking',
      state: 'talking',
    });
  });

  it('rejects movement while seated but cancels talk and stand overlays', () => {
    let decision = advanceActionMachine(
      createActionMachineState(0),
      input({ seated: true, trigger: trigger('sit', 'occupied', 1) }),
    );
    expect(decision.state.state).toBe('sitting');

    const seatedMove = advanceActionMachine(decision.state, input({ seated: true, moving: true }));
    expect(seatedMove.state.state).toBe('sitting');
    expect(seatedMove.transition).toEqual({ type: 'none' });

    decision = advanceActionMachine(
      decision.state,
      input({ seated: true, trigger: trigger('talk', 'overlay', 2) }),
    );
    const talkMove = advanceActionMachine(decision.state, input({ seated: true, moving: true }));
    expect(talkMove.state.state).toBe('none');
    expect(talkMove.transition).toEqual({ type: 'exit' });
  });

  it('guards revisions and does not replay an old trigger', () => {
    const initial = createActionMachineState(7);
    const old = advanceActionMachine(initial, input({ trigger: trigger('sit', 'enter', 7) }));
    expect(old.state.state).toBe('none');
    expect(old.transition).toEqual({ type: 'none' });

    const next = advanceActionMachine(
      initial,
      input({ seated: true, trigger: trigger('sit', 'enter', 8) }),
    );
    expect(next.state.state).toBe('sitDown');
    expect(next.state.lastRevision).toBe(8);
  });

  it('does not consume an occupied resume whose clip is unavailable', () => {
    const decision = advanceActionMachine(
      createActionMachineState(0),
      input({
        seated: true,
        trigger: trigger('sit', 'occupied', 1),
        hasClip: () => false,
      }),
    );
    expect(decision.state.state).toBe('none');
    expect(decision.state.lastRevision).toBe(0);
    expect(decision.transition).toEqual({ type: 'none' });
  });

  it('ignores an enter trigger after the local seat was cancelled', () => {
    const decision = advanceActionMachine(
      createActionMachineState(0),
      input({
        seated: false,
        now: 0,
        trigger: trigger('sit', 'enter', 1, { transition: SIT_TRANSITION }),
      }),
    );
    expect(decision.state.state).toBe('none');
    expect(decision.state.transition).toBeUndefined();
    expect(decision.state.lastRevision).toBe(1);
    expect(decision.transition).toEqual({ type: 'none' });
  });

  it('still runs an enter positional transition when the clip is unavailable', () => {
    const started = advanceActionMachine(
      createActionMachineState(0),
      input({
        seated: true,
        now: 0,
        trigger: trigger('sit', 'enter', 1, { transition: SIT_TRANSITION }),
        hasClip: () => false,
      }),
    );
    expect(started.state.state).toBe('sitDown');
    expect(started.state.transition?.progress).toBe(0);

    const duration = resolveVisibleDurationMs(SIT_ENTER_PHASE, 0);
    const completed = advanceActionMachine(
      started.state,
      input({ seated: true, now: duration + 10, hasClip: () => false }),
    );
    expect(completed.state.state).toBe('none');
    expect(completed.completed?.phase).toBe('enter');
    expect(completed.completed?.actionId).toBe('sit');
  });

  it('resumes sitting after a remount and stands up on a lost seat', () => {
    const resumed = advanceActionMachine(
      createActionMachineState(3),
      input({ seated: true, seatedActionId: 'sit' }),
    );
    expect(resumed.state.state).toBe('sitting');
    expect(resumed.transition).toEqual({ type: 'enter', clip: 'Sitting', state: 'sitting' });

    const stand = advanceActionMachine(resumed.state, input({ seated: false }));
    expect(stand.state.state).toBe('standUp');
    expect(stand.transition).toEqual({ type: 'enter', clip: 'StandUp', state: 'standUp' });

    const fallback = advanceActionMachine(
      resumed.state,
      input({ seated: false, hasClip: () => false }),
    );
    expect(fallback.state.state).toBe('none');
    expect(fallback.transition).toEqual({ type: 'exit' });
  });

  it('maps every trigger phase through the action catalog', () => {
    expect(actionClipForKind('sit', 'enter', false)).toBe('SitDown');
    expect(actionClipForKind('sit', 'occupied', true)).toBe('Sitting');
    expect(actionClipForKind('sit', 'exit', false)).toBe('StandUp');
    expect(actionClipForKind('talk', 'overlay', false)).toBe('Talking');
    expect(actionClipForKind('talk', 'overlay', true)).toBe('SittingTalking');
    expect(actionClipForKind('wave', 'overlay', false)).toBe('Wave');
  });

  it('interpolates a sit transition and completes into sitting', () => {
    const started = advanceActionMachine(
      createActionMachineState(0),
      input({
        seated: true,
        now: 1000,
        trigger: trigger('sit', 'enter', 1, { transition: SIT_TRANSITION }),
      }),
    );
    expect(started.state.state).toBe('sitDown');
    expect(started.state.transition).toMatchObject({
      progress: 0,
      actionId: 'sit',
      phase: 'enter',
      startPosition: SIT_TRANSITION.startPosition,
      endPosition: SIT_TRANSITION.endPosition,
    });

    const duration = resolveVisibleDurationMs(SIT_ENTER_PHASE, 4.4);
    const halfway = advanceActionMachine(
      started.state,
      input({ seated: true, now: 1000 + duration / 2 }),
    );
    expect(halfway.state.state).toBe('sitDown');
    expect(halfway.state.transition?.progress).toBeCloseTo(0.5, 5);

    const completed = advanceActionMachine(
      halfway.state,
      input({ seated: true, now: 1000 + duration + 10 }),
    );
    expect(completed.state.state).toBe('sitting');
    expect(completed.state.transition).toBeUndefined();
    expect(completed.completed).toEqual({
      actionId: 'sit',
      phase: 'enter',
      endPosition: { x: 0, z: 0 },
      endRotation: Math.PI,
    });
  });

  it('interpolates an exit transition, preserving pending movement', () => {
    const seated = advanceActionMachine(
      createActionMachineState(0),
      input({ seated: true, trigger: trigger('sit', 'occupied', 1) }),
    );

    const started = advanceActionMachine(
      seated.state,
      input({
        seated: false,
        now: 1000,
        trigger: trigger('sit', 'exit', 2, { transition: STAND_TRANSITION }),
      }),
    );
    expect(started.state.state).toBe('standUp');
    expect(started.state.transition).toMatchObject({
      progress: 0,
      pendingMovement: STAND_TRANSITION.pendingMovement,
    });

    const duration = resolveVisibleDurationMs(STAND_EXIT_PHASE, 4.4);
    const halfway = advanceActionMachine(
      started.state,
      input({ seated: false, now: 1000 + duration / 2 }),
    );
    expect(halfway.state.state).toBe('standUp');
    expect(halfway.state.transition?.progress).toBeCloseTo(0.5, 5);

    const completed = advanceActionMachine(
      halfway.state,
      input({ seated: false, now: 1000 + duration + 10 }),
    );
    expect(completed.state.state).toBe('none');
    expect(completed.transition).toEqual({ type: 'exit' });
    expect(completed.completed).toEqual({
      actionId: 'sit',
      phase: 'exit',
      endPosition: { x: 0, z: 0.8 },
      endRotation: 0,
      pendingMovement: STAND_TRANSITION.pendingMovement,
    });
  });

  it('cancels an enter when the seat is released, without an exit clip', () => {
    const started = advanceActionMachine(
      createActionMachineState(0),
      input({
        seated: true,
        now: 0,
        trigger: trigger('sit', 'enter', 1, { transition: SIT_TRANSITION }),
      }),
    );
    const cancelled = advanceActionMachine(started.state, input({ seated: false, now: 100 }));

    expect(cancelled.state.state).toBe('none');
    expect(cancelled.transition).toEqual({ type: 'exit' });
    expect(cancelled.completed).toBeUndefined();
  });

  it('queues movement during an exit instead of cancelling it', () => {
    const seated = advanceActionMachine(
      createActionMachineState(0),
      input({ seated: true, trigger: trigger('sit', 'occupied', 1) }),
    );
    const standing = advanceActionMachine(
      seated.state,
      input({
        seated: false,
        moving: true,
        now: 0,
        trigger: trigger('sit', 'exit', 2, { transition: STAND_TRANSITION }),
      }),
    );
    const duration = resolveVisibleDurationMs(STAND_EXIT_PHASE, 4.4);
    const stillStanding = advanceActionMachine(
      standing.state,
      input({ seated: false, moving: true, now: duration / 2 }),
    );

    expect(stillStanding.state.state).toBe('standUp');
    expect(stillStanding.state.transition?.progress).toBeCloseTo(0.5, 5);
    expect(stillStanding.transition).toEqual({ type: 'none' });
  });
});

describe('source-window motion sampling', () => {
  // Current contact-plane settle distance (bench half-depth + shin depth).
  const LONG_SIT = {
    ...SIT_TRANSITION,
    startPosition: { x: 0, z: 0.34 },
    endPosition: { x: 0, z: 0 },
  };
  const start = { ...LONG_SIT.startPosition };
  const end = { ...LONG_SIT.endPosition };

  it('holds XZ before the settle window and after it', () => {
    const before = sampleActionTransition(LONG_SIT, 1.79, 4.433333);
    expect(before.position).toEqual(start);
    expect(before.sourceTimeSeconds).toBeCloseTo(1.79, 6);

    const after = sampleActionTransition(LONG_SIT, 2.9, 4.433333);
    expect(after.position).toEqual(end);
    expect(after.progress).toBe(1);
  });

  it('moves only inside the settle window with a bounded per-step delta', () => {
    let previous = start;
    let maxStep = 0;
    let total = 0;
    for (let elapsed = 0; elapsed <= 2.9; elapsed += 0.05) {
      const sample = sampleActionTransition(LONG_SIT, elapsed, 4.433333);
      if (elapsed >= 1.8) {
        const step = Math.hypot(sample.position.x - previous.x, sample.position.z - previous.z);
        maxStep = Math.max(maxStep, step);
        total += step;
      } else {
        expect(sample.position.z).toBeCloseTo(start.z, 9);
      }
      previous = sample.position;
    }
    expect(total).toBeCloseTo(0.34, 4);
    expect(maxStep).toBeLessThanOrEqual(0.17 + 1e-6);
  });

  it('keeps the vertical offset inside its independent window', () => {
    const exit = sampleActionTransition(STAND_TRANSITION, 0.5, 4.833333);
    expect(exit.verticalProgress).toBe(0);
    const rising = sampleActionTransition(STAND_TRANSITION, 1.35, 4.833333);
    expect(rising.verticalProgress).toBeGreaterThan(0);
    expect(rising.verticalProgress).toBeLessThan(1);
    const done = sampleActionTransition(STAND_TRANSITION, 1.9, 4.833333);
    expect(done.verticalProgress).toBe(1);
  });

  it('scales windows with a replaced clip duration', () => {
    const halfClip = 4.433333 / 2;
    const before = sampleActionTransition(LONG_SIT, 0.89, halfClip);
    expect(before.position).toEqual(start);
    const after = sampleActionTransition(LONG_SIT, 1.45, halfClip);
    expect(after.position).toEqual(end);
  });

  it('uses the measured source fallback when the clip is missing', () => {
    const before = sampleActionTransition(LONG_SIT, 1.79, 0);
    expect(before.position).toEqual(start);
    const after = sampleActionTransition(LONG_SIT, 2.9, 0);
    expect(after.position).toEqual(end);
  });

  it('eases position and rotation with monotonic progress', () => {
    expect(easeInOutCubic(0)).toBe(0);
    expect(easeInOutCubic(0.5)).toBe(0.5);
    expect(easeInOutCubic(1)).toBe(1);
    expect(easeInOutCubic(-1)).toBe(0);
    expect(easeInOutCubic(2)).toBe(1);

    const a = { x: 0, z: 0.8 };
    const b = { x: 0.4, z: -0.2 };
    let previousX = -Infinity;
    for (const progress of [0, 0.15, 0.35, 0.5, 0.75, 1]) {
      const position = interpolatePosition(a, b, easeInOutCubic(progress));
      expect(position.x).toBeGreaterThanOrEqual(previousX);
      previousX = position.x;
      expect(position.x).toBeCloseTo(a.x + (b.x - a.x) * easeInOutCubic(progress));
      expect(position.z).toBeCloseTo(a.z + (b.z - a.z) * easeInOutCubic(progress));
    }
    expect(interpolatePosition(a, b, 1)).toEqual(b);
    expect(interpolateRotation(0, Math.PI, 0.5)).toBeCloseTo(Math.PI / 2);
  });

  it('computes progress from the caller-supplied clock only', () => {
    expect(transitionProgress(1000, 2000, 1000)).toBe(0);
    expect(transitionProgress(1000, 2000, 2000)).toBe(0.5);
    expect(transitionProgress(1000, 2000, 3000)).toBe(1);
    expect(transitionProgress(1000, 0, 1000)).toBe(1);
    expect(transitionProgress(1000, 2000, Number.NaN)).toBe(0);
  });

  describe('TASK-055 sleep and consume gestures', () => {
    const SLEEP_CLIPS: readonly CharacterClipRole[] = [
      ...ALL_CLIPS,
      'LieDown',
      'Sleeping',
      'WakeUp',
    ];

    it('maps sleep to the lying clips and never to the sitting clips', () => {
      expect(actionClipForKind('sleep', 'enter', true)).toBe('LieDown');
      expect(actionClipForKind('sleep', 'occupied', true)).toBe('Sleeping');
      expect(actionClipForKind('sleep', 'exit', false)).toBe('WakeUp');
    });

    it('resumes the sleeping loop after a remount', () => {
      const decision = advanceActionMachine(
        createActionMachineState(0),
        input({
          seated: true,
          seatedActionId: 'sleep',
          hasClip: (role) => SLEEP_CLIPS.includes(role),
        }),
      );
      expect(decision.state.state).toBe('sitting');
      expect(decision.transition).toEqual({ type: 'enter', clip: 'Sleeping', state: 'sitting' });
    });

    it('consumes a chat Talk while asleep without leaving the lying pose', () => {
      const asleep = advanceActionMachine(
        createActionMachineState(0),
        input({
          seated: true,
          seatedActionId: 'sleep',
          hasClip: (role) => SLEEP_CLIPS.includes(role),
        }),
      ).state;
      const decision = advanceActionMachine(
        asleep,
        input({
          seated: true,
          seatedActionId: 'sleep',
          trigger: trigger('talk', 'overlay', 5),
          hasClip: (role) => SLEEP_CLIPS.includes(role),
        }),
      );
      expect(decision.state.state).toBe('sitting');
      expect(decision.state.lastRevision).toBe(5);
      expect(decision.transition.type).toBe('none');
    });

    it('plays the eat or drink clip standing and the seated variant when seated', () => {
      for (const [actionId, standingClip, seatedClip] of [
        ['eat', 'Eat', 'SittingEat'],
        ['drink', 'Drink', 'SittingDrink'],
      ] as const) {
        expect(actionClipForKind(actionId, 'overlay', false)).toBe(standingClip);
        expect(actionClipForKind(actionId, 'overlay', true)).toBe(seatedClip);
        const hasClip = (role: CharacterClipRole) =>
          [...ALL_CLIPS, 'Eat', 'Drink', 'SittingEat', 'SittingDrink'].includes(role);
        const standing = advanceActionMachine(
          createActionMachineState(0),
          input({ trigger: trigger(actionId, 'overlay', 1), hasClip }),
        );
        expect(standing.transition).toEqual({
          type: 'enter',
          clip: standingClip,
          state: 'talking',
        });
        const seated = advanceActionMachine(
          createActionMachineState(0),
          input({
            seated: true,
            seatedActionId: 'sit',
            trigger: trigger(actionId, 'overlay', 1),
            hasClip,
          }),
        );
        expect(seated.transition).toEqual({
          type: 'enter',
          clip: seatedClip,
          state: 'talking',
        });
      }
    });

    it('starts no body clip for eat or drink while the clip is missing (procedural fallback)', () => {
      for (const actionId of ['eat', 'drink'] as const) {
        const decision = advanceActionMachine(
          createActionMachineState(0),
          input({ trigger: trigger(actionId, 'overlay', 1) }),
        );
        expect(decision.state.state).toBe('none');
        expect(decision.transition.type).toBe('none');
      }
    });
  });
});
