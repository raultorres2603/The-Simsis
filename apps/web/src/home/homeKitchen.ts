import {
  cookMoment,
  getRecipe,
  homePieces,
  isBoxed,
  piecesFor,
  recipeCoins,
  translate,
  type HomePieces,
  type HomeUse,
  type MessageKey,
  type RecipeDefinition,
} from '@the-simsis/game-config';
import type {
  HomeCookStartClientMessage,
  HomeDish,
  HomeItem,
  HomeKitchenRejectedServerMessage,
  HomeKitchenServerMessage,
  HomePlate,
  RecipeId,
} from '@the-simsis/game-types';
import { useGameStore } from '../state/useGameStore';
import { useRoomStore } from '../state/useRoomStore';
import { useWorldStore } from '../state/useWorldStore';

/**
 * What there is in the kitchen of the home (TASK-087), as the room tells it, on the clock of this browser;
 * and the payment of a recipe, which is kept until it is answered. What the character does with it is in
 * `game/world/homeActivity.ts`.
 */

/** A dish, and when it goes off by the clock of this browser, which only runs while the player is here. */
export interface KitchenDish extends Omit<HomeDish, 'keepsMs'> {
  readonly goesOffAt: number;
}

/** A dish that is paid and not done yet. */
export interface CookingView {
  readonly recipeId: RecipeId;
  readonly servings: number;
  /** Seconds of work done at `at`. */
  readonly doneSeconds: number;
  readonly at: number;
  /** Who is at it: the player of this window, of another one, or nobody. */
  readonly by: 'me' | 'other' | null;
}

export interface KitchenView {
  readonly cooking: CookingView | null;
  readonly dishes: readonly KitchenDish[];
  readonly plates: readonly HomePlate[];
}

/** The payment of a recipe. A retry repeats the id, so the database charges once. */
export interface CookOrder {
  readonly requestId: string;
  readonly recipeId: RecipeId;
  readonly servings: number;
  readonly isWaiting: boolean;
  readonly error: MessageKey | null;
}

/** How long a payment waits for the room before the player may try again. */
export const COOK_ORDER_TIMEOUT_MS = 15_000;

// ---------------------------------------------------------------------------
// The furniture
// ---------------------------------------------------------------------------

/** Whether a piece of the home can be used now: in its place, delivered and put together. */
export function isUsable(item: HomeItem): boolean {
  return !isBoxed(item) && !useWorldStore.getState().delivery?.missing.has(item.id);
}

/** The pieces of the home for each thing. */
export function usablePieces(): HomePieces {
  return homePieces(useGameStore.getState().home?.items ?? [], isUsable);
}

/** Every piece that is good for one thing. */
export function usablePiecesFor(use: HomeUse): HomeItem[] {
  return piecesFor(use, useGameStore.getState().home?.items ?? [], isUsable);
}

// ---------------------------------------------------------------------------
// What there is
// ---------------------------------------------------------------------------

export const dishOnWorktop = (kitchen: KitchenView | null): KitchenDish | undefined =>
  kitchen?.dishes.find((dish) => dish.place === 'worktop');

export const hasGoneOff = ({ goesOffAt }: KitchenDish, now: number = Date.now()): boolean =>
  goesOffAt <= now;

export function recipeName(recipeId: string): string {
  const { locale } = useGameStore.getState();
  const recipe = getRecipe(recipeId);
  return recipe ? translate(locale, recipe.nameKey) : '';
}

/** `encimera libre, horno y nevera`, in the language of the player. */
export function stationNames(uses: readonly HomeUse[]): string {
  const { locale } = useGameStore.getState();
  const names = uses.map((use) => translate(locale, `kitchen.station.${use}`));
  return new Intl.ListFormat(locale).format(names);
}

/** Seconds of the recipe that are done now. */
export function cookedSeconds(cooking: CookingView, now: number = Date.now()): number {
  return cooking.doneSeconds + (cooking.by ? Math.max(0, now - cooking.at) / 1000 : 0);
}

/** The step that is under way, or the one to go on from. */
export const cookingStep = (cooking: CookingView, now?: number) =>
  cookMoment(getRecipe(cooking.recipeId)!, cookedSeconds(cooking, now));

function viewOf({ cooking, dishes, plates }: HomeKitchenServerMessage['kitchen']): KitchenView {
  const now = Date.now();
  const { selfId } = useRoomStore.getState();
  return {
    cooking: cooking && {
      recipeId: cooking.recipeId,
      servings: cooking.servings,
      doneSeconds: cooking.doneMs / 1000,
      at: now,
      by: cooking.playerId === null ? null : cooking.playerId === selfId ? 'me' : 'other',
    },
    dishes: dishes.map(({ keepsMs, ...dish }) => ({ ...dish, goesOffAt: now + keepsMs })),
    plates,
  };
}

/** Whether a recipe has been paid with this message, so the character can begin. */
export function setKitchen({ kitchen, paid }: HomeKitchenServerMessage): boolean {
  const { setKitchen: keep, cookOrder, setCookOrder } = useWorldStore.getState();
  keep(viewOf(kitchen));
  if (!paid) return false;
  const { gems, setWallet } = useGameStore.getState();
  setWallet({ coins: paid.coinsAfter, gems });
  if (cookOrder?.requestId !== paid.requestId) return false;
  stopTimer();
  setCookOrder(null);
  // An answer that was repeated may come when the dish is done.
  return kitchen.cooking !== null;
}

// ---------------------------------------------------------------------------
// Paying for a recipe
// ---------------------------------------------------------------------------

type SendOrder = (order: Omit<HomeCookStartClientMessage, 'type'>) => boolean;

let timer: ReturnType<typeof setTimeout> | null = null;

function stopTimer(): void {
  if (timer) clearTimeout(timer);
  timer = null;
}

const priceOf = (recipeId: RecipeId, servings: number): number =>
  recipeCoins(getRecipe(recipeId)!, servings);

/** Pays for the ingredients. A failed or lost try of the same recipe keeps its id. */
export function payRecipe(recipe: RecipeDefinition, servings: number, send: SendOrder): void {
  const { cookOrder: last, setCookOrder } = useWorldStore.getState();
  if (last?.isWaiting) return;
  const recipeId = recipe.id;
  const isSame = last?.recipeId === recipeId && last.servings === servings;
  const requestId = isSame ? last.requestId : globalThis.crypto.randomUUID();
  const order = { requestId, recipeId, servings };
  if (!send({ ...order, expectedCoins: recipeCoins(recipe, servings) })) {
    setCookOrder({ ...order, isWaiting: false, error: 'kitchen.offline' });
    return;
  }
  setCookOrder({ ...order, isWaiting: true, error: null });
  stopTimer();
  timer = setTimeout(() => {
    timer = null;
    const waiting = useWorldStore.getState().cookOrder;
    if (waiting?.requestId !== requestId) return;
    setCookOrder({ ...waiting, isWaiting: false, error: 'kitchen.error.unavailable' });
  }, COOK_ORDER_TIMEOUT_MS);
}

/** The connection came back while a payment was waiting: the same request gets its answer. */
export function resumeCookOrder(send: SendOrder): void {
  const order = useWorldStore.getState().cookOrder;
  if (!order?.isWaiting) return;
  const { requestId, recipeId, servings } = order;
  send({ requestId, recipeId, servings, expectedCoins: priceOf(recipeId, servings) });
}

/** False when the refusal is not of the payment: it is news for who asked for something else. */
export function cookOrderRejected({ requestId, code }: HomeKitchenRejectedServerMessage): boolean {
  const { cookOrder, setCookOrder } = useWorldStore.getState();
  if (!requestId || cookOrder?.requestId !== requestId) return false;
  stopTimer();
  // The id stays: the room also says no when the answer of the database was lost, and then it is paid.
  setCookOrder({ ...cookOrder, isWaiting: false, error: `kitchen.error.${code}` });
  return true;
}
