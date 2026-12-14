import { COSMETIC_SLOTS, getShopItem, type CosmeticSlot } from '@the-simsis/game-config';
import type { MessageKey } from '@the-simsis/game-config';
import { Check } from 'lucide-react';
import { useMemo, useState } from 'react';
import { getSupabaseClient } from '../../auth/client';
import type { ShopRpcClient } from '../../shop/shopApi';
import { changeEquipment, ownedItemsBySlot } from '../../shop/wardrobe';
import { useGameStore, useTranslation } from '../../state/useGameStore';

const SLOT_LABELS: Record<CosmeticSlot, MessageKey> = {
  top: 'wardrobe.slot.top',
  bottom: 'wardrobe.slot.bottom',
  shoes: 'wardrobe.slot.shoes',
  head: 'wardrobe.slot.head',
  face: 'wardrobe.slot.face',
  bag: 'wardrobe.slot.bag',
  hairColor: 'wardrobe.slot.hairColor',
  hairStyle: 'wardrobe.slot.hairStyle',
};

function readClient(): ShopRpcClient | null {
  try {
    return getSupabaseClient();
  } catch {
    return null;
  }
}

/**
 * Owned items per slot with Equip / Take off. Every change goes through the
 * `set_equipment` RPC; the worn items shown (and previewed on the character
 * next to this tab) are whatever the database last returned.
 */
export function WardrobeTab() {
  const { t } = useTranslation();
  const ownedItems = useGameStore((state) => state.ownedItems);
  const equipment = useGameStore((state) => state.equipment);
  const showToast = useGameStore((state) => state.showToast);
  const [pendingId, setPendingId] = useState<string | null>(null);
  const [status, setStatus] = useState('');

  const groups = useMemo(() => ownedItemsBySlot(ownedItems, COSMETIC_SLOTS), [ownedItems]);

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

  return (
    <div className="wardrobe">
      <header className="wardrobe__header">
        <h3 className="creator-group__title">{t('wardrobe.title')}</h3>
        <p className="creator-field__hint">{t('wardrobe.hint')}</p>
      </header>

      {groups.length === 0 ? (
        <p className="panel-notice" role="note">
          {t('wardrobe.empty')}
        </p>
      ) : (
        groups.map(({ slot, itemIds }) => (
          <section key={slot} className="creator-group" aria-label={t(SLOT_LABELS[slot])}>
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
                      disabled={pendingId !== null}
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
        ))
      )}

      <p className="sr-only" role="status" aria-live="polite">
        {status}
      </p>
    </div>
  );
}
