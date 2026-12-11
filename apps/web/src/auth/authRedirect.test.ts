import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  consumeAuthRedirect,
  parseAuthRedirectHash,
  type AuthRedirectClient,
  type AuthRedirectSession,
} from './authRedirect';
import { useAuthStore } from './useAuthStore';

const SESSION: AuthRedirectSession = { user: { id: 'user-1', email: 'alice@example.test' } };

function createClient(
  result: { session: AuthRedirectSession | null; error: { code?: string } | null } = {
    session: SESSION,
    error: null,
  },
) {
  return {
    auth: {
      setSession: vi.fn(async () => ({ data: { session: result.session }, error: result.error })),
    },
  } satisfies AuthRedirectClient;
}

describe('parseAuthRedirectHash', () => {
  it('reads the implicit-flow access and refresh tokens', () => {
    expect(
      parseAuthRedirectHash(
        '#access_token=access-123&expires_in=3600&refresh_token=refresh-456&token_type=bearer&type=signup',
      ),
    ).toEqual({ kind: 'session', accessToken: 'access-123', refreshToken: 'refresh-456' });
  });

  it('reads a GoTrue failure redirect', () => {
    expect(
      parseAuthRedirectHash(
        '#error=access_denied&error_code=otp_expired&error_description=Email+link+is+invalid',
      ),
    ).toEqual({ kind: 'error', code: 'otp_expired' });
  });

  it('ignores an unrelated fragment or a missing refresh token', () => {
    expect(parseAuthRedirectHash('')).toEqual({ kind: 'none' });
    expect(parseAuthRedirectHash('#/plaza')).toEqual({ kind: 'none' });
    expect(parseAuthRedirectHash('#access_token=only-access')).toEqual({ kind: 'none' });
  });
});

describe('consumeAuthRedirect', () => {
  beforeEach(() => {
    useAuthStore.getState().reset();
  });

  it('sets the verified session and clears the URL fragment', async () => {
    const client = createClient();
    const clearHash = vi.fn();

    const result = await consumeAuthRedirect(
      client,
      '#access_token=access-123&refresh_token=refresh-456&type=signup',
      clearHash,
    );

    expect(result.kind).toBe('session');
    expect(client.auth.setSession).toHaveBeenCalledWith({
      access_token: 'access-123',
      refresh_token: 'refresh-456',
    });
    expect(useAuthStore.getState()).toMatchObject({
      status: 'signed-in',
      userId: 'user-1',
      email: 'alice@example.test',
      error: null,
    });
    expect(clearHash).toHaveBeenCalledTimes(1);
  });

  it('shows a localized message on a failure redirect and clears the URL fragment', async () => {
    const client = createClient();
    const clearHash = vi.fn();

    const result = await consumeAuthRedirect(
      client,
      '#error=access_denied&error_code=otp_expired&error_description=Email+link+is+invalid',
      clearHash,
    );

    expect(result).toEqual({ kind: 'error', code: 'otp_expired' });
    expect(client.auth.setSession).not.toHaveBeenCalled();
    expect(useAuthStore.getState()).toMatchObject({
      status: 'signed-out',
      error: 'account.error.authLink',
    });
    expect(clearHash).toHaveBeenCalledTimes(1);
  });

  it('clears the fragment and reports a localized error when the exchange fails', async () => {
    const client = createClient({ session: null, error: { code: 'otp_expired' } });
    const clearHash = vi.fn();

    await consumeAuthRedirect(
      client,
      '#access_token=stale-access&refresh_token=stale-refresh&type=signup',
      clearHash,
    );

    expect(useAuthStore.getState()).toMatchObject({
      status: 'signed-out',
      error: 'account.error.authLink',
    });
    expect(clearHash).toHaveBeenCalledTimes(1);
  });

  it('leaves an unrelated hash and the current store alone', async () => {
    useAuthStore.getState().setSignedIn({ id: 'user-1', email: 'alice@example.test' });
    const client = createClient();
    const clearHash = vi.fn();

    const result = await consumeAuthRedirect(client, '#/plaza', clearHash);

    expect(result).toEqual({ kind: 'none' });
    expect(client.auth.setSession).not.toHaveBeenCalled();
    expect(clearHash).not.toHaveBeenCalled();
    expect(useAuthStore.getState().status).toBe('signed-in');
  });
});
