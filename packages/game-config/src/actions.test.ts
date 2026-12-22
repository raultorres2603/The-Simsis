import { describe, expect, it } from 'vitest';
import { ACTION_IDS, type ActionId } from '@the-simsis/game-types';
import {
  ACTIONS,
  ACTION_CLIP_ROLES,
  DINE_SERVE_SECONDS,
  SIT_ENTER_PHASE,
  STAND_EXIT_PHASE,
  defaultAnchoredActionId,
  getAnchoredExecution,
  getOverlayExecution,
  getReleaseExecution,
  isAnchoredAction,
} from './actions';

describe('declarative action catalog', () => {
  it('defines every wire action id, including the TASK-055 needs actions', () => {
    expect(Object.keys(ACTIONS).sort()).toEqual([...ACTION_IDS].sort());
    expect(ACTION_IDS).toEqual([
      'sit',
      'stand',
      'talk',
      'wave',
      'cheer',
      'clap',
      'sleep',
      'eat',
      'drink',
      'dine',
    ]);
  });

  it('migrates sit as the anchored reference case', () => {
    const sit = getAnchoredExecution('sit');
    expect(sit).not.toBeNull();
    if (!sit) return;
    expect(sit.releaseActionId).toBe('stand');
    expect(sit.occupancy).toBe('exclusive-seat');
    expect(sit.movementLock).toBe(true);
    expect(sit.collisionExemption).toBe('scripted-anchor-segment');
    expect(sit.clips).toEqual({ enter: 'SitDown', occupied: 'Sitting', exit: 'StandUp' });
    expect(sit.maxServerDistance).toBe(2.5);
    expect(sit.rateLimitMs).toBe(500);
    expect(sit.waveGuardMs).toBe(600);
  });

  it('migrates stand as a release and talk as an overlay', () => {
    const stand = getReleaseExecution('stand');
    expect(stand).toEqual({ mode: 'release', rateLimitMs: 0, waveGuardMs: 5000 });
    expect(getAnchoredExecution('stand')).toBeNull();

    const talk = getOverlayExecution('talk');
    expect(talk).toEqual({
      mode: 'overlay',
      idleClip: 'Talking',
      occupiedClip: 'SittingTalking',
      durationSeconds: 3,
      rateLimitMs: 250,
      waveGuardMs: 3100,
    });
  });

  it('declares the measured SitDown source windows', () => {
    expect(SIT_ENTER_PHASE.sourceDurationSeconds).toBeCloseTo(4.433333, 6);
    expect(SIT_ENTER_PHASE.visibleEndSourceSeconds).toBeCloseTo(2.9, 6);
    expect(SIT_ENTER_PHASE.settleWindowSourceSeconds).toEqual([1.8, 2.9]);
    expect(SIT_ENTER_PHASE.verticalWindowSourceSeconds).toEqual([1.8, 2.9]);

    const duration = SIT_ENTER_PHASE.sourceDurationSeconds;
    expect(1.8 / duration).toBeCloseTo(0.406, 3);
    expect(2.9 / duration).toBeCloseTo(0.6541, 3);
    // The settle lasts 1.1 s at the shipped timing.
    expect(2.9 - 1.8).toBeCloseTo(1.1, 6);
  });

  it('declares the measured StandUp source windows', () => {
    expect(STAND_EXIT_PHASE.sourceDurationSeconds).toBeCloseTo(4.833333, 6);
    expect(STAND_EXIT_PHASE.visibleEndSourceSeconds).toBeCloseTo(2.4, 6);
    expect(STAND_EXIT_PHASE.settleWindowSourceSeconds).toEqual([1.2, 2.4]);
    expect(STAND_EXIT_PHASE.verticalWindowSourceSeconds).toEqual([0.8, 1.9]);

    const duration = STAND_EXIT_PHASE.sourceDurationSeconds;
    expect(1.2 / duration).toBeCloseTo(0.2483, 3);
    expect(2.4 / duration).toBeCloseTo(0.4966, 3);
    expect(0.8 / duration).toBeCloseTo(0.1655, 3);
    expect(1.9 / duration).toBeCloseTo(0.3931, 3);
    expect(2.4 - 1.2).toBeCloseTo(1.2, 6);
  });

  it('derives the deduplicated clip-role union from every definition', () => {
    expect(ACTION_CLIP_ROLES).toEqual([
      'SitDown',
      'Sitting',
      'StandUp',
      'Talking',
      'SittingTalking',
      'Wave',
      'LieDown',
      'Sleeping',
      'WakeUp',
    ]);
    expect(new Set(ACTION_CLIP_ROLES).size).toBe(ACTION_CLIP_ROLES.length);
  });

  it('marks sit, sleep and dine anchored and keeps sit as the generic default', () => {
    const anchored = (Object.keys(ACTIONS) as ActionId[]).filter((id) => isAnchoredAction(id));
    expect(anchored).toEqual(['sit', 'sleep', 'dine']);
    expect(defaultAnchoredActionId()).toBe('sit');
  });

  it('declares sleep as a lying, bed-only anchored action with its own clips', () => {
    const sleep = getAnchoredExecution('sleep');
    expect(sleep).not.toBeNull();
    if (!sleep) return;
    expect(sleep.pose).toBe('lying');
    expect(sleep.needsActivity).toBe('sleeping');
    expect(sleep.releaseActionId).toBe('stand');
    expect(sleep.occupancy).toBe('exclusive-seat');
    expect(sleep.movementLock).toBe(true);
    // Sleep must never reuse the sitting clips.
    expect(sleep.clips).toEqual({ enter: 'LieDown', occupied: 'Sleeping', exit: 'WakeUp' });
    expect(getAnchoredExecution('sit')?.pose).toBe('seated');
    expect(getAnchoredExecution('sit')?.needsActivity).toBe('sitting');
  });

  it('declares eat and drink as consuming overlays without a clip (TASK-070)', () => {
    for (const [id, consumes] of [
      ['eat', 'food'],
      ['drink', 'drink'],
    ] as const) {
      const overlay = getOverlayExecution(id);
      expect(overlay?.consumes).toBe(consumes);
      expect(overlay?.idleClip).toBeUndefined();
      expect(overlay?.occupiedClip).toBeUndefined();
      expect(overlay?.rateLimitMs).toBeGreaterThan(0);
    }
    expect(getOverlayExecution('talk')?.consumes).toBeUndefined();
  });

  it('declares dine as a seat action that serves before sitting down (TASK-070)', () => {
    const dine = getAnchoredExecution('dine')!;
    const sit = getAnchoredExecution('sit')!;
    expect(dine.clips).toEqual(sit.clips);
    expect(dine.needsActivity).toBe('sitting');
    expect(dine.releaseActionId).toBe('stand');
    expect(dine.enterPhase).toEqual({ ...SIT_ENTER_PHASE, leadInSeconds: DINE_SERVE_SECONDS });
    expect(sit.enterPhase.leadInSeconds).toBeUndefined();
  });

  it('keeps reserved gestures as animation-free overlays', () => {
    for (const id of ['cheer', 'clap'] as const) {
      const overlay = getOverlayExecution(id);
      expect(overlay).not.toBeNull();
      expect(overlay?.idleClip).toBeUndefined();
    }
  });
});
