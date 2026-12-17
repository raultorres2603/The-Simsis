import { EMPTY_EQUIPMENT } from '@the-simsis/game-config';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createEquipmentStore, createEquipmentStoreFromEnv } from './equipmentStore';

const UID = '00000000-0000-4000-8000-000000000a01';

function respond(status: number, body: unknown) {
  return vi.fn(async (_url: string | URL | Request, _init?: RequestInit) => {
    return new Response(JSON.stringify(body), { status });
  });
}

describe('equipment store (TASK-060)', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('reads the account’s equipment through the service RPC and keeps catalog ids only', async () => {
    const fetchImpl = respond(200, {
      top: 'top.ateliernorte.linen-shirt',
      head: 'top.ateliernorte.linen-shirt',
      bag: 'not-an-item',
      shoes: null,
    });
    const store = createEquipmentStore({
      baseUrl: 'http://db.test/',
      serviceKey: 'sb_secret_test',
      fetchImpl,
    });
    expect(await store.load(UID)).toEqual({
      ...EMPTY_EQUIPMENT,
      top: 'top.ateliernorte.linen-shirt',
    });
    const [url, init] = fetchImpl.mock.calls[0]!;
    expect(String(url)).toBe('http://db.test/rest/v1/rpc/shop_equipment_json');
    expect(JSON.parse(String(init!.body))).toEqual({ p_user_id: UID });
  });

  it('returns null on a failed read and never logs the key or the user', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    for (const fetchImpl of [
      respond(401, { message: 'no' }),
      vi.fn(async () => {
        throw new Error('offline');
      }),
    ]) {
      const store = createEquipmentStore({
        baseUrl: 'http://db.test',
        serviceKey: 'sb_secret_test',
        fetchImpl,
      });
      expect(await store.load(UID)).toBeNull();
    }
    expect(warn).toHaveBeenCalledTimes(4);
    expect(JSON.stringify(warn.mock.calls)).not.toMatch(/sb_secret|0a01/);
  });

  it('retries once before giving up', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const fetchImpl = respond(200, { top: 'top.ateliernorte.linen-shirt' });
    fetchImpl.mockImplementationOnce(async () => {
      throw new Error('offline');
    });
    const store = createEquipmentStore({
      baseUrl: 'http://db.test',
      serviceKey: 'sb_secret_test',
      fetchImpl,
    });
    expect((await store.load(UID))?.top).toBe('top.ateliernorte.linen-shirt');
    expect(fetchImpl).toHaveBeenCalledTimes(2);
  });

  it('is absent without a service key', () => {
    expect(createEquipmentStoreFromEnv({ SUPABASE_URL: 'http://db.test' } as never)).toBeNull();
  });
});
