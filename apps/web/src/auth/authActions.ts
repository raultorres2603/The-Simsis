import type { Session } from '@supabase/supabase-js';
import { flushAccountPersistence } from '../account/accountPersistence';
import { dropHeldItem } from '../game/world/heldItem';
import { useRoomStore } from '../state/useRoomStore';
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

// Request a password recovery email. The link returns through the same
// fragment exchange as confirmation links; no local shortcut is created.
export async function requestPasswordReset(email: string): Promise<void> {
  const cleaned = email.trim();
  if (!cleaned) {
    useAuthStore.getState().setSignedOut();
    useAuthStore.getState().setError('account.error.resetEmail');
    return;
  }
  if (!isAuthConfigured()) {
    useAuthStore.getState().setSignedOut();
    useAuthStore.getState().setError('account.error.unreachable');
    return;
  }
  useAuthStore.getState().setPending();
  try {
    const redirectTo = typeof window === 'undefined' ? undefined : `${window.location.origin}/`;
    const { error } = await getSupabaseClient().auth.resetPasswordForEmail(
      cleaned,
      redirectTo ? { redirectTo } : undefined,
    );
    if (error) {
      useAuthStore.getState().setSignedOut();
      useAuthStore.getState().setError(authErrorKey(error));
      return;
    }
    useAuthStore.getState().setSignedOut({ notice: 'account.notice.resetSent' });
  } catch (error) {
    useAuthStore.getState().setSignedOut();
    useAuthStore.getState().setError(authErrorKey(error));
  }
}

// Clear the local session. The server revoke is best effort: the browser returns
// to the login gate even when the stack is already down.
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
  dropHeldItem();
  useRoomStore.getState().clearNeeds();
  useAuthStore.getState().setSignedOut({ notice: 'account.notice.signedOut' });
}
