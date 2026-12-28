import { JOG_SPEED, WALK_SPEED } from '@the-simsis/game-config';
import { describe, expect, it } from 'vitest';
import { rampSpeed } from '../locomotion';
import { createGaitController, type GaitController } from './gaitController';
import { clipOf, clipSeconds, footDown, LOCOMOTION_CLIPS, matchFeet, feetAt } from './motionTable';

const FRAME = 1 / 30;
const HIPS = 0.95;

function walk(gait: GaitController, speed: number, seconds: number, turned = 0): string[] {
  const modes: string[] = [];
  for (let t = 0; t < seconds; t += FRAME) {
    gait.update({ delta: FRAME, speed, covered: speed * FRAME, turned });
    modes.push(gait.mode);
  }
  return modes;
}
const total = (gait: GaitController) => gait.played.reduce((sum, { weight }) => sum + weight, 0);
const shareOf = (gait: GaitController, name: RegExp) =>
  gait.played.reduce((sum, { clip, weight }) => sum + (name.test(clip) ? weight : 0), 0);

describe('the motion table', () => {
  it('starts every loop when the left foot lands, so that any two can be mixed in step', () => {
    for (const clip of LOCOMOTION_CLIPS.filter((name) => clipOf(name).loop)) {
      expect(footDown(clip, 0, 0), clip).toBe(true);
      expect(footDown(clip, 0, clipSeconds(clip) - FRAME), clip).toBe(false);
      expect(footDown(clip, 1, clipSeconds(clip) * 0.6), clip).toBe(true);
    }
  });

  it('finds a frame from its own feet', () => {
    const match = matchFeet(feetAt('Walk', 0.4), ['Jog', 'Walk']);
    expect(match).toMatchObject({ clip: 'Walk', seconds: 0.4 });
    expect(match.cost).toBeCloseTo(0);
  });
});

describe('the gait controller', () => {
  it('sets off, walks and stops with recorded motions', () => {
    const gait = createGaitController('a', HIPS);
    expect(gait.played).toHaveLength(0);
    walk(gait, 3.4, 0.2);
    expect(gait.mode).toBe('start');
    walk(gait, 3.4, 2);
    expect(gait.mode).toBe('move');
    walk(gait, 0, 0.2);
    expect(gait.mode).toBe('stop');
    walk(gait, 0, 1.5);
    expect(gait.mode).toBe('still');
    expect(gait.played).toHaveLength(0);
  });

  it('goes from walking to jogging to running with the speed', () => {
    const gait = createGaitController('a', HIPS);
    walk(gait, 1.4, 3);
    expect(shareOf(gait, /^Walk/)).toBeCloseTo(1);
    walk(gait, 3, 1);
    expect(shareOf(gait, /^Jog/)).toBeGreaterThan(0.85);
    walk(gait, 5.8, 1);
    expect(shareOf(gait, /^Run/)).toBeCloseTo(1);
    expect(total(gait)).toBeCloseTo(1);
  });

  /** The clips from standing to standing, with the speeds of the game. */
  const clipsOf = (
    cruise: number,
    setsOff = (speed: number) => rampSpeed(speed, cruise, FRAME),
  ) => {
    const gait = createGaitController('a', HIPS);
    const clips = new Set<string>();
    let speed = 0;
    for (let t = 0; t < 4; t += FRAME) {
      speed = t < 2.5 ? setsOff(speed) : rampSpeed(speed, 0, FRAME);
      walk(gait, speed, FRAME / 2);
      for (const { clip } of gait.played) clips.add(clip);
    }
    return [...clips];
  };

  // The owner: a click walks, and only a double click jogs (TASK-090).
  it('walks after a click from the first step to the last, and jogs after a double click', () => {
    expect(clipsOf(WALK_SPEED).filter((clip) => !clip.startsWith('Walk'))).toEqual([]);
    expect(clipsOf(JOG_SPEED).filter((clip) => clip.startsWith('Walk'))).toEqual([]);
  });

  it('walks too when somebody is at the pace of a walk from one frame to the next', () => {
    const clips = clipsOf(WALK_SPEED, () => WALK_SPEED);
    expect(clips.filter((clip) => !clip.startsWith('Walk'))).toEqual([]);
  });

  it.each([1.2, 2, 3.4, 5.8])('covers exactly the ground of its steps at %f m/s', (speed) => {
    const gait = createGaitController('a', HIPS);
    walk(gait, speed, 4);
    const stride =
      gait.played.reduce((sum, p) => sum + p.weight * clipOf(p.clip).distance, 0) * HIPS;
    const phaseOf = () => gait.played[0]!.seconds / clipSeconds(gait.played[0]!.clip);
    const before = phaseOf();
    gait.update({ delta: FRAME, speed, covered: speed * FRAME, turned: 0 });
    expect(((phaseOf() - before + 1) % 1) * stride).toBeCloseTo(speed * FRAME, 5);
  });

  it('gives each character its own way of walking, the same on every computer', () => {
    const mixOf = (seed: string) => {
      const gait = createGaitController(seed, HIPS);
      walk(gait, 1.4, 3);
      return shareOf(gait, /Easy$/);
    };
    expect(mixOf('ana')).toBe(mixOf('ana'));
    expect(new Set(['ana', 'luis', 'eva', 'joan'].map(mixOf)).size).toBe(4);
  });

  it('steps back while it moves away from where it still looks', () => {
    const gait = createGaitController('a', HIPS);
    walk(gait, 3.4, 2);
    const before = gait.played[0]!.seconds;
    gait.update({ delta: FRAME, speed: 3.4, covered: -3.4 * FRAME, turned: 0 });
    expect(gait.played[0]!.seconds).not.toBeCloseTo(before);
    expect(gait.mode).toBe('move');
  });

  it('turns on the spot only when the turn is worth a step', () => {
    const gait = createGaitController('a', HIPS);
    walk(gait, 0, 0.2, 0.01);
    expect(gait.mode).toBe('still');
    walk(gait, 0, 0.1, 0.5);
    expect(gait.mode).toBe('turn');
    expect(gait.bodyLag).toBeLessThan(0);
    walk(gait, 0, 2);
    expect(gait.mode).toBe('still');
    expect(gait.bodyLag).toBeCloseTo(0, 1);
  });

  it('ignores impossible input', () => {
    const gait = createGaitController('a', HIPS);
    gait.update({ delta: 0, speed: 3, covered: 0, turned: 0 });
    gait.update({ delta: FRAME, speed: Number.NaN, covered: 0, turned: 0 });
    gait.update({ delta: FRAME, speed: -4, covered: 0, turned: 0 });
    expect(gait.mode).toBe('still');
  });
});
