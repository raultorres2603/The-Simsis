import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  configured: true,
  client: undefined as unknown,
}));

vi.mock('./client', () => ({
  isAuthConfigured: () => mocks.configured,
  getSupabaseClient: () => mocks.client,
}));

import { requestPasswordReset, signIn, signOut, signUp } from './authActions';
import { useAuthStore } from './useAuthStore';

const SESSION = { user: { id: 'user-1', email: 'alice@example.test' } };

function createClient(overrides: Record<string, unknown> = {}) {
  return {
    auth: {
      signInWithPassword: vi.fn(async () => ({ data: { session: null }, error: null })),
      signUp: vi.fn(async () => ({ data: { session: null, user: null }, error: null })),
      signOut: vi.fn(async () => ({ error: null })),
      resetPasswordForEmail: vi.fn(async () => ({ data: {}, error: null })),
      ...overrides,
    },
  };
}

describe('auth actions', () => {
  beforeEach(() => {
    useAuthStore.getState().reset();
    mocks.configured = true;
    mocks.client = createClient();
  });

  it('signs in with the password grant and records the user', async () => {
    mocks.client = createClient({
      signInWithPassword: vi.fn(async () => ({ data: { session: SESSION }, error: null })),
    });
    await signIn('alice@example.test', 'secret-123');
    expect(useAuthStore.getState()).toMatchObject({
      status: 'signed-in',
      userId: 'user-1',
      email: 'alice@example.test',
      error: null,
    });
  });

  it('keeps no session on wrong credentials', async () => {
    mocks.client = createClient({
      signInWithPassword: vi.fn(async () => ({
        data: { session: null },
        error: { code: 'invalid_credentials', status: 400 },
      })),
    });
    await signIn('alice@example.test', 'wrong');
    expect(useAuthStore.getState()).toMatchObject({
      status: 'signed-out',
      userId: null,
      error: 'account.error.wrongCredentials',
    });
  });

  it('maps an unreachable service on a thrown network error', async () => {
    mocks.client = createClient({
      signInWithPassword: vi.fn(async () => {
        throw Object.assign(new Error('Failed to fetch'), {
          name: 'AuthRetryableFetchError',
          status: 0,
        });
      }),
    });
    await signIn('alice@example.test', 'secret-123');
    expect(useAuthStore.getState()).toMatchObject({
      status: 'signed-out',
      error: 'account.error.unreachable',
    });
  });

  it('reports the check-email notice when sign-up returns no session', async () => {
    mocks.client = createClient({
      signUp: vi.fn(async () => ({
        data: { session: null, user: { id: 'user-1', email: 'alice@example.test' } },
        error: null,
      })),
    });
    await signUp('alice@example.test', 'secret-123');
    expect(useAuthStore.getState()).toMatchObject({
      status: 'signed-out',
      notice: 'account.notice.checkEmail',
      error: null,
    });
  });

  it('maps a weak password on sign-up', async () => {
    mocks.client = createClient({
      signUp: vi.fn(async () => ({
        data: { session: null, user: null },
        error: { code: 'weak_password', status: 422 },
      })),
    });
    await signUp('alice@example.test', '123');
    expect(useAuthStore.getState()).toMatchObject({
      status: 'signed-out',
      error: 'account.error.weakPassword',
    });
  });

  it('signs out locally and announces the signed-out state', async () => {
    useAuthStore.getState().setSignedIn({ id: 'user-1', email: 'alice@example.test' });
    await signOut();
    expect(useAuthStore.getState()).toMatchObject({
      status: 'signed-out',
      userId: null,
      notice: 'account.notice.signedOut',
    });
  });

  it('clears local state even when the sign-out request fails', async () => {
    useAuthStore.getState().setSignedIn({ id: 'user-1', email: 'alice@example.test' });
    mocks.client = createClient({
      signOut: vi.fn(async () => {
        throw new Error('Failed to fetch');
      }),
    });
    await signOut();
    expect(useAuthStore.getState().status).toBe('signed-out');
  });

  it('reports unreachable instead of crashing when auth is not configured', async () => {
    mocks.configured = false;
    await signIn('alice@example.test', 'secret-123');
    expect(useAuthStore.getState()).toMatchObject({
      status: 'signed-out',
      error: 'account.error.unreachable',
    });
  });

  it('requests a password recovery email and shows the sent notice', async () => {
    const resetPasswordForEmail = vi.fn(async () => ({ data: {}, error: null }));
    mocks.client = createClient({ resetPasswordForEmail });
    await requestPasswordReset('alice@example.test');
    expect(resetPasswordForEmail).toHaveBeenCalledWith('alice@example.test', undefined);
    expect(useAuthStore.getState()).toMatchObject({
      status: 'signed-out',
      notice: 'account.notice.resetSent',
      error: null,
    });
  });

  it('asks for an email before requesting a recovery link', async () => {
    const resetPasswordForEmail = vi.fn();
    mocks.client = createClient({ resetPasswordForEmail });
    await requestPasswordReset('   ');
    expect(resetPasswordForEmail).not.toHaveBeenCalled();
    expect(useAuthStore.getState()).toMatchObject({
      status: 'signed-out',
      error: 'account.error.resetEmail',
    });
  });

  it('never touches the guest preferences key', async () => {
    const getItem = vi.fn();
    const setItem = vi.fn();
    const removeItem = vi.fn();
    vi.stubGlobal('localStorage', { getItem, setItem, removeItem });
    mocks.client = createClient({
      signInWithPassword: vi.fn(async () => ({ data: { session: SESSION }, error: null })),
    });
    await signIn('alice@example.test', 'secret-123');
    await signOut();
    expect(getItem).not.toHaveBeenCalled();
    expect(setItem).not.toHaveBeenCalled();
    expect(removeItem).not.toHaveBeenCalled();
    vi.unstubAllGlobals();
  });
});
