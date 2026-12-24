import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  resetJwksCacheForTests,
  verifySupabaseToken,
  type VerifyResult,
} from './verifySupabaseToken';

const SUPABASE_URL = 'http://127.0.0.1:54321';
const ISSUER = `${SUPABASE_URL}/auth/v1`;
const JWKS_URL = `${ISSUER}/.well-known/jwks.json`;
const NOW = 1_800_000_000_000;

function base64Url(bytes: Uint8Array): string {
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function encodeJson(value: unknown): string {
  return base64Url(new TextEncoder().encode(JSON.stringify(value)));
}

type TestAlgorithm = 'RS256' | 'ES256';

interface TestKeys {
  privateKey: CryptoKey;
  alg: TestAlgorithm;
  jwk: JsonWebKey & { kid: string };
}

const KEY_PARAMS = {
  RS256: {
    name: 'RSASSA-PKCS1-v1_5',
    modulusLength: 2048,
    publicExponent: new Uint8Array([1, 0, 1]),
    hash: 'SHA-256',
  },
  ES256: { name: 'ECDSA', namedCurve: 'P-256' },
} as const;

const SIGN_PARAMS = {
  RS256: { name: 'RSASSA-PKCS1-v1_5' },
  ES256: { name: 'ECDSA', hash: 'SHA-256' },
} as const;

async function createKeys(kid = 'key-1', alg: TestAlgorithm = 'RS256'): Promise<TestKeys> {
  const pair = (await crypto.subtle.generateKey(KEY_PARAMS[alg], true, [
    'sign',
    'verify',
  ])) as CryptoKeyPair;
  const exported = (await crypto.subtle.exportKey('jwk', pair.publicKey)) as JsonWebKey;
  return {
    privateKey: pair.privateKey,
    alg,
    jwk: { ...exported, kid, alg, use: 'sig' },
  };
}

interface SignInput {
  keys: TestKeys;
  kid?: string;
  payload?: Record<string, unknown>;
}

async function signToken({ keys, kid = 'key-1', payload = {} }: SignInput): Promise<string> {
  const header = encodeJson({ alg: keys.alg, kid, typ: 'JWT' });
  const body = encodeJson({
    sub: 'user-123',
    aud: 'authenticated',
    iss: ISSUER,
    iat: Math.floor(NOW / 1000) - 60,
    exp: Math.floor(NOW / 1000) + 3600,
    ...payload,
  });
  const signature = await crypto.subtle.sign(
    SIGN_PARAMS[keys.alg],
    keys.privateKey,
    new TextEncoder().encode(`${header}.${body}`),
  );
  return `${header}.${body}.${base64Url(new Uint8Array(signature))}`;
}

function jsonResponse(body: unknown, cacheControl = 'public, max-age=600'): Response {
  return new Response(JSON.stringify(body), {
    status: 200,
    headers: { 'content-type': 'application/json', 'cache-control': cacheControl },
  });
}

function jwksFetch(keys: TestKeys[], cacheControl?: string) {
  return vi
    .fn<typeof fetch>()
    .mockImplementation(async () => jsonResponse({ keys: [keys[0]?.jwk] }, cacheControl));
}

async function verify(token: string, fetchImpl: typeof fetch): Promise<VerifyResult> {
  return verifySupabaseToken(token, {
    supabaseUrl: SUPABASE_URL,
    fetchImpl,
    now: () => NOW,
  });
}

describe('verifySupabaseToken', () => {
  let keys: TestKeys;

  beforeEach(async () => {
    resetJwksCacheForTests();
    keys = await createKeys();
  });

  it('accepts a valid RS256 token and returns the subject', async () => {
    const token = await signToken({ keys });
    await expect(verify(token, jwksFetch([keys]))).resolves.toEqual({
      ok: true,
      uid: 'user-123',
    });
  });

  it('accepts a valid ES256 token, the local stack signing key', async () => {
    const ecKeys = await createKeys('ec-key', 'ES256');
    const token = await signToken({ keys: ecKeys, kid: 'ec-key' });
    await expect(verify(token, jwksFetch([ecKeys]))).resolves.toEqual({
      ok: true,
      uid: 'user-123',
    });
  });

  it('rejects a bad ES256 signature', async () => {
    const ecKeys = await createKeys('ec-key', 'ES256');
    const attacker = await createKeys('ec-key', 'ES256');
    const token = await signToken({ keys: attacker, kid: 'ec-key' });
    await expect(verify(token, jwksFetch([ecKeys]))).resolves.toEqual({
      ok: false,
      reason: 'signature',
    });
  });

  it('fetches an explicit JWKS override while keeping the public issuer check', async () => {
    const token = await signToken({ keys });
    const override = 'http://host.containers.internal:23314/auth/v1/.well-known/jwks.json';
    const fetchImpl = jwksFetch([keys]);
    await expect(
      verifySupabaseToken(token, {
        supabaseUrl: SUPABASE_URL,
        jwksUrl: override,
        fetchImpl,
        now: () => NOW,
      }),
    ).resolves.toEqual({ ok: true, uid: 'user-123' });
    expect(fetchImpl).toHaveBeenCalledWith(override);
  });

  it('rejects an expired token', async () => {
    const token = await signToken({ keys, payload: { exp: Math.floor(NOW / 1000) - 1 } });
    await expect(verify(token, jwksFetch([keys]))).resolves.toEqual({
      ok: false,
      reason: 'expired',
    });
  });

  it('rejects a wrong issuer', async () => {
    const token = await signToken({ keys, payload: { iss: 'http://evil.test/auth/v1' } });
    await expect(verify(token, jwksFetch([keys]))).resolves.toEqual({
      ok: false,
      reason: 'issuer',
    });
  });

  it('rejects a wrong audience', async () => {
    const token = await signToken({ keys, payload: { aud: 'anon' } });
    await expect(verify(token, jwksFetch([keys]))).resolves.toEqual({
      ok: false,
      reason: 'audience',
    });
  });

  it('rejects a bad signature', async () => {
    const attackerKeys = await createKeys();
    const token = await signToken({ keys: attackerKeys });
    await expect(verify(token, jwksFetch([keys]))).resolves.toEqual({
      ok: false,
      reason: 'signature',
    });
  });

  it('refetches the JWKS once for an unknown kid, then rejects', async () => {
    const token = await signToken({ keys, kid: 'other-key' });
    const fetchImpl = jwksFetch([keys]);
    await expect(verify(token, fetchImpl)).resolves.toEqual({
      ok: false,
      reason: 'unknown-kid',
    });
    expect(fetchImpl).toHaveBeenCalledTimes(2);
    expect(fetchImpl).toHaveBeenCalledWith(JWKS_URL);
  });

  it('does not ask for the keys again for each false token', async () => {
    const fetchImpl = jwksFetch([keys]);
    const tokens = await Promise.all(
      Array.from({ length: 20 }, (_, index) => signToken({ keys, kid: `made-up-${index}` })),
    );
    await verify(await signToken({ keys }), fetchImpl);
    const results = await Promise.all(tokens.map((token) => verify(token, fetchImpl)));
    expect(results.every((result) => !result.ok)).toBe(true);
    expect(fetchImpl).toHaveBeenCalledTimes(2);
    // A while later a new key is looked for again.
    await verifySupabaseToken(tokens[0]!, {
      supabaseUrl: SUPABASE_URL,
      fetchImpl,
      now: () => NOW + 31_000,
    });
    expect(fetchImpl).toHaveBeenCalledTimes(3);
  });

  it('accepts after a refetch when a new key appears', async () => {
    const rotated = await createKeys('rotated-key');
    const token = await signToken({ keys: rotated, kid: 'rotated-key' });
    const fetchImpl = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(jsonResponse({ keys: [] }))
      .mockResolvedValueOnce(jsonResponse({ keys: [rotated.jwk] }));
    await expect(verify(token, fetchImpl)).resolves.toEqual({ ok: true, uid: 'user-123' });
    expect(fetchImpl).toHaveBeenCalledTimes(2);
  });

  it('rejects malformed tokens without fetching', async () => {
    const fetchImpl = jwksFetch([keys]);
    await expect(verify('not-a-jwt', fetchImpl)).resolves.toEqual({
      ok: false,
      reason: 'malformed',
    });
    await expect(verify('a.b', fetchImpl)).resolves.toEqual({
      ok: false,
      reason: 'malformed',
    });
    await expect(verify('a.b.c', fetchImpl)).resolves.toEqual({
      ok: false,
      reason: 'malformed',
    });
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it('caches the JWKS across verifications', async () => {
    const first = await signToken({ keys });
    const second = await signToken({ keys, payload: { sub: 'user-456' } });
    const fetchImpl = jwksFetch([keys]);
    await expect(verify(first, fetchImpl)).resolves.toEqual({ ok: true, uid: 'user-123' });
    await expect(verify(second, fetchImpl)).resolves.toEqual({ ok: true, uid: 'user-456' });
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });

  it('reports an unreachable JWKS endpoint', async () => {
    const token = await signToken({ keys });
    const fetchImpl = vi.fn<typeof fetch>().mockRejectedValue(new Error('offline'));
    await expect(verify(token, fetchImpl)).resolves.toEqual({
      ok: false,
      reason: 'jwks-unavailable',
    });
  });
});
