import { sanitizeNeeds, type ConsumableKind, type NeedsValues } from '@the-simsis/game-config';
import type { GameServerEnv } from '../env';

/**
 * TASK-055: the game server's only path to the needs tables. It calls three
 * service-role-only SECURITY DEFINER functions through PostgREST. The key never
 * leaves this module, is never logged, and is never sent to a browser.
 */

export type NeedsLoadResult =
  { ok: true; found: false } | { ok: true; found: true; values: NeedsValues } | { ok: false };

export type ConsumeErrorCode =
  'order_not_found' | 'already_consumed' | 'order_expired' | 'unknown_kind' | 'unavailable';

export type ConsumeResult =
  { ok: true; kind: ConsumableKind; itemId: string } | { ok: false; code: ConsumeErrorCode };

export interface NeedsStore {
  load(userId: string): Promise<NeedsLoadResult>;
  /** Resolves true when the row was written, false when skipped or failed. */
  save(userId: string, values: NeedsValues, observedAt: number): Promise<boolean>;
  consume(userId: string, kind: ConsumableKind, orderId: string): Promise<ConsumeResult>;
}

const CONSUME_ERRORS: readonly ConsumeErrorCode[] = [
  'order_not_found',
  'already_consumed',
  'order_expired',
  'unknown_kind',
];

const REQUEST_TIMEOUT_MS = 5000;

export interface NeedsStoreOptions {
  /** PostgREST base, e.g. `https://<ref>.supabase.co`. */
  baseUrl: string;
  serviceKey: string;
  fetchImpl?: typeof fetch;
}

/** Returns null when the server has no service key: needs then stay unavailable. */
export function createNeedsStoreFromEnv(
  env: Pick<GameServerEnv, 'SUPABASE_URL' | 'SUPABASE_REST_URL' | 'SUPABASE_SERVICE_ROLE_KEY'>,
  fetchImpl?: typeof fetch,
): NeedsStore | null {
  const baseUrl = (env.SUPABASE_REST_URL || env.SUPABASE_URL || '').trim();
  const serviceKey = (env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
  if (!baseUrl || !serviceKey) return null;
  return createNeedsStore({ baseUrl, serviceKey, ...(fetchImpl ? { fetchImpl } : {}) });
}

export function createNeedsStore(options: NeedsStoreOptions): NeedsStore {
  const base = options.baseUrl.replace(/\/+$/, '');
  const doFetch = options.fetchImpl ?? ((input, init) => fetch(input, init));
  const headers: Record<string, string> = {
    apikey: options.serviceKey,
    'Content-Type': 'application/json',
    Accept: 'application/json',
  };
  // New `sb_secret_…` keys are not JWTs and only go in `apikey`. A legacy
  // service_role JWT also needs the bearer header to select the role.
  if (options.serviceKey.startsWith('eyJ')) {
    headers.Authorization = `Bearer ${options.serviceKey}`;
  }

  async function rpc(
    name: string,
    body: Record<string, unknown>,
  ): Promise<{ status: number; json: unknown }> {
    const response = await doFetch(`${base}/rest/v1/rpc/${name}`, {
      method: 'POST',
      headers,
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
    const json: unknown = await response.json().catch(() => null);
    return { status: response.status, json };
  }

  return {
    async load(userId) {
      try {
        const { status, json } = await rpc('needs_load', { p_user: userId });
        if (status !== 200 || !json || typeof json !== 'object') {
          logFailure('needs_load', status);
          return { ok: false };
        }
        const row = json as Record<string, unknown>;
        if (row.found !== true) return { ok: true, found: false };
        return {
          ok: true,
          found: true,
          values: sanitizeNeeds({
            hunger: Number(row.hunger),
            thirst: Number(row.thirst),
            energy: Number(row.energy),
          }),
        };
      } catch {
        logFailure('needs_load');
        return { ok: false };
      }
    },

    async save(userId, values, observedAt) {
      const safe = sanitizeNeeds(values);
      try {
        const { status, json } = await rpc('needs_save', {
          p_user: userId,
          p_hunger: safe.hunger,
          p_thirst: safe.thirst,
          p_energy: safe.energy,
          p_observed_at: new Date(observedAt).toISOString(),
        });
        if (status !== 200) {
          logFailure('needs_save', status);
          return false;
        }
        return Boolean(json && typeof json === 'object' && (json as { saved?: unknown }).saved);
      } catch {
        logFailure('needs_save');
        return false;
      }
    },

    async consume(userId, kind, orderId) {
      try {
        const { status, json } = await rpc('consume_order', {
          p_user: userId,
          p_kind: kind,
          p_order_id: orderId,
        });
        if (status === 200 && json && typeof json === 'object') {
          const result = json as { kind?: unknown; item_id?: unknown };
          if (result.kind === kind && typeof result.item_id === 'string') {
            return { ok: true, kind, itemId: result.item_id };
          }
          return { ok: false, code: 'unavailable' };
        }
        const message =
          json && typeof json === 'object' ? (json as { message?: unknown }).message : undefined;
        const code = CONSUME_ERRORS.find((candidate) => candidate === message);
        if (code) return { ok: false, code };
        logFailure('consume_order', status);
        return { ok: false, code: 'unavailable' };
      } catch {
        logFailure('consume_order');
        return { ok: false, code: 'unavailable' };
      }
    },
  };
}

function logFailure(operation: string, status?: number): void {
  // Never log the key, the user id, or the request body.
  console.warn(`[needs] ${operation} failed${status ? ` (HTTP ${status})` : ''}`);
}
