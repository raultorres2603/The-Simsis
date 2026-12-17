import type { GameServerEnv } from '../env';

/**
 * The game server's only path to the database: PostgREST RPC with the service key. The key never
 * leaves this closure, is never logged, and is never sent to a browser.
 */
export type ServiceRpc = (
  name: string,
  body: Record<string, unknown>,
) => Promise<{ status: number; json: unknown }>;

const REQUEST_TIMEOUT_MS = 5000;

export interface ServiceRpcOptions {
  /** PostgREST base, e.g. `https://<ref>.supabase.co`. */
  baseUrl: string;
  serviceKey: string;
  fetchImpl?: typeof fetch;
}

export type ServiceRpcEnv = Pick<
  GameServerEnv,
  'SUPABASE_URL' | 'SUPABASE_REST_URL' | 'SUPABASE_SERVICE_ROLE_KEY'
>;

/** Returns null when the server has no URL or service key. */
export function serviceRpcOptions(env: ServiceRpcEnv): ServiceRpcOptions | null {
  const baseUrl = (env.SUPABASE_REST_URL || env.SUPABASE_URL || '').trim();
  const serviceKey = (env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
  return baseUrl && serviceKey ? { baseUrl, serviceKey } : null;
}

export function createServiceRpc(options: ServiceRpcOptions): ServiceRpc {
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

  return async (name, body) => {
    const response = await doFetch(`${base}/rest/v1/rpc/${name}`, {
      method: 'POST',
      headers,
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
    const json: unknown = await response.json().catch(() => null);
    return { status: response.status, json };
  };
}
