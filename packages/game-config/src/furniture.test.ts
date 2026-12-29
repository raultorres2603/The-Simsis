import { describe, expect, it } from 'vitest';
import migration from '../../../supabase/migrations/20261225000100_home_editor.sql?raw';
import terraceMigration from '../../../supabase/migrations/20261231000100_playable_terraces.sql?raw';
import assemblyMigration from '../../../supabase/migrations/20261230000100_furniture_assembly.sql?raw';
import bathroomMigration from '../../../supabase/migrations/20270102000100_bathroom_needs.sql?raw';
import {
  ASSEMBLY_MIN_COINS,
  ASSEMBLY_PERCENT,
  FURNITURE,
  FURNITURE_CATEGORIES,
  HOME_CELL,
  MAX_HOME_ITEMS,
  RESALE_PERCENT,
  assemblyCoins,
  assemblySteps,
  getFurniture,
  resaleValue,
} from './furniture';
import { translations } from './i18n';
import { SEATING_DEFINITIONS, STARTER_HOME_ITEMS } from './worlds';

/** The rows between a line that contains `from` and the next one that starts with `to`. */
function rows(from: string, to: string, sql: string = migration): string[] {
  const start = sql.indexOf(from);
  const text = sql.slice(start, sql.indexOf(to, start));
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

describe('assembly (TASK-084)', () => {
  const steps = (sku: string) => assemblySteps(getFurniture(sku)!);

  it('has the steps the owner approved, and none for what comes whole', () => {
    expect(steps('dining-chair')).toBe(6);
    expect([steps('coffee-table'), steps('sofa-grey')]).toEqual([8, 8]);
    expect(steps('bookshelf')).toBe(10);
    expect([steps('bed-single'), steps('bed-double')]).toEqual([14, 14]);
    expect(steps('wardrobe')).toBe(20);
    for (const piece of FURNITURE) {
      const isWhole =
        piece.category === 'appliances' || piece.layer !== 'floor' || piece.sku === 'plant';
      if (isWhole) expect(assemblySteps(piece), piece.sku).toBe(0);
    }
  });

  it('costs 15 % of the price, 10 € at least, and nothing for what comes whole', () => {
    const fee = (sku: string) => assemblyCoins(getFurniture(sku)!);
    expect(fee('sofa-grey')).toBe(6_735);
    expect(fee('wardrobe')).toBe(4_485);
    expect(fee('coffee-table')).toBe(1_349);
    expect(fee('dining-chair')).toBe(1_000);
    expect(fee('fridge-white')).toBe(0);
  });

  it('comes in a box that fits in the place of the piece', () => {
    for (const { sku, assembly, width, depth } of FURNITURE) {
      if (!assembly) continue;
      const [across, , deep] = assembly.box;
      expect(across, sku).toBeLessThanOrEqual(width * HOME_CELL);
      expect(deep, sku).toBeLessThanOrEqual(depth * HOME_CELL);
    }
  });
});

describe('the migrations', () => {
  it('have the same products, prices and steps', () => {
    const insert = 'insert into public.furniture_items';
    const all = [migration, assemblyMigration, bathroomMigration];
    expect(all.flatMap((sql) => rows(insert, ';', sql)).sort()).toEqual(
      FURNITURE.map((piece) => `${piece.sku}', ${piece.priceCoins}`).sort(),
    );
    expect(rows('from (values', 'as s (sku', assemblyMigration)).toEqual(
      FURNITURE.filter((piece) => piece.assembly).map(
        (piece) => `${piece.sku}', ${assemblySteps(piece)}`,
      ),
    );
  });

  it('charge the same for the assembly', () => {
    expect(assemblyMigration).toContain(
      `greatest(${ASSEMBLY_MIN_COINS}, (p_price_coins::bigint * ${ASSEMBLY_PERCENT} + 50) / 100)`,
    );
  });

  it('leave the same furniture in every flat', () => {
    expect(rows('from (values', 'as s (sku', terraceMigration)).toEqual(
      STARTER_HOME_ITEMS.map(({ sku, at }) => `${sku}', ${at!.x}, ${at!.z}, ${at!.rotation}`),
    );
  });

  it('have the same resale share and piece limit', () => {
    for (const sql of [migration, assemblyMigration]) {
      expect(sql).toContain(`v_resale_percent constant integer := ${RESALE_PERCENT};`);
      expect(sql).toContain(`v_max_items constant integer := ${MAX_HOME_ITEMS};`);
    }
  });
});
