import type { HomeDesign } from '@the-simsis/game-config';
import type { HomeChanges, HomeDelivery, HomeSaveError } from '@the-simsis/game-types';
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
}

/** Codes raised by `home_commit`. Anything else is a failure on our side. */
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
};

export function createHomeStore(options: ServiceRpcOptions): HomeStore {
  const rpc = createServiceRpc(options);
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

    async commit(userId, { requestId, revision, expectedTotal, changes }) {
      try {
        const { status, json } = await rpc('home_commit', {
          p_user: userId,
          p_key: requestId,
          p_revision: revision,
          p_expected_total: expectedTotal,
          p_changes: changes,
        });
        const layout = status === 200 ? parseLayout(json) : null;
        const row = json as { coinsAfter?: unknown; message?: unknown } | null;
        if (layout && Number.isSafeInteger(row?.coinsAfter)) {
          return { ok: true, layout, coinsAfter: row!.coinsAfter as number };
        }
        const code = typeof row?.message === 'string' ? COMMIT_ERRORS[row.message] : undefined;
        if (code) return { ok: false, code };
        logFailure('save', status);
      } catch {
        // The database may have saved it: the same request again returns the result.
        logFailure('save');
      }
      return { ok: false, code: 'unavailable' };
    },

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

function parseLayout(json: unknown): HomeLayout | null {
  if (typeof json !== 'object' || json === null) return null;
  const row = json as Record<string, unknown>;
  const items = parseHomeItems(row.items);
  const structure = parseHomeStructure(row.structure);
  const delivery = parseHomeDelivery(row.delivery);
  return items && structure && delivery !== undefined && Number.isSafeInteger(row.revision)
    ? { revision: row.revision as number, items, structure, delivery }
    : null;
}

function logFailure(what: 'load' | 'save' | 'delivery', status?: number): void {
  // Never log the key, the user id, or the request body.
  console.warn(`[home] ${what} failed${status ? ` (HTTP ${status})` : ''}`);
}
