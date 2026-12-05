import { describe, expect, it } from 'vitest';
import { parseClientMessage, parseServerMessage } from './index';

const appearance = {
  skinTone: 2,
  hairStyle: 1,
  hairColor: 1,
  topColor: 1,
  bottomColor: 0,
  shoeColor: 0,
};

describe('message validation', () => {
  it('accepts a well-formed join message', () => {
    const parsed = parseClientMessage({
      type: 'join',
      protocolVersion: 1,
      name: 'RaulPlay',
      appearance,
    });
    expect(parsed?.type).toBe('join');
  });

  it('rejects invalid appearance indexes and blank chat', () => {
    expect(
      parseClientMessage({
        type: 'join',
        protocolVersion: 1,
        name: 'RaulPlay',
        appearance: { ...appearance, skinTone: 99 },
      }),
    ).toBeNull();

    expect(parseClientMessage({ type: 'chat', text: '   ' })).toBeNull();
  });

  it('validates server messages before the client trusts them', () => {
    const parsed = parseServerMessage({
      type: 'player-left',
      playerId: 'abc',
    });
    expect(parsed).toEqual({ type: 'player-left', playerId: 'abc' });
  });
});
