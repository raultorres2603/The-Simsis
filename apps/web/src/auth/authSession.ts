import { useEffect } from 'react';
import { startAccountPersistence } from '../account/accountPersistence';
import { consumeAuthRedirect } from './authRedirect';
import { AUTH_STORAGE_KEY, getSupabaseClient, isAuthConfigured } from './client';
import { useAuthStore } from './useAuthStore';

export interface AuthSessionLike {
  user: { id: string; email?: string | null };
}

export interface AuthSessionClient {
  auth: {
    getSession: () => Promise<{ data: { session: AuthSessionLike | null } }>;
    setSession: (tokens: { access_token: string; refresh_token: string }) => Promise<{
      data: { session: AuthSessionLike | null };
      error: { code?: string; message?: string } | null;
    }>;
    onAuthStateChange: (callback: (event: string, session: AuthSessionLike | null) => void) => {
      data: { subscription: { unsubscribe: () => void } };
    };
  };
}

const HANDLED_EVENTS = new Set([
  'INITIAL_SESSION',
  'SIGNED_IN',
  'TOKEN_REFRESHED',
  'USER_UPDATED',
  'SIGNED_OUT',
]);

// Keep the auth store in sync with the SDK. Session persistence, refresh-token
// rotation, and expiry all arrive through onAuthStateChange.
export function startAuthSession(client: AuthSessionClient = getSupabaseClient()): () => void {
  let settled = false;

  const apply = (event: string, session: AuthSessionLike | null) => {
    const state = useAuthStore.getState();
    if (session) {
      state.setSignedIn({ id: session.user.id, email: session.user.email ?? null });
      settled = true;
      return;
    }
    if (event === 'SIGNED_OUT') {
      if (state.status === 'signed-in' || state.status === 'pending') {
        state.setSignedOut({ notice: 'account.error.sessionExpired' });
      } else if (state.status !== 'signed-out') {
        state.setSignedOut();
      }
      settled = true;
      return;
    }
    if (!settled) {
      // A confirmation-error redirect sets its message before the stored-session
      // read. React StrictMode can start a second session pass with the hash
      // already stripped; keep that visible message instead of clearing it.
      if (state.error || state.notice) {
        settled = true;
        return;
      }
      state.setSignedOut();
      settled = true;
    }
  };

  void (async () => {
    // An email confirmation or recovery link lands with the session in the URL
    // fragment. Consume it before the stored-session read so the freshly
    // verified identity wins, and strip the tokens from the address bar.
    if (typeof window !== 'undefined' && window.location.hash) {
      const consumed = await consumeAuthRedirect(client, window.location.hash, () => {
        if (typeof window === 'undefined') return;
        window.history.replaceState(
          null,
          '',
          `${window.location.pathname}${window.location.search}`,
        );
      });
      if (consumed.kind !== 'none') {
        settled = true;
        return;
      }
    }

    let hadStoredSession = false;
    try {
      hadStoredSession =
        typeof localStorage !== 'undefined' && localStorage.getItem(AUTH_STORAGE_KEY) !== null;
    } catch {
      // Storage can be unavailable (private mode). Treat it as no session.
    }
    const { data } = await client.auth.getSession();
    if (settled) return;
    if (!data.session && hadStoredSession) {
      // The browser held credentials but the SDK could not recover a session:
      // expired or revoked. The gate must show login with the expired notice
      // rather than silently dropping to an anonymous plaza.
      useAuthStore.getState().setSignedOut({ notice: 'account.error.sessionExpired' });
      settled = true;
      return;
    }
    apply('INITIAL_SESSION', data.session ?? null);
  })().catch(() => {
    if (!settled) {
      useAuthStore.getState().setSignedOut();
      settled = true;
    }
  });

  const { data } = client.auth.onAuthStateChange((event, session) => {
    if (HANDLED_EVENTS.has(event)) apply(event, session ?? null);
  });

  return () => data.subscription.unsubscribe();
}

export function useAuthBootstrap(): void {
  useEffect(() => {
    if (!isAuthConfigured()) {
      // Without auth configuration there is no account to sign in to. The gate
      // shows the login panel with the unreachable notice instead of silently
      // entering an anonymous session.
      useAuthStore.getState().setSignedOut();
      return;
    }
    let cleanup: (() => void) | undefined;
    let stopAccount: (() => void) | undefined;
    try {
      cleanup = startAuthSession();
      stopAccount = startAccountPersistence();
    } catch {
      useAuthStore.getState().setSignedOut();
    }
    return () => {
      cleanup?.();
      stopAccount?.();
    };
  }, []);
}
