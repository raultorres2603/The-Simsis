import { beforeEach, describe, expect, it, vi } from 'vitest';
import { authorizeSocket, readAccessToken } from './socketAuth';
import { resetJwksCacheForTests } from './verifySupabaseToken';

const SUPABASE_URL = 'http://127.0.0.1:54321';
const ISSUER = `${SUPABASE_URL}/auth/v1`;
const NOW = 1_800_000_000_000;

function base64Url(bytes: Uint8Array): string {
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function encodeJson(value: unknown): string {
  return base64Url(new TextEncoder().encode(JSON.stringify(value)));
}

async function createKeys() {
  const pair = (await crypto.subtle.generateKey(
    {
      name: 'RSASSA-PKCS1-v1_5',
      modulusLength: 2048,
      publicExponent: new Uint8Array([1, 0, 1]),
      hash: 'SHA-256',
    },
    true,
    ['sign', 'verify'],
  )) as CryptoKeyPair;
  const jwk = (await crypto.subtle.exportKey('jwk', pair.publicKey)) as JsonWebKey;
  return { privateKey: pair.privateKey, jwk: { ...jwk, kid: 'key-1', alg: 'RS256' } };
}

async function signToken(
  privateKey: CryptoKey,
  overrides: { exp?: number; iss?: string; aud?: string } = {},
): Promise<string> {
  const header = encodeJson({ alg: 'RS256', kid: 'key-1', typ: 'JWT' });
  const payload = encodeJson({
    sub: 'user-123',
    aud: 'authenticated',
    iss: ISSUER,
    exp: Math.floor(NOW / 1000) + 3600,
    ...overrides,
  });
  const signature = await crypto.subtle.sign(
    'RSASSA-PKCS1-v1_5',
    privateKey,
    new TextEncoder().encode(`${header}.${payload}`),
  );
  return `${header}.${payload}.${base64Url(new Uint8Array(signature))}`;
}

function upgradeRequest(protocol: string | null): Request {
  const headers = new Headers({ Upgrade: 'websocket' });
  if (protocol !== null) headers.set('Sec-WebSocket-Protocol', protocol);
  return new Request('http://localhost:8788/rooms/plaza:001', { headers });
}

function jwksFetch(jwk: JsonWebKey) {
  return vi.fn<typeof fetch>().mockResolvedValue(
    new Response(JSON.stringify({ keys: [jwk] }), {
      status: 200,
      headers: { 'content-type': 'application/json' },
    }),
  );
}

describe('readAccessToken', () => {
  it('reads the token after the access-token marker', () => {
    expect(readAccessToken('access-token, header.payload.signature')).toBe(
      'header.payload.signature',
    );
  });

  it('finds no token in an absent header or another protocol', () => {
    expect(readAccessToken(null)).toBeNull();
    expect(readAccessToken('chat, superchat')).toBeNull();
  });

  it('returns an empty string when the marker has no token', () => {
    expect(readAccessToken('access-token')).toBe('');
  });
});

describe('authorizeSocket', () => {
  beforeEach(() => {
    resetJwksCacheForTests();
  });

  it('refuses a socket without a token, whatever else it offers', async () => {
    for (const protocol of [null, 'chat']) {
      await expect(
        authorizeSocket(upgradeRequest(protocol), { supabaseUrl: SUPABASE_URL }),
      ).resolves.toEqual({ kind: 'rejected', reason: 'missing-token' });
    }
  });

  it('lets guests in only where they are asked for, and never with a bad token', async () => {
    const options = { supabaseUrl: SUPABASE_URL, allowGuests: true };
    await expect(authorizeSocket(upgradeRequest(null), options)).resolves.toEqual({
      kind: 'guest',
    });
    await expect(
      authorizeSocket(upgradeRequest('access-token, garbage'), options),
    ).resolves.toEqual({ kind: 'rejected', reason: 'malformed' });
  });

  it('rejects a claimed identity with no token value', async () => {
    await expect(
      authorizeSocket(upgradeRequest('access-token'), { supabaseUrl: SUPABASE_URL }),
    ).resolves.toEqual({ kind: 'rejected', reason: 'missing-token' });
  });

  it('rejects malformed tokens with 401 semantics', async () => {
    const result = await authorizeSocket(upgradeRequest('access-token, garbage'), {
      supabaseUrl: SUPABASE_URL,
      fetchImpl: vi.fn<typeof fetch>(),
    });
    expect(result).toEqual({ kind: 'rejected', reason: 'malformed' });
  });

  it('uses the JWKS override while verifying against the public issuer', async () => {
    const keys = await createKeys();
    const token = await signToken(keys.privateKey);
    const override = 'http://host.containers.internal:23314/auth/v1/.well-known/jwks.json';
    const fetchImpl = jwksFetch(keys.jwk);
    await expect(
      authorizeSocket(upgradeRequest(`access-token, ${token}`), {
        supabaseUrl: SUPABASE_URL,
        supabaseJwksUrl: override,
        fetchImpl,
        now: () => NOW,
      }),
    ).resolves.toEqual({ kind: 'authenticated', uid: 'user-123' });
    expect(fetchImpl).toHaveBeenCalledWith(override);
  });

  it('rejects expired tokens', async () => {
    const keys = await createKeys();
    const token = await signToken(keys.privateKey, { exp: Math.floor(NOW / 1000) - 1 });
    const result = await authorizeSocket(upgradeRequest(`access-token, ${token}`), {
      supabaseUrl: SUPABASE_URL,
      fetchImpl: jwksFetch(keys.jwk),
      now: () => NOW,
    });
    expect(result).toEqual({ kind: 'rejected', reason: 'expired' });
  });

  it('accepts a valid token and returns the verified uid', async () => {
    const keys = await createKeys();
    const token = await signToken(keys.privateKey);
    const result = await authorizeSocket(upgradeRequest(`access-token, ${token}`), {
      supabaseUrl: SUPABASE_URL,
      fetchImpl: jwksFetch(keys.jwk),
      now: () => NOW,
    });
    expect(result).toEqual({ kind: 'authenticated', uid: 'user-123' });
  });

  it('lets nobody in when there is nothing to verify a token against', async () => {
    const onMissingConfig = vi.fn();
    const result = await authorizeSocket(upgradeRequest('access-token, token'), {
      supabaseUrl: undefined,
      onMissingConfig,
    });
    expect(result).toEqual({ kind: 'rejected', reason: 'not-configured' });
    expect(onMissingConfig).toHaveBeenCalledTimes(1);
  });
});
