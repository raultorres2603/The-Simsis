import type { Locale } from './i18n';

/**
 * Game money (TASK-071). One coin is one euro cent, so every price, balance and salary is an
 * integer and nothing is ever rounded in floating point. Identifiers keep the word "coins".
 */
export const COINS_PER_EURO = 100;

/** Writes coins as euros in the player's language; whole amounts drop the ",00". */
export function formatMoney(coins: number, locale: Locale): string {
  const digits = coins % COINS_PER_EURO === 0 ? 0 : 2;
  return new Intl.NumberFormat(locale, {
    style: 'currency',
    currency: 'EUR',
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  }).format(coins / COINS_PER_EURO);
}
