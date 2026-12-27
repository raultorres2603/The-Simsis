import {
  CONSUMABLE_HOLD_MS,
  getDrink,
  getEdible,
  mealDurationMs,
  translate,
  type ActionId,
  type ConsumableKind,
  type DrinkId,
  type FoodId,
  type MealPlace,
  type MessageKey,
  type RecipeId,
} from '@the-simsis/game-config';
import { useGameStore } from '../../state/useGameStore';
import { useWorldStore, type HeldItem } from '../../state/useWorldStore';

/**
 * The drink or food the local avatar carries after a café order (TASK-041, TASK-055) or from the kitchen
 * (TASK-087).
 *
 * The receipt id is kept only so the room can look the order up; it proves nothing by itself.
 * The room checks ownership, expiry and single use in the database before restoring a need, and
 * this module removes the item only when the room confirms or rejects the order for good.
 */

const STORAGE_KEY = 'simsis.heldItem.v1';
/** Upper bound for one consume round trip before the button is released again. */
export const CONSUME_PENDING_TIMEOUT_MS = 8000;

let expiryTimer: ReturnType<typeof setTimeout> | null = null;
let pendingTimer: ReturnType<typeof setTimeout> | null = null;
let consumedTimer: ReturnType<typeof setTimeout> | null = null;

export function consumeActionFor(kind: ConsumableKind): ActionId {
  return kind === 'drink' ? 'drink' : 'eat';
}

function itemNameKey(item: Pick<HeldItem, 'kind' | 'itemId'>): MessageKey | null {
  if (item.kind === 'drink') return getDrink(item.itemId)?.nameKey ?? null;
  return getEdible(item.itemId)?.nameKey ?? null;
}

export function heldItemName(item: Pick<HeldItem, 'kind' | 'itemId'>): string {
  const key = itemNameKey(item);
  return key ? translate(useGameStore.getState().locale, key) : '';
}

function toast(key: MessageKey, params?: Record<string, string | number>): void {
  const { locale, showToast } = useGameStore.getState();
  showToast(translate(locale, key, params));
}

function storage(): Storage | null {
  try {
    return typeof window === 'undefined' ? null : window.sessionStorage;
  } catch {
    return null;
  }
}

function persist(item: HeldItem | null): void {
  const store = storage();
  if (!store) return;
  try {
    if (item) {
      store.setItem(
        STORAGE_KEY,
        JSON.stringify({
          kind: item.kind,
          itemId: item.itemId,
          orderId: item.orderId,
          expiresAt: item.expiresAt,
        }),
      );
    } else {
      store.removeItem(STORAGE_KEY);
    }
  } catch {
    // Storage full or blocked: the item simply does not survive a reload.
  }
}

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Parses a stored item; anything malformed, unknown or expired is dropped. */
export function parseStoredHeldItem(raw: unknown, now: number): HeldItem | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const { kind, itemId, orderId, expiresAt } = raw as Record<string, unknown>;
  if (typeof itemId !== 'string' || typeof orderId !== 'string') return null;
  if (!UUID_PATTERN.test(orderId)) return null;
  if (typeof expiresAt !== 'number' || !Number.isFinite(expiresAt) || expiresAt <= now) return null;
  if (expiresAt > now + CONSUMABLE_HOLD_MS) return null;
  if (kind === 'drink' && getDrink(itemId)) {
    return { kind, itemId: itemId as DrinkId, orderId, expiresAt, status: 'held' };
  }
  if (kind === 'food' && getEdible(itemId)) {
    return { kind, itemId: itemId as FoodId | RecipeId, orderId, expiresAt, status: 'held' };
  }
  return null;
}

function clearTimers(): void {
  if (expiryTimer) clearTimeout(expiryTimer);
  if (pendingTimer) clearTimeout(pendingTimer);
  if (consumedTimer) clearTimeout(consumedTimer);
  expiryTimer = null;
  pendingTimer = null;
  consumedTimer = null;
}

function scheduleExpiry(item: HeldItem): void {
  const delay = Math.max(0, item.expiresAt - Date.now());
  expiryTimer = setTimeout(() => {
    expiryTimer = null;
    const current = useWorldStore.getState().heldItem;
    if (current?.orderId !== item.orderId || current.status === 'consumed') return;
    dropHeldItem();
    toast('cafe.expired', { item: heldItemName(item) });
  }, delay);
}

function setItem(item: HeldItem | null): void {
  useWorldStore.getState().setHeldItem(item);
  persist(item && item.status !== 'consumed' ? item : null);
}

/** Puts a freshly served item in the hand. One item at a time. */
export function holdItem(
  kind: ConsumableKind,
  itemId: DrinkId | FoodId | RecipeId,
  orderId: string,
  now = Date.now(),
): void {
  clearTimers();
  const base = { orderId, expiresAt: now + CONSUMABLE_HOLD_MS, status: 'held' as const };
  const item: HeldItem =
    kind === 'drink'
      ? { kind, itemId: itemId as DrinkId, ...base }
      : { kind, itemId: itemId as FoodId | RecipeId, ...base };
  setItem(item);
  scheduleExpiry(item);
}

function readStored(store: Storage): unknown {
  try {
    const text = store.getItem(STORAGE_KEY);
    return text ? (JSON.parse(text) as unknown) : null;
  } catch {
    return null;
  }
}

/** Restores the item after a reload, when the receipt is still within its hold window. */
export function restoreHeldItem(now = Date.now()): void {
  const store = storage();
  if (!store || useWorldStore.getState().heldItem) return;
  const item = parseStoredHeldItem(readStored(store), now);
  if (!item) {
    persist(null);
    return;
  }
  useWorldStore.getState().setHeldItem(item);
  scheduleExpiry(item);
}

/** Drops the item without a message (sign-out, a final rejection). */
export function dropHeldItem(): void {
  clearTimers();
  setItem(null);
}

/** Sends one consume request for the held item; the room decides. */
export function requestConsume(send: (actionId: ActionId, orderId: string) => boolean): boolean {
  const item = useWorldStore.getState().heldItem;
  if (!item || item.status !== 'held') return false;
  if (item.expiresAt <= Date.now()) {
    dropHeldItem();
    toast('cafe.expired', { item: heldItemName(item) });
    return false;
  }
  if (!send(consumeActionFor(item.kind), item.orderId)) return false;
  setItem({ ...item, status: 'pending' });
  if (pendingTimer) clearTimeout(pendingTimer);
  pendingTimer = setTimeout(() => {
    pendingTimer = null;
    const current = useWorldStore.getState().heldItem;
    if (current?.orderId === item.orderId && current.status === 'pending') {
      setItem({ ...current, status: 'held' });
    }
  }, CONSUME_PENDING_TIMEOUT_MS);
  return true;
}

/**
 * The room accepted our consume action: the receipt is spent and the item stays in the hands, or
 * on the table, until the last bite. Called for the owner's own `player-action` broadcast.
 */
export function confirmConsumed(actionId: ActionId, place: MealPlace): void {
  const item = useWorldStore.getState().heldItem;
  if (!item || consumeActionFor(item.kind) !== actionId || item.status === 'consumed') return;
  clearTimers();
  setItem({ ...item, status: 'consumed' });
  consumedTimer = setTimeout(finishMeal, mealDurationMs(item.itemId, place));
}

/** Ends the meal that is being eaten: after the last bite, or when the diner leaves the table. */
export function finishMeal(): void {
  const item = useWorldStore.getState().heldItem;
  if (item?.status !== 'consumed') return;
  dropHeldItem();
  toast(item.kind === 'drink' ? 'cafe.consumed.drink' : 'cafe.consumed.food', {
    item: heldItemName(item),
  });
}

const FINAL_ERRORS: Partial<Record<string, MessageKey>> = {
  'order-not-found': 'needs.error.notOwned',
  'order-consumed': 'needs.error.consumed',
  'order-expired': 'needs.error.expired',
};

const RETRYABLE_ERRORS: Partial<Record<string, MessageKey>> = {
  'needs-unavailable': 'needs.error.unavailable',
  'action-busy': 'needs.error.busy',
};

/**
 * Handles a room error for a pending consume. A final rejection removes the item; a retryable
 * one keeps it in the hand. Returns true when the error belonged to the consume flow.
 */
export function handleConsumeError(code: string): boolean {
  const finalKey = FINAL_ERRORS[code];
  const retryKey = RETRYABLE_ERRORS[code];
  const item = useWorldStore.getState().heldItem;
  if (!finalKey && !retryKey) {
    if (code === 'action-rate-limited' && item?.status === 'pending') {
      if (pendingTimer) clearTimeout(pendingTimer);
      pendingTimer = null;
      setItem({ ...item, status: 'held' });
    }
    return false;
  }
  if (finalKey) {
    if (item && item.status !== 'consumed') dropHeldItem();
    toast(finalKey);
    return true;
  }
  if (item?.status === 'pending') {
    if (pendingTimer) clearTimeout(pendingTimer);
    pendingTimer = null;
    setItem({ ...item, status: 'held' });
  }
  if (retryKey) toast(retryKey);
  return true;
}
