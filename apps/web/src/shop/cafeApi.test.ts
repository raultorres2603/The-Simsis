import { describe, expect, it, vi } from 'vitest';
import { classifyCafeError, orderDrink, parseDrinkReceipt, type DrinkRequest } from './cafeApi';
import type { ShopRpcClient } from './shopApi';

const request: DrinkRequest = {
  cafeId: 'mercat',
  drinkId: 'espresso',
  expectedPrice: 35,
  idempotencyKey: '11111111-1111-4111-8111-111111111111',
};

const receipt = {
  order_id: 'o1',
  cafe_id: 'mercat',
  drink_id: 'espresso',
  price_coins: 35,
  coins_after: 965,
  replayed: false,
};

function clientReturning(result: { data: unknown; error: unknown }): ShopRpcClient {
  return { rpc: vi.fn().mockResolvedValue(result) } as unknown as ShopRpcClient;
}

describe('cafeApi', () => {
  it('parses a valid receipt', () => {
    expect(parseDrinkReceipt(receipt)).toMatchObject({ orderId: 'o1', coinsAfter: 965 });
  });

  it('rejects a malformed receipt', () => {
    expect(parseDrinkReceipt({ ...receipt, coins_after: 'x' })).toBeNull();
    expect(parseDrinkReceipt(null)).toBeNull();
    expect(parseDrinkReceipt([])).toBeNull();
  });

  it('classifies server codes, transport failures and unknowns', () => {
    expect(classifyCafeError({ message: 'insufficient_funds', code: 'P0001' })).toBe(
      'insufficient_funds',
    );
    expect(classifyCafeError({ message: 'Failed to fetch', code: '' })).toBe('unreachable');
    expect(classifyCafeError({ message: 'boom', code: '42501' })).toBe('unknown');
  });

  it('sends the guard price and idempotency key', async () => {
    const client = clientReturning({ data: receipt, error: null });
    const result = await orderDrink(client, request);
    expect(result.ok).toBe(true);
    expect(client.rpc).toHaveBeenCalledWith('order_drink', {
      p_cafe_id: 'mercat',
      p_drink_id: 'espresso',
      p_expected_price: 35,
      p_idempotency_key: request.idempotencyKey,
    });
  });

  it('maps a refusal to a translated message key', async () => {
    const result = await orderDrink(
      clientReturning({ data: null, error: { message: 'insufficient_funds', code: 'P0001' } }),
      request,
    );
    expect(result).toMatchObject({
      ok: false,
      code: 'insufficient_funds',
      messageKey: 'cafe.error.funds',
    });
  });

  it('turns a thrown transport error into unreachable', async () => {
    const client = { rpc: vi.fn().mockRejectedValue(new Error('net')) } as unknown as ShopRpcClient;
    expect(await orderDrink(client, request)).toMatchObject({ ok: false, code: 'unreachable' });
  });
});
