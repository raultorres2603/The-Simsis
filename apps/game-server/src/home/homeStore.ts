import type { HomeDesign } from '@the-simsis/game-config';
import type { HomeChanges, HomeDelivery, HomeItem, HomeSaveError } from '@the-simsis/game-types';
import { parseHomeDelivery, parseHomeItems, parseHomeStructure } from '@the-simsis/validation';
import {
  createServiceRpc,
  serviceRpcOptions,
  type ServiceRpcEnv,
  type ServiceRpcOptions,
} from '../supabase/serviceRpc';

/** The furniture, the walls and the delivery of one home as stored. */
export interface HomeLayout extends HomeDesign {
  readonly revision: number;
  /** What the workers bring, counted from when it was read (TASK-082). */
  readonly delivery: HomeDelivery | null;
}

/** How long after opening the door each piece is installed. */
export interface ReadyPiece {
  readonly id: string;
  readonly seconds: number;
}

export type HomeCommit =
  | { readonly ok: true; readonly layout: HomeLayout; readonly coinsAfter: number }
  | { readonly ok: false; readonly code: HomeSaveError };

export interface HomeSaveRequest {
  readonly requestId: string;
  readonly revision: number;
  readonly expectedTotal: number;
  readonly changes: HomeChanges;
}

/** Paying workers to finish a box that is at home (TASK-084). */
export interface AssemblyCall {
  readonly requestId: string;
  readonly itemId: string;
  readonly expectedCoins: number;
}

/**
 * TASK-076: reads and saves the furniture and, since TASK-077, the walls of a home through the
 * service-role-only `home_layout` and `home_commit`. The database decides ownership, prices and
 * money; the room has already checked that the layout can be walked.
 */
export interface HomeStore {
  /** Null when the read failed. */
  load(userId: string): Promise<HomeLayout | null>;
  commit(userId: string, request: HomeSaveRequest): Promise<HomeCommit>;
  /** Null when the database refused: nothing on order, workers not there yet, or other pieces. */
  startDelivery(userId: string, ready: readonly ReadyPiece[]): Promise<HomeLayout | null>;
  /** The player begins with a box: the steps already done, or null when it cannot be. */
  startAssembly(userId: string, itemId: string): Promise<number | null>;
  /** Keeps the steps the player has finished; `isWorking` when they go on. False when refused. */
  saveAssembly(
    userId: string,
    itemId: string,
    progress: { readonly done: number; readonly isWorking: boolean },
  ): Promise<boolean>;
  callAssemblers(userId: string, call: AssemblyCall): Promise<HomeCommit>;
}

/** Codes raised by `home_commit` and `home_assembly_call`. Anything else is a failure on our side. */
const COMMIT_ERRORS: Readonly<Record<string, HomeSaveError>> = {
  stale_layout: 'stale-layout',
  unknown_item: 'stale-layout',
  not_sellable: 'invalid-layout',
  unknown_sku: 'invalid-layout',
  too_many_items: 'invalid-layout',
  invalid_structure: 'invalid-layout',
  unknown_finish: 'invalid-layout',
  price_changed: 'price-changed',
  insufficient_funds: 'insufficient-funds',
  delivery_running: 'delivery-running',
  // The room lets nobody pay for the assembly of what comes whole: it has been built, moved or sold.
  nothing_to_assemble: 'stale-layout',
};

/** What the database says to who pays: the new home and balance, or why not. */
function parseCommit(status: number, json: unknown): HomeCommit | null {
  const layout = status === 200 ? parseLayout(json) : null;
  const row = json as { coinsAfter?: unknown; message?: unknown } | null;
  if (layout && Number.isSafeInteger(row?.coinsAfter)) {
    return { ok: true, layout, coinsAfter: row!.coinsAfter as number };
  }
  const code = typeof row?.message === 'string' ? COMMIT_ERRORS[row.message] : undefined;
  return code ? { ok: false, code } : null;
}

export function createHomeStore(options: ServiceRpcOptions): HomeStore {
  const rpc = createServiceRpc(options);

  /** A payment: the same request again returns the result, so a lost answer is no harm. */
  async function pay(name: string, params: Record<string, unknown>): Promise<HomeCommit> {
    try {
      const { status, json } = await rpc(name, params);
      const result = parseCommit(status, json);
      if (result) return result;
      logFailure('save', status);
    } catch {
      logFailure('save');
    }
    return { ok: false, code: 'unavailable' };
  }

  /** An integer from the database, or null when it refused or did not answer. */
  async function count(name: string, params: Record<string, unknown>): Promise<number | null> {
    try {
      const { status, json } = await rpc(name, params);
      if (status === 200 && Number.isSafeInteger(json)) return json as number;
      logFailure('assembly', status);
    } catch {
      logFailure('assembly');
    }
    return null;
  }

  return {
    async load(userId) {
      // One retry: without the furniture nobody can sit down at home.
      for (let attempt = 0; attempt < 2; attempt += 1) {
        try {
          const { status, json } = await rpc('home_layout', { p_user: userId });
          const layout = status === 200 ? parseLayout(json) : null;
          if (layout) return layout;
          logFailure('load', status);
        } catch {
          logFailure('load');
        }
      }
      return null;
    },

    commit: (userId, { requestId, revision, expectedTotal, changes }) =>
      pay('home_commit', {
        p_user: userId,
        p_key: requestId,
        p_revision: revision,
        p_expected_total: expectedTotal,
        p_changes: changes,
      }),

    async startDelivery(userId, ready) {
      try {
        const { status, json } = await rpc('home_delivery_start', {
          p_user: userId,
          p_ready: ready,
        });
        const layout = status === 200 ? parseLayout(json) : null;
        if (layout) return layout;
        logFailure('delivery', status);
      } catch {
        logFailure('delivery');
      }
      return null;
    },

    startAssembly: (userId, itemId) =>
      count('home_assembly_start', { p_user: userId, p_item: itemId }),

    saveAssembly: async (userId, itemId, { done, isWorking }) =>
      (await count('home_assembly_save', {
        p_user: userId,
        p_item: itemId,
        p_done: done,
        p_working: isWorking,
      })) !== null,

    callAssemblers: (userId, { requestId, itemId, expectedCoins }) =>
      pay('home_assembly_call', {
        p_user: userId,
        p_key: requestId,
        p_item: itemId,
        p_expected_coins: expectedCoins,
      }),
  };
}

/** Returns null when the server has no service key: homes then have the landlord's furniture. */
export function createHomeStoreFromEnv(
  env: ServiceRpcEnv,
  fetchImpl?: typeof fetch,
): HomeStore | null {
  const options = serviceRpcOptions(env);
  return options && createHomeStore({ ...options, ...(fetchImpl ? { fetchImpl } : {}) });
}

/** The rows of the pieces with what is left to put together of each, which comes apart. */
function withAssembly(rows: unknown, assembly: unknown): unknown {
  if (!Array.isArray(rows) || !assembly) return rows;
  const byId = assembly as Record<string, HomeItem['assembly']>;
  return rows.map((row: { id: string }) =>
    Object.hasOwn(byId, row.id) ? { ...row, assembly: byId[row.id] } : row,
  );
}

function parseLayout(json: unknown): HomeLayout | null {
  if (typeof json !== 'object' || json === null) return null;
  const row = json as Record<string, unknown>;
  const items = parseHomeItems(withAssembly(row.items, row.assembly));
  const structure = parseHomeStructure(row.structure);
  const delivery = parseHomeDelivery(row.delivery);
  return items && structure && delivery !== undefined && Number.isSafeInteger(row.revision)
    ? { revision: row.revision as number, items, structure, delivery }
    : null;
}

function logFailure(what: 'load' | 'save' | 'delivery' | 'assembly', status?: number): void {
  // Never log the key, the user id, or the request body.
  console.warn(`[home] ${what} failed${status ? ` (HTTP ${status})` : ''}`);
}
