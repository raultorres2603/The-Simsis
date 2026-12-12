import { describe, expect, it } from 'vitest';
import { authRecoveryDecision, tokenProtocols } from './authProtocol';

describe('tokenProtocols', () => {
  it('offers the marker plus the token when signed in', () => {
    expect(tokenProtocols('header.payload.signature')).toEqual([
      'access-token',
      'header.payload.signature',
    ]);
  });

  it('offers no subprotocol without a session', () => {
    expect(tokenProtocols(null)).toBeUndefined();
    expect(tokenProtocols('')).toBeUndefined();
  });
});

describe('authRecoveryDecision', () => {
  it('refreshes once after a rejected token', () => {
    expect(authRecoveryDecision({ opened: false, hadToken: true, recoveries: 0 })).toBe('refresh');
  });

  it('keeps ordinary backoff after a successful refresh is still rejected', () => {
    expect(authRecoveryDecision({ opened: false, hadToken: true, recoveries: 1 })).toBe('schedule');
  });

  it('uses ordinary reconnect logic when the socket had opened', () => {
    expect(authRecoveryDecision({ opened: true, hadToken: true, recoveries: 0 })).toBe('schedule');
  });

  it('expires instead of connecting anonymously when a token was never offered', () => {
    expect(authRecoveryDecision({ opened: false, hadToken: false, recoveries: 0 })).toBe('expire');
  });
});
