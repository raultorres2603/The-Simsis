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
}

function drink(
  id: DrinkId,
  priceCoins: number,
  nameKey: MessageKey,
  liquid: string,
  vessel: DrinkDefinition['vessel'],
): DrinkDefinition {
  return { id, priceCoins, nameKey, liquid, vessel };
}

export const DRINKS: readonly DrinkDefinition[] = [
  drink('espresso', 35, 'cafe.drink.espresso', '#3b2314', 'cup'),
  drink('cortado', 45, 'cafe.drink.cortado', '#6b4630', 'cup'),
  drink('latte', 60, 'cafe.drink.latte', '#c9a07a', 'paper'),
  drink('cappuccino', 60, 'cafe.drink.cappuccino', '#b88a62', 'cup'),
  drink('iced-coffee', 70, 'cafe.drink.iced-coffee', '#5a3a26', 'glass'),
  drink('matcha', 75, 'cafe.drink.matcha', '#8fae5a', 'paper'),
  drink('hot-chocolate', 65, 'cafe.drink.hot-chocolate', '#4a2c1d', 'cup'),
  drink('orange-juice', 55, 'cafe.drink.orange-juice', '#f29f2e', 'glass'),
];

const DRINK_BY_ID: ReadonlyMap<string, DrinkDefinition> = new Map(
  DRINKS.map((entry) => [entry.id, entry]),
);

export function getDrink(id: string): DrinkDefinition | undefined {
  return DRINK_BY_ID.get(id);
}

/** How long a bought drink stays in the player's hand, in milliseconds. */
export const DRINK_HOLD_MS = 180_000;
