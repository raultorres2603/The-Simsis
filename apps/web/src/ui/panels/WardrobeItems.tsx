import { getShopItem, type CosmeticSlot } from '@the-simsis/game-config';
import { Check } from 'lucide-react';
import { useMemo, useState } from 'react';
import { getSupabaseClient } from '../../auth/client';
import type { ShopRpcClient } from '../../shop/shopApi';
import { changeEquipment, ownedItemsBySlot } from '../../shop/wardrobe';
import { useGameStore, useTranslation } from '../../state/useGameStore';
import { SLOT_LABELS } from '../shop/slotLabels';

function readClient(): ShopRpcClient | null {
  try {
    return getSupabaseClient();
  } catch {
    return null;
  }
}

/** One equipment action and announcement shared by every slot in the panel. */
export function useWardrobe() {
  const { t } = useTranslation();
  const ownedItems = useGameStore((state) => state.ownedItems);
  const equipment = useGameStore((state) => state.equipment);
  const showToast = useGameStore((state) => state.showToast);
  const [pendingId, setPendingId] = useState<string | null>(null);
  const [status, setStatus] = useState('');

  const toggle = async (itemId: string, equip: boolean) => {
    const item = getShopItem(itemId);
    if (!item || pendingId) return;
    const client = readClient();
    if (!client) {
      showToast(t('shop.error.unreachable'));
      return;
    }

    setPendingId(itemId);
    const result = await changeEquipment(client, itemId, equip);
    setPendingId(null);
    if (result.ok) {
      setStatus(
        t(equip ? 'wardrobe.status.equipped' : 'wardrobe.status.unequipped', {
          item: t(item.nameKey),
        }),
      );
    } else {
      showToast(t(result.messageKey));
    }
  };

  return { equipment, ownedItems, pending: pendingId !== null, status, toggle };
}

export function WardrobeItems({
  wardrobe,
  slots,
  showEmpty = false,
}: {
  wardrobe: ReturnType<typeof useWardrobe>;
  slots: readonly CosmeticSlot[];
  showEmpty?: boolean;
}) {
  const { t } = useTranslation();
  const { equipment, ownedItems, pending, toggle } = wardrobe;
  const groups = useMemo(() => ownedItemsBySlot(ownedItems, slots), [ownedItems, slots]);

  if (groups.length === 0) {
    return showEmpty ? (
      <p className="panel-notice" role="note">
        {t('wardrobe.empty')}
      </p>
    ) : null;
  }

  return (
    <div className="wardrobe">
      {groups.map(({ slot, itemIds }) => (
        <section key={slot} className="creator-subgroup" aria-label={t(SLOT_LABELS[slot])}>
          <h4 className="creator-field__label">{t(SLOT_LABELS[slot])}</h4>
          <ul className="wardrobe__list">
            {itemIds.map((itemId) => {
              const item = getShopItem(itemId);
              if (!item) return null;
              const worn = equipment[slot] === itemId;
              const name = t(item.nameKey);
              return (
                <li key={itemId} className="wardrobe__item" data-worn={worn}>
                  <span className="wardrobe__name">
                    {worn ? <Check size={16} aria-hidden="true" /> : null}
                    {name}
                    {worn ? (
                      <span className="wardrobe__badge">{t('wardrobe.equipped')}</span>
                    ) : null}
                  </span>
                  <button
                    type="button"
                    className={worn ? 'button button--ghost' : 'button button--primary'}
                    disabled={pending}
                    aria-label={t(worn ? 'wardrobe.unequip.aria' : 'wardrobe.equip.aria', {
                      item: name,
                    })}
                    onClick={() => void toggle(itemId, !worn)}
                  >
                    {t(worn ? 'wardrobe.unequip' : 'wardrobe.equip')}
                  </button>
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </div>
  );
}
