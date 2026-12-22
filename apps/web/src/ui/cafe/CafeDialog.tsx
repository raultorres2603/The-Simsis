import {
  CAFE_NAME_KEYS,
  DRINKS,
  FOODS,
  getWorldCafe,
  translate,
  type CafeId,
  type ConsumableKind,
  type DrinkId,
  type FoodId,
  type MessageKey,
  formatMoney,
} from '@the-simsis/game-config';
import { useCallback, useEffect, useId, useRef, useState, type KeyboardEvent } from 'react';
import { getSupabaseClient } from '../../auth/client';
import { getActiveWorld } from '../../game/world/activeWorld';
import { heldItemName, holdItem } from '../../game/world/heldItem';
import { orderDrink, orderFood } from '../../shop/cafeApi';
import { newIdempotencyKey } from '../../shop/fittingRoom';
import { useGameStore, useTranslation } from '../../state/useGameStore';
import { useWorldStore } from '../../state/useWorldStore';

/** One order attempt: the key is reused when the same item is retried. */
interface Attempt {
  kind: ConsumableKind;
  itemId: DrinkId | FoodId;
  key: string;
}

interface MenuEntry {
  readonly id: DrinkId | FoodId;
  readonly nameKey: MessageKey;
  readonly priceCoins: number;
}

const TABS: readonly ConsumableKind[] = ['drink', 'food'];
const TAB_LABELS: Record<ConsumableKind, MessageKey> = {
  drink: 'cafe.tab.drinks',
  food: 'cafe.tab.food',
};
const MENUS: Record<ConsumableKind, readonly MenuEntry[]> = { drink: DRINKS, food: FOODS };

function CafeDialogBody({ cafeId }: { cafeId: CafeId }) {
  const { t, locale } = useTranslation();
  const coins = useGameStore((state) => state.coins);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const attemptRef = useRef<Attempt | null>(null);
  const titleId = useId();
  const tabsId = useId();
  const [tab, setTab] = useState<ConsumableKind>('drink');
  const [pending, setPending] = useState<string | null>(null);
  const held = useWorldStore((state) => state.heldItem);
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
    async (kind: ConsumableKind, itemId: DrinkId | FoodId, priceCoins: number) => {
      if (pending) return;
      const store = useGameStore.getState();
      // One item in the hand at a time; buying a second would waste coins.
      if (useWorldStore.getState().heldItem) {
        setError(translate(store.locale, 'cafe.handsFull'));
        return;
      }
      const attempt =
        attemptRef.current?.kind === kind && attemptRef.current.itemId === itemId
          ? attemptRef.current
          : { kind, itemId, key: newIdempotencyKey() };
      attemptRef.current = attempt;
      setPending(`${kind}:${itemId}`);
      setError(null);

      const client = getSupabaseClient();
      const result =
        kind === 'drink'
          ? await orderDrink(client, {
              cafeId,
              drinkId: itemId as DrinkId,
              expectedPrice: priceCoins,
              idempotencyKey: attempt.key,
            })
          : await orderFood(client, {
              cafeId,
              foodId: itemId as FoodId,
              expectedPrice: priceCoins,
              idempotencyKey: attempt.key,
            });
      setPending(null);

      const latest = useGameStore.getState();
      if (!result.ok) {
        setError(translate(latest.locale, result.messageKey));
        return;
      }
      attemptRef.current = null;
      latest.setWallet({ coins: result.value.coinsAfter, gems: latest.gems });
      holdItem(kind, itemId, result.value.orderId);
      const name = heldItemName({ kind, itemId } as Parameters<typeof heldItemName>[0]);
      latest.showToast(
        kind === 'drink'
          ? translate(latest.locale, 'cafe.served', { drink: name })
          : translate(latest.locale, 'cafe.servedFood', { item: name }),
      );
      dismiss();
    },
    [cafeId, dismiss, pending],
  );

  const onTabKey = useCallback(
    (event: KeyboardEvent<HTMLButtonElement>) => {
      if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
      event.preventDefault();
      const next: ConsumableKind = tab === 'drink' ? 'food' : 'drink';
      setTab(next);
      event.currentTarget.parentElement
        ?.querySelector<HTMLButtonElement>(`[role="tab"][id$="-${next}"]`)
        ?.focus();
    },
    [tab],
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
          <p className="cafe-dialog__balance">
            {t('cafe.balance', { coins: formatMoney(coins, locale) })}
          </p>
          {held ? (
            <p className="cafe-dialog__held">
              {t('cafe.holdingItem', { item: heldItemName(held) })}
            </p>
          ) : null}
          <div className="segmented" role="tablist" aria-label={t('cafe.subtitle')}>
            {TABS.map((id) => (
              <button
                key={id}
                type="button"
                role="tab"
                id={`${tabsId}-${id}`}
                className="segmented__option"
                aria-selected={tab === id}
                aria-controls={`${tabsId}-panel`}
                tabIndex={tab === id ? 0 : -1}
                onKeyDown={onTabKey}
                onClick={() => setTab(id)}
              >
                {t(TAB_LABELS[id])}
              </button>
            ))}
          </div>
          <ul
            className="cafe-dialog__menu"
            role="tabpanel"
            id={`${tabsId}-panel`}
            aria-labelledby={`${tabsId}-${tab}`}
          >
            {MENUS[tab].map((entry) => (
              <li key={entry.id} className="cafe-dialog__item">
                <span className="cafe-dialog__name">{t(entry.nameKey)}</span>
                <span className="cafe-dialog__price">
                  {t('cafe.price', { coins: formatMoney(entry.priceCoins, locale) })}
                </span>
                <button
                  type="button"
                  className="shop-dialog__button shop-dialog__button--primary"
                  disabled={pending !== null || held !== null || coins < entry.priceCoins}
                  onClick={() => void order(tab, entry.id, entry.priceCoins)}
                >
                  {pending === `${tab}:${entry.id}` ? t('cafe.ordering') : t('cafe.order')}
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

/** Menu opened by clicking a café counter. Ordering debits coins through `order_drink` / `order_food`. */
export function CafeDialog() {
  const cafeId = useWorldStore((state) => state.cafeId);
  return cafeId ? <CafeDialogBody key={cafeId} cafeId={cafeId} /> : null;
}
