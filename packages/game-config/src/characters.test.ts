import type { AvatarAppearance } from '@the-simsis/game-types';
import { describe, expect, it } from 'vitest';
import {
  CHARACTER_MODELS,
  CHARACTER_MODEL_LABELS,
  DEFAULT_CHARACTER_MODEL,
  isCharacterModel,
} from './characters';
import { SUPPORTED_LOCALES, translations } from './i18n';

describe('character models', () => {
  it('exposes the two approved presets with remy as the default', () => {
    expect(CHARACTER_MODELS).toEqual(['remy', 'kate']);
    expect(DEFAULT_CHARACTER_MODEL).toBe('remy');
  });

  it('guards known values and rejects everything else', () => {
    expect(isCharacterModel('remy')).toBe(true);
    expect(isCharacterModel('kate')).toBe(true);
    expect(isCharacterModel('other')).toBe(false);
    expect(isCharacterModel('')).toBe(false);
    expect(isCharacterModel(undefined)).toBe(false);
    expect(isCharacterModel(null)).toBe(false);
    expect(isCharacterModel(2)).toBe(false);
    expect(isCharacterModel({ model: 'remy' })).toBe(false);
  });

  it('resolves every preset label and the hairstyle note in both locales', () => {
    const keys = [
      ...CHARACTER_MODELS.map((model) => CHARACTER_MODEL_LABELS[model]),
      'avatar.character' as const,
      'avatar.hair.note' as const,
    ];

    for (const key of keys) {
      for (const locale of SUPPORTED_LOCALES) {
        expect(translations[locale][key].trim()).not.toBe('');
      }
    }
  });

  it('keeps the label map exhaustive for the appearance contract', () => {
    const appearance: AvatarAppearance = {
      characterModel: 'kate',
      skinTone: 2,
      hairStyle: 1,
      hairColor: 1,
      topColor: 1,
      bottomColor: 0,
      shoeColor: 0,
    };
    expect(CHARACTER_MODEL_LABELS[appearance.characterModel]).toBe('avatar.character.kate');
  });
});
