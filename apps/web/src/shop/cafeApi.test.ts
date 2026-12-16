import { describe, expect, it, vi } from 'vitest';
import {
  classifyCafeError,
  orderDrink,
  orderFood,
  parseDrinkReceipt,
  parseFoodReceipt,
  type DrinkRequest,
} from './cafeApi';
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

  it('parses a food receipt and rejects one without a food id', () => {
    const { drink_id: _drink, ...rest } = receipt;
    expect(parseFoodReceipt({ ...rest, food_id: 'sandwich' })).toMatchObject({
      orderId: 'o1',
      foodId: 'sandwich',
    });
    expect(parseFoodReceipt(receipt)).toBeNull();
    expect(parseFoodReceipt({ ...rest, food_id: 'sandwich', replayed: 'no' })).toBeNull();
  });

  it('orders food through order_food and maps food errors', async () => {
    const { drink_id: _drink, ...rest } = receipt;
    const client = clientReturning({ data: { ...rest, food_id: 'croissant' }, error: null });
    const result = await orderFood(client, {
      cafeId: 'mercat',
      foodId: 'croissant',
      expectedPrice: 45,
      idempotencyKey: request.idempotencyKey,
    });
    expect(result).toMatchObject({ ok: true, value: { foodId: 'croissant' } });
    expect(client.rpc).toHaveBeenCalledWith('order_food', {
      p_cafe_id: 'mercat',
      p_food_id: 'croissant',
      p_expected_price: 45,
      p_idempotency_key: request.idempotencyKey,
    });
    const failed = await orderFood(
      clientReturning({ data: null, error: { message: 'inactive_food', code: 'P0001' } }),
      {
        cafeId: 'mercat',
        foodId: 'salad',
        expectedPrice: 90,
        idempotencyKey: request.idempotencyKey,
      },
    );
    expect(failed).toMatchObject({ ok: false, code: 'inactive_food' });
  });
});
