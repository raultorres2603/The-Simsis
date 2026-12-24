import { describe, expect, it } from 'vitest';
import migration from '../../../supabase/migrations/20261226000100_home_structure.sql?raw';
import {
  FINISHES,
  FINISH_KINDS,
  FINISH_SURFACES,
  FINISH_UNIT_AREA,
  NEW_WALL_FINISH,
  WORK_PRICES,
  finishKindKey,
  finishVariantKey,
  finishesOf,
  getFinish,
} from './homeFinishes';
import { translations } from './i18n';

describe('the finishes', () => {
  it('have one code each within their surface, that can be written in a layer', () => {
    for (const surface of FINISH_SURFACES) {
      const codes = FINISHES.filter((finish) => finish.surface === surface).map((f) => f.code);
      expect(new Set(codes).size, surface).toBe(codes.length);
      for (const code of codes) expect(code, surface).toMatch(/^[^\d.'"\\\s]$/);
      expect(getFinish(surface, codes[0]!)?.surface).toBe(surface);
    }
  });

  it('cover every kind, with a name in both languages', () => {
    for (const surface of FINISH_SURFACES) {
      for (const kind of FINISH_KINDS[surface]) {
        expect(finishesOf(kind).length, kind).toBeGreaterThan(0);
      }
    }
    for (const finish of FINISHES) {
      for (const key of [finishKindKey(finish.kind), finishVariantKey(finish)]) {
        expect(translations.es[key], key).toBeTruthy();
        expect(translations.en[key], key).toBeTruthy();
      }
    }
  });
});

describe('the migration', () => {
  it('has the same prices', () => {
    const start = migration.indexOf('insert into public.home_works');
    const rows = migration.slice(start, migration.indexOf(';', start));
    expect([...rows.matchAll(/\('(\w+)', '(.+?)', (\d+)\)/g)].map((row) => row.slice(1))).toEqual([
      ...Object.entries(WORK_PRICES).map(([work, coins]) => ['work', work, String(coins)]),
      ...FINISHES.map(({ surface, code, priceCoins }) => [surface, code, String(priceCoins)]),
    ]);
  });

  it('measures and paints as the game does', () => {
    expect(migration).toContain(
      `case n.surface when 'wall' then ${FINISH_UNIT_AREA.wall * 2} else ${FINISH_UNIT_AREA.floor * 2} end`,
    );
    expect(migration).toContain(
      `c.surface = 'wall' and c.was = '.' and c.now = '${NEW_WALL_FINISH}'`,
    );
  });
});
