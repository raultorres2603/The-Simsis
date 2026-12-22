import { describe, expect, it } from 'vitest';
// The database is the authority for pay and time; this test reads the migrations as text.
import seedMigration from '../../../supabase/migrations/20261220000200_jobs_and_offline_pay.sql?raw';
import monthsMigration from '../../../supabase/migrations/20261221000100_monthly_payslips.sql?raw';
import migration from '../../../supabase/migrations/20261223000100_gem_promotions.sql?raw';
import { translations } from './i18n';
import {
  CAREERS,
  CAREER_IDS,
  GAME_MONTH_SECONDS,
  JOB_LEVELS,
  MAX_ABSENCE_SECONDS,
  getJobLevel,
  isCareerId,
} from './jobs';
import { formatMoney } from './money';

describe('careers ↔ migration seed', () => {
  it('seeds exactly the careers, levels, pay and promotion prices of CAREERS', () => {
    const seed = [...seedMigration.matchAll(/\('(\w+)', (\d), (\d+), (\d+|null)\)/g)].map(
      (match) => ({
        id: match[1],
        level: Number(match[2]),
        netMonthCoins: Number(match[3]),
        // Later migrations turn the seeded seconds into months, and the months into gems.
        promotionGems: match[4] === 'null' ? null : (Number(match[4]) / GAME_MONTH_SECONDS) * 10,
      }),
    );
    const expected = CAREERS.flatMap((career) =>
      career.levels.map(({ level, netMonthCoins, promotionGems }) => ({
        id: career.id,
        level,
        netMonthCoins,
        promotionGems,
      })),
    );
    expect(seed).toEqual(expected);
    expect(monthsMigration).toContain(`promotion_seconds / ${GAME_MONTH_SECONDS};`);
    expect(migration).toContain('promotion_gems = promotion_months * 10;');
  });

  it('uses the same durations in work_settle', () => {
    expect(migration).toContain(`v_month_seconds constant integer := ${GAME_MONTH_SECONDS};`);
    expect(migration).toContain(
      `v_max_absence_seconds constant integer := ${MAX_ABSENCE_SECONDS};`,
    );
  });
});

describe('careers', () => {
  it('covers every id with five levels whose pay always rises', () => {
    expect(CAREERS.map((career) => career.id)).toEqual([...CAREER_IDS]);
    for (const career of CAREERS) {
      expect(career.levels.map((entry) => entry.level)).toEqual([...JOB_LEVELS]);
      career.levels.forEach((entry, index) => {
        const previous = career.levels[index - 1];
        if (previous) expect(entry.netMonthCoins).toBeGreaterThan(previous.netMonthCoins);
        expect(entry.promotionGems === null).toBe(index === career.levels.length - 1);
      });
    }
  });

  it('never pays less than the 2026 minimum wage (about 1,330 EUR net in 12 payments)', () => {
    for (const career of CAREERS) {
      expect(career.levels[0]!.netMonthCoins).toBeGreaterThanOrEqual(133_000);
    }
  });

  it('completes at most one month per absence, as work_settle assumes', () => {
    expect(MAX_ABSENCE_SECONDS).toBeLessThan(GAME_MONTH_SECONDS);
  });

  it('names every career and position in both languages', () => {
    for (const locale of ['es', 'en'] as const) {
      for (const career of CAREERS) {
        expect(translations[locale][career.nameKey]).toBeTruthy();
        for (const entry of career.levels) {
          expect(translations[locale][entry.titleKey]).toBeTruthy();
        }
      }
    }
  });

  it('looks careers and levels up', () => {
    expect(isCareerId('health')).toBe(true);
    expect(isCareerId('piracy')).toBe(false);
    expect(getJobLevel('hospitality', 1)?.netMonthCoins).toBe(150_000);
    expect(getJobLevel('hospitality', 6)).toBeUndefined();
  });
});

describe('formatMoney', () => {
  /** Intl separates the amount and the sign with a non-breaking space. */
  const plain = (text: string) => text.replace(/\s/g, ' ');

  it('writes euros in the locale and drops empty cents', () => {
    expect(plain(formatMoney(160, 'es'))).toBe('1,60 €');
    expect(plain(formatMoney(200_000, 'es'))).toBe('2000 €');
    expect(plain(formatMoney(12_345_678, 'es'))).toBe('123.456,78 €');
    expect(formatMoney(160, 'en')).toBe('€1.60');
    expect(formatMoney(0, 'en')).toBe('€0');
  });
});
