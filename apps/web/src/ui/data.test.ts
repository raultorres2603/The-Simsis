import {
  AVATAR_OPTION_COUNTS,
  CHARACTER_MODELS,
  SUPPORTED_LOCALES,
  translations,
} from '@the-simsis/game-config';
import type { MessageKey } from '@the-simsis/game-config';
import { describe, expect, it } from 'vitest';
import {
  FRIEND_FIXTURES,
  MISSION_BADGE_COUNT,
  MISSIONS,
  NOTIFICATION_COUNT,
  SHOP_ITEMS,
  UNLOCKED_STYLE_COUNT,
  type FriendLocation,
} from './data';

const FRIEND_LOCATION_KEYS: Record<FriendLocation, MessageKey> = {
  plaza: 'friends.location.plaza',
  cafe: 'friends.location.cafe',
  home: 'friends.location.home',
};

describe('HUD data', () => {
  it('resolves every mission title and detail in both locales', () => {
    expect(MISSIONS).toHaveLength(3);

    for (const locale of SUPPORTED_LOCALES) {
      for (const mission of MISSIONS) {
        expect(translations[locale][mission.titleKey].trim()).not.toBe('');
        expect(translations[locale][mission.detailKey].trim()).not.toBe('');
      }
    }
  });

  it('resolves every shop item name and friend location in both locales', () => {
    for (const locale of SUPPORTED_LOCALES) {
      for (const item of SHOP_ITEMS) {
        expect(translations[locale][item.nameKey].trim()).not.toBe('');
      }

      for (const friend of FRIEND_FIXTURES) {
        expect(translations[locale][FRIEND_LOCATION_KEYS[friend.location]].trim()).not.toBe('');
      }
    }
  });

  it('has six shop items covering all three categories', () => {
    expect(SHOP_ITEMS).toHaveLength(6);
    expect(new Set(SHOP_ITEMS.map((item) => item.category))).toEqual(
      new Set(['clothing', 'furniture', 'accessories']),
    );
  });

  it('has five friend fixtures with the approved character presets', () => {
    expect(FRIEND_FIXTURES).toHaveLength(5);
    const models = Object.fromEntries(
      FRIEND_FIXTURES.map((friend) => [friend.name, friend.appearance.characterModel]),
    );
    expect(models).toEqual({
      Laura: 'kate',
      Carlos: 'remy',
      Marta: 'kate',
      Sofía: 'kate',
      Diego: 'remy',
    });
    expect(MISSION_BADGE_COUNT).toBe(3);
    expect(NOTIFICATION_COUNT).toBe(3);
  });

  it('counts the two presets, the hair and facial hair styles and the five color controls', () => {
    const selectableColors =
      AVATAR_OPTION_COUNTS.skinTone +
      AVATAR_OPTION_COUNTS.hairColor +
      AVATAR_OPTION_COUNTS.topColor +
      AVATAR_OPTION_COUNTS.bottomColor +
      AVATAR_OPTION_COUNTS.shoeColor +
      AVATAR_OPTION_COUNTS.eyeColor;

    expect(UNLOCKED_STYLE_COUNT).toBe(
      CHARACTER_MODELS.length +
        AVATAR_OPTION_COUNTS.hairStyle +
        AVATAR_OPTION_COUNTS.facialHair +
        selectableColors,
    );
    expect(UNLOCKED_STYLE_COUNT).toBe(63);
  });
});
