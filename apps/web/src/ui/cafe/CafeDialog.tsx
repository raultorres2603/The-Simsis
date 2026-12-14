import {
  CAFE_NAME_KEYS,
  DRINKS,
  getWorldCafe,
  translate,
  type CafeId,
  type DrinkId,
} from '@the-simsis/game-config';
import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { getSupabaseClient } from '../../auth/client';
import { getActiveWorld } from '../../game/world/activeWorld';
import { holdDrink } from '../../game/world/heldDrink';
import { orderDrink } from '../../shop/cafeApi';
import { newIdempotencyKey } from '../../shop/fittingRoom';
import { useGameStore, useTranslation } from '../../state/useGameStore';
import { useWorldStore } from '../../state/useWorldStore';

/** One order attempt: the key is reused when the same drink is retried. */
interface Attempt {
  drinkId: DrinkId;
  key: string;
}

function CafeDialogBody({ cafeId }: { cafeId: CafeId }) {
  const { t } = useTranslation();
  const coins = useGameStore((state) => state.coins);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const attemptRef = useRef<Attempt | null>(null);
  const titleId = useId();
  const [pending, setPending] = useState<DrinkId | null>(null);
  const [error, setError] = useState<string | null>(null);
  const clerk = getWorldCafe(getActiveWorld(), cafeId)?.npc.name ?? '';

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    const onClose = () => useWorldStore.getState().closeCafe();
    dialog.addEventListener('close', onClose);
    if (!dialog.open) dialog.showModal();
    return () => dialog.removeEventListener('close', onClose);
  }, []);

  const dismiss = useCallback(() => dialogRef.current?.close(), []);

  const order = useCallback(
    async (drinkId: DrinkId, priceCoins: number) => {
      if (pending) return;
      const attempt =
        attemptRef.current?.drinkId === drinkId
          ? attemptRef.current
          : { drinkId, key: newIdempotencyKey() };
      attemptRef.current = attempt;
      setPending(drinkId);
      setError(null);

      const result = await orderDrink(getSupabaseClient(), {
        cafeId,
        drinkId,
        expectedPrice: priceCoins,
        idempotencyKey: attempt.key,
      });
      setPending(null);

      const store = useGameStore.getState();
      if (!result.ok) {
        setError(translate(store.locale, result.messageKey));
        return;
      }
      attemptRef.current = null;
      store.setWallet({ coins: result.value.coinsAfter, gems: store.gems });
      holdDrink(drinkId);
      store.showToast(
        translate(store.locale, 'cafe.served', {
          drink: translate(store.locale, `cafe.drink.${drinkId}`),
        }),
      );
      dismiss();
    },
    [cafeId, dismiss, pending],
  );

  return (
    <dialog
      ref={dialogRef}
      className="panel-dialog shop-dialog cafe-dialog"
      aria-labelledby={titleId}
    >
      <div className="panel-surface">
        <header className="panel-header">
          <div className="panel-header__text">
            <h2 id={titleId} className="panel-title">
              {t(CAFE_NAME_KEYS[cafeId])}
            </h2>
            <p className="panel-subtitle">
              {clerk ? `${clerk} · ` : ''}
              {t('cafe.subtitle')}
            </p>
          </div>
        </header>
        <div className="panel-content">
          <p className="cafe-dialog__balance">{t('cafe.balance', { coins })}</p>
          <ul className="cafe-dialog__menu">
            {DRINKS.map((drink) => (
              <li key={drink.id} className="cafe-dialog__item">
                <span className="cafe-dialog__name">{t(drink.nameKey)}</span>
                <span className="cafe-dialog__price">
                  {t('cafe.price', { coins: drink.priceCoins })}
                </span>
                <button
                  type="button"
                  className="shop-dialog__button shop-dialog__button--primary"
                  disabled={pending !== null || coins < drink.priceCoins}
                  onClick={() => void order(drink.id, drink.priceCoins)}
                >
                  {pending === drink.id ? t('cafe.ordering') : t('cafe.order')}
                </button>
              </li>
            ))}
          </ul>
          {error ? (
            <p role="alert" className="cafe-dialog__error">
              {error}
            </p>
          ) : null}
        </div>
        <footer className="panel-footer shop-dialog__actions">
          <button type="button" className="shop-dialog__button" onClick={dismiss}>
            {t('cafe.close')}
          </button>
        </footer>
      </div>
    </dialog>
  );
}

/** Menu opened by clicking a café counter. Ordering debits coins through `order_drink`. */
export function CafeDialog() {
  const cafeId = useWorldStore((state) => state.cafeId);
  return cafeId ? <CafeDialogBody key={cafeId} cafeId={cafeId} /> : null;
}
