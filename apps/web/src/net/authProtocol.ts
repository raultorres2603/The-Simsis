export const ACCESS_TOKEN_PROTOCOL = 'access-token';

// The browser cannot set WebSocket headers, so the access token travels as a
// second subprotocol entry. The server echoes only the marker, never the token.
export function tokenProtocols(token: string | null | undefined): string[] | undefined {
  return token ? [ACCESS_TOKEN_PROTOCOL, token] : undefined;
}

export type AuthRecoveryDecision = 'refresh' | 'guest' | 'schedule';

export interface AuthRecoveryInput {
  /** True once the socket reached OPEN; later drops are ordinary reconnects. */
  opened: boolean;
  /** True when this connection offered a token. */
  hadToken: boolean;
  /** How many auth recoveries were already attempted for this failure. */
  recoveries: number;
}

// One silent session refresh after a rejected token, then guest fallback.
export function authRecoveryDecision({
  opened,
  hadToken,
  recoveries,
}: AuthRecoveryInput): AuthRecoveryDecision {
  if (opened || !hadToken) return 'schedule';
  return recoveries === 0 ? 'refresh' : 'guest';
}
