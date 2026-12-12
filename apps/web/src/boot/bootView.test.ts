import { describe, expect, it } from 'vitest';
import { bootViewFor } from './bootView';
import type { AuthStatus } from '../auth/useAuthStore';

const cases: Array<[string, boolean, AuthStatus, string]> = [
  ['a fresh visitor sees login while the world preloads', false, 'signed-out', 'login'],
  ['a ready world still lands a fresh visitor on login', true, 'signed-out', 'login'],
  ['a valid stored session goes straight to the plaza', true, 'signed-in', 'plaza'],
  ['a valid session never flashes login while booting', false, 'signed-in', 'loading'],
  ['an expired session lands on login', true, 'signed-out', 'login'],
  ['a revoked session lands on login', true, 'signed-out', 'login'],
  ['a signed-out player sees login, not the plaza', true, 'signed-out', 'login'],
  ['an in-flight sign-in stays on the login form', true, 'pending', 'login'],
  ['an unresolved session keeps the boot screen', false, 'booting', 'loading'],
  ['a ready world still waits for the session read', true, 'booting', 'loading'],
];

describe('bootViewFor', () => {
  it.each(cases)('%s', (_label, ready, authStatus, expected) => {
    expect(bootViewFor({ ready, authStatus })).toBe(expected);
  });
});
