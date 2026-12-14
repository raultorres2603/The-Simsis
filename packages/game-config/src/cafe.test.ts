import { describe, expect, it } from 'vitest';
// The database seed is the price authority; this test reads it as text.
import migration from '../../../supabase/migrations/20261215000100_cafe_drinks.sql?raw';
import { translations } from './i18n';
import { CAFE_IDS, CAFE_NAME_KEYS, DRINKS, DRINK_IDS, getDrink, isCafeId } from './cafe';

function parseSeed(sql: string): { id: string; priceCoins: number }[] {
  const block = /insert into public\.cafe_drinks \(id, price_coins\) values([\s\S]*?);/.exec(sql);
  if (!block?.[1]) throw new Error('cafe_drinks seed insert not found in the migration');
  return [...block[1].matchAll(/\('([^']+)',\s*(\d+)\)/g)].map((match) => ({
    id: match[1]!,
    priceCoins: Number(match[2]),
  }));
}

describe('café menu ↔ migration seed', () => {
  it('seeds exactly the ids and prices of DRINKS', () => {
    const seed = parseSeed(migration);
    expect(seed.map((row) => row.id).sort()).toEqual([...DRINK_IDS].sort());
    for (const row of seed) {
      expect(getDrink(row.id)?.priceCoins, row.id).toBe(row.priceCoins);
    }
  });

  it('constrains orders to the café ids the game knows', () => {
    const match = /constraint drink_orders_cafe_id_check check \(cafe_id in \(([^)]*)\)\)/.exec(
      migration,
    );
    const ids = [...(match?.[1] ?? '').matchAll(/'([^']+)'/g)].map((entry) => entry[1]);
    expect(ids).toEqual([...CAFE_IDS]);
    expect(isCafeId('mercat')).toBe(true);
    expect(isCafeId('plaza')).toBe(false);
  });

  it('keeps prices small and every drink named in both languages', () => {
    for (const drink of DRINKS) {
      expect(drink.priceCoins).toBeGreaterThan(0);
      expect(drink.priceCoins).toBeLessThanOrEqual(100);
      expect(translations.es[drink.nameKey]).toBeTruthy();
      expect(translations.en[drink.nameKey]).toBeTruthy();
    }
    for (const id of CAFE_IDS) {
      expect(translations.es[CAFE_NAME_KEYS[id]]).toBeTruthy();
      expect(translations.en[CAFE_NAME_KEYS[id]]).toBeTruthy();
    }
  });
});
