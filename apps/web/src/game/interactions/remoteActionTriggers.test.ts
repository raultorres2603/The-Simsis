import { SIT_ENTER_PHASE, STAND_EXIT_PHASE } from '@the-simsis/game-config';
import { describe, expect, it } from 'vitest';
import type { RemoteRuntime } from '../../net/runtime';
import type { PlayerActionState } from '../../state/useRoomStore';
import type { CharacterActionTransition } from '../transitions';
import { buildRemoteActionTrigger } from './remoteActionTriggers';

function action(overrides: Partial<PlayerActionState> = {}): PlayerActionState {
  return {
    actionId: 'sit',
    at: 1000,
    revision: 3,
    receivedAt: 1000,
    seated: { objectId: 'bench-0', seatIndex: 1, actionId: 'sit' },
    objectId: 'bench-0',
    seatIndex: 1,
    ...overrides,
  };
}

function runtime(overrides: Partial<RemoteRuntime> = {}): RemoteRuntime {
  return {
    position: { x: 0.6, z: 6.9 },
    rotation: 0,
    moving: false,
    seated: true,
    seatedPosition: { x: 0.6, z: 7.7 },
    visualOffsetY: 0,
    transition: null,
    actionTransition: null,
    anchor: {
      actionId: 'sit',
      objectId: 'bench-0',
      seatIndex: 1,
      surfaceHeight: 0.56,
      hipClearance: 0.06,
      collisionExemption: 'scripted-anchor-segment',
    },
    actionId: 'sit',
    ...overrides,
  };
}

const ENTER_TRANSITION: CharacterActionTransition = {
  actionId: 'sit',
  phase: 'enter',
  startPosition: { x: 0.6, z: 6.9 },
  endPosition: { x: 0.6, z: 7.7 },
  startRotation: 0,
  endRotation: Math.PI,
  clipPhase: SIT_ENTER_PHASE,
  anchor: {
    actionId: 'sit',
    objectId: 'bench-0',
    seatIndex: 1,
    surfaceHeight: 0.56,
    hipClearance: 0.06,
    collisionExemption: 'scripted-anchor-segment',
  },
};

const EXIT_TRANSITION: CharacterActionTransition = {
  ...ENTER_TRANSITION,
  phase: 'exit',
  startPosition: { x: 0.6, z: 7.7 },
  endPosition: { x: 0.6, z: 6.9 },
  clipPhase: STAND_EXIT_PHASE,
};

describe('remote action triggers', () => {
  it('builds an enter trigger from the live anchored transition', () => {
    const trigger = buildRemoteActionTrigger({
      action: action(),
      runtime: runtime({ transition: 'sitting-down', actionTransition: ENTER_TRANSITION }),
    });
    expect(trigger).toMatchObject({
      actionId: 'sit',
      phase: 'enter',
      revision: 3,
      receivedAt: 1000,
      transition: ENTER_TRANSITION,
    });
  });

  it('resumes the occupied loop without replaying an enter clip', () => {
    const trigger = buildRemoteActionTrigger({
      action: action(),
      runtime: runtime({ transition: null }),
    });
    expect(trigger).toMatchObject({
      actionId: 'sit',
      phase: 'occupied',
      revision: 3,
      receivedAt: 1000,
    });
    expect(trigger?.transition).toBeUndefined();
    expect(trigger?.anchor?.objectId).toBe('bench-0');
  });

  it('does not replay a stale cache-derived sit or stand without a transition', () => {
    expect(
      buildRemoteActionTrigger({
        action: action({ seated: null }),
        runtime: runtime({ transition: null, seated: false }),
      }),
    ).toBeNull();

    expect(
      buildRemoteActionTrigger({
        action: action({ actionId: 'stand', seated: null, receivedAt: 1000 }),
        runtime: runtime({ transition: null, seated: false, actionTransition: null }),
      }),
    ).toBeNull();
  });

  it('builds an exit trigger only while the runtime exit transition is active', () => {
    const trigger = buildRemoteActionTrigger({
      action: action({ actionId: 'stand', seated: null }),
      runtime: runtime({ transition: 'standing-up', actionTransition: EXIT_TRANSITION }),
    });
    expect(trigger).toMatchObject({
      actionId: 'sit',
      phase: 'exit',
      revision: 3,
      transition: EXIT_TRANSITION,
    });
  });

  it('builds a chat Talk overlay trigger with its observation time', () => {
    const trigger = buildRemoteActionTrigger({
      action: action({ actionId: 'talk', seated: null, receivedAt: 10_000 }),
      runtime: runtime({ seated: false, anchor: null, actionId: null }),
    });
    expect(trigger).toEqual({
      actionId: 'talk',
      phase: 'overlay',
      revision: 3,
      receivedAt: 10_000,
    });
  });

  it('leaves Wave to the dedicated emote overlay', () => {
    expect(
      buildRemoteActionTrigger({
        action: action({ actionId: 'wave', seated: null }),
        runtime: runtime({ seated: false }),
      }),
    ).toBeNull();
  });

  it('keeps a seated Talk anchored to the original action profile', () => {
    const trigger = buildRemoteActionTrigger({
      action: action({ actionId: 'talk' }),
      runtime: runtime({ transition: null }),
    });
    expect(trigger?.actionId).toBe('talk');
    expect(trigger?.phase).toBe('overlay');
    // The state machine resolves the seated clip from occupancy, not from the
    // overlay action id, so a later resume still knows the anchor action.
    expect(action({ actionId: 'talk' }).seated?.actionId).toBe('sit');
  });

  it('carries a synthetic anchor without a furniture-specific branch', () => {
    const synthetic = runtime({
      transition: 'sitting-down',
      actionTransition: {
        ...ENTER_TRANSITION,
        actionId: 'sit',
        anchor: {
          actionId: 'sit',
          objectId: 'synthetic-chair',
          seatIndex: 0,
          surfaceHeight: 0.5,
          hipClearance: 0.05,
          collisionExemption: 'scripted-anchor-segment',
        },
      },
      anchor: {
        actionId: 'sit',
        objectId: 'synthetic-chair',
        seatIndex: 0,
        surfaceHeight: 0.5,
        hipClearance: 0.05,
        collisionExemption: 'scripted-anchor-segment',
      },
    });
    const trigger = buildRemoteActionTrigger({
      action: action({ objectId: 'synthetic-chair', seatIndex: 0 }),
      runtime: synthetic,
    });
    expect(trigger?.transition?.anchor.objectId).toBe('synthetic-chair');
    expect(trigger?.transition?.anchor.surfaceHeight).toBe(0.5);
  });

  it('leaves standing eat and drink to the meal layer (TASK-070)', () => {
    for (const actionId of ['eat', 'drink'] as const) {
      expect(
        buildRemoteActionTrigger({
          action: action({ actionId, seated: null }),
          runtime: undefined,
        }),
      ).toBeNull();
    }
  });

  it('keeps the seat of a diner whose sit-down the observer never saw (TASK-070)', () => {
    const seat = { objectId: 'mall-mercat-chair-0-n', seatIndex: 0, actionId: 'dine' } as const;
    const pending = { ...ENTER_TRANSITION, actionId: 'dine' } as const;
    // Out of range, the overlay never advanced the transition before `eat` arrived.
    expect(
      buildRemoteActionTrigger({
        action: action({ actionId: 'eat', seated: seat }),
        runtime: runtime({ transition: 'sitting-down', actionTransition: pending }),
      }),
    ).toMatchObject({ actionId: 'dine', phase: 'enter', transition: pending });
    // Already settled: the seat supplies the anchor the dish and the hip height need.
    expect(
      buildRemoteActionTrigger({
        action: action({ actionId: 'eat', seated: seat }),
        runtime: runtime({ transition: null, actionTransition: null, anchor: null }),
      }),
    ).toMatchObject({ actionId: 'dine', phase: 'occupied', anchor: { objectId: seat.objectId } });
  });

  it('keeps the seat of a diner who chats before the observer comes close (TASK-070)', () => {
    const seat = { objectId: 'mall-mercat-chair-0-n', seatIndex: 0, actionId: 'dine' } as const;
    expect(
      buildRemoteActionTrigger({
        action: action({ actionId: 'talk', seated: seat }),
        runtime: runtime({ transition: null, actionTransition: null, anchor: null }),
      }),
    ).toMatchObject({ actionId: 'talk', phase: 'overlay', anchor: { objectId: seat.objectId } });
    const pending = { ...ENTER_TRANSITION, actionId: 'dine' } as const;
    expect(
      buildRemoteActionTrigger({
        action: action({ actionId: 'talk', seated: seat }),
        runtime: runtime({ transition: 'sitting-down', actionTransition: pending }),
      }),
    ).toMatchObject({ actionId: 'dine', phase: 'enter' });
  });

  it('resumes a remote sleeper in the sleeping loop', () => {
    const result = buildRemoteActionTrigger({
      action: action({
        actionId: 'sleep',
        seated: { objectId: 'mall1-showroom-bed-0', seatIndex: 0, actionId: 'sleep' },
        objectId: 'mall1-showroom-bed-0',
        seatIndex: 0,
      }),
      runtime: undefined,
    });
    expect(result).toMatchObject({ actionId: 'sleep', phase: 'occupied' });
    expect(result?.anchor?.lyingInset).toBeGreaterThan(0);
  });
});
