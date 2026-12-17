import { catalogEquipment, type Equipment } from '@the-simsis/game-config';
import {
  createServiceRpc,
  serviceRpcOptions,
  type ServiceRpcEnv,
  type ServiceRpcOptions,
} from '../supabase/serviceRpc';

/**
 * TASK-060: reads what one account wears, through the service-role-only
 * `shop_equipment_json`. The stored row is written only by `set_equipment` and
 * `purchase_items`, which enforce ownership, so the browser is never asked.
 */
export interface EquipmentStore {
  /** `null` when the read failed: keep whatever is shown. */
  load(userId: string): Promise<Equipment | null>;
}

export function createEquipmentStore(options: ServiceRpcOptions): EquipmentStore {
  const rpc = createServiceRpc(options);
  return {
    async load(userId) {
      // One retry: without it a single blip leaves a joining player in default garments.
      for (let attempt = 0; attempt < 2; attempt += 1) {
        try {
          const { status, json } = await rpc('shop_equipment_json', { p_user_id: userId });
          if (status === 200 && json && typeof json === 'object') return catalogEquipment(json);
          logFailure(status);
        } catch {
          logFailure();
        }
      }
      return null;
    },
  };
}

/** Returns null when the server has no service key: players then show default outfits. */
export function createEquipmentStoreFromEnv(
  env: ServiceRpcEnv,
  fetchImpl?: typeof fetch,
): EquipmentStore | null {
  const options = serviceRpcOptions(env);
  return options && createEquipmentStore({ ...options, ...(fetchImpl ? { fetchImpl } : {}) });
}

function logFailure(status?: number): void {
  // Never log the key, the user id, or the request body.
  console.warn(`[equipment] load failed${status ? ` (HTTP ${status})` : ''}`);
}
