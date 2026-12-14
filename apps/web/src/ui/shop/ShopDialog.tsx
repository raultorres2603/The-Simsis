import {
  MALL_WORLD,
  SHOP_NAME_KEYS,
  getWorldShop,
  type MessageKey,
  type ShopId,
} from '@the-simsis/game-config';
import { useCallback, useEffect, useId, useRef } from 'react';
import { enterFittingRoom, leaveShop } from '../../game/world/travel';
import { useTranslation } from '../../state/useGameStore';
import { useWorldStore } from '../../state/useWorldStore';

const GREETING_KEYS: Record<ShopId, MessageKey> = {
  kinetik: 'shop.dialog.greeting.kinetik',
  strideLab: 'shop.dialog.greeting.strideLab',
  atelierNorte: 'shop.dialog.greeting.atelierNorte',
  olaStreet: 'shop.dialog.greeting.olaStreet',
  barber: 'shop.dialog.greeting.barber',
};

function ShopDialogBody({ shopId }: { shopId: ShopId }) {
  const { t } = useTranslation();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const textId = useId();
  const soonId = useId();
  const hasFittingRoom = shopId !== 'barber';
  const shop = getWorldShop(MALL_WORLD, shopId);

  // The native modal dialog traps focus and closes on Escape. Escape only
  // dismisses the dialog; it never teleports or travels.
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    const onClose = () => useWorldStore.getState().closeShop();
    dialog.addEventListener('close', onClose);
    if (!dialog.open) dialog.showModal();
    return () => dialog.removeEventListener('close', onClose);
  }, []);

  const dismiss = useCallback(() => dialogRef.current?.close(), []);

  return (
    <dialog
      ref={dialogRef}
      className="panel-dialog shop-dialog"
      aria-labelledby={titleId}
      aria-describedby={textId}
    >
      <div className="panel-surface">
        <header className="panel-header">
          <div className="panel-header__text">
            <h2 id={titleId} className="panel-title">
              {t(SHOP_NAME_KEYS[shopId])}
            </h2>
            <p className="panel-subtitle">
              {t('shop.dialog.clerk', { name: shop?.npc.name ?? '' })}
            </p>
          </div>
        </header>
        <div className="panel-content">
          <p id={textId} className="shop-dialog__greeting">
            {t(GREETING_KEYS[shopId])}
          </p>
          {hasFittingRoom ? null : (
            <p id={soonId} className="shop-dialog__soon">
              {t('shop.dialog.soon')}
            </p>
          )}
        </div>
        <footer className="panel-footer shop-dialog__actions">
          <button
            type="button"
            className="shop-dialog__button"
            disabled={!hasFittingRoom}
            aria-describedby={hasFittingRoom ? undefined : soonId}
            onClick={() => {
              dismiss();
              void enterFittingRoom(shopId);
            }}
          >
            {t(shopId === 'barber' ? 'shop.dialog.tryHair' : 'shop.dialog.try')}
          </button>
          <button
            type="button"
            className="shop-dialog__button shop-dialog__button--primary"
            onClick={() => {
              dismiss();
              void leaveShop(shopId);
            }}
          >
            {t('shop.dialog.leave')}
          </button>
        </footer>
      </div>
    </dialog>
  );
}

/** Clerk dialog opened by clicking a shop counter. "Try on" opens the fitting room (the barber follows in 40F). */
export function ShopDialog() {
  const shopId = useWorldStore((state) => state.shopId);
  return shopId ? <ShopDialogBody key={shopId} shopId={shopId} /> : null;
}
