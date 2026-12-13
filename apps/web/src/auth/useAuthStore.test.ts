import { beforeEach, describe, expect, it } from 'vitest';
import { useAuthStore } from './useAuthStore';

describe('useAuthStore', () => {
  beforeEach(() => {
    useAuthStore.getState().reset();
  });

  it('starts in the booting state with no identity or feedback', () => {
    const state = useAuthStore.getState();
    expect(state.status).toBe('booting');
    expect(state.userId).toBeNull();
    expect(state.email).toBeNull();
    expect(state.error).toBeNull();
    expect(state.notice).toBeNull();
  });

  it('cycles pending -> signed-in and records the identity', () => {
    useAuthStore.getState().setPending();
    expect(useAuthStore.getState().status).toBe('pending');

    useAuthStore.getState().setSignedIn({ id: 'user-1', email: 'alice@example.test' });
    const state = useAuthStore.getState();
    expect(state.status).toBe('signed-in');
    expect(state.userId).toBe('user-1');
    expect(state.email).toBe('alice@example.test');
  });

  it('signed-out clears identity and keeps errors, then a notice', () => {
    useAuthStore.getState().setSignedIn({ id: 'user-1', email: 'alice@example.test' });
    useAuthStore.getState().setSignedOut();
    expect(useAuthStore.getState()).toMatchObject({
      status: 'signed-out',
      userId: null,
      email: null,
      error: null,
      notice: null,
    });

    useAuthStore.getState().setError('account.error.wrongCredentials');
    expect(useAuthStore.getState().error).toBe('account.error.wrongCredentials');
    useAuthStore.getState().setSignedOut({ notice: 'account.notice.signedOut' });
    expect(useAuthStore.getState()).toMatchObject({
      status: 'signed-out',
      error: null,
      notice: 'account.notice.signedOut',
    });
  });

  it('reset returns to the booting state with no identity', () => {
    useAuthStore.getState().setSignedIn({ id: 'user-1', email: null });
    useAuthStore.getState().reset();
    expect(useAuthStore.getState()).toMatchObject({
      status: 'booting',
      userId: null,
      email: null,
      error: null,
      notice: null,
    });
  });
});
