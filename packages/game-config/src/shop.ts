import type { MessageKey } from './i18n';
import { MAKEHUMAN_ITEMS } from './makehumanItems';

/**
 * Shopping Center catalog (TASK-040 slice 40A).
 *
 * The database seeds in `supabase/migrations/20261213000100_shop_catalog_and_purchases.sql`
 * and `20261218000200_makehuman_catalog.sql` are the price authority. These prices are display copy only; `shop.test.ts`
 * parses both seeds and fails when ids, slots, shops or prices differ.
 * Brand names are invented. Do not add a real trademark or logo.
 */
export const SHOP_IDS = ['kinetik', 'strideLab', 'atelierNorte', 'olaStreet', 'barber'] as const;
export type ShopId = (typeof SHOP_IDS)[number];

export const COSMETIC_SLOTS = [
  'top',
  'bottom',
  'shoes',
  'head',
  'face',
  'bag',
  'neck',
  'ears',
  'hands',
  'hairColor',
  'hairStyle',
] as const;
export type CosmeticSlot = (typeof COSMETIC_SLOTS)[number];

export type ShopCategory = 'clothing' | 'accessory' | 'hair';

export interface ShopItem {
  /** Stable closed-set id `<slot>.<shop>.<name>`; never a path. */
  id: string;
  shopId: ShopId;
  slot: CosmeticSlot;
  category: ShopCategory;
  /** Display copy only. The database price is authoritative. */
  priceCoins: number;
  nameKey: MessageKey;
  /** A dress or suit: it sits in `top` and also takes the place of the `bottom` item. */
  onePiece?: true;
}

/** Item ids by slot; `null` means the slot shows the default appearance. */
export type Equipment = Record<CosmeticSlot, string | null>;

/** One receipt may carry at most this many items. Mirrors `purchase_items` in SQL. */
export const MAX_CART_ITEMS = 10;
export const MIN_ITEM_PRICE_COINS = 250;
export const MAX_ITEM_PRICE_COINS = 169_000;

export const SHOP_NAME_KEYS: Record<ShopId, MessageKey> = {
  kinetik: 'shop.name.kinetik',
  strideLab: 'shop.name.strideLab',
  atelierNorte: 'shop.name.atelierNorte',
  olaStreet: 'shop.name.olaStreet',
  barber: 'shop.name.barber',
};

export const EMPTY_EQUIPMENT: Readonly<Equipment> = Object.freeze({
  top: null,
  bottom: null,
  shoes: null,
  head: null,
  face: null,
  bag: null,
  neck: null,
  ears: null,
  hands: null,
  hairColor: null,
  hairStyle: null,
});

function item(
  id: string,
  shopId: ShopId,
  slot: CosmeticSlot,
  category: ShopCategory,
  priceCoins: number,
  nameKey: MessageKey,
): ShopItem {
  return { id, shopId, slot, category, priceCoins, nameKey };
}

export const SHOP_ITEMS: readonly ShopItem[] = [
  item(
    'top.kinetik.track-tee',
    'kinetik',
    'top',
    'clothing',
    2195,
    'shop.item.top.kinetik.track-tee',
  ),
  item(
    'top.kinetik.zip-hoodie',
    'kinetik',
    'top',
    'clothing',
    5095,
    'shop.item.top.kinetik.zip-hoodie',
  ),
  item(
    'bottom.kinetik.sprint-shorts',
    'kinetik',
    'bottom',
    'clothing',
    1695,
    'shop.item.bottom.kinetik.sprint-shorts',
  ),
  item(
    'shoes.kinetik.pulse-runners',
    'kinetik',
    'shoes',
    'clothing',
    6595,
    'shop.item.shoes.kinetik.pulse-runners',
  ),
  item(
    'head.kinetik.sport-cap',
    'kinetik',
    'head',
    'accessory',
    995,
    'shop.item.head.kinetik.sport-cap',
  ),
  item(
    'bag.kinetik.gym-sack',
    'kinetik',
    'bag',
    'accessory',
    1295,
    'shop.item.bag.kinetik.gym-sack',
  ),
  item(
    'shoes.stridelab.canvas-lows',
    'strideLab',
    'shoes',
    'clothing',
    2695,
    'shop.item.shoes.stridelab.canvas-lows',
  ),
  item(
    'shoes.stridelab.trail-boots',
    'strideLab',
    'shoes',
    'clothing',
    8195,
    'shop.item.shoes.stridelab.trail-boots',
  ),
  item(
    'shoes.stridelab.neon-kicks',
    'strideLab',
    'shoes',
    'clothing',
    4395,
    'shop.item.shoes.stridelab.neon-kicks',
  ),
  item(
    'bag.stridelab.crossbody',
    'strideLab',
    'bag',
    'accessory',
    3195,
    'shop.item.bag.stridelab.crossbody',
  ),
  item(
    'face.stridelab.round-specs',
    'strideLab',
    'face',
    'accessory',
    1695,
    'shop.item.face.stridelab.round-specs',
  ),
  item(
    'head.stridelab.knit-beanie',
    'strideLab',
    'head',
    'accessory',
    795,
    'shop.item.head.stridelab.knit-beanie',
  ),
  item(
    'top.ateliernorte.linen-shirt',
    'atelierNorte',
    'top',
    'clothing',
    4395,
    'shop.item.top.ateliernorte.linen-shirt',
  ),
  item(
    'top.ateliernorte.wool-sweater',
    'atelierNorte',
    'top',
    'clothing',
    7395,
    'shop.item.top.ateliernorte.wool-sweater',
  ),
  item(
    'bottom.ateliernorte.tailored-trousers',
    'atelierNorte',
    'bottom',
    'clothing',
    5795,
    'shop.item.bottom.ateliernorte.tailored-trousers',
  ),
  item(
    'bottom.ateliernorte.pleated-skirt',
    'atelierNorte',
    'bottom',
    'clothing',
    5095,
    'shop.item.bottom.ateliernorte.pleated-skirt',
  ),
  item(
    'head.ateliernorte.felt-hat',
    'atelierNorte',
    'head',
    'accessory',
    3795,
    'shop.item.head.ateliernorte.felt-hat',
  ),
  item(
    'bag.ateliernorte.leather-satchel',
    'atelierNorte',
    'bag',
    'accessory',
    10095,
    'shop.item.bag.ateliernorte.leather-satchel',
  ),
  item(
    'top.olastreet.graffiti-tee',
    'olaStreet',
    'top',
    'clothing',
    1595,
    'shop.item.top.olastreet.graffiti-tee',
  ),
  item(
    'top.olastreet.varsity-jacket',
    'olaStreet',
    'top',
    'clothing',
    9095,
    'shop.item.top.olastreet.varsity-jacket',
  ),
  item(
    'bottom.olastreet.cargo-pants',
    'olaStreet',
    'bottom',
    'clothing',
    3495,
    'shop.item.bottom.olastreet.cargo-pants',
  ),
  item(
    'face.olastreet.mirror-shades',
    'olaStreet',
    'face',
    'accessory',
    2195,
    'shop.item.face.olastreet.mirror-shades',
  ),
  item(
    'head.olastreet.bucket-hat',
    'olaStreet',
    'head',
    'accessory',
    1095,
    'shop.item.head.olastreet.bucket-hat',
  ),
  item(
    'bag.olastreet.mini-backpack',
    'olaStreet',
    'bag',
    'accessory',
    2495,
    'shop.item.bag.olastreet.mini-backpack',
  ),
  item(
    'hairColor.barber.copper',
    'barber',
    'hairColor',
    'hair',
    3795,
    'shop.item.hairColor.barber.copper',
  ),
  item(
    'hairColor.barber.platinum',
    'barber',
    'hairColor',
    'hair',
    4995,
    'shop.item.hairColor.barber.platinum',
  ),
  item(
    'hairColor.barber.teal',
    'barber',
    'hairColor',
    'hair',
    6295,
    'shop.item.hairColor.barber.teal',
  ),
  item(
    'hairStyle.barber.crop',
    'barber',
    'hairStyle',
    'hair',
    1695,
    'shop.item.hairStyle.barber.crop',
  ),
  item(
    'hairStyle.barber.quiff',
    'barber',
    'hairStyle',
    'hair',
    3195,
    'shop.item.hairStyle.barber.quiff',
  ),
  item(
    'hairStyle.barber.bun',
    'barber',
    'hairStyle',
    'hair',
    3795,
    'shop.item.hairStyle.barber.bun',
  ),
  ...MAKEHUMAN_ITEMS.map((entry): ShopItem => ({ ...entry, nameKey: `shop.item.${entry.id}` })),
];

const itemsById = new Map<string, ShopItem>(SHOP_ITEMS.map((entry) => [entry.id, entry]));

export function getShopItem(id: string): ShopItem | undefined {
  return itemsById.get(id);
}

/** Keeps only catalog ids in their own slot; everything else becomes `null` (TASK-060). */
export function catalogEquipment(value: unknown): Equipment {
  const out: Equipment = { ...EMPTY_EQUIPMENT };
  if (!value || typeof value !== 'object') return out;
  const record = value as Record<string, unknown>;
  for (const slot of COSMETIC_SLOTS) {
    const id = record[slot];
    if (typeof id === 'string' && getShopItem(id)?.slot === slot) out[slot] = id;
  }
  return out;
}

export function sameEquipment(a: Equipment | undefined, b: Equipment | undefined): boolean {
  return COSMETIC_SLOTS.every((slot) => (a?.[slot] ?? null) === (b?.[slot] ?? null));
}

export function isShopId(value: unknown): value is ShopId {
  return typeof value === 'string' && (SHOP_IDS as readonly string[]).includes(value);
}

export function isCosmeticSlot(value: unknown): value is CosmeticSlot {
  return typeof value === 'string' && (COSMETIC_SLOTS as readonly string[]).includes(value);
}

/** True when this item covers the `bottom` slot too (TASK-062). */
export function isOnePiece(id: string | null | undefined): boolean {
  return id ? getShopItem(id)?.onePiece === true : false;
}

export function shopItemsFor(shopId: ShopId): ShopItem[] {
  return SHOP_ITEMS.filter((entry) => entry.shopId === shopId);
}

/** Sum of display prices; the server recomputes it from its own prices. */
export function cartTotal(itemIds: readonly string[]): number {
  return itemIds.reduce((sum, id) => sum + (itemsById.get(id)?.priceCoins ?? 0), 0);
}
