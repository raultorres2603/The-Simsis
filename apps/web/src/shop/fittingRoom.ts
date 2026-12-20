import {
  MAX_CART_ITEMS,
  SHOP_ITEMS,
  getShopItem,
  isOnePiece,
  type CosmeticSlot,
  type Equipment,
  type ShopCategory,
  type ShopId,
  type ShopItem,
} from '@the-simsis/game-config';
import { useGameStore } from '../state/useGameStore';
import {
  purchaseItems,
  type PurchaseReceipt,
  type ShopResult,
  type ShopRpcClient,
} from './shopApi';
import { changeEquipment } from './wardrobe';

/**
 * Pure fitting-room logic (TASK-040 slice 40D): what is previewed, what is in
 * the cart, what the receipt says, and when Pay is allowed. The component only
 * renders this. The database stays the price and ownership authority; these
 * numbers are what the player sees and what is sent as the expected total.
 */

const CATEGORY_ORDER: readonly ShopCategory[] = ['clothing', 'accessory', 'hair'];

/** Categories a shop actually sells, in display order. */
export function categoriesForShop(shopId: ShopId): ShopCategory[] {
  return CATEGORY_ORDER.filter((category) =>
    SHOP_ITEMS.some((item) => item.shopId === shopId && item.category === category),
  );
}

/** Only the current shop's items, grouped by category, in catalog order. */
export function itemsInCategory(shopId: ShopId, category: ShopCategory): ShopItem[] {
  return SHOP_ITEMS.filter((item) => item.shopId === shopId && item.category === category);
}

/** A wardrobe slot, with dresses and suits (which live in `top`) on their own. */
export type FittingGroupId = CosmeticSlot | 'onePiece';

export interface FittingGroup {
  slot: FittingGroupId;
  items: ShopItem[];
}

/**
 * Splits a list into slot sections, keeping catalog order. The fitting room
 * shows one section at a time.
 */
export function groupBySlot(items: readonly ShopItem[]): FittingGroup[] {
  const groups: FittingGroup[] = [];
  for (const item of items) {
    const slot = item.onePiece ? 'onePiece' : item.slot;
    const group = groups.find((entry) => entry.slot === slot);
    if (group) group.items.push(item);
    else groups.push({ slot, items: [item] });
  }
  return groups;
}

export interface FittingState {
  /** Item shown on the character per slot, owned or not. */
  preview: Readonly<Partial<Record<CosmeticSlot, string>>>;
  /** Items to buy: at most one per slot, at most MAX_CART_ITEMS. */
  cart: readonly string[];
}

export const EMPTY_FITTING: Readonly<FittingState> = Object.freeze({ preview: {}, cart: [] });

type Preview = FittingState['preview'];

/**
 * A preview with `item` on. A dress and trousers cannot show together, so the
 * one tried last replaces the other.
 */
function withPreview(preview: Preview, item: ShopItem): Preview {
  const next = { ...preview, [item.slot]: item.id };
  if (item.onePiece) delete next.bottom;
  if (item.slot === 'bottom' && isOnePiece(next.top)) delete next.top;
  return next;
}

/**
 * Previews an item on the character. Deselecting restores displaced cart items
 * in the affected slots, falling back to what is worn. Unknown ids are ignored.
 */
export function togglePreview(state: FittingState, itemId: string): FittingState {
  const item = getShopItem(itemId);
  if (!item) return state;
  if (state.preview[item.slot] !== itemId) {
    return { ...state, preview: withPreview(state.preview, item) };
  }
  let preview: Preview = { ...state.preview };
  const cleared = { ...preview };
  delete cleared[item.slot];
  preview = cleared;
  for (const id of state.cart) {
    const cartItem = getShopItem(id);
    if (!cartItem || id === itemId) continue;
    const affected =
      cartItem.slot === item.slot ||
      (item.onePiece && cartItem.slot === 'bottom') ||
      (item.slot === 'bottom' && cartItem.onePiece);
    if (!affected || preview[cartItem.slot]) continue;
    if (cartItem.onePiece && preview.bottom) continue;
    if (cartItem.slot === 'bottom' && isOnePiece(preview.top)) continue;
    preview = withPreview(preview, cartItem);
  }
  return { ...state, preview };
}

/** Let a successfully equipped owned item take precedence over conflicting previews. */
export function clearPreviewForEquipped(state: FittingState, itemId: string): FittingState {
  const item = getShopItem(itemId);
  if (!item) return state;
  const preview = { ...state.preview };
  delete preview[item.slot];
  if (item.onePiece) delete preview.bottom;
  if (item.slot === 'bottom' && isOnePiece(preview.top)) delete preview.top;
  return { ...state, preview };
}

export type AddToCartResult =
  | { ok: true; state: FittingState; replaced: string | null }
  | { ok: false; reason: 'unknown' | 'owned' | 'full' };

/**
 * Adds an unowned item. A cart item in the same slot is replaced (one item per
 * slot), and the item is previewed so what is bought is what is shown.
 */
export function addToCart(
  state: FittingState,
  itemId: string,
  ownedItems: readonly string[],
): AddToCartResult {
  const item = getShopItem(itemId);
  if (!item) return { ok: false, reason: 'unknown' };
  if (ownedItems.includes(itemId)) return { ok: false, reason: 'owned' };

  const replaced = state.cart.find((id) => getShopItem(id)?.slot === item.slot) ?? null;
  const rest = state.cart.filter((id) => id !== replaced && id !== itemId);
  if (rest.length >= MAX_CART_ITEMS) return { ok: false, reason: 'full' };

  return {
    ok: true,
    replaced: replaced === itemId ? null : replaced,
    state: {
      preview: withPreview(state.preview, item),
      cart: [...rest, itemId],
    },
  };
}

/** Removes an item from the cart and restores any displaced cart previews. */
export function removeFromCart(state: FittingState, itemId: string): FittingState {
  const item = getShopItem(itemId);
  if (!item || !state.cart.includes(itemId)) return state;
  const next = { ...state, cart: state.cart.filter((id) => id !== itemId) };
  return next.preview[item.slot] === itemId ? togglePreview(next, itemId) : next;
}

/** What the character wears in the studio: worn items with previewed slots replaced. */
export function draftEquipment(worn: Equipment, state: FittingState): Equipment {
  const draft: Equipment = { ...worn };
  for (const [slot, itemId] of Object.entries(state.preview) as [CosmeticSlot, string][]) {
    if (getShopItem(itemId)?.slot === slot) draft[slot] = itemId;
  }
  // Trying trousers on takes the worn dress off, or they would stay hidden.
  if (state.preview.bottom && !state.preview.top && isOnePiece(draft.top)) draft.top = null;
  return draft;
}

export interface ReceiptLine {
  itemId: string;
  priceCoins: number;
}

export interface Receipt {
  lines: ReceiptLine[];
  total: number;
  balance: number;
  balanceAfter: number;
  /** Coins missing to afford the cart; 0 when affordable. */
  missing: number;
}

export function buildReceipt(cart: readonly string[], balance: number): Receipt {
  const lines: ReceiptLine[] = [];
  for (const itemId of cart) {
    const item = getShopItem(itemId);
    if (item) lines.push({ itemId, priceCoins: item.priceCoins });
  }
  const total = lines.reduce((sum, line) => sum + line.priceCoins, 0);
  return {
    lines,
    total,
    balance,
    balanceAfter: balance - total,
    missing: Math.max(0, total - balance),
  };
}

export type PayBlock = 'empty' | 'signIn' | 'insufficient';

/** Why Pay is disabled, or `null` when the player can pay. The server still decides. */
export function payBlockReason(receipt: Receipt, signedIn: boolean): PayBlock | null {
  if (receipt.lines.length === 0) return 'empty';
  if (!signedIn) return 'signIn';
  if (receipt.missing > 0) return 'insufficient';
  return null;
}

export interface CheckoutAttempt {
  key: string;
  signature: string;
}

function signatureOf(cart: readonly string[]): string {
  return [...cart].sort().join('|');
}

/**
 * One idempotency key per checkout attempt: the same cart reuses the key (a
 * retry after a lost reply never double charges), a changed cart gets a new one.
 */
export function attemptFor(
  previous: CheckoutAttempt | null,
  cart: readonly string[],
  makeKey: () => string,
): CheckoutAttempt {
  const signature = signatureOf(cart);
  return previous && previous.signature === signature ? previous : { key: makeKey(), signature };
}

export function newIdempotencyKey(): string {
  return globalThis.crypto.randomUUID();
}

/** Applies a successful receipt: wallet, ownership and what is worn come from the server reply. */
export function applyPurchase(receipt: PurchaseReceipt): void {
  const state = useGameStore.getState();
  state.setWallet({ coins: receipt.coinsAfter, gems: state.gems });
  const owned = [...new Set([...state.ownedItems, ...receipt.items.map((line) => line.itemId)])];
  state.setCosmetics({ ownedItems: owned, equipment: receipt.equipment });
}

/** Reads the account's ownership and equipment again; null when the read failed. */
export type RefreshCosmetics = () => Promise<{ ownedItems: unknown; equipment: unknown } | null>;

/**
 * Trousers bought while a dress is worn would stay hidden under it, so the dress
 * comes off. A failure only leaves the dress on: the purchase is already done.
 */
async function uncoverBottom(client: ShopRpcClient, bought: readonly string[]): Promise<void> {
  const { top } = useGameStore.getState().equipment;
  if (!top || !isOnePiece(top) || bought.includes(top)) return;
  if (!bought.some((id) => getShopItem(id)?.slot === 'bottom')) return;
  await changeEquipment(client, top, false);
}

/**
 * Pays the cart with `equip: true` and applies the receipt. A refusal leaves the wallet
 * alone. `already_owned` means the client's ownership list is stale (for example the
 * first load failed), so it is re-read from the server when `refresh` is given.
 */
export async function payCart(
  client: ShopRpcClient,
  request: { itemIds: readonly string[]; expectedTotal: number; idempotencyKey: string },
  refresh?: RefreshCosmetics,
): Promise<ShopResult<PurchaseReceipt>> {
  const result = await purchaseItems(client, { ...request, equip: true });
  if (result.ok) {
    applyPurchase(result.value);
    await uncoverBottom(client, request.itemIds);
  } else if (result.code === 'already_owned' && refresh) {
    try {
      const cosmetics = await refresh();
      if (cosmetics) useGameStore.getState().setCosmetics(cosmetics);
    } catch {
      // Keep the refusal; a later reload still repairs the list.
    }
  }
  return result;
}
