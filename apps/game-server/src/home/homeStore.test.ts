import { STARTER_STRUCTURE } from '@the-simsis/game-config';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createHomeStore, createHomeStoreFromEnv } from './homeStore';

const UID = '00000000-0000-4000-8000-000000000a76';
const ITEM = {
  id: '00000000-0000-4000-8000-000000000001',
  sku: 'plant',
  at: { x: 1, z: 2, rotation: 0 },
  paidCoins: null,
};
const REQUEST = {
  requestId: '00000000-0000-4000-8000-0000000000ff',
  revision: 3,
  expectedTotal: 3995,
  changes: { moves: [], sells: [], buys: [{ sku: 'plant', at: null }] },
};

function storeWith(...responses: (Response | Error)[]) {
  const fetchImpl = vi.fn(async (_url: string | URL | Request, _init?: RequestInit) => {
    const response = responses.shift();
    if (!response || response instanceof Error) throw response ?? new Error('no response');
    return response;
  });
  const store = createHomeStore({
    baseUrl: 'http://db.test',
    serviceKey: 'sb_secret_x',
    fetchImpl,
  });
  return { store, fetchImpl };
}

describe('homeStore', () => {
  afterEach(() => vi.restoreAllMocks());

  it('reads the layout, trying twice', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const layout = { revision: 3, items: [ITEM], structure: STARTER_STRUCTURE, delivery: null };
    const { store, fetchImpl } = storeWith(new Error('down'), Response.json(layout));
    expect(await store.load(UID)).toEqual(layout);
    expect(fetchImpl).toHaveBeenCalledTimes(2);
    expect(await storeWith(Response.json(null), Response.json({})).store.load(UID)).toBeNull();
    const broken = { ...layout, structure: { ...STARTER_STRUCTURE, floor: 'a' } };
    expect(
      await storeWith(Response.json(broken), Response.json(broken)).store.load(UID),
    ).toBeNull();
  });

  it('sends the request as it is and returns the new home and balance', async () => {
    const layout = { revision: 4, items: [ITEM], structure: STARTER_STRUCTURE, delivery: null };
    const saved = { ...layout, coinsAfter: 100 };
    const { store, fetchImpl } = storeWith(Response.json(saved));
    expect(await store.commit(UID, REQUEST)).toEqual({
      ok: true,
      layout,
      coinsAfter: 100,
    });
    const [url, init] = fetchImpl.mock.calls[0]!;
    expect(url).toBe('http://db.test/rest/v1/rpc/home_commit');
    expect(JSON.parse(String(init?.body))).toEqual({
      p_user: UID,
      p_key: REQUEST.requestId,
      p_revision: 3,
      p_expected_total: 3995,
      p_changes: REQUEST.changes,
    });
  });

  it('translates what the database refuses, and logs nothing about the account', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const refused = (message: string) =>
      storeWith(Response.json({ code: 'P0001', message }, { status: 400 })).store.commit(
        UID,
        REQUEST,
      );
    expect(await refused('insufficient_funds')).toEqual({ ok: false, code: 'insufficient-funds' });
    expect(await refused('stale_layout')).toEqual({ ok: false, code: 'stale-layout' });
    expect(await refused('unknown_finish')).toEqual({ ok: false, code: 'invalid-layout' });
    expect(await refused('delivery_running')).toEqual({ ok: false, code: 'delivery-running' });
    expect(await refused('price_changed')).toEqual({ ok: false, code: 'price-changed' });
    expect(warn).not.toHaveBeenCalled();
    expect(await refused('something else')).toEqual({ ok: false, code: 'unavailable' });
    expect(await storeWith(new Error('down')).store.commit(UID, REQUEST)).toEqual({
      ok: false,
      code: 'unavailable',
    });
    expect(JSON.stringify(warn.mock.calls)).not.toContain(UID);
  });

  it('starts a delivery with the times of the room, and says when it could not (TASK-082)', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const delivery = {
      arrivesInMs: 0,
      elapsedMs: 0,
      items: [{ id: ITEM.id, readyInMs: 30_000 }],
    };
    const layout = { revision: 4, items: [ITEM], structure: STARTER_STRUCTURE, delivery };
    const { store, fetchImpl } = storeWith(Response.json(layout));
    expect(await store.startDelivery(UID, [{ id: ITEM.id, seconds: 30 }])).toEqual(layout);
    const [url, init] = fetchImpl.mock.calls[0]!;
    expect(url).toBe('http://db.test/rest/v1/rpc/home_delivery_start');
    expect(JSON.parse(String(init?.body))).toEqual({
      p_user: UID,
      p_ready: [{ id: ITEM.id, seconds: 30 }],
    });
    const refused = Response.json({ message: 'wrong_items' }, { status: 400 });
    expect(await storeWith(refused).store.startDelivery(UID, [])).toBeNull();
    expect(await storeWith(new Error('down')).store.startDelivery(UID, [])).toBeNull();
    expect(JSON.stringify(warn.mock.calls)).not.toContain(UID);
  });

  it('is disabled without a service key', () => {
    expect(createHomeStoreFromEnv({ SUPABASE_URL: 'http://db.test' })).toBeNull();
  });
});
