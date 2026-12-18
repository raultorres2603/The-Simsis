import { COSMETIC_SLOTS, EMPTY_EQUIPMENT, SHOP_ITEMS } from '@the-simsis/game-config';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useGameStore } from '../state/useGameStore';
import type { ShopRpcClient } from './shopApi';
import { changeEquipment, ownedItemsBySlot } from './wardrobe';

const TEE = 'top.kinetik.track-tee';
const CAP = 'head.kinetik.sport-cap';
const SHORTS = 'bottom.kinetik.sprint-shorts';
const DRESS = SHOP_ITEMS.find((item) => item.onePiece)!.id;

function client(response: unknown): { client: ShopRpcClient; rpc: ReturnType<typeof vi.fn> } {
  const rpc = vi.fn(async () => response);
  return { client: { rpc } as unknown as ShopRpcClient, rpc };
}

beforeEach(() => {
  useGameStore.getState().resetCosmetics();
});

describe('ownedItemsBySlot', () => {
  it('groups owned ids by slot in the given slot order and skips empty slots', () => {
    const groups = ownedItemsBySlot([CAP, TEE, 'unknown.item'], COSMETIC_SLOTS);
    expect(groups).toEqual([
      { slot: 'top', itemIds: [TEE] },
      { slot: 'head', itemIds: [CAP] },
    ]);
  });
});

describe('store cosmetics', () => {
  it('drops unknown ids, duplicates and items that are not owned or in the wrong slot', () => {
    useGameStore.getState().setCosmetics({
      ownedItems: [TEE, TEE, 'nope', 42],
      equipment: { top: TEE, head: CAP, bottom: TEE, shoes: 'nope' },
    });
    const state = useGameStore.getState();
    expect(state.ownedItems).toEqual([TEE]);
    expect(state.equipment).toEqual({ ...EMPTY_EQUIPMENT, top: TEE });
  });

  it('resets to an empty wardrobe', () => {
    useGameStore.getState().setCosmetics({ ownedItems: [TEE], equipment: { top: TEE } });
    useGameStore.getState().resetCosmetics();
    expect(useGameStore.getState().ownedItems).toEqual([]);
    expect(useGameStore.getState().equipment).toEqual(EMPTY_EQUIPMENT);
  });

  it('is not part of the persisted local key', () => {
    const partial = useGameStore.persist.getOptions().partialize?.(useGameStore.getState());
    expect(Object.keys(partial ?? {})).not.toContain('ownedItems');
    expect(Object.keys(partial ?? {})).not.toContain('equipment');
  });
});

describe('changeEquipment', () => {
  it('equips an owned item through set_equipment and stores the returned equipment', async () => {
    useGameStore.getState().setCosmetics({ ownedItems: [TEE], equipment: {} });
    const { client: rpcClient, rpc } = client({ data: { top: TEE }, error: null });

    const result = await changeEquipment(rpcClient, TEE, true);

    expect(result.ok).toBe(true);
    expect(rpc).toHaveBeenCalledWith('set_equipment', { p_slots: { top: TEE } });
    expect(useGameStore.getState().equipment.top).toBe(TEE);
  });

  it('takes an item off by sending null for its slot', async () => {
    useGameStore.getState().setCosmetics({ ownedItems: [TEE], equipment: { top: TEE } });
    const { client: rpcClient, rpc } = client({ data: {}, error: null });

    const result = await changeEquipment(rpcClient, TEE, false);

    expect(result.ok).toBe(true);
    expect(rpc).toHaveBeenCalledWith('set_equipment', { p_slots: { top: null } });
    expect(useGameStore.getState().equipment.top).toBeNull();
  });

  it('takes a worn dress off when trousers go on, and leaves a normal top alone', async () => {
    const ownedItems = [DRESS, TEE, SHORTS];
    useGameStore.getState().setCosmetics({ ownedItems, equipment: { top: DRESS } });
    const { client: rpcClient, rpc } = client({ data: { bottom: SHORTS }, error: null });
    await changeEquipment(rpcClient, SHORTS, true);
    expect(rpc).toHaveBeenCalledWith('set_equipment', { p_slots: { bottom: SHORTS, top: null } });
    expect(useGameStore.getState().equipment.top).toBeNull();

    useGameStore.getState().setCosmetics({ ownedItems, equipment: { top: TEE } });
    await changeEquipment(rpcClient, SHORTS, true);
    expect(rpc).toHaveBeenLastCalledWith('set_equipment', { p_slots: { bottom: SHORTS } });
  });

  it('refuses an item the account does not own without calling the database', async () => {
    const { client: rpcClient, rpc } = client({ data: {}, error: null });
    const result = await changeEquipment(rpcClient, TEE, true);

    expect(result).toMatchObject({ ok: false, code: 'not_owned' });
    expect(rpc).not.toHaveBeenCalled();
  });

  it('keeps what is worn when the database refuses', async () => {
    useGameStore.getState().setCosmetics({ ownedItems: [TEE], equipment: { top: TEE } });
    const { client: rpcClient } = client({
      data: null,
      error: { message: 'not_owned', code: 'P0001' },
    });

    const result = await changeEquipment(rpcClient, TEE, false);

    expect(result).toMatchObject({ ok: false, code: 'not_owned' });
    expect(useGameStore.getState().equipment.top).toBe(TEE);
  });

  it('keeps what is worn when the network fails', async () => {
    useGameStore.getState().setCosmetics({ ownedItems: [TEE], equipment: { top: TEE } });
    const rpc = vi.fn(async () => {
      throw new Error('offline');
    });

    const result = await changeEquipment({ rpc } as unknown as ShopRpcClient, TEE, false);

    expect(result).toMatchObject({ ok: false, code: 'unreachable' });
    expect(useGameStore.getState().equipment.top).toBe(TEE);
  });
});
