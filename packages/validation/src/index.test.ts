import { describe, expect, it } from 'vitest';
import { parseClientMessage, parseServerMessage } from './index';

const legacyAppearance = {
  skinTone: 2,
  hairStyle: 1,
  hairColor: 1,
  topColor: 1,
  bottomColor: 0,
  shoeColor: 0,
};

const appearance = { characterModel: 'remy', ...legacyAppearance };

describe('message validation', () => {
  it('accepts a well-formed join message', () => {
    const parsed = parseClientMessage({
      type: 'join',
      protocolVersion: 1,
      name: 'RaulPlay',
      appearance,
    });
    expect(parsed?.type).toBe('join');
    if (parsed?.type === 'join') {
      expect(parsed.appearance.characterModel).toBe('remy');
    }
  });

  it('accepts both approved character models on join and profile', () => {
    for (const characterModel of ['remy', 'kate'] as const) {
      const join = parseClientMessage({
        type: 'join',
        protocolVersion: 1,
        name: 'RaulPlay',
        appearance: { ...legacyAppearance, characterModel },
      });
      expect(join?.type).toBe('join');
      if (join?.type === 'join') {
        expect(join.appearance.characterModel).toBe(characterModel);
      }

      const profile = parseClientMessage({
        type: 'profile',
        name: 'RaulPlay',
        appearance: { ...legacyAppearance, characterModel },
      });
      expect(profile?.type).toBe('profile');
      if (profile?.type === 'profile') {
        expect(profile.appearance.characterModel).toBe(characterModel);
      }
    }
  });

  it('defaults legacy join and profile payloads to remy', () => {
    const join = parseClientMessage({
      type: 'join',
      protocolVersion: 1,
      name: 'RaulPlay',
      appearance: legacyAppearance,
    });
    expect(join?.type).toBe('join');
    if (join?.type === 'join') {
      expect(join.appearance.characterModel).toBe('remy');
    }

    const profile = parseClientMessage({
      type: 'profile',
      name: 'RaulPlay',
      appearance: legacyAppearance,
    });
    expect(profile?.type).toBe('profile');
    if (profile?.type === 'profile') {
      expect(profile.appearance.characterModel).toBe('remy');
    }
  });

  it('rejects invalid character model values before any state changes', () => {
    const invalidValues: unknown[] = ['other', null, 0, 3, { model: 'kate' }, ['kate']];
    for (const characterModel of invalidValues) {
      expect(
        parseClientMessage({
          type: 'join',
          protocolVersion: 1,
          name: 'RaulPlay',
          appearance: { ...legacyAppearance, characterModel },
        }),
      ).toBeNull();
      expect(
        parseClientMessage({
          type: 'profile',
          name: 'RaulPlay',
          appearance: { ...legacyAppearance, characterModel },
        }),
      ).toBeNull();
    }
  });

  it('still rejects unknown appearance keys and invalid indexes', () => {
    expect(
      parseClientMessage({
        type: 'join',
        protocolVersion: 1,
        name: 'RaulPlay',
        appearance: { ...appearance, outfit: 'gold' },
      }),
    ).toBeNull();

    expect(
      parseClientMessage({
        type: 'join',
        protocolVersion: 1,
        name: 'RaulPlay',
        appearance: { ...appearance, skinTone: 99 },
      }),
    ).toBeNull();
  });

  it('rejects blank chat and accepts the unchanged move message', () => {
    expect(parseClientMessage({ type: 'chat', text: '   ' })).toBeNull();
    expect(
      parseClientMessage({
        type: 'move',
        position: { x: 1, z: 2 },
        rotation: 0.4,
        moving: true,
      })?.type,
    ).toBe('move');
  });

  it('defaults a legacy character model on server payloads', () => {
    const welcome = parseServerMessage({
      type: 'welcome',
      selfId: 'self',
      roomId: 'plaza:001',
      players: [
        {
          id: 'self',
          name: 'RaulPlay',
          appearance: legacyAppearance,
          position: { x: 0, z: 0 },
          rotation: 0,
          moving: false,
        },
      ],
    });
    expect(welcome?.type).toBe('welcome');
    if (welcome?.type === 'welcome') {
      expect(welcome.players[0]?.appearance.characterModel).toBe('remy');
    }

    const profile = parseServerMessage({
      type: 'player-profile',
      playerId: 'peer',
      name: 'KateFan',
      appearance: { ...legacyAppearance, characterModel: 'kate' },
    });
    expect(profile?.type).toBe('player-profile');
    if (profile?.type === 'player-profile') {
      expect(profile.appearance.characterModel).toBe('kate');
    }
  });

  it('rejects invalid server appearances and keeps player-moved appearance-free', () => {
    expect(
      parseServerMessage({
        type: 'player-profile',
        playerId: 'peer',
        name: 'KateFan',
        appearance: { ...legacyAppearance, characterModel: 'other' },
      }),
    ).toBeNull();

    const moved = parseServerMessage({
      type: 'player-moved',
      playerId: 'peer',
      position: { x: 1, z: 2 },
      rotation: 0.5,
      moving: true,
    });
    expect(moved?.type).toBe('player-moved');
  });

  it('validates server messages before the client trusts them', () => {
    const parsed = parseServerMessage({
      type: 'player-left',
      playerId: 'abc',
    });
    expect(parsed).toEqual({ type: 'player-left', playerId: 'abc' });
  });
});
