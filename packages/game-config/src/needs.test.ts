import { describe, expect, it } from 'vitest';
import {
  NEEDS_BALANCE,
  advanceNeeds,
  clampNeed,
  initialNeeds,
  needRatesPerMinute,
  needStatus,
  restoreNeed,
  roundNeeds,
  safeElapsedMs,
  sanitizeNeeds,
} from './needs';

const MINUTE = 60_000;
/** The needs of TASK-091, for the cases that are about the others. */
const CLEAN = { bladder: 60, hygiene: 60 };

describe('needs balance', () => {
  it('empties each bar in its configured active minutes', () => {
    const full = initialNeeds();
    const hunger = advanceNeeds(full, 'none', 90 * MINUTE).hunger;
    const thirst = advanceNeeds(full, 'none', 60 * MINUTE).thirst;
    const energy = advanceNeeds(full, 'none', 120 * MINUTE).energy;
    expect(hunger).toBeCloseTo(0, 9);
    expect(thirst).toBeCloseTo(0, 9);
    expect(energy).toBeCloseTo(0, 9);
    expect(advanceNeeds(full, 'none', 75 * MINUTE).bladder).toBeCloseTo(0, 9);
    expect(advanceNeeds(full, 'none', 150 * MINUTE).hygiene).toBeCloseTo(0, 9);
    // Half-way points are linear.
    expect(advanceNeeds(full, 'none', 45 * MINUTE).hunger).toBeCloseTo(50, 9);
  });

  it('recovers energy while sitting and faster while sleeping', () => {
    const tired = { hunger: 80, thirst: 80, energy: 10, ...CLEAN };
    expect(advanceNeeds(tired, 'sitting', MINUTE).energy).toBeCloseTo(16, 9);
    expect(advanceNeeds(tired, 'sleeping', MINUTE).energy).toBeCloseTo(34, 9);
    // Hunger and thirst keep decaying at the configured sleep multiplier.
    expect(advanceNeeds(tired, 'sleeping', MINUTE).hunger).toBeCloseTo(
      80 - (100 / 90) * NEEDS_BALANCE.sleepDecayMultiplier,
      9,
    );
    expect(needRatesPerMinute('sitting').thirst).toBeCloseTo(-100 / 60, 9);
  });

  it('is deterministic and additive across intervals', () => {
    const start = { hunger: 73.2, thirst: 41.9, energy: 58, ...CLEAN };
    const once = advanceNeeds(start, 'sitting', 7 * MINUTE);
    const twice = advanceNeeds(advanceNeeds(start, 'sitting', 3 * MINUTE), 'sitting', 4 * MINUTE);
    expect(twice.hunger).toBeCloseTo(once.hunger, 9);
    expect(twice.thirst).toBeCloseTo(once.thirst, 9);
    expect(twice.energy).toBeCloseTo(once.energy, 9);
    expect(advanceNeeds(start, 'sitting', 7 * MINUTE)).toEqual(once);
  });

  it('clamps at 0 and 100', () => {
    const start = { hunger: 1, thirst: 1, energy: 99, bladder: 1, hygiene: 1 };
    expect(advanceNeeds(start, 'sleeping', 10 * MINUTE)).toEqual({
      hunger: 0,
      thirst: 0,
      energy: 100,
      bladder: 0,
      hygiene: 0,
    });
    expect(restoreNeed({ ...start, hunger: 90 }, 'hunger', 35).hunger).toBe(100);
  });
});

describe('needs input guards', () => {
  it('turns NaN, Infinity and wrong types into safe values', () => {
    expect(clampNeed(Number.NaN)).toBe(100);
    expect(clampNeed(Number.POSITIVE_INFINITY, 0)).toBe(0);
    expect(clampNeed('50')).toBe(100);
    expect(clampNeed(-4)).toBe(0);
    expect(sanitizeNeeds({ hunger: Number.NaN, thirst: 200, energy: null })).toEqual({
      hunger: 100,
      thirst: 100,
      energy: 100,
      // A state from before TASK-091 has neither.
      bladder: 100,
      hygiene: 100,
    });
    expect(sanitizeNeeds(null)).toEqual(initialNeeds());
  });

  it('never applies negative, non-finite or unbounded elapsed time', () => {
    expect(safeElapsedMs(2_000, 1_000)).toBe(0);
    expect(safeElapsedMs(Number.NaN, 1_000)).toBe(0);
    expect(safeElapsedMs(0, Number.POSITIVE_INFINITY)).toBe(0);
    expect(safeElapsedMs(0, 10 * 60 * MINUTE)).toBe(NEEDS_BALANCE.maxElapsedPerStepMs);
    expect(safeElapsedMs(1_000, 4_000)).toBe(3_000);
    const start = { hunger: 50, thirst: 50, energy: 50, ...CLEAN };
    expect(advanceNeeds(start, 'none', -MINUTE)).toEqual(start);
    expect(advanceNeeds(start, 'none', Number.NaN)).toEqual(start);
    // An unknown activity is treated as plain decay.
    expect(advanceNeeds(start, 'flying' as never, MINUTE)).toEqual(
      advanceNeeds(start, 'none', MINUTE),
    );
  });

  it('ignores negative or invalid restores', () => {
    const start = { hunger: 50, thirst: 50, energy: 50, ...CLEAN };
    expect(restoreNeed(start, 'thirst', -40)).toEqual(start);
    expect(restoreNeed(start, 'thirst', Number.NaN)).toEqual(start);
    expect(restoreNeed(start, 'thirst', 40).thirst).toBe(90);
  });

  it('rounds wire values to two decimals', () => {
    const exact = { hunger: 33.33333, thirst: 0.006, energy: 99.999, bladder: 1.234, hygiene: 9 };
    expect(roundNeeds(exact)).toEqual({
      hunger: 33.33,
      thirst: 0.01,
      energy: 100,
      bladder: 1.23,
      hygiene: 9,
    });
  });
});

describe('need status bands', () => {
  it('maps thresholds to Normal, Low, Critical and Empty', () => {
    expect(needStatus(100)).toBe('normal');
    expect(needStatus(50.01)).toBe('normal');
    expect(needStatus(50)).toBe('low');
    expect(needStatus(25)).toBe('low');
    expect(needStatus(24.99)).toBe('critical');
    expect(needStatus(0.01)).toBe('critical');
    expect(needStatus(0)).toBe('empty');
    expect(needStatus(Number.NaN)).toBe('empty');
  });
});
