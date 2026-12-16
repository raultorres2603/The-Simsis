import { describe, expect, it } from 'vitest';
import {
  arrivalSpeed,
  gaitTimeScale,
  leanPitch,
  leanRoll,
  rampSpeed,
  stepPhaseTime,
  updateRemoteGait,
  type RemoteGait,
} from './locomotion';

describe('locomotion (TASK-057)', () => {
  it('accelerates toward the cruise speed without overshooting', () => {
    expect(rampSpeed(0, 3.4, 0.1)).toBeCloseTo(1.2);
    expect(rampSpeed(3.3, 3.4, 0.1)).toBe(3.4);
  });

  it('keeps the step phase when switching between walk and run', () => {
    expect(stepPhaseTime(1.5, 1, 0.8)).toBeCloseTo(0.4);
    expect(stepPhaseTime(1, 0, 0.8)).toBe(0);
  });

  it('brakes toward a target without stalling short of it', () => {
    expect(arrivalSpeed(10, 3.4)).toBe(3.4);
    expect(arrivalSpeed(0.2, 3.4)).toBeLessThan(3.4);
    expect(arrivalSpeed(0, 3.4)).toBeGreaterThan(0);
  });

  it('keeps the clip playback rate inside natural bounds', () => {
    expect(gaitTimeScale('Walk', 0.1)).toBe(0.7);
    expect(gaitTimeScale('Walk', 20)).toBe(1.45);
    expect(gaitTimeScale('Run', 4.8)).toBe(1);
  });

  it('leans forward when speeding up, back when braking, and into turns', () => {
    expect(leanPitch(10)).toBeGreaterThan(0);
    expect(leanPitch(-10)).toBeLessThan(0);
    expect(leanPitch(1000)).toBe(0.1);
    expect(leanRoll(3, 3)).toBeLessThan(0);
    expect(leanRoll(3, 0)).toBeCloseTo(0);
  });

  it('switches a remote avatar between walk and run with hysteresis', () => {
    const gait: RemoteGait = { speed: 0, running: false };
    const step = (speed: number) => {
      for (let frame = 0; frame < 120; frame += 1) {
        updateRemoteGait(gait, speed / 60, 1 / 60, true);
      }
    };
    step(3.4);
    expect(gait.running).toBe(false);
    step(5.5);
    expect(gait.running).toBe(true);
    step(4.2);
    expect(gait.running).toBe(true);
    step(3.4);
    expect(gait.running).toBe(false);
  });
});
