import {
  EMPTY_EQUIPMENT,
  MAX_CART_ITEMS,
  SHOP_IDS,
  STARTING_COINS,
  SHOP_ITEMS,
  cartTotal,
  getShopItem,
  shopItemsFor,
} from '@the-simsis/game-config';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useGameStore } from '../state/useGameStore';
import {
  EMPTY_FITTING,
  addToCart,
  applyPurchase,
  attemptFor,
  buildReceipt,
  categoriesForShop,
  clearPreviewForEquipped,
  draftEquipment,
  groupBySlot,
  itemsInCategory,
  payBlockReason,
  payCart,
  removeFromCart,
  togglePreview,
  type FittingState,
} from './fittingRoom';
import type { ShopRpcClient } from './shopApi';

const TEE = 'top.kinetik.track-tee';
const HOODIE = 'top.kinetik.zip-hoodie';
const SHORTS = 'bottom.kinetik.sprint-shorts';
const CAP = 'head.kinetik.sport-cap';
const DRESS = SHOP_ITEMS.find((item) => item.onePiece)!.id;

function expectOk(result: ReturnType<typeof addToCart>): FittingState {
  if (!result.ok) throw new Error(`expected ok, got ${result.reason}`);
  return result.state;
}

describe('catalog by shop and category', () => {
  it('lists only the current shop items, split into categories', () => {
    for (const shopId of SHOP_IDS) {
      const listed = categoriesForShop(shopId).flatMap((category) =>
        itemsInCategory(shopId, category).map((item) => item.id),
      );
      expect(listed.sort()).toEqual(
        shopItemsFor(shopId)
          .map((item) => item.id)
          .sort(),
      );
    }
    expect(categoriesForShop('kinetik')).toEqual(['clothing', 'accessory']);
    expect(categoriesForShop('barber')).toEqual(['hair']);
    expect(new Set(itemsInCategory('kinetik', 'clothing').map((item) => item.slot))).toEqual(
      new Set(['top', 'bottom', 'shoes']),
    );
  });
});

describe('barber shop', () => {
  it('sells only hair, split into colour and style sections in catalog order', () => {
    expect(categoriesForShop('barber')).toEqual(['hair']);
    const groups = groupBySlot(itemsInCategory('barber', 'hair'));
    expect(groups.map((group) => group.slot)).toEqual(['hairColor', 'hairStyle']);
    expect(groups[0]?.items.map((item) => item.id)).toEqual([
      'hairColor.barber.copper',
      'hairColor.barber.platinum',
      'hairColor.barber.teal',
    ]);
    expect(groups[1]?.items.slice(0, 3).map((item) => item.id)).toEqual([
      'hairStyle.barber.crop',
      'hairStyle.barber.quiff',
      'hairStyle.barber.bun',
    ]);
    // TASK-062 sells the other 46 MakeHuman styles here.
    expect(groups[1]?.items).toHaveLength(61);
  });

  it('previews and carts a colour and a style together', () => {
    let state = expectOk(addToCart(EMPTY_FITTING, 'hairColor.barber.teal', []));
    state = expectOk(addToCart(state, 'hairStyle.barber.quiff', []));
    expect(state.cart).toEqual(['hairColor.barber.teal', 'hairStyle.barber.quiff']);
    expect(draftEquipment(EMPTY_EQUIPMENT, state)).toEqual({
      ...EMPTY_EQUIPMENT,
      hairColor: 'hairColor.barber.teal',
      hairStyle: 'hairStyle.barber.quiff',
    });
    expect(buildReceipt(state.cart, 500).total).toBe(9490);
  });
});

describe('preview', () => {
  it('shows the previewed item on its slot and keeps the rest worn', () => {
    const worn = { ...EMPTY_EQUIPMENT, shoes: 'shoes.stridelab.canvas-lows' };
    const state = togglePreview(EMPTY_FITTING, TEE);
    expect(draftEquipment(worn, state)).toEqual({ ...worn, top: TEE });
  });

  it('replaces the previous preview in the same slot and reverts when chosen again', () => {
    let state = togglePreview(EMPTY_FITTING, TEE);
    state = togglePreview(state, HOODIE);
    expect(draftEquipment(EMPTY_EQUIPMENT, state).top).toBe(HOODIE);
    state = togglePreview(state, HOODIE);
    expect(draftEquipment(EMPTY_EQUIPMENT, state)).toEqual(EMPTY_EQUIPMENT);
  });

  it('restores a carted item after deselecting a different preview in the same slot', () => {
    let state = expectOk(addToCart(EMPTY_FITTING, TEE, []));
    state = togglePreview(state, HOODIE);
    state = togglePreview(state, HOODIE);
    expect(draftEquipment(EMPTY_EQUIPMENT, state).top).toBe(TEE);
    expect(state.cart).toEqual([TEE]);
  });

  it('ignores unknown ids', () => {
    expect(togglePreview(EMPTY_FITTING, 'top.nowhere.nothing')).toBe(EMPTY_FITTING);
  });
});

describe('dresses and suits (TASK-062)', () => {
  it('lists them in their own section, apart from tops', () => {
    const { shopId } = getShopItem(DRESS)!;
    const groups = groupBySlot(itemsInCategory(shopId, 'clothing'));
    const dresses = groups.find((group) => group.slot === 'onePiece');
    expect(dresses?.items.map((item) => item.id)).toContain(DRESS);
    expect(dresses?.items.every((item) => item.slot === 'top')).toBe(true);
    const tops = groups.find((group) => group.slot === 'top');
    expect(tops?.items.some((item) => item.onePiece)).toBe(false);
  });

  it('shows a dress or trousers, whichever was tried last', () => {
    let state = togglePreview(EMPTY_FITTING, SHORTS);
    state = togglePreview(state, DRESS);
    expect(state.preview).toEqual({ top: DRESS });
    state = togglePreview(state, SHORTS);
    expect(state.preview).toEqual({ bottom: SHORTS });
    // A normal top and trousers still go together.
    expect(togglePreview(state, TEE).preview).toEqual({ top: TEE, bottom: SHORTS });
  });

  it('restores carted top and trousers after deselecting a temporary dress', () => {
    const top = 'top.ateliernorte.linen-shirt';
    const bottom = 'bottom.ateliernorte.black-trousers';
    const head = 'head.ateliernorte.cloche-hat';
    expect([top, bottom, head, DRESS].map((id) => getShopItem(id)?.shopId)).toEqual([
      'atelierNorte',
      'atelierNorte',
      'atelierNorte',
      'atelierNorte',
    ]);
    let state = expectOk(addToCart(EMPTY_FITTING, top, []));
    state = expectOk(addToCart(state, bottom, []));
    state = expectOk(addToCart(state, head, []));
    state = togglePreview(state, DRESS);
    expect(state.preview).toEqual({ top: DRESS, head });
    state = togglePreview(state, DRESS);
    expect(draftEquipment(EMPTY_EQUIPMENT, state)).toEqual({
      ...EMPTY_EQUIPMENT,
      top,
      bottom,
      head,
    });
    expect(state.cart).toEqual([top, bottom, head]);
  });

  it('restores a carted dress after deselecting temporary trousers', () => {
    let state = expectOk(addToCart(EMPTY_FITTING, DRESS, []));
    state = togglePreview(state, SHORTS);
    state = togglePreview(state, SHORTS);
    expect(draftEquipment(EMPTY_EQUIPMENT, state).top).toBe(DRESS);
    expect(state.cart).toEqual([DRESS]);
  });

  it('restores carted trousers after removing a carted dress', () => {
    let state = expectOk(addToCart(EMPTY_FITTING, SHORTS, []));
    state = expectOk(addToCart(state, DRESS, []));
    state = removeFromCart(state, DRESS);
    expect(draftEquipment(EMPTY_EQUIPMENT, state).bottom).toBe(SHORTS);
    expect(state.cart).toEqual([SHORTS]);
  });

  it('takes the worn dress off while trousers are tried on', () => {
    const worn = { ...EMPTY_EQUIPMENT, top: DRESS };
    expect(draftEquipment(worn, EMPTY_FITTING).top).toBe(DRESS);
    expect(draftEquipment(worn, togglePreview(EMPTY_FITTING, SHORTS))).toEqual({
      ...EMPTY_EQUIPMENT,
      bottom: SHORTS,
    });
  });
});

describe('equipping an owned item', () => {
  it('shows the newly worn item instead of restoring the carted preview', () => {
    let state = expectOk(addToCart(EMPTY_FITTING, TEE, []));
    state = expectOk(addToCart(state, CAP, []));
    state = togglePreview(state, HOODIE);
    state = clearPreviewForEquipped(state, HOODIE);
    const worn = { ...EMPTY_EQUIPMENT, top: HOODIE };
    expect(draftEquipment(worn, state)).toEqual({ ...worn, head: CAP });
    expect(state.cart).toEqual([TEE, CAP]);
  });

  it('clears a conflicting preview even when the equipped item was not previewed', () => {
    const state = expectOk(addToCart(EMPTY_FITTING, TEE, []));
    const worn = { ...EMPTY_EQUIPMENT, top: HOODIE };
    expect(draftEquipment(worn, clearPreviewForEquipped(state, HOODIE)).top).toBe(HOODIE);
  });

  it('clears incompatible one-piece and bottom previews without changing the cart', () => {
    let state = expectOk(addToCart(EMPTY_FITTING, DRESS, []));
    state = clearPreviewForEquipped(state, SHORTS);
    expect(draftEquipment({ ...EMPTY_EQUIPMENT, bottom: SHORTS }, state)).toEqual({
      ...EMPTY_EQUIPMENT,
      bottom: SHORTS,
    });
    expect(state.cart).toEqual([DRESS]);

    state = expectOk(addToCart(EMPTY_FITTING, SHORTS, []));
    state = clearPreviewForEquipped(state, DRESS);
    expect(draftEquipment({ ...EMPTY_EQUIPMENT, top: DRESS }, state)).toEqual({
      ...EMPTY_EQUIPMENT,
      top: DRESS,
    });
    expect(state.cart).toEqual([SHORTS]);
  });

  it('ignores unknown items', () => {
    expect(clearPreviewForEquipped(EMPTY_FITTING, 'unknown')).toBe(EMPTY_FITTING);
  });
});

describe('cart', () => {
  it('holds one item per slot: adding another top replaces the first', () => {
    let state = expectOk(addToCart(EMPTY_FITTING, TEE, []));
    const second = addToCart(state, HOODIE, []);
    state = expectOk(second);
    expect(second.ok && second.replaced).toBe(TEE);
    expect(state.cart).toEqual([HOODIE]);
    expect(draftEquipment(EMPTY_EQUIPMENT, state).top).toBe(HOODIE);
  });

  it('previews what it adds and removes it again without touching other slots', () => {
    let state = expectOk(addToCart(EMPTY_FITTING, TEE, []));
    state = expectOk(addToCart(state, CAP, []));
    expect(state.cart).toEqual([TEE, CAP]);
    state = removeFromCart(state, TEE);
    expect(state.cart).toEqual([CAP]);
    expect(draftEquipment(EMPTY_EQUIPMENT, state)).toEqual({ ...EMPTY_EQUIPMENT, head: CAP });
  });

  it('refuses owned and unknown items', () => {
    expect(addToCart(EMPTY_FITTING, TEE, [TEE])).toEqual({ ok: false, reason: 'owned' });
    expect(addToCart(EMPTY_FITTING, 'top.nowhere.nothing', [])).toEqual({
      ok: false,
      reason: 'unknown',
    });
  });

  it('never grows past the cart limit', () => {
    // One item per slot and one shop per cart already cap it below the limit; prove the guard anyway.
    for (const shopId of SHOP_IDS) {
      const slots = new Set(shopItemsFor(shopId).map((item) => item.slot));
      expect(slots.size).toBeLessThanOrEqual(MAX_CART_ITEMS);
    }
    const fullCart: FittingState = {
      preview: {},
      cart: Array.from({ length: MAX_CART_ITEMS }, (_, index) => `x.${index}`),
    };
    expect(addToCart(fullCart, TEE, [])).toEqual({ ok: false, reason: 'full' });
  });
});

describe('receipt and Pay', () => {
  it('prices each line, the total, and the balance after', () => {
    const receipt = buildReceipt([TEE, SHORTS], STARTING_COINS);
    expect(receipt.lines).toEqual([
      { itemId: TEE, priceCoins: 2195 },
      { itemId: SHORTS, priceCoins: 1695 },
    ]);
    expect(receipt.total).toBe(3890);
    expect(receipt.total).toBe(cartTotal([TEE, SHORTS]));
    expect(receipt.balanceAfter).toBe(STARTING_COINS - 3890);
    expect(receipt.missing).toBe(0);
  });

  it('blocks Pay with a reason when empty, signed out, or too expensive', () => {
    expect(payBlockReason(buildReceipt([], STARTING_COINS), true)).toBe('empty');
    expect(payBlockReason(buildReceipt([TEE], STARTING_COINS), false)).toBe('signIn');
    const poor = buildReceipt([TEE, SHORTS], 3840);
    expect(poor.missing).toBe(50);
    expect(payBlockReason(poor, true)).toBe('insufficient');
    expect(payBlockReason(buildReceipt([TEE], 2195), true)).toBeNull();
  });
});

describe('idempotency attempt', () => {
  it('reuses the key for the same cart in any order and renews it when the cart changes', () => {
    const makeKey = vi.fn().mockReturnValueOnce('key-1').mockReturnValueOnce('key-2');
    const first = attemptFor(null, [TEE, SHORTS], makeKey);
    expect(first.key).toBe('key-1');
    expect(attemptFor(first, [SHORTS, TEE], makeKey)).toBe(first);
    expect(attemptFor(first, [TEE], makeKey).key).toBe('key-2');
    expect(makeKey).toHaveBeenCalledTimes(2);
  });
});

const RECEIPT = {
  purchaseId: '8b0a5a3e-0000-4000-8000-000000000001',
  totalCoins: 3890,
  coinsAfter: STARTING_COINS - 3890,
  items: [
    { itemId: TEE, priceCoins: 2195 },
    { itemId: SHORTS, priceCoins: 1695 },
  ],
  equipment: { ...EMPTY_EQUIPMENT, top: TEE, bottom: SHORTS },
  replayed: false,
};

function rpcClient(response: unknown): { client: ShopRpcClient; rpc: ReturnType<typeof vi.fn> } {
  const rpc = vi.fn(async () => response);
  return { client: { rpc } as unknown as ShopRpcClient, rpc };
}

describe('paying', () => {
  beforeEach(() => {
    useGameStore.getState().resetWallet();
    useGameStore.getState().resetCosmetics();
  });

  it('applies the server receipt to wallet, ownership and equipment', () => {
    useGameStore.getState().setWallet({ coins: STARTING_COINS, gems: 17 });
    applyPurchase(RECEIPT);
    const state = useGameStore.getState();
    expect(state.coins).toBe(STARTING_COINS - 3890);
    expect(state.gems).toBe(17);
    expect(state.ownedItems).toEqual([TEE, SHORTS]);
    expect(state.equipment).toEqual(RECEIPT.equipment);
  });

  it('keeps items bought earlier when a new receipt arrives', () => {
    useGameStore.getState().setCosmetics({ ownedItems: [CAP], equipment: { head: CAP } });
    applyPurchase({ ...RECEIPT, equipment: { ...RECEIPT.equipment, head: CAP } });
    expect(useGameStore.getState().ownedItems).toEqual([CAP, TEE, SHORTS]);
    expect(useGameStore.getState().equipment.head).toBe(CAP);
  });

  it('sends equip=true and the shown total, then applies the receipt', async () => {
    const { client, rpc } = rpcClient({
      data: {
        purchase_id: RECEIPT.purchaseId,
        total_coins: RECEIPT.totalCoins,
        coins_after: RECEIPT.coinsAfter,
        items: RECEIPT.items.map((line) => ({
          item_id: line.itemId,
          price_coins: line.priceCoins,
        })),
        equipment: RECEIPT.equipment,
        replayed: false,
      },
      error: null,
    });
    const result = await payCart(client, {
      itemIds: [TEE, SHORTS],
      expectedTotal: 3890,
      idempotencyKey: 'key-1',
    });
    expect(result.ok).toBe(true);
    expect(rpc).toHaveBeenCalledWith('purchase_items', {
      p_item_ids: [TEE, SHORTS],
      p_expected_total: 3890,
      p_idempotency_key: 'key-1',
      p_equip: true,
    });
    expect(useGameStore.getState().coins).toBe(STARTING_COINS - 3890);
  });

  it('takes a worn dress off after buying trousers, and keeps the purchase if that fails', async () => {
    for (const fails of [false, true]) {
      useGameStore.getState().setCosmetics({ ownedItems: [DRESS], equipment: { top: DRESS } });
      const worn = { ...EMPTY_EQUIPMENT, top: DRESS, bottom: SHORTS };
      const rpc = vi.fn(async (name: string) => {
        if (name === 'set_equipment') {
          return fails
            ? { data: null, error: { code: 'P0001', message: 'no_character' } }
            : { data: { ...worn, top: null }, error: null };
        }
        return {
          data: {
            purchase_id: RECEIPT.purchaseId,
            total_coins: 1695,
            coins_after: STARTING_COINS - 1695,
            items: [{ item_id: SHORTS, price_coins: 1695 }],
            equipment: worn,
            replayed: false,
          },
          error: null,
        };
      });
      const result = await payCart({ rpc } as unknown as ShopRpcClient, {
        itemIds: [SHORTS],
        expectedTotal: 1695,
        idempotencyKey: 'key-dress',
      });
      expect(result.ok).toBe(true);
      expect(rpc).toHaveBeenLastCalledWith('set_equipment', { p_slots: { top: null } });
      expect(useGameStore.getState().equipment).toEqual({ ...worn, top: fails ? DRESS : null });
    }
  });

  it('leaves wallet and wardrobe untouched when the server refuses', async () => {
    const { client } = rpcClient({
      data: null,
      error: { code: 'P0001', message: 'insufficient_funds' },
    });
    const result = await payCart(client, {
      itemIds: [TEE],
      expectedTotal: 2195,
      idempotencyKey: 'key-2',
    });
    expect(result).toMatchObject({
      ok: false,
      code: 'insufficient_funds',
      messageKey: 'shop.error.insufficientFunds',
    });
    expect(useGameStore.getState().coins).toBe(STARTING_COINS);
    expect(useGameStore.getState().ownedItems).toEqual([]);
  });
  it('re-reads ownership when the server says an item is already owned', async () => {
    const { client } = rpcClient({
      data: null,
      error: { code: 'P0001', message: 'already_owned' },
    });
    const refresh = vi.fn().mockResolvedValue({ ownedItems: [TEE], equipment: null });
    const result = await payCart(
      client,
      { itemIds: [TEE], expectedTotal: 2195, idempotencyKey: 'key-3' },
      refresh,
    );
    expect(result).toMatchObject({ ok: false, code: 'already_owned' });
    expect(refresh).toHaveBeenCalledOnce();
    expect(useGameStore.getState().ownedItems).toEqual([TEE]);
    expect(useGameStore.getState().coins).toBe(STARTING_COINS);
  });

  it('does not refresh ownership for other refusals', async () => {
    const { client } = rpcClient({
      data: null,
      error: { code: 'P0001', message: 'insufficient_funds' },
    });
    const refresh = vi.fn();
    await payCart(client, { itemIds: [TEE], expectedTotal: 2195, idempotencyKey: 'k4' }, refresh);
    expect(refresh).not.toHaveBeenCalled();
  });
});
