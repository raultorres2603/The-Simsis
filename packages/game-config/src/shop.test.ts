import { describe, expect, it } from 'vitest';
// The database seed is the price authority; this test reads it as text.
// If a later migration changes the catalog, extend this test to read it too.
import firstCatalog from '../../../supabase/migrations/20261213000100_shop_catalog_and_purchases.sql?raw';
import wardrobeSlots from '../../../supabase/migrations/20261218000100_makehuman_wardrobe_slots.sql?raw';
import makeHumanCatalog from '../../../supabase/migrations/20261218000200_makehuman_catalog.sql?raw';
import wardrobeExpansion from '../../../supabase/migrations/20261218000300_makehuman_wardrobe_expansion.sql?raw';
import wardrobeAudit from '../../../supabase/migrations/20261218000400_makehuman_wardrobe_audit.sql?raw';
import wardrobeSize from '../../../supabase/migrations/20261219000100_makehuman_wardrobe_size.sql?raw';
import euroPrices from '../../../supabase/migrations/20261220000100_euro_economy.sql?raw';
import { STARTING_COINS } from './gameplay';
import { translations } from './i18n';
import {
  COSMETIC_SLOTS,
  EMPTY_EQUIPMENT,
  MAX_CART_ITEMS,
  MAX_ITEM_PRICE_COINS,
  MIN_ITEM_PRICE_COINS,
  SHOP_IDS,
  SHOP_ITEMS,
  SHOP_NAME_KEYS,
  cartTotal,
  getShopItem,
  isCosmeticSlot,
  isShopId,
  shopItemsFor,
  catalogEquipment,
  sameEquipment,
} from './shop';

interface SeedRow {
  id: string;
  shopId: string;
  slot: string;
  priceCoins: number;
}

function parseSeed(sql: string): SeedRow[] {
  const block =
    /insert into public\.shop_items \(id, shop_id, slot, price_coins\) values([\s\S]*?);/.exec(sql);
  if (!block?.[1]) throw new Error('shop_items seed insert not found in the migration');

  return [...block[1].matchAll(/\('([^']+)',\s*'([^']+)',\s*'([^']+)',\s*(\d+)\)/g)].map(
    (match) => ({
      id: match[1]!,
      shopId: match[2]!,
      slot: match[3]!,
      priceCoins: Number(match[4]),
    }),
  );
}

/** The TASK-071 migration replaces every price; ids, shops and slots stay as seeded. */
const euros = new Map(
  [...euroPrices.matchAll(/\('([^']+)', (\d+)\)/g)].map((row) => [row[1]!, Number(row[2])]),
);

function parseCheckList(sql: string, constraint: string): string[] {
  const match = new RegExp(`constraint ${constraint}\\s+check \\(\\w+ in \\(([^)]*)\\)\\)`).exec(
    sql,
  );
  if (!match?.[1]) throw new Error(`${constraint} not found in the migration`);
  return [...match[1].matchAll(/'([^']+)'/g)].map((entry) => entry[1]!);
}

describe('shop catalog ↔ migration seed', () => {
  const seed = [
    ...parseSeed(firstCatalog),
    ...parseSeed(makeHumanCatalog),
    ...parseSeed(wardrobeExpansion),
    ...parseSeed(wardrobeAudit),
    ...parseSeed(wardrobeSize),
  ].map((row) => ({ ...row, priceCoins: euros.get(row.id) }));

  it('seeds exactly the ids, shops, slots and prices of SHOP_ITEMS', () => {
    const expected = SHOP_ITEMS.map(({ id, shopId, slot, priceCoins }) => ({
      id,
      shopId,
      slot,
      priceCoins,
    }));
    expect([...seed].sort((a, b) => a.id.localeCompare(b.id))).toEqual(
      [...expected].sort((a, b) => a.id.localeCompare(b.id)),
    );
  });

  it('keeps the SQL check lists equal to SHOP_IDS and COSMETIC_SLOTS', () => {
    expect(parseCheckList(firstCatalog, 'shop_items_shop_id_check')).toEqual([...SHOP_IDS]);
    expect(parseCheckList(wardrobeSlots, 'shop_items_slot_check')).toEqual([...COSMETIC_SLOTS]);
  });

  it('keeps the SQL cart size limit equal to MAX_CART_ITEMS', () => {
    expect(wardrobeSlots).toContain(`if v_count > ${MAX_CART_ITEMS} then`);
  });
});

describe('shop catalog shape', () => {
  it('keeps the original and expanded shop items unique and priced within the euro band', () => {
    expect(parseSeed(firstCatalog)).toHaveLength(30);
    expect(parseSeed(makeHumanCatalog)).toHaveLength(288);
    expect(parseSeed(wardrobeExpansion)).toHaveLength(12);
    expect(parseSeed(wardrobeAudit)).toHaveLength(50);
    expect(parseSeed(wardrobeSize)).toHaveLength(22);
    expect(SHOP_ITEMS).toHaveLength(402);
    expect(new Set(SHOP_ITEMS.map((entry) => entry.id)).size).toBe(SHOP_ITEMS.length);
    for (const entry of SHOP_ITEMS) {
      expect(Number.isInteger(entry.priceCoins)).toBe(true);
      expect(entry.priceCoins).toBeGreaterThanOrEqual(MIN_ITEM_PRICE_COINS);
      expect(entry.priceCoins).toBeLessThanOrEqual(MAX_ITEM_PRICE_COINS);
    }
  });

  it('uses <slot>.<shop>.<name> ids that agree with the item fields', () => {
    for (const entry of SHOP_ITEMS) {
      expect(entry.id).toMatch(/^[a-zA-Z]+\.[a-z]+\.[a-z0-9]+(-[a-z0-9]+)*$/);
      const [slot, shop] = entry.id.split('.');
      expect(slot).toBe(entry.slot);
      expect(shop).toBe(entry.shopId.toLowerCase());
    }
  });

  it('keeps categories consistent with slots and the barber to hair slots', () => {
    for (const entry of SHOP_ITEMS) {
      const expected = ['top', 'bottom', 'shoes'].includes(entry.slot)
        ? 'clothing'
        : ['head', 'face', 'bag', 'neck', 'ears', 'hands'].includes(entry.slot)
          ? 'accessory'
          : 'hair';
      expect(entry.category).toBe(expected);
      expect(entry.shopId === 'barber').toBe(entry.category === 'hair');
    }
  });

  it('gives every shop at least one item and the barber both colours and styles', () => {
    for (const shopId of SHOP_IDS) expect(shopItemsFor(shopId).length).toBeGreaterThanOrEqual(6);
    const barberSlots = new Set(shopItemsFor('barber').map((entry) => entry.slot));
    expect(barberSlots).toEqual(new Set(['hairColor', 'hairStyle']));
  });

  it('lets a fresh account afford at least three items', () => {
    const cheapest = SHOP_ITEMS.map((entry) => entry.priceCoins).sort((a, b) => a - b);
    expect(cheapest[0]! + cheapest[1]! + cheapest[2]!).toBeLessThanOrEqual(STARTING_COINS);
  });

  it('translates every shop and item name in both locales', () => {
    for (const locale of ['es', 'en'] as const) {
      for (const key of Object.values(SHOP_NAME_KEYS)) {
        expect(translations[locale][key].length).toBeGreaterThan(0);
      }
      for (const entry of SHOP_ITEMS) {
        expect(translations[locale][entry.nameKey].length).toBeGreaterThan(0);
        expect(entry.nameKey).toBe(`shop.item.${entry.id}`);
      }
    }
  });

  it('uses invented brands only: no real trademark in ids, names or the seed', () => {
    const realBrands = [
      'nike',
      'adidas',
      'puma',
      'reebok',
      'zara',
      'gucci',
      'prada',
      'levi',
      'converse',
      'vans',
      'gap',
      'uniqlo',
      'lacoste',
      'supreme',
      'champion',
      'carhartt',
      'fila',
      'diesel',
      'balenciaga',
      'versace',
      'chanel',
      'hermes',
      'rayban',
      'ray-ban',
      'oakley',
      'under armour',
      'new balance',
      'north face',
      'h&m',
    ];
    const haystacks = [
      firstCatalog.toLowerCase(),
      makeHumanCatalog.toLowerCase(),
      ...SHOP_ITEMS.map((entry) => entry.id.toLowerCase()),
      ...(['es', 'en'] as const).flatMap((locale) => [
        ...Object.values(SHOP_NAME_KEYS).map((key) => translations[locale][key].toLowerCase()),
        ...SHOP_ITEMS.map((entry) => translations[locale][entry.nameKey].toLowerCase()),
      ]),
    ];
    for (const brand of realBrands) {
      const pattern = new RegExp(
        `(^|[^a-z])${brand.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}($|[^a-z])`,
      );
      for (const text of haystacks) expect(text, `real brand "${brand}"`).not.toMatch(pattern);
    }
  });
});

describe('shop helpers', () => {
  it('looks items and slots up and totals a cart', () => {
    const tee = getShopItem('top.kinetik.track-tee');
    expect(tee?.priceCoins).toBe(2195);
    expect(getShopItem('top.nope.nothing')).toBeUndefined();
    expect(isShopId('barber')).toBe(true);
    expect(isShopId('nope')).toBe(false);
    expect(isCosmeticSlot('hairStyle')).toBe(true);
    expect(isCosmeticSlot('hair_style')).toBe(false);
    expect(cartTotal(['top.kinetik.track-tee', 'bag.kinetik.gym-sack'])).toBe(3490);
    expect(cartTotal([])).toBe(0);
  });

  it('starts with an empty outfit for every slot', () => {
    expect(Object.keys(EMPTY_EQUIPMENT).sort()).toEqual([...COSMETIC_SLOTS].sort());
    expect(Object.values(EMPTY_EQUIPMENT).every((value) => value === null)).toBe(true);
  });
});

describe('equipment helpers (TASK-060)', () => {
  it('keeps only catalog ids in their own slot', () => {
    const cleaned = catalogEquipment({
      top: 'top.ateliernorte.linen-shirt',
      head: 'top.ateliernorte.linen-shirt',
      bag: 'bag.nowhere.sack',
      shoes: 7,
      extra: 'x',
    });
    expect(cleaned).toEqual({ ...EMPTY_EQUIPMENT, top: 'top.ateliernorte.linen-shirt' });
    expect(catalogEquipment(null)).toEqual(EMPTY_EQUIPMENT);
  });

  it('compares equipment slot by slot', () => {
    const worn = { ...EMPTY_EQUIPMENT, head: 'head.olastreet.bucket-hat' };
    expect(sameEquipment(worn, { ...worn })).toBe(true);
    expect(sameEquipment(worn, EMPTY_EQUIPMENT)).toBe(false);
    expect(sameEquipment(undefined, EMPTY_EQUIPMENT)).toBe(true);
  });
});
