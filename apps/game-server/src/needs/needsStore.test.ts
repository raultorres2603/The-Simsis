import { describe, expect, it, vi } from 'vitest';
import { createNeedsStore, createNeedsStoreFromEnv } from './needsStore';

const UID = '00000000-0000-4000-8000-000000000a01';
const ORDER = '00000000-0000-4000-8000-0000000000f1';
// Placeholder values shaped like the two key formats; neither is a real key.
const SECRET_KEY = 'sb_secret_placeholder';
// Built at runtime so the public repo holds no JWT-shaped literal; only the prefix matters here.
const LEGACY_KEY = ['ey', 'J', 'placeholder.legacy.key'].join('');

function fakeFetch(status: number, body: unknown) {
  return vi.fn(
    async (_input: RequestInfo | URL, _init?: RequestInit) =>
      new Response(JSON.stringify(body), { status }),
  );
}

function requestOf(fetchMock: ReturnType<typeof fakeFetch>) {
  const [url, init] = fetchMock.mock.calls[0]!;
  return {
    url: String(url),
    headers: init?.headers as Record<string, string>,
    body: JSON.parse(String(init?.body)),
  };
}

describe('needs store (TASK-055)', () => {
  it('stays disabled without a service key or URL', () => {
    expect(createNeedsStoreFromEnv({ SUPABASE_URL: 'http://db' })).toBeNull();
    expect(createNeedsStoreFromEnv({ SUPABASE_SERVICE_ROLE_KEY: SECRET_KEY })).toBeNull();
    expect(
      createNeedsStoreFromEnv({ SUPABASE_URL: 'http://db', SUPABASE_SERVICE_ROLE_KEY: SECRET_KEY }),
    ).not.toBeNull();
  });

  it('prefers the internal REST URL and sends a secret key only as apikey', async () => {
    const fetchMock = fakeFetch(200, { found: false });
    const store = createNeedsStoreFromEnv(
      {
        SUPABASE_URL: 'http://127.0.0.1:54321',
        SUPABASE_REST_URL: 'http://host.containers.internal:54321/',
        SUPABASE_SERVICE_ROLE_KEY: SECRET_KEY,
      },
      fetchMock as unknown as typeof fetch,
    )!;
    expect(await store.load(UID)).toEqual({ ok: true, found: false });
    const request = requestOf(fetchMock);
    expect(request.url).toBe('http://host.containers.internal:54321/rest/v1/rpc/needs_load');
    expect(request.headers.apikey).toBe(SECRET_KEY);
    expect(request.headers.Authorization).toBeUndefined();
    expect(request.body).toEqual({ p_user: UID });
  });

  it('adds the bearer header for a legacy JWT key', async () => {
    const fetchMock = fakeFetch(200, { found: false });
    const store = createNeedsStore({
      baseUrl: 'http://db',
      serviceKey: LEGACY_KEY,
      fetchImpl: fetchMock as unknown as typeof fetch,
    });
    await store.load(UID);
    expect(requestOf(fetchMock).headers.Authorization).toBe(`Bearer ${LEGACY_KEY}`);
  });

  it('sanitizes loaded values and reports a failed load as not ok', async () => {
    const ok = createNeedsStore({
      baseUrl: 'http://db',
      serviceKey: SECRET_KEY,
      fetchImpl: fakeFetch(200, {
        found: true,
        hunger: '42.5',
        thirst: 250,
        energy: null,
      }) as unknown as typeof fetch,
    });
    expect(await ok.load(UID)).toEqual({
      ok: true,
      found: true,
      // A database without the migration of TASK-091 says nothing of the last two.
      values: { hunger: 42.5, thirst: 100, energy: 0, bladder: 100, hygiene: 100 },
    });
    const failed = createNeedsStore({
      baseUrl: 'http://db',
      serviceKey: SECRET_KEY,
      fetchImpl: fakeFetch(500, {}) as unknown as typeof fetch,
    });
    expect(await failed.load(UID)).toEqual({ ok: false });
    const thrown = createNeedsStore({
      baseUrl: 'http://db',
      serviceKey: SECRET_KEY,
      fetchImpl: (async () => {
        throw new Error('offline');
      }) as unknown as typeof fetch,
    });
    expect(await thrown.load(UID)).toEqual({ ok: false });
  });

  it('logs the HTTP status when a load is refused, without the key or user id', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const store = createNeedsStore({
      baseUrl: 'http://db',
      serviceKey: SECRET_KEY,
      // PostgREST answers 404 when the needs migration was never applied.
      fetchImpl: fakeFetch(404, { code: 'PGRST202' }) as unknown as typeof fetch,
    });
    expect(await store.load(UID)).toEqual({ ok: false });
    expect(warn.mock.calls).toEqual([['[needs] needs_load failed (HTTP 404)']]);
    warn.mockRestore();
  });

  it('saves clamped values with the observation time', async () => {
    const fetchMock = fakeFetch(200, { saved: true });
    const store = createNeedsStore({
      baseUrl: 'http://db',
      serviceKey: SECRET_KEY,
      fetchImpl: fetchMock as unknown as typeof fetch,
    });
    const observed = Date.UTC(2026, 11, 16, 12, 0, 0);
    const values = { hunger: Number.NaN, thirst: -5, energy: 50.25, bladder: 7, hygiene: 120 };
    expect(await store.save(UID, values, observed)).toBe(true);
    expect(requestOf(fetchMock).body).toEqual({
      p_user: UID,
      p_hunger: 100,
      p_thirst: 0,
      p_energy: 50.25,
      p_bladder: 7,
      p_hygiene: 100,
      p_observed_at: '2026-12-16T12:00:00.000Z',
    });
  });

  it('maps database refusals and unexpected answers', async () => {
    const consume = async (status: number, body: unknown) =>
      createNeedsStore({
        baseUrl: 'http://db',
        serviceKey: SECRET_KEY,
        fetchImpl: fakeFetch(status, body) as unknown as typeof fetch,
      }).consume(UID, 'drink', ORDER);

    expect(await consume(200, { kind: 'drink', item_id: 'latte' })).toEqual({
      ok: true,
      kind: 'drink',
      itemId: 'latte',
    });
    for (const code of ['order_not_found', 'already_consumed', 'order_expired'] as const) {
      expect(await consume(400, { code: 'P0001', message: code })).toEqual({ ok: false, code });
    }
    expect(await consume(400, { message: 'something else' })).toEqual({
      ok: false,
      code: 'unavailable',
    });
    // A mismatched kind is never treated as success.
    expect(await consume(200, { kind: 'food', item_id: 'salad' })).toEqual({
      ok: false,
      code: 'unavailable',
    });
  });
});
