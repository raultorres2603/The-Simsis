import { describe, expect, it } from 'vitest';
import { DRINKS, FOODS } from './cafe';
import {
  MEAL_SETTLE_SECONDS,
  PORTION_TIMING,
  mealDurationMs,
  mealPortions,
  mealProgress,
  mealStyle,
} from './meals';

const ITEMS = [...DRINKS, ...FOODS].map((item) => item.id);

describe('meals (TASK-070)', () => {
  it('uses the bites the owner asked for', () => {
    expect(mealPortions('croissant')).toBe(2);
    expect(mealPortions('sandwich')).toBe(5);
    expect(mealPortions('salad')).toBe(8);
    expect(mealPortions('cake')).toBe(0);
  });

  it('takes longer for items with more portions', () => {
    for (const place of ['hand', 'table'] as const) {
      expect(mealDurationMs('croissant', place)).toBeLessThan(mealDurationMs('sandwich', place));
      expect(mealDurationMs('sandwich', place)).toBeLessThan(mealDurationMs('salad', place));
    }
    expect(mealDurationMs('espresso', 'hand')).toBeLessThan(mealDurationMs('latte', 'hand'));
    expect(mealDurationMs('cake', 'hand')).toBe(0);
  });

  it('picks the cutlery by dish', () => {
    expect(mealStyle('sandwich', 'table')).toBe('forkKnife');
    expect(mealStyle('sandwich', 'hand')).toBe('bite');
    expect(mealStyle('croissant', 'table')).toBe('bite');
    expect(mealStyle('salad', 'table')).toBe('fork');
    expect(mealStyle('salad', 'hand')).toBe('fork');
    expect(mealStyle('espresso', 'table')).toBe('sip');
  });

  it.each(ITEMS)('%s reaches the mouth once per portion and swallows only there', (id) => {
    for (const place of ['hand', 'table'] as const) {
      const total = mealDurationMs(id, place);
      let taken = 0;
      let peaks = 0;
      let up = false;
      for (let ms = 0; ms <= total; ms += 20) {
        const sample = mealProgress(id, place, ms)!;
        expect(sample.taken - taken).toBeGreaterThanOrEqual(0);
        expect(sample.taken - taken).toBeLessThanOrEqual(1);
        if (sample.taken > taken) expect(sample.reach).toBe(1);
        taken = sample.taken;
        if (sample.reach > 0.99 && !up) peaks += 1;
        up = sample.reach > 0.99;
      }
      expect(taken).toBe(mealPortions(id));
      expect(peaks).toBe(mealPortions(id));
      expect(mealProgress(id, place, total)!.done).toBe(true);
      expect(mealProgress(id, place, total - 50)!.done).toBe(false);
    }
  });

  it('starts and ends at rest and tolerates bad input', () => {
    expect(mealProgress('salad', 'table', 0)).toMatchObject({ taken: 0, reach: 0, grip: 0 });
    expect(mealProgress('salad', 'table', Number.NaN)).toMatchObject({ taken: 0, reach: 0 });
    expect(mealProgress('salad', 'table', -5)).toMatchObject({ taken: 0, done: false });
    expect(mealProgress('cake', 'hand', 100)).toBeNull();
    const cutting = (MEAL_SETTLE_SECONDS + PORTION_TIMING.forkKnife.seconds * 0.2) * 1000;
    expect(mealProgress('sandwich', 'table', cutting)!.work).toBeGreaterThan(0.5);
  });
});
