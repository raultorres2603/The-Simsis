export const ACCESS_TOKEN_PROTOCOL = 'access-token';

// The browser cannot set WebSocket headers, so the access token travels as a
// second subprotocol entry. The server echoes only the marker, never the token.
export function tokenProtocols(token: string | null | undefined): string[] | undefined {
  return token ? [ACCESS_TOKEN_PROTOCOL, token] : undefined;
}

export type AuthRecoveryDecision = 'refresh' | 'expire' | 'schedule';

export interface AuthRecoveryInput {
  /** True once the socket reached OPEN; later drops are ordinary reconnects. */
  opened: boolean;
  /** True when this connection offered a token. */
  hadToken: boolean;
  /** How many auth recoveries were already attempted for this failure. */
  recoveries: number;
}

// One silent session refresh after a rejected token. A successful refresh
// proves the session is alive, so later pre-open drops use ordinary backoff
// instead of signing the player out during a game-server outage. A connection
// without a token, or a refresh that fails, ends the session: the client
// returns to the login gate and never opens an anonymous socket.
export function authRecoveryDecision({
  opened,
  hadToken,
  recoveries,
}: AuthRecoveryInput): AuthRecoveryDecision {
  if (opened) return 'schedule';
  if (!hadToken) return 'expire';
  return recoveries === 0 ? 'refresh' : 'schedule';
}
