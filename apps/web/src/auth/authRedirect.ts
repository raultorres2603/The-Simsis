import { useAuthStore } from './useAuthStore';

export interface AuthRedirectSession {
  user: { id: string; email?: string | null };
}

export interface AuthRedirectClient {
  auth: {
    setSession: (tokens: { access_token: string; refresh_token: string }) => Promise<{
      data: { session: AuthRedirectSession | null };
      error: { code?: string; message?: string } | null;
    }>;
  };
}

export type AuthRedirectResult =
  | { kind: 'none' }
  | { kind: 'session'; session: AuthRedirectSession | null }
  | { kind: 'error'; code: string | null };

type ParsedHash =
  | { kind: 'none' }
  | { kind: 'session'; accessToken: string; refreshToken: string }
  | { kind: 'error'; code: string | null };

// GoTrue's implicit flow returns the session in the fragment after an email
// link: #access_token=...&refresh_token=...&type=signup. A failed verification
// returns #error=...&error_code=... instead. Read both without logging anything.
export function parseAuthRedirectHash(hash: string): ParsedHash {
  const raw = hash.startsWith('#') ? hash.slice(1) : hash;
  if (!raw) return { kind: 'none' };

  const params = new URLSearchParams(raw);
  const errorCode = params.get('error_code');
  const error = params.get('error');
  if (errorCode || error) {
    return { kind: 'error', code: errorCode ?? error };
  }

  const accessToken = params.get('access_token');
  const refreshToken = params.get('refresh_token');
  if (!accessToken || !refreshToken) return { kind: 'none' };
  return { kind: 'session', accessToken, refreshToken };
}

// Consume an email-link redirect exactly once. The fragment is stripped before
// the async session call, so tokens never stay in the address bar or history,
// even when the exchange fails. An unrelated hash leaves the store untouched.
export async function consumeAuthRedirect(
  client: AuthRedirectClient,
  hash: string,
  clearHash: () => void,
): Promise<AuthRedirectResult> {
  const parsed = parseAuthRedirectHash(hash);
  if (parsed.kind === 'none') return { kind: 'none' };

  clearHash();

  if (parsed.kind === 'error') {
    const state = useAuthStore.getState();
    state.setSignedOut();
    state.setError('account.error.authLink');
    return { kind: 'error', code: parsed.code };
  }

  try {
    const { data, error } = await client.auth.setSession({
      access_token: parsed.accessToken,
      refresh_token: parsed.refreshToken,
    });
    if (error || !data.session) {
      const state = useAuthStore.getState();
      state.setSignedOut();
      state.setError('account.error.authLink');
      return { kind: 'error', code: error?.code ?? null };
    }
    const state = useAuthStore.getState();
    state.setSignedIn({
      id: data.session.user.id,
      email: data.session.user.email ?? null,
    });
    return { kind: 'session', session: data.session };
  } catch {
    const state = useAuthStore.getState();
    state.setSignedOut();
    state.setError('account.error.generic');
    return { kind: 'error', code: null };
  }
}
