import { afterEach, describe, expect, it, vi } from 'vitest';
import { createWorkStore, createWorkStoreFromEnv } from './workStore';

const UID = '00000000-0000-4000-8000-000000000a71';
const PAID = {
  paid: true,
  career_id: 'retail',
  level: 1,
  net_coins: 145_000,
  rent_coins: 89_000,
  coins_after: 256_000,
};

function storeWith(response: Response | Error) {
  const fetchImpl = vi.fn(async (_url: string | URL | Request, _init?: RequestInit) => {
    if (response instanceof Error) throw response;
    return response;
  });
  const store = createWorkStore({
    baseUrl: 'http://db.test/',
    serviceKey: 'sb_secret_x',
    fetchImpl,
  });
  return { store, fetchImpl };
}

describe('workStore', () => {
  afterEach(() => vi.restoreAllMocks());

  it('asks the database to settle the verified account and reads the payslip', async () => {
    const { store, fetchImpl } = storeWith(Response.json(PAID));
    expect(await store.settle(UID)).toEqual({
      careerId: 'retail',
      level: 1,
      netCoins: 145_000,
      rentCoins: 89_000,
      coinsAfter: 256_000,
    });
    const [url, init] = fetchImpl.mock.calls[0]!;
    expect(url).toBe('http://db.test/rest/v1/rpc/work_settle');
    // Only the account: the room never sends a time or an amount.
    expect(JSON.parse(String(init?.body))).toEqual({ p_user: UID });
  });

  it('returns null when nothing was paid', async () => {
    const { store } = storeWith(Response.json({ paid: false }));
    expect(await store.settle(UID)).toBeNull();
  });

  it('returns null on an HTTP or network failure without logging the account', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    expect(await storeWith(new Response('{}', { status: 500 })).store.settle(UID)).toBeNull();
    expect(await storeWith(new Error('down')).store.settle(UID)).toBeNull();
    expect(warn).toHaveBeenCalledTimes(2);
    expect(JSON.stringify(warn.mock.calls)).not.toContain(UID);
  });

  it('is disabled without a service key', () => {
    expect(createWorkStoreFromEnv({ SUPABASE_URL: 'http://db.test' })).toBeNull();
  });
});
