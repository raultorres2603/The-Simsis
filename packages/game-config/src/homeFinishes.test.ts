import { describe, expect, it } from 'vitest';
import works from '../../../supabase/migrations/20261226000100_home_structure.sql?raw';
import withoutCeilings from '../../../supabase/migrations/20261227000100_flats_without_ceilings.sql?raw';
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

describe('the migrations', () => {
  it('have the same prices', () => {
    const start = works.indexOf('insert into public.home_works');
    const rows = works.slice(start, works.indexOf(';', start));
    const prices = [...rows.matchAll(/\('(\w+)', '(.+?)', (\d+)\)/g)].map((row) => row.slice(1));
    expect(withoutCeilings).toContain("delete from public.home_works where surface = 'ceiling'");
    expect(prices.filter(([surface]) => surface !== 'ceiling')).toEqual([
      ...Object.entries(WORK_PRICES).map(([work, coins]) => ['work', work, String(coins)]),
      ...FINISHES.map(({ surface, code, priceCoins }) => [surface, code, String(priceCoins)]),
    ]);
  });

  it('measure and paint as the game does', () => {
    expect(withoutCeilings).toContain(
      `case n.surface when 'wall' then ${FINISH_UNIT_AREA.wall * 2} else ${FINISH_UNIT_AREA.floor * 2} end`,
    );
    expect(withoutCeilings).toContain(
      `c.surface = 'wall' and c.was = '.' and c.now = '${NEW_WALL_FINISH}'`,
    );
  });
});
