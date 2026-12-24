// Verify Supabase access tokens with WebCrypto and the project's public JWKS.
// No shared secret, service-role key, or database access is used here.
export type TokenFailureReason =
  | 'malformed'
  | 'expired'
  | 'issuer'
  | 'audience'
  | 'unknown-kid'
  | 'signature'
  | 'jwks-unavailable';

export type VerifyResult = { ok: true; uid: string } | { ok: false; reason: TokenFailureReason };

export interface VerifyOptions {
  /** Supabase API base URL, for example `http://127.0.0.1:54321`. */
  supabaseUrl: string;
  /**
   * Full JWKS endpoint override for a network where the public issuer URL is
   * not reachable (containers). The issuer check still uses `supabaseUrl`.
   */
  jwksUrl?: string;
  /** Injectable for tests; defaults to the platform `fetch`. */
  fetchImpl?: typeof fetch;
  /** Injectable clock in milliseconds; defaults to `Date.now`. */
  now?: () => number;
}

interface Jwk {
  kid?: string;
  kty?: string;
  crv?: string;
  alg?: string;
  use?: string;
  n?: string;
  e?: string;
  x?: string;
  y?: string;
}

type SigningAlgorithm = 'RS256' | 'ES256';

const KEY_TYPE: Record<SigningAlgorithm, 'RSA' | 'EC'> = {
  RS256: 'RSA',
  ES256: 'EC',
};

type ImportParams = Parameters<typeof crypto.subtle.importKey>[2];
type VerifyParams = Parameters<typeof crypto.subtle.verify>[0];

const IMPORT_PARAMS: Record<SigningAlgorithm, ImportParams> = {
  RS256: { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
  ES256: { name: 'ECDSA', namedCurve: 'P-256' },
};

const VERIFY_PARAMS: Record<SigningAlgorithm, VerifyParams> = {
  RS256: { name: 'RSASSA-PKCS1-v1_5' },
  ES256: { name: 'ECDSA', hash: 'SHA-256' },
};

function isSigningAlgorithm(value: unknown): value is SigningAlgorithm {
  return value === 'RS256' || value === 'ES256';
}

interface JwksCacheEntry {
  keys: Jwk[];
  expiresAt: number;
  /** Last time the keys were asked for again because a token named one that is not here. */
  refreshedAt: number;
}

export interface JwtHeader {
  alg?: unknown;
  kid?: unknown;
  typ?: unknown;
}

export interface JwtPayload {
  sub?: unknown;
  exp?: unknown;
  iss?: unknown;
  aud?: unknown;
  [claim: string]: unknown;
}

const DEFAULT_TTL_MS = 10 * 60 * 1000;
const MIN_TTL_MS = 60 * 1000;
const MAX_TTL_MS = 60 * 60 * 1000;
/**
 * A token may name any key without being genuine, so looking for new ones has a pace: otherwise each
 * false token would be a request to the account server.
 */
const REFRESH_COOLDOWN_MS = 30 * 1000;
const ALLOWED_AUDIENCE = 'authenticated';

const jwksCache = new Map<string, JwksCacheEntry>();

export function resetJwksCacheForTests(): void {
  jwksCache.clear();
}

function normalizeBaseUrl(supabaseUrl: string): string {
  return supabaseUrl.trim().replace(/\/+$/, '');
}

function decodeBase64Url(value: string): Uint8Array {
  const base64 = value.replace(/-/g, '+').replace(/_/g, '/');
  const padded = base64 + '='.repeat((4 - (base64.length % 4)) % 4);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) {
    bytes[index] = binary.charCodeAt(index);
  }
  return bytes;
}

function decodeJsonSegment<T>(segment: string): T | null {
  try {
    const text = new TextDecoder().decode(decodeBase64Url(segment));
    return JSON.parse(text) as T;
  } catch {
    return null;
  }
}

function parseJwt(
  token: string,
): { signingInput: string; header: JwtHeader; payload: JwtPayload } | null {
  const segments = token.split('.');
  if (segments.length !== 3) return null;
  const [headerSegment, payloadSegment, signatureSegment] = segments;
  if (!headerSegment || !payloadSegment || !signatureSegment) return null;

  const header = decodeJsonSegment<JwtHeader>(headerSegment);
  const payload = decodeJsonSegment<JwtPayload>(payloadSegment);
  if (!header || !payload) return null;

  return {
    signingInput: `${headerSegment}.${payloadSegment}`,
    header,
    payload,
  };
}

function audienceMatches(audience: unknown): boolean {
  if (typeof audience === 'string') return audience === ALLOWED_AUDIENCE;
  if (Array.isArray(audience)) return audience.includes(ALLOWED_AUDIENCE);
  return false;
}

function readTtlMs(response: Response): number {
  const header = response.headers.get('cache-control') ?? '';
  const match = /max-age=(\d+)/i.exec(header);
  if (!match) return DEFAULT_TTL_MS;
  const seconds = Number.parseInt(match[1] ?? '', 10);
  if (!Number.isFinite(seconds)) return DEFAULT_TTL_MS;
  return Math.min(MAX_TTL_MS, Math.max(MIN_TTL_MS, seconds * 1000));
}

async function fetchJwks(
  url: string,
  fetchImpl: typeof fetch,
): Promise<{ keys: Jwk[]; ttlMs: number } | null> {
  try {
    const response = await fetchImpl(url);
    if (!response.ok) return null;
    const body = (await response.json()) as { keys?: unknown };
    if (!Array.isArray(body.keys)) return null;
    const keys = body.keys.filter((key): key is Jwk => Boolean(key) && typeof key === 'object');
    return { keys, ttlMs: readTtlMs(response) };
  } catch {
    return null;
  }
}

async function loadJwks(
  url: string,
  fetchImpl: typeof fetch,
  now: number,
  force: boolean,
): Promise<Jwk[] | null> {
  const cached = jwksCache.get(url);
  if (cached && cached.expiresAt > now) {
    if (!force || now - cached.refreshedAt < REFRESH_COOLDOWN_MS) return cached.keys;
    // Before the wait, so tokens that arrive together ask once.
    cached.refreshedAt = now;
  }

  const fetched = await fetchJwks(url, fetchImpl);
  if (!fetched) return null;
  const refreshedAt = force ? now : (cached?.refreshedAt ?? 0);
  jwksCache.set(url, { keys: fetched.keys, expiresAt: now + fetched.ttlMs, refreshedAt });
  return fetched.keys;
}

function findKey(keys: Jwk[], kid: string, algorithm: SigningAlgorithm): Jwk | null {
  const keyType = KEY_TYPE[algorithm];
  return (
    keys.find((key) => {
      if (key.kid !== kid || key.kty !== keyType) return false;
      if (algorithm === 'RS256') return Boolean(key.n && key.e);
      return key.crv === 'P-256' && Boolean(key.x && key.y);
    }) ?? null
  );
}

/** What a genuine token says: until when, issued by whom, for whom, and about which account. */
function checkClaims(payload: JwtPayload, issuer: string, now: number): VerifyResult {
  const { exp, iss, aud, sub } = payload;
  if (typeof exp !== 'number' || !Number.isFinite(exp) || exp * 1000 <= now) {
    return { ok: false, reason: 'expired' };
  }
  if (iss !== issuer) return { ok: false, reason: 'issuer' };
  if (!audienceMatches(aud)) return { ok: false, reason: 'audience' };
  if (typeof sub !== 'string' || sub === '') return { ok: false, reason: 'malformed' };
  return { ok: true, uid: sub };
}

export async function verifySupabaseToken(
  token: string,
  options: VerifyOptions,
): Promise<VerifyResult> {
  const parsed = parseJwt(token);
  if (!parsed) return { ok: false, reason: 'malformed' };
  const algorithm = parsed.header.alg;
  if (!isSigningAlgorithm(algorithm)) return { ok: false, reason: 'malformed' };
  if (typeof parsed.header.kid !== 'string' || parsed.header.kid === '') {
    return { ok: false, reason: 'malformed' };
  }

  const baseUrl = normalizeBaseUrl(options.supabaseUrl);
  const jwksUrl = options.jwksUrl?.trim() || `${baseUrl}/auth/v1/.well-known/jwks.json`;
  const fetchImpl = options.fetchImpl ?? fetch;
  const now = options.now?.() ?? Date.now();

  const cachedKeys = await loadJwks(jwksUrl, fetchImpl, now, false);
  if (!cachedKeys) return { ok: false, reason: 'jwks-unavailable' };

  let key = findKey(cachedKeys, parsed.header.kid, algorithm);
  if (!key) {
    // A new signing key must be picked up on the next request; refetch once.
    const refreshedKeys = await loadJwks(jwksUrl, fetchImpl, now, true);
    if (!refreshedKeys) return { ok: false, reason: 'jwks-unavailable' };
    key = findKey(refreshedKeys, parsed.header.kid, algorithm);
  }
  if (!key) return { ok: false, reason: 'unknown-kid' };

  let verified: boolean;
  try {
    const cryptoKey = await crypto.subtle.importKey(
      'jwk',
      key as JsonWebKey,
      IMPORT_PARAMS[algorithm],
      false,
      ['verify'],
    );
    verified = await crypto.subtle.verify(
      VERIFY_PARAMS[algorithm],
      cryptoKey,
      decodeBase64Url(token.split('.')[2] ?? ''),
      new TextEncoder().encode(parsed.signingInput),
    );
  } catch {
    return { ok: false, reason: 'signature' };
  }
  if (!verified) return { ok: false, reason: 'signature' };

  return checkClaims(parsed.payload, `${baseUrl}/auth/v1`, now);
}
