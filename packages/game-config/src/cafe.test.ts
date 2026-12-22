import { describe, expect, it } from 'vitest';
// The database seed is the price authority; this test reads it as text.
import migration from '../../../supabase/migrations/20261215000100_cafe_drinks.sql?raw';
import needsMigration from '../../../supabase/migrations/20261216000100_character_needs_and_cafe_food.sql?raw';
import euroPrices from '../../../supabase/migrations/20261220000100_euro_economy.sql?raw';
import { translations } from './i18n';
import {
  CAFE_IDS,
  CAFE_NAME_KEYS,
  CONSUMABLE_HOLD_MS,
  CONSUMABLE_RESTORE,
  DRINKS,
  DRINK_IDS,
  FOODS,
  FOOD_IDS,
  getDrink,
  getFood,
  isCafeId,
} from './cafe';

function parseSeed(sql: string, table = 'cafe_drinks'): { id: string; priceCoins: number }[] {
  const block = new RegExp(
    `insert into public\\.${table} \\(id, price_coins\\) values([\\s\\S]*?);`,
  ).exec(sql);
  if (!block?.[1]) throw new Error(`${table} seed insert not found in the migration`);
  // The TASK-071 migration replaced the seeded prices with euro cents.
  return [...block[1].matchAll(/\('([^']+)',\s*(\d+)\)/g)].map((match) => ({
    id: match[1]!,
    priceCoins: Number(new RegExp(`\\('${match[1]}', (\\d+)\\)`).exec(euroPrices)?.[1]),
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
      expect(drink.priceCoins).toBeLessThanOrEqual(1000);
      expect(translations.es[drink.nameKey]).toBeTruthy();
      expect(translations.en[drink.nameKey]).toBeTruthy();
    }
    for (const id of CAFE_IDS) {
      expect(translations.es[CAFE_NAME_KEYS[id]]).toBeTruthy();
      expect(translations.en[CAFE_NAME_KEYS[id]]).toBeTruthy();
    }
  });
});

describe('café food and consumption (TASK-055)', () => {
  it('seeds exactly the ids and prices of FOODS', () => {
    const seed = parseSeed(needsMigration, 'cafe_foods');
    expect(seed.map((row) => row.id).sort()).toEqual([...FOOD_IDS].sort());
    for (const row of seed) {
      expect(getFood(row.id)?.priceCoins, row.id).toBe(row.priceCoins);
    }
  });

  it('uses the same hold window in the database as in the game', () => {
    const match = /v_hold interval := interval '(\d+) seconds'/.exec(needsMigration);
    expect(Number(match?.[1]) * 1000).toBe(CONSUMABLE_HOLD_MS);
  });

  it('constrains food orders to the known cafés', () => {
    const match = /constraint food_orders_cafe_id_check check \(cafe_id in \(([^)]*)\)\)/.exec(
      needsMigration,
    );
    const ids = [...(match?.[1] ?? '').matchAll(/'([^']+)'/g)].map((entry) => entry[1]);
    expect(ids).toEqual([...CAFE_IDS]);
  });

  it('names every food in both languages and keeps ids distinct from drinks', () => {
    for (const food of FOODS) {
      expect(food.priceCoins).toBeGreaterThan(0);
      expect(food.priceCoins).toBeLessThanOrEqual(1000);
      expect(translations.es[food.nameKey]).toBeTruthy();
      expect(translations.en[food.nameKey]).toBeTruthy();
      expect((DRINK_IDS as readonly string[]).includes(food.id)).toBe(false);
    }
  });

  it('restores the configured need per consumable kind', () => {
    expect(CONSUMABLE_RESTORE.drink).toEqual({ need: 'thirst', amount: 40 });
    expect(CONSUMABLE_RESTORE.food).toEqual({ need: 'hunger', amount: 35 });
  });
});
