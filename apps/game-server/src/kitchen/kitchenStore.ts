import type {
  HomeCookStartClientMessage,
  HomeKitchen,
  KitchenError,
  Vec2,
} from '@the-simsis/game-types';
import { parseHomeKitchen } from '@the-simsis/validation';
import {
  createServiceRpc,
  serviceRpcOptions,
  type ServiceRpcEnv,
  type ServiceRpcOptions,
} from '../supabase/serviceRpc';

export type CookOrder = Omit<HomeCookStartClientMessage, 'type'>;

type Refused = { readonly ok: false; readonly code: KitchenError };
export type KitchenResult = { readonly ok: true; readonly kitchen: HomeKitchen } | Refused;
export type KitchenPayment =
  { readonly ok: true; readonly kitchen: HomeKitchen; readonly coinsAfter: number } | Refused;
export type KitchenServing =
  { readonly ok: true; readonly kitchen: HomeKitchen; readonly orderId: string } | Refused;

/**
 * TASK-087: the kitchen of a home, through service-role-only functions. The database decides what things
 * cost, that there was time to cook, what is left and when it goes off; the room has already checked the
 * furniture.
 */
export interface KitchenStore {
  /** Null when the read failed. */
  load(userId: string): Promise<HomeKitchen | null>;
  /** Pays for the ingredients. The same request again returns the result, so a lost answer is no harm. */
  start(userId: string, order: CookOrder): Promise<KitchenPayment>;
  /** Somebody begins, or goes on. */
  resume(userId: string): Promise<KitchenResult>;
  /** Keeps the finished work; `isWorking` when they go on. */
  save(userId: string, doneMs: number, isWorking: boolean): Promise<KitchenResult>;
  discardCooking(userId: string): Promise<KitchenResult>;
  storeDish(userId: string, dishId: string): Promise<KitchenResult>;
  discardDish(userId: string, dishId: string): Promise<KitchenResult>;
  serveDish(userId: string, dishId: string): Promise<KitchenServing>;
  /** The plate of a serving that has been eaten. */
  leavePlate(userId: string, servingId: string, at: Vec2): Promise<KitchenResult>;
  washPlate(userId: string, plateId: string): Promise<KitchenResult>;
  /** The player is connected, in this room or in any other, or has just left: food goes off by this. */
  tickClock(userId: string, isLeaving: boolean): Promise<void>;
}

/** Codes raised by the functions of the kitchen. Anything else is a failure on our side. */
const ERRORS: Readonly<Record<string, KitchenError>> = {
  busy: 'busy',
  price_changed: 'price-changed',
  insufficient_funds: 'insufficient-funds',
  gone: 'gone',
  gone_off: 'gone-off',
  fridge_full: 'fridge-full',
  no_plates: 'no-plates',
};

const UNAVAILABLE: Refused = { ok: false, code: 'unavailable' };

export function createKitchenStore(options: ServiceRpcOptions): KitchenStore {
  const rpc = createServiceRpc(options);

  /** The kitchen after a change, with the rest of the answer, or why not. */
  async function change(
    name: string,
    params: Record<string, unknown>,
  ): Promise<{ ok: true; kitchen: HomeKitchen; rest: Record<string, unknown> } | Refused> {
    try {
      const { status, json } = await rpc(name, params);
      const row = (json ?? {}) as Record<string, unknown>;
      if (status === 200) {
        const { cooking, dishes, plates, ...rest } = row;
        const kitchen = parseHomeKitchen({ cooking, dishes, plates });
        if (kitchen) return { ok: true, kitchen, rest };
      }
      const code = typeof row.message === 'string' ? ERRORS[row.message] : undefined;
      if (code) return { ok: false, code };
      logFailure(name, status);
    } catch {
      logFailure(name);
    }
    return UNAVAILABLE;
  }

  return {
    async load(userId) {
      const result = await change('home_kitchen', { p_user: userId });
      return result.ok ? result.kitchen : null;
    },

    async start(userId, { requestId, recipeId, servings, expectedCoins }) {
      const result = await change('home_cook_start', {
        p_user: userId,
        p_key: requestId,
        p_recipe: recipeId,
        p_servings: servings,
        p_expected_coins: expectedCoins,
      });
      if (!result.ok) return result;
      const { coinsAfter } = result.rest;
      return Number.isSafeInteger(coinsAfter)
        ? { ok: true, kitchen: result.kitchen, coinsAfter: coinsAfter as number }
        : UNAVAILABLE;
    },

    resume: (userId) => change('home_cook_resume', { p_user: userId }),

    save: (userId, doneMs, isWorking) =>
      change('home_cook_save', { p_user: userId, p_done_ms: doneMs, p_working: isWorking }),

    discardCooking: (userId) => change('home_cook_discard', { p_user: userId }),

    storeDish: (userId, dishId) => change('home_dish_store', { p_user: userId, p_dish: dishId }),

    discardDish: (userId, dishId) =>
      change('home_dish_discard', { p_user: userId, p_dish: dishId }),

    async serveDish(userId, dishId) {
      const result = await change('home_dish_serve', { p_user: userId, p_dish: dishId });
      if (!result.ok) return result;
      const { orderId } = result.rest;
      return typeof orderId === 'string'
        ? { ok: true, kitchen: result.kitchen, orderId }
        : UNAVAILABLE;
    },

    leavePlate: (userId, servingId, { x, z }) =>
      change('home_plate_leave', { p_user: userId, p_serving: servingId, p_x: x, p_z: z }),

    washPlate: (userId, plateId) => change('home_plate_wash', { p_user: userId, p_plate: plateId }),

    async tickClock(userId, isLeaving) {
      try {
        const { status } = await rpc('online_tick', { p_user: userId, p_leaving: isLeaving });
        // PostgREST answers 204 to a function that returns nothing.
        if (status >= 300) logFailure('online_tick', status);
      } catch {
        logFailure('online_tick');
      }
    },
  };
}

/** Returns null when the server has no service key: nobody can cook then. */
export function createKitchenStoreFromEnv(
  env: ServiceRpcEnv,
  fetchImpl?: typeof fetch,
): KitchenStore | null {
  const options = serviceRpcOptions(env);
  return options && createKitchenStore({ ...options, ...(fetchImpl ? { fetchImpl } : {}) });
}

function logFailure(what: string, status?: number): void {
  // Never log the key, the user id, or the request body.
  console.warn(`[kitchen] ${what} failed${status ? ` (HTTP ${status})` : ''}`);
}
