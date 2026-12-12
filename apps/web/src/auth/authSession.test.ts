import { beforeEach, describe, expect, it, vi } from 'vitest';
import { startAuthSession, type AuthSessionClient, type AuthSessionLike } from './authSession';
import { useAuthStore } from './useAuthStore';

const ALICE: AuthSessionLike = { user: { id: 'user-1', email: 'alice@example.test' } };

function createFakeClient(initialSession: AuthSessionLike | null) {
  let listener: ((event: string, session: AuthSessionLike | null) => void) | null = null;
  const unsubscribe = vi.fn();
  const client: AuthSessionClient = {
    auth: {
      getSession: vi.fn(async () => ({ data: { session: initialSession } })),
      setSession: vi.fn(async () => ({ data: { session: null }, error: null })),
      onAuthStateChange: vi.fn((callback) => {
        listener = callback;
        return { data: { subscription: { unsubscribe } } };
      }),
    },
  };
  return {
    client,
    unsubscribe,
    emit: (event: string, session: AuthSessionLike | null) => listener?.(event, session),
  };
}

const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

describe('startAuthSession', () => {
  beforeEach(() => {
    useAuthStore.getState().reset();
  });

  it('restores a persisted session on bootstrap', async () => {
    const { client } = createFakeClient(ALICE);
    const stop = startAuthSession(client);
    await flush();
    expect(useAuthStore.getState()).toMatchObject({
      status: 'signed-in',
      userId: 'user-1',
      email: 'alice@example.test',
    });
    stop();
  });

  it('settles on signed-out when no session exists', async () => {
    const { client } = createFakeClient(null);
    const stop = startAuthSession(client);
    await flush();
    expect(useAuthStore.getState().status).toBe('signed-out');
    stop();
  });

  it('reports an expired stored session instead of dropping to a plaza', async () => {
    vi.stubGlobal('localStorage', {
      getItem: (key: string) => (key === 'the-simsis-auth' ? '{"access_token":"stale"}' : null),
      setItem: vi.fn(),
      removeItem: vi.fn(),
    });
    const { client } = createFakeClient(null);
    const stop = startAuthSession(client);
    await flush();
    expect(useAuthStore.getState()).toMatchObject({
      status: 'signed-out',
      notice: 'account.error.sessionExpired',
    });
    stop();
    vi.unstubAllGlobals();
  });

  it('settles on plain signed-out when the browser had no stored session', async () => {
    const { client } = createFakeClient(null);
    const stop = startAuthSession(client);
    await flush();
    expect(useAuthStore.getState()).toMatchObject({ status: 'signed-out', notice: null });
    stop();
  });

  it('applies SIGNED_IN and TOKEN_REFRESHED events', async () => {
    const { client, emit } = createFakeClient(null);
    const stop = startAuthSession(client);
    await flush();

    emit('SIGNED_IN', ALICE);
    expect(useAuthStore.getState().status).toBe('signed-in');

    emit('TOKEN_REFRESHED', { user: { id: 'user-1', email: 'alice+new@example.test' } });
    expect(useAuthStore.getState()).toMatchObject({
      status: 'signed-in',
      email: 'alice+new@example.test',
    });
    stop();
  });

  it('keeps a redirect error visible when a second bootstrap has no hash', async () => {
    useAuthStore.getState().setSignedOut();
    useAuthStore.getState().setError('account.error.authLink');
    const { client } = createFakeClient(null);
    const stop = startAuthSession(client);
    await flush();
    expect(useAuthStore.getState()).toMatchObject({
      status: 'signed-out',
      error: 'account.error.authLink',
    });
    stop();
  });

  it('turns a SIGNED_OUT event after a session into the expired notice', async () => {
    const { client, emit } = createFakeClient(ALICE);
    const stop = startAuthSession(client);
    await flush();
    emit('SIGNED_OUT', null);
    expect(useAuthStore.getState()).toMatchObject({
      status: 'signed-out',
      notice: 'account.error.sessionExpired',
    });
    stop();
  });

  it('keeps a user-initiated sign-out notice when SIGNED_OUT follows it', async () => {
    const { client, emit } = createFakeClient(null);
    const stop = startAuthSession(client);
    await flush();
    useAuthStore.getState().setSignedOut({ notice: 'account.notice.signedOut' });
    emit('SIGNED_OUT', null);
    expect(useAuthStore.getState().notice).toBe('account.notice.signedOut');
    stop();
  });

  it('unsubscribes on cleanup', async () => {
    const { client, unsubscribe } = createFakeClient(null);
    const stop = startAuthSession(client);
    await flush();
    stop();
    expect(unsubscribe).toHaveBeenCalledTimes(1);
  });
});
