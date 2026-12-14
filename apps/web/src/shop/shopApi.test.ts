import { EMPTY_EQUIPMENT, MAX_CART_ITEMS, translations } from '@the-simsis/game-config';
import { describe, expect, it, vi } from 'vitest';
import {
  SHOP_ERROR_CODES,
  classifyShopError,
  parseReceipt,
  purchaseItems,
  setEquipment,
  shopErrorKey,
  type ShopRpcClient,
} from './shopApi';

const RECEIPT = {
  purchase_id: '8b0a5a3e-0000-4000-8000-000000000001',
  total_coins: 550,
  coins_after: 1450,
  items: [{ item_id: 'top.kinetik.track-tee', price_coins: 350 }],
  equipment: { ...EMPTY_EQUIPMENT, top: 'top.kinetik.track-tee' },
  replayed: false,
};

function fakeClient(response: unknown): { client: ShopRpcClient; rpc: ReturnType<typeof vi.fn> } {
  const rpc = vi.fn(async () => response);
  return { client: { rpc } as unknown as ShopRpcClient, rpc };
}

const REQUEST = {
  itemIds: ['top.kinetik.track-tee'],
  expectedTotal: 350,
  idempotencyKey: '8b0a5a3e-0000-4000-8000-0000000000aa',
  equip: true,
};

describe('purchaseItems', () => {
  it('sends the documented RPC arguments and parses the receipt', async () => {
    const { client, rpc } = fakeClient({ data: RECEIPT, error: null });
    const result = await purchaseItems(client, REQUEST);

    expect(rpc).toHaveBeenCalledWith('purchase_items', {
      p_item_ids: ['top.kinetik.track-tee'],
      p_expected_total: 350,
      p_idempotency_key: REQUEST.idempotencyKey,
      p_equip: true,
    });
    expect(result).toEqual({
      ok: true,
      value: {
        purchaseId: RECEIPT.purchase_id,
        totalCoins: 550,
        coinsAfter: 1450,
        items: [{ itemId: 'top.kinetik.track-tee', priceCoins: 350 }],
        equipment: RECEIPT.equipment,
        replayed: false,
      },
    });
  });

  it('refuses an empty or oversized cart without calling the server', async () => {
    const { client, rpc } = fakeClient({ data: RECEIPT, error: null });

    const empty = await purchaseItems(client, { ...REQUEST, itemIds: [] });
    const large = await purchaseItems(client, {
      ...REQUEST,
      itemIds: Array.from({ length: MAX_CART_ITEMS + 1 }, (_, index) => `x${index}`),
    });

    expect(empty).toMatchObject({ ok: false, code: 'empty_cart' });
    expect(large).toMatchObject({ ok: false, code: 'cart_too_large' });
    expect(rpc).not.toHaveBeenCalled();
  });

  it('maps every server error code to a translated message', async () => {
    for (const code of SHOP_ERROR_CODES) {
      const { client } = fakeClient({ data: null, error: { code: 'P0001', message: code } });
      const result = await purchaseItems(client, REQUEST);
      expect(result).toMatchObject({ ok: false, code });
      if (result.ok) throw new Error('unreachable');
      expect(translations.es[result.messageKey].length).toBeGreaterThan(0);
      expect(translations.en[result.messageKey].length).toBeGreaterThan(0);
    }
  });

  it('reports insufficient funds with its own message, not the generic one', () => {
    expect(shopErrorKey('insufficient_funds')).toBe('shop.error.insufficientFunds');
    expect(shopErrorKey('price_changed')).toBe('shop.error.priceChanged');
    expect(shopErrorKey('already_owned')).toBe('shop.error.alreadyOwned');
  });

  it('treats a thrown or code-less failure as unreachable and a foreign code as unknown', async () => {
    const thrown = { rpc: vi.fn(async () => Promise.reject(new TypeError('fetch failed'))) };
    expect(await purchaseItems(thrown as unknown as ShopRpcClient, REQUEST)).toMatchObject({
      ok: false,
      code: 'unreachable',
      messageKey: 'shop.error.unreachable',
    });

    expect(classifyShopError({ message: 'TypeError: Failed to fetch' })).toBe('unreachable');
    expect(classifyShopError({ code: '42501', message: 'permission denied' })).toBe('unknown');
    expect(classifyShopError({ code: '', message: 'TypeError: fetch failed' })).toBe('unreachable');
    expect(classifyShopError(null)).toBe('unknown');
  });

  it('rejects a malformed receipt instead of trusting it', async () => {
    const { client } = fakeClient({ data: { ...RECEIPT, coins_after: 'lots' }, error: null });
    expect(await purchaseItems(client, REQUEST)).toMatchObject({ ok: false, code: 'unknown' });
    expect(parseReceipt(null)).toBeNull();
    expect(parseReceipt({ ...RECEIPT, items: [{ item_id: 7 }] })).toBeNull();
    expect(parseReceipt({ ...RECEIPT, equipment: { top: 3 } })).toBeNull();
  });

  it('keeps the replayed flag so the UI can skip a second success animation', () => {
    expect(parseReceipt({ ...RECEIPT, replayed: true })?.replayed).toBe(true);
  });
});

describe('setEquipment', () => {
  it('sends the slot object and returns a full equipment record', async () => {
    const { client, rpc } = fakeClient({
      data: { top: 'top.kinetik.track-tee', bottom: null },
      error: null,
    });
    const result = await setEquipment(client, { top: 'top.kinetik.track-tee', hairStyle: null });

    expect(rpc).toHaveBeenCalledWith('set_equipment', {
      p_slots: { top: 'top.kinetik.track-tee', hairStyle: null },
    });
    expect(result).toEqual({
      ok: true,
      value: { ...EMPTY_EQUIPMENT, top: 'top.kinetik.track-tee' },
    });
  });

  it('surfaces ownership refusals', async () => {
    const { client } = fakeClient({ data: null, error: { code: 'P0001', message: 'not_owned' } });
    expect(await setEquipment(client, { top: 'top.kinetik.zip-hoodie' })).toMatchObject({
      ok: false,
      code: 'not_owned',
      messageKey: 'shop.error.notOwned',
    });
  });
});
