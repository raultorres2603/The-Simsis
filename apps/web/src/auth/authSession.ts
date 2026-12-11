import { useEffect } from 'react';
import { getSupabaseClient, isAuthConfigured } from './client';
import { useAuthStore } from './useAuthStore';

export interface AuthSessionLike {
  user: { id: string; email?: string | null };
}

export interface AuthSessionClient {
  auth: {
    getSession: () => Promise<{ data: { session: AuthSessionLike | null } }>;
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
      state.setSignedOut();
      settled = true;
    }
  };

  void client.auth
    .getSession()
    .then(({ data }) => {
      if (!settled) apply('INITIAL_SESSION', data.session ?? null);
    })
    .catch(() => {
      if (!settled) {
        useAuthStore.getState().setGuest();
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
      useAuthStore.getState().setGuest();
      return;
    }
    let cleanup: (() => void) | undefined;
    try {
      cleanup = startAuthSession();
    } catch {
      useAuthStore.getState().setGuest();
    }
    return cleanup;
  }, []);
}
