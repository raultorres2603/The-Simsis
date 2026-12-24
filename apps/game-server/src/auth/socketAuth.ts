import { verifySupabaseToken, type TokenFailureReason } from './verifySupabaseToken';

const ACCESS_TOKEN_PROTOCOL = 'access-token';
/** Internal header set by the Worker after verification; never sent by a browser. */
export const AUTH_UID_HEADER = 'x-simsis-auth-uid';

export type SocketAuthorization =
  | { kind: 'guest' }
  | { kind: 'authenticated'; uid: string }
  | { kind: 'rejected'; reason: TokenFailureReason | 'missing-token' | 'not-configured' };

export interface AuthorizeSocketOptions {
  /** Lets sockets in without an account. Off unless asked for: see `ALLOW_GUESTS`. */
  allowGuests?: boolean;
  supabaseUrl: string | undefined;
  /** Optional JWKS endpoint override for containers; issuer still uses supabaseUrl. */
  supabaseJwksUrl?: string | undefined;
  fetchImpl?: typeof fetch;
  now?: () => number;
  onMissingConfig?: () => void;
}

// Read the browser's WebSocket subprotocol offer. The client sends
// `['access-token', <jwt>]`; a header without the marker claims no identity.
export function readAccessToken(header: string | null): string | null {
  if (!header) return null;
  const protocols = header.split(',').map((value) => value.trim());
  const markerIndex = protocols.indexOf(ACCESS_TOKEN_PROTOCOL);
  if (markerIndex === -1) return null;
  return protocols[markerIndex + 1] ?? '';
}

// Decide whether this upgrade may proceed before any WebSocket is accepted.
// A claimed identity is never honored without verification, and an invalid
// token is rejected rather than silently downgraded to guest. Fails closed: with
// nothing to verify against, nobody enters.
export async function authorizeSocket(
  request: Request,
  options: AuthorizeSocketOptions,
): Promise<SocketAuthorization> {
  const token = readAccessToken(request.headers.get('Sec-WebSocket-Protocol'));
  if (token === null && options.allowGuests) return { kind: 'guest' };
  if (!token) return { kind: 'rejected', reason: 'missing-token' };

  const supabaseUrl = options.supabaseUrl?.trim() ?? '';
  if (supabaseUrl === '') {
    options.onMissingConfig?.();
    return options.allowGuests ? { kind: 'guest' } : { kind: 'rejected', reason: 'not-configured' };
  }

  const result = await verifySupabaseToken(token, {
    supabaseUrl,
    ...(options.supabaseJwksUrl?.trim() ? { jwksUrl: options.supabaseJwksUrl } : {}),
    ...(options.fetchImpl ? { fetchImpl: options.fetchImpl } : {}),
    ...(options.now ? { now: options.now } : {}),
  });
  return result.ok
    ? { kind: 'authenticated', uid: result.uid }
    : { kind: 'rejected', reason: result.reason };
}

// Echoed on the 101 so the browser accepts the selected subprotocol. The token
// itself is never echoed.
export const ACCEPTED_SUBPROTOCOL = ACCESS_TOKEN_PROTOCOL;
