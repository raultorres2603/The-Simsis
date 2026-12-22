import { CONSUMABLE_HOLD_MS, mealDurationMs } from '@the-simsis/game-config';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useGameStore } from '../../state/useGameStore';
import { useWorldStore } from '../../state/useWorldStore';
import {
  CONSUME_PENDING_TIMEOUT_MS,
  confirmConsumed,
  consumeActionFor,
  dropHeldItem,
  finishMeal,
  handleConsumeError,
  holdItem,
  parseStoredHeldItem,
  requestConsume,
  restoreHeldItem,
} from './heldItem';

const ORDER = '11111111-1111-4111-8111-111111111111';

function memoryStorage(): Storage {
  const data = new Map<string, string>();
  return {
    get length() {
      return data.size;
    },
    clear: () => data.clear(),
    getItem: (key) => data.get(key) ?? null,
    key: (index) => [...data.keys()][index] ?? null,
    removeItem: (key) => void data.delete(key),
    setItem: (key, value) => void data.set(key, String(value)),
  };
}

let storage: Storage;

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(1_000_000);
  storage = memoryStorage();
  // The toast uses window timers; route them to the (faked) global timers.
  vi.stubGlobal('window', {
    sessionStorage: storage,
    setTimeout: (handler: () => void, ms?: number) => setTimeout(handler, ms),
    clearTimeout: (id: ReturnType<typeof setTimeout>) => clearTimeout(id),
  });
  useWorldStore.setState({ heldItem: null });
  useGameStore.setState({ toast: null });
});

afterEach(() => {
  dropHeldItem();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('held café item (TASK-055)', () => {
  it('maps kinds to the consume actions', () => {
    expect(consumeActionFor('drink')).toBe('drink');
    expect(consumeActionFor('food')).toBe('eat');
  });

  it('parses only well-formed, known, unexpired receipts', () => {
    const now = 5_000;
    const valid = { kind: 'food', itemId: 'sandwich', orderId: ORDER, expiresAt: now + 1000 };
    expect(parseStoredHeldItem(valid, now)).toMatchObject({ kind: 'food', status: 'held' });
    expect(parseStoredHeldItem({ ...valid, orderId: 'not-a-uuid' }, now)).toBeNull();
    expect(parseStoredHeldItem({ ...valid, itemId: 'cake' }, now)).toBeNull();
    expect(parseStoredHeldItem({ ...valid, kind: 'drink' }, now)).toBeNull();
    expect(parseStoredHeldItem({ ...valid, expiresAt: now }, now)).toBeNull();
    expect(
      parseStoredHeldItem({ ...valid, expiresAt: now + CONSUMABLE_HOLD_MS + 1 }, now),
    ).toBeNull();
    expect(parseStoredHeldItem(null, now)).toBeNull();
  });

  it('survives a reload through session storage and expires on time', () => {
    holdItem('drink', 'espresso', ORDER);
    useWorldStore.setState({ heldItem: null });
    restoreHeldItem();
    expect(useWorldStore.getState().heldItem).toMatchObject({ itemId: 'espresso', orderId: ORDER });
    vi.advanceTimersByTime(CONSUMABLE_HOLD_MS);
    expect(useWorldStore.getState().heldItem).toBeNull();
    expect(storage.getItem('simsis.heldItem.v1')).toBeNull();
    expect(useGameStore.getState().toast).toBeTruthy();
  });

  it('sends one consume with the receipt and blocks a double send while pending', () => {
    holdItem('food', 'croissant', ORDER);
    const send = vi.fn(() => true);
    expect(requestConsume(send)).toBe(true);
    expect(send).toHaveBeenCalledWith('eat', ORDER);
    expect(useWorldStore.getState().heldItem?.status).toBe('pending');
    expect(requestConsume(send)).toBe(false);
    expect(send).toHaveBeenCalledTimes(1);
  });

  it('keeps the item when the socket cannot send, and releases a stuck pending', () => {
    holdItem('food', 'salad', ORDER);
    expect(requestConsume(() => false)).toBe(false);
    expect(useWorldStore.getState().heldItem?.status).toBe('held');
    requestConsume(() => true);
    vi.advanceTimersByTime(CONSUME_PENDING_TIMEOUT_MS);
    expect(useWorldStore.getState().heldItem?.status).toBe('held');
  });

  it('keeps the item in hand until the last sip, then says so', () => {
    holdItem('drink', 'espresso', ORDER);
    requestConsume(() => true);
    confirmConsumed('eat', 'hand');
    expect(useWorldStore.getState().heldItem?.status).toBe('pending');
    confirmConsumed('drink', 'hand');
    expect(useWorldStore.getState().heldItem?.status).toBe('consumed');
    // The receipt is spent, so a reload must not bring the item back.
    expect(storage.getItem('simsis.heldItem.v1')).toBeNull();
    vi.advanceTimersByTime(mealDurationMs('espresso', 'hand') - 1);
    expect(useWorldStore.getState().heldItem).not.toBeNull();
    expect(useGameStore.getState().toast).toBeNull();
    vi.advanceTimersByTime(1);
    expect(useWorldStore.getState().heldItem).toBeNull();
    expect(useGameStore.getState().toast).toBeTruthy();
  });

  it('ends the meal once when the diner leaves early', () => {
    holdItem('food', 'salad', ORDER);
    finishMeal();
    expect(useWorldStore.getState().heldItem?.status).toBe('held');
    requestConsume(() => true);
    confirmConsumed('eat', 'table');
    finishMeal();
    expect(useWorldStore.getState().heldItem).toBeNull();
    useGameStore.setState({ toast: null });
    vi.advanceTimersByTime(60_000);
    expect(useGameStore.getState().toast).toBeNull();
  });

  it('drops the item on a final rejection and keeps it on a retryable one', () => {
    holdItem('drink', 'espresso', ORDER);
    requestConsume(() => true);
    expect(handleConsumeError('needs-unavailable')).toBe(true);
    expect(useWorldStore.getState().heldItem?.status).toBe('held');

    requestConsume(() => true);
    expect(handleConsumeError('action-rate-limited')).toBe(false);
    expect(useWorldStore.getState().heldItem?.status).toBe('held');

    requestConsume(() => true);
    expect(handleConsumeError('order-consumed')).toBe(true);
    expect(useWorldStore.getState().heldItem).toBeNull();
    expect(handleConsumeError('seat-occupied')).toBe(false);
  });
});
