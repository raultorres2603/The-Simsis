import { afterEach, describe, expect, it, vi } from 'vitest';
import { createKitchenStore, createKitchenStoreFromEnv } from './kitchenStore';

const UID = '00000000-0000-4000-8000-000000000a01';
const ID = '00000000-0000-4000-8000-0000000000f1';
const EMPTY = { cooking: null, dishes: [], plates: [] };
const ORDER = {
  requestId: ID,
  recipeId: 'garden-salad',
  servings: 2,
  expectedCoins: 380,
} as const;

function storeWith(status: number, json: unknown) {
  const fetchImpl = vi.fn(async (_url: string, _init: RequestInit) =>
    Response.json(json, { status }),
  );
  const store = createKitchenStore({
    baseUrl: 'http://db.test/',
    serviceKey: 'sb_secret_x',
    fetchImpl: fetchImpl as unknown as typeof fetch,
  });
  const sent = () => {
    const [url, init] = fetchImpl.mock.calls.at(-1)!;
    return { url, body: JSON.parse(init.body as string) as unknown };
  };
  return { store, sent };
}

afterEach(() => vi.restoreAllMocks());

describe('kitchen store', () => {
  it('needs a service key', () => {
    expect(createKitchenStoreFromEnv({ SUPABASE_URL: 'http://db.test' })).toBeNull();
  });

  it('pays with the account of the room and reads the new kitchen and balance', async () => {
    const { store, sent } = storeWith(200, { ...EMPTY, coinsAfter: 5 });
    expect(await store.start(UID, ORDER)).toEqual({ ok: true, kitchen: EMPTY, coinsAfter: 5 });
    expect(sent()).toEqual({
      url: 'http://db.test/rest/v1/rpc/home_cook_start',
      body: {
        p_user: UID,
        p_key: ID,
        p_recipe: 'garden-salad',
        p_servings: 2,
        p_expected_coins: 380,
      },
    });
  });

  it('tells a refusal of the database from a failure', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const refused = storeWith(400, { message: 'gone_off' }).store;
    expect(await refused.serveDish(UID, ID)).toEqual({ ok: false, code: 'gone-off' });
    for (const [status, json] of [
      [400, { message: 'too_fast' }],
      [200, { cooking: 'x' }],
      [200, EMPTY],
    ] as const) {
      const result = await storeWith(status, json).store.serveDish(UID, ID);
      expect(result).toEqual({ ok: false, code: 'unavailable' });
    }
    expect(await storeWith(500, null).store.load(UID)).toBeNull();
  });
});
