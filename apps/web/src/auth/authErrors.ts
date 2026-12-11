import type { MessageKey } from '@the-simsis/game-config';

interface AuthErrorLike {
  code?: string;
  name?: string;
  status?: number;
  message?: string;
}

// Map an SDK auth failure to one localized account key. Branch on the stable
// `code` first; fall back to name/status/message for network failures, which
// the SDK reports outside AuthApiError.
export function authErrorKey(error: unknown): MessageKey {
  if (!error || typeof error !== 'object') {
    return 'account.error.generic';
  }
  const { code = '', name = '', status, message = '' } = error as AuthErrorLike;
  const text = message.toLowerCase();

  if (code === 'email_not_confirmed' || text.includes('email not confirmed')) {
    return 'account.error.emailUnconfirmed';
  }
  if (code === 'invalid_credentials' || text.includes('invalid login credentials')) {
    return 'account.error.wrongCredentials';
  }
  if (
    code === 'weak_password' ||
    code === 'same_password' ||
    text.includes('password should be at least') ||
    text.includes('password is too short')
  ) {
    return 'account.error.weakPassword';
  }
  if (
    code === 'session_expired' ||
    code === 'refresh_token_not_found' ||
    (text.includes('session') && text.includes('expired'))
  ) {
    return 'account.error.sessionExpired';
  }
  if (
    name === 'AuthRetryableFetchError' ||
    name === 'AuthFetchError' ||
    status === 0 ||
    text.includes('failed to fetch') ||
    text.includes('fetch failed') ||
    text.includes('network')
  ) {
    return 'account.error.unreachable';
  }
  return 'account.error.generic';
}
