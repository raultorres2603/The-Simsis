import type { Session } from '@supabase/supabase-js';
import { flushAccountPersistence } from '../account/accountPersistence';
import { authErrorKey } from './authErrors';
import { getSupabaseClient, isAuthConfigured } from './client';
import { useAuthStore, type AuthUser } from './useAuthStore';

function toUser(session: Session | null): AuthUser | null {
  if (!session) return null;
  return { id: session.user.id, email: session.user.email ?? null };
}

// Sign in with the password grant. A failure never creates a session and leaves
// a localized error in the store.
export async function signIn(email: string, password: string): Promise<void> {
  if (!isAuthConfigured()) {
    useAuthStore.getState().setSignedOut();
    useAuthStore.getState().setError('account.error.unreachable');
    return;
  }
  useAuthStore.getState().setPending();
  try {
    const { data, error } = await getSupabaseClient().auth.signInWithPassword({ email, password });
    if (error || !data.session) {
      useAuthStore.getState().setSignedOut();
      useAuthStore.getState().setError(error ? authErrorKey(error) : 'account.error.generic');
      return;
    }
    const user = toUser(data.session);
    if (user) useAuthStore.getState().setSignedIn(user);
  } catch (error) {
    useAuthStore.getState().setSignedOut();
    useAuthStore.getState().setError(authErrorKey(error));
  }
}

// Sign up with email and password. With email confirmation on, no session comes
// back; the store shows the localized check-email notice instead.
export async function signUp(email: string, password: string): Promise<void> {
  if (!isAuthConfigured()) {
    useAuthStore.getState().setSignedOut();
    useAuthStore.getState().setError('account.error.unreachable');
    return;
  }
  useAuthStore.getState().setPending();
  try {
    const redirectTo = typeof window === 'undefined' ? undefined : `${window.location.origin}/`;
    const { data, error } = await getSupabaseClient().auth.signUp({
      email,
      password,
      ...(redirectTo ? { options: { emailRedirectTo: redirectTo } } : {}),
    });
    if (error) {
      useAuthStore.getState().setSignedOut();
      useAuthStore.getState().setError(authErrorKey(error));
      return;
    }
    const user = toUser(data.session);
    if (user) {
      useAuthStore.getState().setSignedIn(user);
      return;
    }
    useAuthStore.getState().setSignedOut({ notice: 'account.notice.checkEmail' });
  } catch (error) {
    useAuthStore.getState().setSignedOut();
    useAuthStore.getState().setError(authErrorKey(error));
  }
}

// Clear the local session. The server revoke is best effort: the browser returns
// to guest mode even when the stack is already down.
export async function signOut(): Promise<void> {
  // Flush the pending character save while the session token is still valid.
  await flushAccountPersistence();
  try {
    if (isAuthConfigured()) {
      await getSupabaseClient().auth.signOut({ scope: 'local' });
    }
  } catch {
    // Ignore: local state is cleared below either way.
  }
  useAuthStore.getState().setSignedOut({ notice: 'account.notice.signedOut' });
}
