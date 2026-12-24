import { describe, expect, it } from 'vitest';
import migration from '../../../supabase/migrations/20261225000100_home_editor.sql?raw';
import {
  FURNITURE,
  FURNITURE_CATEGORIES,
  HOME_CELL,
  MAX_HOME_ITEMS,
  RESALE_PERCENT,
  resaleValue,
} from './furniture';
import { translations } from './i18n';
import { SEATING_DEFINITIONS, STARTER_HOME_ITEMS } from './worlds';

/** The rows between a line that contains `from` and the next one that starts with `to`. */
function rows(from: string, to: string): string[] {
  const start = migration.indexOf(from);
  const text = migration.slice(start, migration.indexOf(to, start));
  return [...text.matchAll(/\('([^)]*)\)/g)].map((match) => match[1]!);
}

describe('furniture catalog', () => {
  it('has unique products in every category, with a name in both languages', () => {
    expect(new Set(FURNITURE.map((piece) => piece.sku)).size).toBe(FURNITURE.length);
    expect(new Set(FURNITURE.map((piece) => piece.category))).toEqual(
      new Set(FURNITURE_CATEGORIES),
    );
    for (const { nameKey } of FURNITURE) {
      expect(translations.es[nameKey], nameKey).toBeTruthy();
      expect(translations.en[nameKey], nameKey).toBeTruthy();
    }
  });

  it('draws every piece inside its cells', () => {
    for (const { sku, model, width, depth } of FURNITURE) {
      const [halfX, halfZ] =
        'fixture' in model
          ? [model.halfX, model.halfZ]
          : [
              SEATING_DEFINITIONS[model.seating].halfWidth,
              SEATING_DEFINITIONS[model.seating].halfDepth,
            ];
      expect(halfX * 2, `${sku} width`).toBeLessThanOrEqual(width * HOME_CELL + 1e-9);
      expect(halfZ * 2, `${sku} depth`).toBeLessThanOrEqual(depth * HOME_CELL + 1e-9);
    }
  });

  it('gives back 95 % of the price paid, rounded down, and nothing for a landlord’s piece', () => {
    expect(resaleValue(44_900)).toBe(42_655);
    expect(resaleValue(8_995)).toBe(8_545);
    expect(resaleValue(null)).toBeNull();
  });
});

describe('the migration', () => {
  it('has the same products and prices', () => {
    expect(rows('insert into public.furniture_items', ';')).toEqual(
      FURNITURE.map((piece) => `${piece.sku}', ${piece.priceCoins}`),
    );
  });

  it('leaves the same furniture in every flat', () => {
    expect(rows('from (values', 'as s (sku')).toEqual(
      STARTER_HOME_ITEMS.map(({ sku, at }) => `${sku}', ${at!.x}, ${at!.z}, ${at!.rotation}`),
    );
  });

  it('has the same resale share and piece limit', () => {
    expect(migration).toContain(`v_resale_percent constant integer := ${RESALE_PERCENT};`);
    expect(migration).toContain(`v_max_items constant integer := ${MAX_HOME_ITEMS};`);
  });
});
