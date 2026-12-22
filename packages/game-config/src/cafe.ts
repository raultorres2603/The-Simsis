import type { MessageKey } from './i18n';

/**
 * Coffee shops of the shopping center (TASK-041).
 *
 * The database seed in `supabase/migrations/20261215000100_cafe_drinks.sql` is the price
 * authority. These prices are display copy only; `cafe.test.ts` parses the migration seed and
 * fails when ids or prices differ. Names are invented, never a real brand.
 */
export const CAFE_IDS = ['mercat', 'terraza'] as const;
export type CafeId = (typeof CAFE_IDS)[number];

export const CAFE_NAME_KEYS: Record<CafeId, MessageKey> = {
  mercat: 'cafe.name.mercat',
  terraza: 'cafe.name.terraza',
};

export function isCafeId(value: unknown): value is CafeId {
  return typeof value === 'string' && (CAFE_IDS as readonly string[]).includes(value);
}

export const DRINK_IDS = [
  'espresso',
  'cortado',
  'latte',
  'cappuccino',
  'iced-coffee',
  'matcha',
  'hot-chocolate',
  'orange-juice',
] as const;
export type DrinkId = (typeof DRINK_IDS)[number];

export interface DrinkDefinition {
  readonly id: DrinkId;
  /** Display copy only. The database price is authoritative. */
  readonly priceCoins: number;
  readonly nameKey: MessageKey;
  /** Cup look while carried: a hex colour for the liquid and a cup style. */
  readonly liquid: string;
  readonly vessel: 'cup' | 'glass' | 'paper';
  /** Sips needed to empty it (TASK-070). */
  readonly portions: number;
}

function drink(
  id: DrinkId,
  priceCoins: number,
  nameKey: MessageKey,
  liquid: string,
  vessel: DrinkDefinition['vessel'],
  portions: number,
): DrinkDefinition {
  return { id, priceCoins, nameKey, liquid, vessel, portions };
}

export const DRINKS: readonly DrinkDefinition[] = [
  drink('espresso', 160, 'cafe.drink.espresso', '#3b2314', 'cup', 2),
  drink('cortado', 180, 'cafe.drink.cortado', '#6b4630', 'cup', 3),
  drink('latte', 260, 'cafe.drink.latte', '#c9a07a', 'paper', 5),
  drink('cappuccino', 280, 'cafe.drink.cappuccino', '#b88a62', 'cup', 4),
  drink('iced-coffee', 290, 'cafe.drink.iced-coffee', '#5a3a26', 'glass', 5),
  drink('matcha', 450, 'cafe.drink.matcha', '#8fae5a', 'paper', 5),
  drink('hot-chocolate', 320, 'cafe.drink.hot-chocolate', '#4a2c1d', 'cup', 5),
  drink('orange-juice', 380, 'cafe.drink.orange-juice', '#f29f2e', 'glass', 4),
];

const DRINK_BY_ID: ReadonlyMap<string, DrinkDefinition> = new Map(
  DRINKS.map((entry) => [entry.id, entry]),
);

export function getDrink(id: string): DrinkDefinition | undefined {
  return DRINK_BY_ID.get(id);
}

/**
 * How long a bought drink or food stays usable, in milliseconds (TASK-055). The database
 * `consume_order` function uses the same window as an interval; `cafe.test.ts` keeps the two
 * equal. After it, the item disappears from the hand and can no longer be consumed.
 */
export const CONSUMABLE_HOLD_MS = 600_000;

/** How long a bought drink stays in the player's hand, in milliseconds. */
export const DRINK_HOLD_MS = CONSUMABLE_HOLD_MS;

/** Café food (TASK-055). The migration seed is the price authority, as for drinks. */
export const FOOD_IDS = ['sandwich', 'croissant', 'salad'] as const;
export type FoodId = (typeof FOOD_IDS)[number];

export interface FoodDefinition {
  readonly id: FoodId;
  /** Display copy only. The database price is authoritative. */
  readonly priceCoins: number;
  readonly nameKey: MessageKey;
  /** Look while carried: a main and an accent colour and a simple shape. */
  readonly color: string;
  readonly accent: string;
  readonly shape: 'sandwich' | 'croissant' | 'bowl';
  /** Bites needed to finish it (TASK-070). */
  readonly portions: number;
  /** What it is eaten with at a table; a bowl also uses its fork away from one. */
  readonly cutlery: 'none' | 'fork' | 'forkKnife';
}

export const FOODS: readonly FoodDefinition[] = [
  {
    id: 'sandwich',
    priceCoins: 590,
    nameKey: 'cafe.food.sandwich',
    color: '#e3c08a',
    accent: '#6fa34a',
    shape: 'sandwich',
    portions: 5,
    cutlery: 'forkKnife',
  },
  {
    id: 'croissant',
    priceCoins: 180,
    nameKey: 'cafe.food.croissant',
    color: '#d08f3c',
    accent: '#f2c27a',
    shape: 'croissant',
    portions: 2,
    cutlery: 'none',
  },
  {
    id: 'salad',
    priceCoins: 950,
    nameKey: 'cafe.food.salad',
    color: '#f4f1ea',
    accent: '#5c9e3f',
    shape: 'bowl',
    portions: 8,
    cutlery: 'fork',
  },
];

const FOOD_BY_ID: ReadonlyMap<string, FoodDefinition> = new Map(
  FOODS.map((entry) => [entry.id, entry]),
);

export function getFood(id: string): FoodDefinition | undefined {
  return FOOD_BY_ID.get(id);
}

export const CONSUMABLE_KINDS = ['drink', 'food'] as const;
export type ConsumableKind = (typeof CONSUMABLE_KINDS)[number];

/**
 * Need restored by consuming one item. The server reads this table; the browser never sends an
 * amount. Every drink restores Thirst and every food Hunger by the same configured amount.
 */
export const CONSUMABLE_RESTORE: Readonly<
  Record<ConsumableKind, { readonly need: 'hunger' | 'thirst'; readonly amount: number }>
> = {
  drink: { need: 'thirst', amount: 40 },
  food: { need: 'hunger', amount: 35 },
};
