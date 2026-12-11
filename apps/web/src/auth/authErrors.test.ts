import { describe, expect, it } from 'vitest';
import { authErrorKey } from './authErrors';

describe('authErrorKey', () => {
  it('maps invalid credentials to the wrong-credentials message', () => {
    expect(authErrorKey({ code: 'invalid_credentials', status: 400 })).toBe(
      'account.error.wrongCredentials',
    );
  });

  it('maps an unconfirmed email', () => {
    expect(authErrorKey({ code: 'email_not_confirmed', status: 400 })).toBe(
      'account.error.emailUnconfirmed',
    );
  });

  it('maps weak passwords by code and by message', () => {
    expect(authErrorKey({ code: 'weak_password', status: 422 })).toBe('account.error.weakPassword');
    expect(authErrorKey({ message: 'Password should be at least 6 characters.' })).toBe(
      'account.error.weakPassword',
    );
  });

  it('maps network failures to the unreachable message', () => {
    expect(
      authErrorKey({ name: 'AuthRetryableFetchError', status: 0, message: 'Failed to fetch' }),
    ).toBe('account.error.unreachable');
    expect(authErrorKey({ message: 'TypeError: fetch failed' })).toBe('account.error.unreachable');
  });

  it('maps expired sessions', () => {
    expect(authErrorKey({ code: 'refresh_token_not_found', status: 400 })).toBe(
      'account.error.sessionExpired',
    );
    expect(authErrorKey({ message: 'Session expired' })).toBe('account.error.sessionExpired');
  });

  it('falls back to the generic message', () => {
    expect(authErrorKey(null)).toBe('account.error.generic');
    expect(authErrorKey({ code: 'unexpected_failure', status: 500 })).toBe('account.error.generic');
  });
});
