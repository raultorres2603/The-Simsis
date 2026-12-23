import { describe, expect, it } from 'vitest';
import { FrameGate, MAX_FPS, parseMaxFps } from './frameCap';

/** Times of the refreshes drawn during `seconds` on a screen of `hz`. */
function drawn(hz: number, seconds = 60, maxFps = MAX_FPS): number[] {
  const gate = new FrameGate(maxFps);
  const times: number[] = [];
  for (let i = 0; i < hz * seconds; i++) {
    const now = 5000 + (i * 1000) / hz;
    if (gate.accept(now)) times.push(now);
  }
  return times;
}

const gaps = (times: number[]) => times.slice(1).map((time, i) => time - (times[i] ?? 0));

describe('FrameGate', () => {
  it.each([48, 50, 59.94, 60, 75, 90, 100, 120, 144, 165, 240])(
    'averages the cap on a %d Hz screen',
    (hz) => {
      const fps = drawn(hz).length / 60;
      expect(fps).toBeGreaterThan(MAX_FPS * 0.97);
      expect(fps).toBeLessThan(MAX_FPS * 1.03);
    },
  );

  it.each([59.94, 60, 120, 240])('spaces the frames evenly on a %d Hz screen', (hz) => {
    const all = gaps(drawn(hz));
    expect(Math.max(...all) - Math.min(...all)).toBeLessThan(0.1);
  });

  it('draws every refresh of a screen slower than the cap', () => {
    expect(drawn(24)).toHaveLength(24 * 60);
  });

  it('does not catch up after a stall', () => {
    const gate = new FrameGate(MAX_FPS);
    expect(gate.accept(0)).toBe(true);
    expect(gate.accept(5000)).toBe(true);
    expect(gate.accept(5016)).toBe(false);
    expect(gate.accept(5033)).toBe(true);
  });

  it('draws everything without a cap', () => {
    expect(drawn(144, 1, 0)).toHaveLength(144);
  });
});

describe('parseMaxFps', () => {
  it('is only lifted by fpsCap=0', () => {
    expect(parseMaxFps('')).toBe(MAX_FPS);
    expect(parseMaxFps('?fpsCap=144')).toBe(MAX_FPS);
    expect(parseMaxFps('?fpsCap=0')).toBe(0);
  });
});
