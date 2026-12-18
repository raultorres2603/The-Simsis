import {
  getShopItem,
  isOnePiece,
  type CosmeticSlot,
  type Equipment,
} from '@the-simsis/game-config';
import { useGameStore } from '../state/useGameStore';
import { setEquipment, shopErrorKey, type ShopResult, type ShopRpcClient } from './shopApi';

/** Owned items grouped by slot, in the order the wardrobe lists them. */
export function ownedItemsBySlot(
  ownedItems: readonly string[],
  slots: readonly CosmeticSlot[],
): { slot: CosmeticSlot; itemIds: string[] }[] {
  return slots
    .map((slot) => ({
      slot,
      itemIds: ownedItems.filter((id) => getShopItem(id)?.slot === slot),
    }))
    .filter((group) => group.itemIds.length > 0);
}

/**
 * Equips (`equip` true) or takes off one owned item through the `set_equipment`
 * RPC. The browser never writes the table: the store only changes to what the
 * database returned, so a refused or failed call leaves what is worn untouched.
 * Taking an item off returns the slot to the free creator colour. Putting trousers
 * on takes off a worn dress, which would hide them.
 */
export async function changeEquipment(
  client: ShopRpcClient,
  itemId: string,
  equip: boolean,
): Promise<ShopResult<Equipment>> {
  const item = getShopItem(itemId);
  const state = useGameStore.getState();
  if (!item || !state.ownedItems.includes(itemId)) {
    return { ok: false, code: 'not_owned', messageKey: shopErrorKey('not_owned') };
  }

  const uncover = equip && item.slot === 'bottom' && isOnePiece(state.equipment.top);
  const result = await setEquipment(client, {
    [item.slot]: equip ? item.id : null,
    ...(uncover ? { top: null } : {}),
  });
  if (result.ok) useGameStore.getState().setEquipment(result.value);
  return result;
}
