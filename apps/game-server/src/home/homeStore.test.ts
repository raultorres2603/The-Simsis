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

  it('gives each piece what is left to put together of it (TASK-084)', async () => {
    const layout = { revision: 3, items: [ITEM], structure: STARTER_STRUCTURE, delivery: null };
    const assembly = { by: 'player', done: 4 };
    const { store } = storeWith(Response.json({ ...layout, assembly: { [ITEM.id]: assembly } }));
    expect((await store.load(UID))!.items).toEqual([{ ...ITEM, assembly }]);
    const none = storeWith(Response.json({ ...layout, assembly: {} }));
    expect((await none.store.load(UID))!.items).toEqual([ITEM]);
  });

  it('starts, keeps and hands over the work on a box (TASK-084)', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const sent = (fetchImpl: ReturnType<typeof storeWith>['fetchImpl']) => {
      const [url, init] = fetchImpl.mock.calls[0]!;
      return [String(url).split('/').at(-1), JSON.parse(String(init?.body)) as unknown];
    };
    const start = storeWith(Response.json(3));
    expect(await start.store.startAssembly(UID, ITEM.id)).toBe(3);
    expect(sent(start.fetchImpl)).toEqual([
      'home_assembly_start',
      { p_user: UID, p_item: ITEM.id },
    ]);
    const save = storeWith(Response.json(5));
    expect(await save.store.saveAssembly(UID, ITEM.id, { done: 5, isWorking: true })).toBe(true);
    expect(sent(save.fetchImpl)).toEqual([
      'home_assembly_save',
      { p_user: UID, p_item: ITEM.id, p_done: 5, p_working: true },
    ]);
    const refuse = (message: string) => storeWith(Response.json({ message }, { status: 400 }));
    expect(await refuse('nothing_to_assemble').store.startAssembly(UID, ITEM.id)).toBeNull();
    const tooFast = refuse('too_fast').store;
    expect(await tooFast.saveAssembly(UID, ITEM.id, { done: 6, isWorking: false })).toBe(false);

    const request = { requestId: REQUEST.requestId, itemId: ITEM.id, expectedCoins: 1_349 };
    const layout = { revision: 4, items: [ITEM], structure: STARTER_STRUCTURE, delivery: null };
    const call = storeWith(Response.json({ ...layout, coinsAfter: 7 }));
    expect(await call.store.callAssemblers(UID, request)).toEqual({
      ok: true,
      layout,
      coinsAfter: 7,
    });
    expect(sent(call.fetchImpl)).toEqual([
      'home_assembly_call',
      { p_user: UID, p_key: request.requestId, p_item: ITEM.id, p_expected_coins: 1_349 },
    ]);
    expect(await refuse('nothing_to_assemble').store.callAssemblers(UID, request)).toEqual({
      ok: false,
      code: 'stale-layout',
    });
  });

  it('is disabled without a service key', () => {
    expect(createHomeStoreFromEnv({ SUPABASE_URL: 'http://db.test' })).toBeNull();
  });
});
