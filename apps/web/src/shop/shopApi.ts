import {
  COSMETIC_SLOTS,
  EMPTY_EQUIPMENT,
  MAX_CART_ITEMS,
  type CosmeticSlot,
  type Equipment,
  type MessageKey,
} from '@the-simsis/game-config';
import type { SupabaseClient } from '@supabase/supabase-js';

/**
 * Typed wrappers for the two shop RPCs (`purchase_items`, `set_equipment`).
 *
 * The browser never writes shop tables. These calls are the only mutation path,
 * and the database is the authority for prices, balances and ownership: the
 * client sends the total it saw as a guard, never as a price.
 */

/** Stable error codes raised by the database functions. */
export const SHOP_ERROR_CODES = [
  'not_authenticated',
  'missing_idempotency_key',
  'empty_cart',
  'cart_too_large',
  'unknown_item',
  'inactive_item',
  'duplicate_slot',
  'idempotency_key_reused',
  'already_owned',
  'price_changed',
  'insufficient_funds',
  'no_character',
  'invalid_payload',
  'unknown_slot',
  'not_owned',
  'wrong_slot',
] as const;
export type ShopErrorCode = (typeof SHOP_ERROR_CODES)[number];

/** `unreachable` is a transport failure; `unknown` is any code this client does not know. */
export type ShopFailureCode = ShopErrorCode | 'unreachable' | 'unknown';

export interface PurchaseReceipt {
  purchaseId: string;
  totalCoins: number;
  coinsAfter: number;
  items: { itemId: string; priceCoins: number }[];
  equipment: Equipment;
  /** True when the idempotency key had already been used and nothing was debited again. */
  replayed: boolean;
}

export type ShopResult<T> =
  { ok: true; value: T } | { ok: false; code: ShopFailureCode; messageKey: MessageKey };

export type ShopRpcClient = Pick<SupabaseClient, 'rpc'>;

const ERROR_MESSAGE_KEYS: Record<ShopFailureCode, MessageKey> = {
  not_authenticated: 'shop.error.signIn',
  missing_idempotency_key: 'shop.error.generic',
  empty_cart: 'shop.error.emptyCart',
  cart_too_large: 'shop.error.cartTooLarge',
  unknown_item: 'shop.error.unavailable',
  inactive_item: 'shop.error.unavailable',
  duplicate_slot: 'shop.error.duplicateSlot',
  idempotency_key_reused: 'shop.error.generic',
  already_owned: 'shop.error.alreadyOwned',
  price_changed: 'shop.error.priceChanged',
  insufficient_funds: 'shop.error.insufficientFunds',
  no_character: 'shop.error.noCharacter',
  invalid_payload: 'shop.error.generic',
  unknown_slot: 'shop.error.generic',
  not_owned: 'shop.error.notOwned',
  wrong_slot: 'shop.error.generic',
  unreachable: 'shop.error.unreachable',
  unknown: 'shop.error.generic',
};

/** Maps a PostgREST error (the function raises the code as the message) to a failure code. */
export function classifyShopError(
  error: { message?: unknown; code?: unknown } | null,
): ShopFailureCode {
  const message = typeof error?.message === 'string' ? error.message.trim() : '';
  if ((SHOP_ERROR_CODES as readonly string[]).includes(message)) return message as ShopErrorCode;
  // Network failures surface as a fetch error with no PostgREST code. supabase-js
  // reports a failed fetch with an empty-string code, so an empty code counts too.
  if (error && (typeof error.code !== 'string' || error.code === '')) return 'unreachable';
  return 'unknown';
}

export function shopErrorKey(code: ShopFailureCode): MessageKey {
  return ERROR_MESSAGE_KEYS[code];
}

function failure(code: ShopFailureCode): {
  ok: false;
  code: ShopFailureCode;
  messageKey: MessageKey;
} {
  return { ok: false, code, messageKey: shopErrorKey(code) };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function parseEquipment(value: unknown): Equipment | null {
  if (!isRecord(value)) return null;
  const equipment: Equipment = { ...EMPTY_EQUIPMENT };
  for (const slot of COSMETIC_SLOTS) {
    const entry = value[slot];
    if (entry === null || entry === undefined) continue;
    if (typeof entry !== 'string') return null;
    equipment[slot] = entry;
  }
  return equipment;
}

export function parseReceipt(value: unknown): PurchaseReceipt | null {
  if (!isRecord(value)) return null;
  const { purchase_id, total_coins, coins_after, items, equipment, replayed } = value;
  const parsedEquipment = parseEquipment(equipment);
  if (
    typeof purchase_id !== 'string' ||
    !Number.isSafeInteger(total_coins) ||
    !Number.isSafeInteger(coins_after) ||
    !Array.isArray(items) ||
    typeof replayed !== 'boolean' ||
    !parsedEquipment
  ) {
    return null;
  }

  const parsedItems: PurchaseReceipt['items'] = [];
  for (const line of items) {
    if (
      !isRecord(line) ||
      typeof line.item_id !== 'string' ||
      !Number.isSafeInteger(line.price_coins)
    ) {
      return null;
    }
    parsedItems.push({ itemId: line.item_id, priceCoins: line.price_coins as number });
  }

  return {
    purchaseId: purchase_id,
    totalCoins: total_coins as number,
    coinsAfter: coins_after as number,
    items: parsedItems,
    equipment: parsedEquipment,
    replayed,
  };
}

async function callRpc(
  client: ShopRpcClient,
  fn: string,
  args: Record<string, unknown>,
): Promise<{ ok: true; data: unknown } | { ok: false; code: ShopFailureCode }> {
  try {
    const { data, error } = await client.rpc(fn, args);
    if (error) return { ok: false, code: classifyShopError(error) };
    return { ok: true, data };
  } catch {
    return { ok: false, code: 'unreachable' };
  }
}

export interface PurchaseRequest {
  itemIds: readonly string[];
  /** The total the player saw. The server refuses with `price_changed` when it differs. */
  expectedTotal: number;
  /** Generate once per checkout attempt and reuse it for every retry of that attempt. */
  idempotencyKey: string;
  equip: boolean;
}

export async function purchaseItems(
  client: ShopRpcClient,
  request: PurchaseRequest,
): Promise<ShopResult<PurchaseReceipt>> {
  if (request.itemIds.length === 0) return failure('empty_cart');
  if (request.itemIds.length > MAX_CART_ITEMS) return failure('cart_too_large');

  const result = await callRpc(client, 'purchase_items', {
    p_item_ids: [...request.itemIds],
    p_expected_total: request.expectedTotal,
    p_idempotency_key: request.idempotencyKey,
    p_equip: request.equip,
  });
  if (!result.ok) return failure(result.code);

  const receipt = parseReceipt(result.data);
  return receipt ? { ok: true, value: receipt } : failure('unknown');
}

/** Equips owned items. A `null` value unequips that slot; absent slots are untouched. */
export async function setEquipment(
  client: ShopRpcClient,
  slots: Partial<Record<CosmeticSlot, string | null>>,
): Promise<ShopResult<Equipment>> {
  const result = await callRpc(client, 'set_equipment', { p_slots: slots });
  if (!result.ok) return failure(result.code);

  const equipment = parseEquipment(result.data);
  return equipment ? { ok: true, value: equipment } : failure('unknown');
}
