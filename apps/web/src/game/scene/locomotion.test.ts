import { JOG_SPEED, WALK_SPEED } from '@the-simsis/game-config';
import { describe, expect, it } from 'vitest';
import { arrivalSpeed, leanPitch, leanRoll, rampSpeed, updateRemoteSpeed } from './locomotion';

describe('locomotion (TASK-057)', () => {
  it('accelerates toward the cruise speed without overshooting', () => {
    expect(rampSpeed(0, 3.4, 0.1)).toBeCloseTo(1.2);
    expect(rampSpeed(3.3, 3.4, 0.1)).toBe(3.4);
  });

  it('sets off for a walk more gently than for a jog', () => {
    expect(rampSpeed(0, WALK_SPEED, 0.1)).toBeLessThan(rampSpeed(0, JOG_SPEED, 0.1) / 2);
  });

  it('brakes toward a target without stalling short of it', () => {
    expect(arrivalSpeed(10, 3.4)).toBe(3.4);
    expect(arrivalSpeed(0.2, 3.4)).toBeLessThan(3.4);
    expect(arrivalSpeed(0, 3.4)).toBeGreaterThan(0);
  });

  // Position messages come late and uneven, but a walk stays a walk and a jog a jog.
  it.each([
    [WALK_SPEED, 20],
    [WALK_SPEED, 60],
    [JOG_SPEED, 20],
    [JOG_SPEED, 30],
    [JOG_SPEED, 60],
  ])('knows a remote avatar at %f m/s from its place on screen, at %i frames', (cruise, fps) => {
    const delta = 1 / fps;
    let speed = 0;
    let shown = 0;
    let target = 0;
    let messages = 0;
    for (let frame = 1; frame <= fps * 4; frame += 1) {
      const time = frame * delta;
      // One message every 110 ms, each late by up to 100 ms.
      while ((messages + 1) * 0.11 + ((messages + 1) % 3) * 0.05 <= time) {
        messages += 1;
        target = messages * 0.11 * cruise;
      }
      const from = shown;
      shown += (target - shown) * (1 - Math.exp(-Math.min(delta, 0.05) * 12));
      speed = updateRemoteSpeed(speed, shown - from, delta, true);
      if (time > 1.5) expect(speed > 2.25, `${frame}`).toBe(cruise === JOG_SPEED);
    }
  });

  it('forgets the speed of a remote avatar that stops', () => {
    expect(updateRemoteSpeed(3, 0.1, 1 / 30, false)).toBe(0);
  });

  it('leans forward when speeding up, back when braking, and into turns', () => {
    expect(leanPitch(10)).toBeGreaterThan(0);
    expect(leanPitch(-10)).toBeLessThan(0);
    expect(leanPitch(1000)).toBe(0.1);
    expect(leanRoll(3, 3)).toBeLessThan(0);
    expect(leanRoll(3, 0)).toBeCloseTo(0);
  });
});
