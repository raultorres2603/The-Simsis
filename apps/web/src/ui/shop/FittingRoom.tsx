import {
  MAX_CART_ITEMS,
  SHOP_NAME_KEYS,
  getShopItem,
  type MessageKey,
  type ShopItem,
  type ShopCategory,
  type ShopId,
} from '@the-simsis/game-config';
import { Check, Coins, DoorOpen } from 'lucide-react';
import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { getSupabaseClient } from '../../auth/client';
import { useAuthStore } from '../../auth/useAuthStore';
import { loadCosmetics } from '../../account/accountPersistence';
import { AssetBoundary } from '../../game/loaders/AssetErrorBoundary';
import { coverScreen, leaveShop } from '../../game/world/travel';
import {
  EMPTY_FITTING,
  addToCart,
  attemptFor,
  buildReceipt,
  categoriesForShop,
  clearPreviewForEquipped,
  draftEquipment,
  groupBySlot,
  itemsInCategory,
  newIdempotencyKey,
  payBlockReason,
  payCart,
  removeFromCart,
  togglePreview,
  type CheckoutAttempt,
  type FittingGroupId,
  type FittingState,
  type PayBlock,
} from '../../shop/fittingRoom';
import type { PurchaseReceipt, ShopRpcClient } from '../../shop/shopApi';
import { changeEquipment } from '../../shop/wardrobe';
import { useGameStore, useTranslation } from '../../state/useGameStore';
import { useWorldStore } from '../../state/useWorldStore';
import { AvatarStage } from '../illustrations/AvatarStage';
import { CharacterStudio } from '../illustrations/CharacterStudio';
import { readStudioStage } from '../illustrations/avatarStudioPreference';
import { SLOT_LABELS } from './slotLabels';

const CATEGORY_LABELS: Record<ShopCategory, MessageKey> = {
  clothing: 'fitting.category.clothing',
  accessory: 'fitting.category.accessory',
  hair: 'fitting.category.hair',
};

const groupLabel = (id: FittingGroupId): MessageKey =>
  id === 'onePiece' ? 'fitting.group.onePiece' : SLOT_LABELS[id];

const PAY_BLOCK_KEYS: Record<PayBlock, MessageKey> = {
  empty: 'fitting.reason.empty',
  signIn: 'fitting.reason.signIn',
  insufficient: 'fitting.reason.insufficient',
};

type Step = 'browse' | 'checkout' | 'paid';

function readClient(): ShopRpcClient | null {
  try {
    return getSupabaseClient();
  } catch {
    return null;
  }
}

function FittingRoomBody({ shopId }: { shopId: ShopId }) {
  const { t, locale } = useTranslation();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const appearance = useGameStore((state) => state.appearance);
  const coins = useGameStore((state) => state.coins);
  const ownedItems = useGameStore((state) => state.ownedItems);
  const equipment = useGameStore((state) => state.equipment);
  const showToast = useGameStore((state) => state.showToast);
  const signedIn = useAuthStore((state) => state.status === 'signed-in');

  const categories = useMemo(() => categoriesForShop(shopId), [shopId]);
  const [category, setCategory] = useState<ShopCategory>(categories[0] ?? 'clothing');
  // Which section of the category is listed; a category without it lists its first one.
  const [groupId, setGroupId] = useState<FittingGroupId | null>(null);
  const [fitting, setFitting] = useState<FittingState>(EMPTY_FITTING);
  const [step, setStep] = useState<Step>('browse');
  const [paying, setPaying] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const [revealed, setRevealed] = useState(false);
  const [errorKey, setErrorKey] = useState<MessageKey | null>(null);
  const [paid, setPaid] = useState<PurchaseReceipt | null>(null);
  const [status, setStatus] = useState('');
  const [pendingEquip, setPendingEquip] = useState<string | null>(null);
  const attemptRef = useRef<CheckoutAttempt | null>(null);
  const stage = useMemo(() => readStudioStage(), []);

  const numberFormatter = useMemo(() => new Intl.NumberFormat(locale), [locale]);
  const formatCoins = (value: number) => numberFormatter.format(value);

  const draft = useMemo(() => draftEquipment(equipment, fitting), [equipment, fitting]);
  const receipt = useMemo(() => buildReceipt(fitting.cart, coins), [fitting.cart, coins]);
  const block = payBlockReason(receipt, signedIn);
  const shopName = t(SHOP_NAME_KEYS[shopId]);
  const itemName = (itemId: string): string => {
    const item = getShopItem(itemId);
    return item ? t(item.nameKey) : itemId;
  };

  // Native modal dialog: focus trap and inert world. The world keeps running
  // underneath. Opening starts black and fades in (the dialog sits above the
  // travel cover, so it carries its own fade).
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (!dialog.open) dialog.showModal();
    const frame = window.requestAnimationFrame(() => setRevealed(true));
    return () => window.cancelAnimationFrame(frame);
  }, []);

  const goOut = useCallback(async () => {
    if (leaving || paying) return;
    setLeaving(true);
    // Fade the room to black, close the dialog onto the already-black cover, then
    // let the server place the character at the shop exit.
    await coverScreen();
    dialogRef.current?.close();
    await leaveShop(shopId);
  }, [leaving, paying, shopId]);

  // Escape is "Go out", never a silent close of the dialog.
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    const onCancel = (event: Event) => {
      event.preventDefault();
      void goOut();
    };
    dialog.addEventListener('cancel', onCancel);
    return () => dialog.removeEventListener('cancel', onCancel);
  }, [goOut]);

  const choosePreview = (itemId: string) => {
    const wasPreviewing = Object.values(fitting.preview).includes(itemId);
    setFitting((current) => togglePreview(current, itemId));
    setStatus(
      t(wasPreviewing ? 'fitting.status.reverted' : 'fitting.status.previewing', {
        item: itemName(itemId),
      }),
    );
  };

  const addItem = (itemId: string) => {
    const result = addToCart(fitting, itemId, ownedItems);
    if (!result.ok) {
      if (result.reason === 'full') setStatus(t('fitting.cart.full'));
      return;
    }
    setFitting(result.state);
    setErrorKey(null);
    setStatus(
      result.replaced
        ? t('fitting.status.replaced', { item: itemName(itemId), old: itemName(result.replaced) })
        : t('fitting.status.added', { item: itemName(itemId) }),
    );
  };

  const removeItem = (itemId: string) => {
    setFitting((current) => removeFromCart(current, itemId));
    setErrorKey(null);
    setStatus(t('fitting.status.removed', { item: itemName(itemId) }));
  };

  const equipOwned = async (itemId: string) => {
    const client = readClient();
    if (!client) {
      showToast(t('shop.error.unreachable'));
      return;
    }
    setPendingEquip(itemId);
    setStatus(t('fitting.status.equipping', { item: itemName(itemId) }));
    const result = await changeEquipment(client, itemId, true);
    setPendingEquip(null);
    if (result.ok) {
      setFitting((current) => clearPreviewForEquipped(current, itemId));
      setStatus(t('wardrobe.status.equipped', { item: itemName(itemId) }));
    } else {
      setStatus(t(result.messageKey));
      showToast(t(result.messageKey));
    }
  };

  const refreshCosmetics = async () => {
    const userId = useAuthStore.getState().userId;
    if (!userId) return null;
    return loadCosmetics(getSupabaseClient(), userId);
  };

  const pay = async () => {
    if (paying || block) return;
    const client = readClient();
    if (!client) {
      setErrorKey('shop.error.unreachable');
      return;
    }
    setPaying(true);
    setErrorKey(null);
    // The same cart reuses its key, so a retry after a lost reply cannot charge twice.
    const attempt = attemptFor(attemptRef.current, fitting.cart, newIdempotencyKey);
    attemptRef.current = attempt;
    const result = await payCart(
      client,
      {
        itemIds: fitting.cart,
        expectedTotal: receipt.total,
        idempotencyKey: attempt.key,
      },
      refreshCosmetics,
    );
    setPaying(false);
    if (result.ok) {
      attemptRef.current = null;
      setPaid(result.value);
      setFitting(EMPTY_FITTING);
      setStep('paid');
    } else {
      // The cart stays so the player can retry or change it.
      setErrorKey(result.messageKey);
    }
  };

  const continueShopping = () => {
    setPaid(null);
    setErrorKey(null);
    setStep('browse');
  };

  const groups = useMemo(() => groupBySlot(itemsInCategory(shopId, category)), [shopId, category]);
  const group = groups.find((entry) => entry.slot === groupId) ?? groups[0];
  const reasonText = block
    ? t(PAY_BLOCK_KEYS[block], { missing: formatCoins(receipt.missing) })
    : '';

  const renderItem = (item: ShopItem) => {
    const name = t(item.nameKey);
    const owned = ownedItems.includes(item.id);
    const worn = equipment[item.slot] === item.id;
    const inCart = fitting.cart.includes(item.id);
    const previewing = draft[item.slot] === item.id && !worn;
    return (
      <li key={item.id} className="fitting-item" data-previewing={previewing} data-owned={owned}>
        <button
          type="button"
          className="fitting-item__select"
          disabled={pendingEquip !== null}
          aria-pressed={previewing}
          aria-label={t('fitting.item.preview.aria', {
            item: name,
            price: formatCoins(item.priceCoins),
          })}
          onClick={() => choosePreview(item.id)}
        >
          <span className="fitting-item__name">{name}</span>
          <span className="fitting-item__meta">
            {owned ? (
              <span className="wardrobe__badge">
                {worn ? t('wardrobe.equipped') : t('fitting.item.owned')}
              </span>
            ) : (
              t('fitting.item.price', { price: formatCoins(item.priceCoins) })
            )}
            {inCart ? <span className="wardrobe__badge">{t('fitting.item.inCart')}</span> : null}
          </span>
        </button>
        {owned ? (
          worn ? (
            <Check size={20} aria-hidden="true" className="fitting-item__worn" />
          ) : (
            <button
              type="button"
              className="button button--ghost"
              disabled={pendingEquip !== null}
              aria-label={t('wardrobe.equip.aria', { item: name })}
              onClick={() => void equipOwned(item.id)}
            >
              {t(pendingEquip === item.id ? 'wardrobe.equipping' : 'wardrobe.equip')}
            </button>
          )
        ) : inCart ? (
          <button
            type="button"
            className="button button--ghost"
            disabled={pendingEquip !== null}
            aria-label={t('fitting.cart.remove.aria', { item: name })}
            onClick={() => removeItem(item.id)}
          >
            {t('fitting.cart.remove')}
          </button>
        ) : (
          <button
            type="button"
            className="button button--primary"
            disabled={pendingEquip !== null}
            aria-label={t('fitting.cart.add.aria', { item: name })}
            onClick={() => addItem(item.id)}
          >
            {t('fitting.cart.add')}
          </button>
        )}
      </li>
    );
  };

  return (
    <dialog
      ref={dialogRef}
      className="fitting-room"
      data-leaving={leaving}
      data-revealed={revealed}
      aria-labelledby={titleId}
    >
      <div className="fitting-room__surface">
        <header className="fitting-room__header">
          <div className="fitting-room__heading">
            <h2 id={titleId} className="fitting-room__title">
              {t(shopId === 'barber' ? 'fitting.title.hair' : 'fitting.title')}
            </h2>
            <p className="fitting-room__shop">{shopName}</p>
          </div>
          <div className="currency-chip currency-chip--coins fitting-room__balance">
            <Coins size={20} aria-hidden="true" />
            <span className="currency-chip__value" data-testid="fitting-balance">
              {t('fitting.balance', { coins: formatCoins(coins) })}
            </span>
          </div>
          <button
            type="button"
            className="button button--ghost fitting-room__out"
            disabled={leaving || paying}
            onClick={() => void goOut()}
          >
            <DoorOpen size={18} aria-hidden="true" />
            {t('fitting.goOut')}
          </button>
        </header>

        <div className="fitting-room__body">
          <section className="fitting-room__stage" aria-label={t('fitting.stage')}>
            <div className="creator-preview__stage" data-stage={stage}>
              <AssetBoundary
                resetKey={`fitting-studio-${stage}`}
                loadingFallback={<AvatarStage appearance={appearance} stage={stage} />}
                errorFallback={<AvatarStage appearance={appearance} stage={stage} />}
              >
                <CharacterStudio appearance={appearance} equipment={draft} stage={stage} />
              </AssetBoundary>
            </div>
            <p className="creator-preview__hint">{t('fitting.stage.hint')}</p>
          </section>

          <section className="fitting-room__panel">
            {step === 'browse' ? (
              <>
                {categories.length > 1 ? (
                  <div className="segmented" role="group" aria-label={t('fitting.categories')}>
                    {categories.map((entry) => (
                      <button
                        key={entry}
                        type="button"
                        className="segmented__option"
                        aria-pressed={category === entry}
                        onClick={() => setCategory(entry)}
                      >
                        {t(CATEGORY_LABELS[entry])}
                      </button>
                    ))}
                  </div>
                ) : null}

                {groups.length > 1 ? (
                  <div
                    className="segmented segmented--wrap"
                    role="group"
                    aria-label={t('fitting.groups')}
                  >
                    {groups.map((entry) => (
                      <button
                        key={entry.slot}
                        type="button"
                        className="segmented__button"
                        aria-pressed={entry === group}
                        onClick={() => setGroupId(entry.slot)}
                      >
                        {t(groupLabel(entry.slot))}
                      </button>
                    ))}
                  </div>
                ) : null}

                <ul
                  className="fitting-list"
                  aria-label={t('fitting.items.label', { shop: shopName })}
                >
                  {group?.items.map(renderItem)}
                </ul>

                <div className="fitting-cart" aria-label={t('fitting.cart.title')} role="group">
                  <h3 className="fitting-cart__title">
                    {t('fitting.cart.title')} ({fitting.cart.length}/{MAX_CART_ITEMS})
                  </h3>
                  {fitting.cart.length === 0 ? (
                    <p className="creator-field__hint">{t('fitting.cart.empty')}</p>
                  ) : (
                    <ul className="fitting-cart__lines">
                      {receipt.lines.map((line) => (
                        <li key={line.itemId} className="fitting-cart__line">
                          <span>{itemName(line.itemId)}</span>
                          <span>{formatCoins(line.priceCoins)}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                  <p className="fitting-cart__total">
                    <span>{t('fitting.cart.total')}</span>
                    <strong>{formatCoins(receipt.total)}</strong>
                  </p>
                  <button
                    type="button"
                    className="button button--primary"
                    disabled={fitting.cart.length === 0 || pendingEquip !== null}
                    onClick={() => {
                      setErrorKey(null);
                      setStep('checkout');
                    }}
                  >
                    {t('fitting.cart.checkout')}
                  </button>
                  {fitting.cart.length > 0 ? (
                    <p className="creator-field__hint">{t('fitting.goOut.hint')}</p>
                  ) : null}
                </div>
              </>
            ) : null}

            {step === 'checkout' ? (
              <div className="fitting-receipt">
                <h3 className="fitting-cart__title">{t('fitting.receipt.title')}</h3>
                <ul className="fitting-cart__lines" aria-label={t('fitting.receipt.lines')}>
                  {receipt.lines.map((line) => (
                    <li key={line.itemId} className="fitting-cart__line">
                      <span>{itemName(line.itemId)}</span>
                      <span>{formatCoins(line.priceCoins)}</span>
                    </li>
                  ))}
                </ul>
                <dl className="fitting-receipt__sums">
                  <div>
                    <dt>{t('fitting.receipt.total')}</dt>
                    <dd data-testid="receipt-total">{formatCoins(receipt.total)}</dd>
                  </div>
                  <div>
                    <dt>{t('fitting.receipt.balance')}</dt>
                    <dd>{formatCoins(receipt.balance)}</dd>
                  </div>
                  <div>
                    <dt>{t('fitting.receipt.after')}</dt>
                    <dd data-negative={receipt.balanceAfter < 0}>
                      {formatCoins(receipt.balanceAfter)}
                    </dd>
                  </div>
                </dl>
                {block ? (
                  <p className="panel-notice" role="note" id="fitting-pay-reason">
                    {reasonText}
                  </p>
                ) : null}
                {errorKey ? (
                  <p className="fitting-error" role="alert">
                    {t(errorKey)}
                  </p>
                ) : null}
                <div className="fitting-receipt__actions">
                  <button
                    type="button"
                    className="button button--ghost"
                    disabled={paying}
                    onClick={() => {
                      setErrorKey(null);
                      setStep('browse');
                    }}
                  >
                    {t('fitting.back')}
                  </button>
                  <button
                    type="button"
                    className="button button--primary"
                    disabled={block !== null || paying}
                    aria-busy={paying}
                    aria-describedby={block ? 'fitting-pay-reason' : undefined}
                    onClick={() => void pay()}
                  >
                    {paying
                      ? t('fitting.paying')
                      : t('fitting.pay', { total: formatCoins(receipt.total) })}
                  </button>
                </div>
              </div>
            ) : null}

            {step === 'paid' && paid ? (
              <div className="fitting-receipt" role="status">
                <h3 className="fitting-cart__title">{t('fitting.paid.title')}</h3>
                <p>{t('fitting.paid.body', { total: formatCoins(paid.totalCoins) })}</p>
                {paid.replayed ? (
                  <p className="panel-notice" role="note">
                    {t('fitting.paid.replayed')}
                  </p>
                ) : null}
                <ul className="fitting-cart__lines">
                  {paid.items.map((line) => (
                    <li key={line.itemId} className="fitting-cart__line">
                      <span>{itemName(line.itemId)}</span>
                      <span>{formatCoins(line.priceCoins)}</span>
                    </li>
                  ))}
                </ul>
                <div className="fitting-receipt__actions">
                  <button type="button" className="button button--ghost" onClick={continueShopping}>
                    {t('fitting.paid.more')}
                  </button>
                  <button
                    type="button"
                    className="button button--primary"
                    disabled={leaving}
                    onClick={() => void goOut()}
                  >
                    {t('fitting.goOut')}
                  </button>
                </div>
              </div>
            ) : null}
          </section>
        </div>

        <p className="sr-only" role="status" aria-live="polite">
          {status}
        </p>
        <div className="fitting-room__fade" aria-hidden="true" />
      </div>
    </dialog>
  );
}

/** Full-screen studio opened from the clerk dialog; owns the preview, cart and checkout. */
export function FittingRoom() {
  const shopId = useWorldStore((state) => state.fittingShopId);
  return shopId ? <FittingRoomBody key={shopId} shopId={shopId} /> : null;
}
