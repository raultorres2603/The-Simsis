import type { CafeId, DrinkId, FoodId, MessageKey } from '@the-simsis/game-config';
import type { ShopRpcClient } from './shopApi';

/**
 * Typed wrappers for the `order_drink` and `order_food` RPCs (TASK-041, TASK-055).
 *
 * A drink is a consumable, so there is no inventory: the database debits the
 * wallet once per idempotency key and returns the new balance. The client sends
 * the price it saw only as a guard; the server owns the real price.
 */

export const CAFE_ERROR_CODES = [
  'not_authenticated',
  'missing_idempotency_key',
  'unknown_cafe',
  'unknown_drink',
  'inactive_drink',
  'unknown_food',
  'inactive_food',
  'price_changed',
  'idempotency_key_reused',
  'insufficient_funds',
] as const;
export type CafeErrorCode = (typeof CAFE_ERROR_CODES)[number];
export type CafeFailureCode = CafeErrorCode | 'unreachable' | 'unknown';

export interface DrinkReceipt {
  orderId: string;
  cafeId: CafeId;
  drinkId: DrinkId;
  priceCoins: number;
  coinsAfter: number;
  /** True when this key was already used: nothing was debited again. */
  replayed: boolean;
}

export interface FoodReceipt {
  orderId: string;
  cafeId: CafeId;
  foodId: FoodId;
  priceCoins: number;
  coinsAfter: number;
  replayed: boolean;
}

export interface CafeFailure {
  ok: false;
  code: CafeFailureCode;
  messageKey: MessageKey;
}

export type CafeResult = { ok: true; value: DrinkReceipt } | CafeFailure;
export type FoodResult = { ok: true; value: FoodReceipt } | CafeFailure;

const ERROR_KEYS: Record<CafeFailureCode, MessageKey> = {
  not_authenticated: 'shop.error.signIn',
  missing_idempotency_key: 'cafe.error.generic',
  unknown_cafe: 'cafe.error.unavailable',
  unknown_drink: 'cafe.error.unavailable',
  inactive_drink: 'cafe.error.unavailable',
  unknown_food: 'cafe.error.unavailable',
  inactive_food: 'cafe.error.unavailable',
  price_changed: 'cafe.error.unavailable',
  idempotency_key_reused: 'cafe.error.generic',
  insufficient_funds: 'cafe.error.funds',
  unreachable: 'shop.error.unreachable',
  unknown: 'cafe.error.generic',
};

export function cafeErrorKey(code: CafeFailureCode): MessageKey {
  return ERROR_KEYS[code];
}

export function classifyCafeError(
  error: { message?: unknown; code?: unknown } | null,
): CafeFailureCode {
  const message = typeof error?.message === 'string' ? error.message.trim() : '';
  if ((CAFE_ERROR_CODES as readonly string[]).includes(message)) return message as CafeErrorCode;
  if (error && (typeof error.code !== 'string' || error.code === '')) return 'unreachable';
  return 'unknown';
}

function failure(code: CafeFailureCode): CafeFailure {
  return { ok: false, code, messageKey: cafeErrorKey(code) };
}

export function parseDrinkReceipt(value: unknown): DrinkReceipt | null {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return null;
  const { order_id, cafe_id, drink_id, price_coins, coins_after, replayed } = value as Record<
    string,
    unknown
  >;
  if (
    typeof order_id !== 'string' ||
    typeof cafe_id !== 'string' ||
    typeof drink_id !== 'string' ||
    !Number.isSafeInteger(price_coins) ||
    !Number.isSafeInteger(coins_after) ||
    typeof replayed !== 'boolean'
  ) {
    return null;
  }
  return {
    orderId: order_id,
    cafeId: cafe_id as CafeId,
    drinkId: drink_id as DrinkId,
    priceCoins: price_coins as number,
    coinsAfter: coins_after as number,
    replayed,
  };
}

export interface DrinkRequest {
  cafeId: CafeId;
  drinkId: DrinkId;
  expectedPrice: number;
  /** One key per order attempt, reused for every retry of that attempt. */
  idempotencyKey: string;
}

export async function orderDrink(
  client: ShopRpcClient,
  request: DrinkRequest,
): Promise<CafeResult> {
  try {
    const { data, error } = await client.rpc('order_drink', {
      p_cafe_id: request.cafeId,
      p_drink_id: request.drinkId,
      p_expected_price: request.expectedPrice,
      p_idempotency_key: request.idempotencyKey,
    });
    if (error) return failure(classifyCafeError(error));
    const receipt = parseDrinkReceipt(data);
    return receipt ? { ok: true, value: receipt } : failure('unknown');
  } catch {
    return failure('unreachable');
  }
}

export function parseFoodReceipt(value: unknown): FoodReceipt | null {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return null;
  const { food_id, ...rest } = value as Record<string, unknown>;
  if (typeof food_id !== 'string') return null;
  // Same shape as a drink receipt with `food_id` in place of `drink_id`.
  const base = parseDrinkReceipt({ ...rest, drink_id: food_id });
  if (!base) return null;
  return {
    orderId: base.orderId,
    cafeId: base.cafeId,
    foodId: food_id as FoodId,
    priceCoins: base.priceCoins,
    coinsAfter: base.coinsAfter,
    replayed: base.replayed,
  };
}

export interface FoodRequest {
  cafeId: CafeId;
  foodId: FoodId;
  expectedPrice: number;
  idempotencyKey: string;
}

/** Buys one food item; the order id is later checked by the room before hunger is restored. */
export async function orderFood(client: ShopRpcClient, request: FoodRequest): Promise<FoodResult> {
  try {
    const { data, error } = await client.rpc('order_food', {
      p_cafe_id: request.cafeId,
      p_food_id: request.foodId,
      p_expected_price: request.expectedPrice,
      p_idempotency_key: request.idempotencyKey,
    });
    if (error) return failure(classifyCafeError(error));
    const receipt = parseFoodReceipt(data);
    return receipt ? { ok: true, value: receipt } : failure('unknown');
  } catch {
    return failure('unreachable');
  }
}
