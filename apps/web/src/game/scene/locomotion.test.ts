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

  it('keeps the remote gait steady when position messages arrive unevenly', () => {
    for (const [cruise, fps] of [
      [5.8, 20],
      [5.8, 30],
      [5.8, 60],
      [3.4, 20],
      [3.4, 60],
    ] as const) {
      const delta = 1 / fps;
      const gait: RemoteGait = { speed: 0, running: false };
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
        updateRemoteGait(gait, shown - from, delta, true);
        if (time > 1.5)
          expect({ cruise, fps, frame, ...gait }).toMatchObject({ running: cruise > 4 });
      }
    }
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
