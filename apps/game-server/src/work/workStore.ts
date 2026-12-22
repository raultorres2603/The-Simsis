import type { PayslipServerMessage } from '@the-simsis/game-types';
import {
  createServiceRpc,
  serviceRpcOptions,
  type ServiceRpcEnv,
  type ServiceRpcOptions,
} from '../supabase/serviceRpc';

export type Payslip = Omit<PayslipServerMessage, 'type'>;

/**
 * TASK-071: counts and pays work through the service-role-only `work_settle`. The database measures
 * the time with its own clock; the room only says which verified account is connected.
 */
export interface WorkStore {
  /** The payslip of a month completed now, or null when there is none or the call failed. */
  settle(userId: string): Promise<Payslip | null>;
}

export function createWorkStore(options: ServiceRpcOptions): WorkStore {
  const rpc = createServiceRpc(options);
  return {
    async settle(userId) {
      try {
        const { status, json } = await rpc('work_settle', { p_user: userId });
        if (status === 200 && json && typeof json === 'object') return parsePayslip(json);
        logFailure(status);
      } catch {
        logFailure();
      }
      return null;
    },
  };
}

/** Returns null when the server has no service key: nobody is paid then. */
export function createWorkStoreFromEnv(
  env: ServiceRpcEnv,
  fetchImpl?: typeof fetch,
): WorkStore | null {
  const options = serviceRpcOptions(env);
  return options && createWorkStore({ ...options, ...(fetchImpl ? { fetchImpl } : {}) });
}

function parsePayslip(json: object): Payslip | null {
  const row = json as Record<string, unknown>;
  if (row.paid !== true) return null;
  return {
    careerId: String(row.career_id),
    level: Number(row.level),
    netCoins: Number(row.net_coins),
    newLevel: row.new_level === null ? null : Number(row.new_level),
    coinsAfter: Number(row.coins_after),
  };
}

function logFailure(status?: number): void {
  // Never log the key, the user id, or the request body.
  console.warn(`[work] settle failed${status ? ` (HTTP ${status})` : ''}`);
}
