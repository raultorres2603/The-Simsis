import { describe, expect, it } from 'vitest';
import { AUTH_UID_HEADER } from './socketAuth';
import { roomHeaders } from './roomHeaders';

describe('roomHeaders', () => {
  it('strips a client-supplied auth uid header on the guest path', () => {
    const source = new Headers({ [AUTH_UID_HEADER]: 'deadbeef-0000-4000-8000-000000000000' });

    const headers = roomHeaders(source);

    expect(headers.get(AUTH_UID_HEADER)).toBeNull();
  });

  it('overwrites a client-supplied header with the verified uid', () => {
    const source = new Headers({ [AUTH_UID_HEADER]: 'attacker-chosen' });

    const headers = roomHeaders(source, 'verified-uid');

    expect(headers.get(AUTH_UID_HEADER)).toBe('verified-uid');
  });

  it('leaves other headers untouched', () => {
    const source = new Headers({ Origin: 'http://localhost:5173' });

    const headers = roomHeaders(source);

    expect(headers.get('Origin')).toBe('http://localhost:5173');
  });
});
