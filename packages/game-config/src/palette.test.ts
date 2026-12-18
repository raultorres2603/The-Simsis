import type { AvatarAppearance } from '@the-simsis/game-types';
import { describe, expect, it } from 'vitest';
import { CHARACTER_MODELS } from './characters';
import {
  DEFAULT_APPEARANCE,
  EYE_COLORS,
  EYE_COLOR_LABELS,
  FACIAL_HAIR_LABELS,
  SELECTABLE_AVATAR_OPTION_COUNT,
  normalizeAppearance,
} from './palette';

const LEGACY_APPEARANCE = {
  skinTone: 4,
  hairStyle: 3,
  hairColor: 6,
  topColor: 5,
  bottomColor: 4,
  shoeColor: 2,
};

describe('appearance normalization', () => {
  it('defaults the character model in the shared appearance', () => {
    expect(DEFAULT_APPEARANCE.characterModel).toBe('remy');
  });

  it('migrates a legacy v1 appearance without a character model to remy', () => {
    const normalized = normalizeAppearance(LEGACY_APPEARANCE);
    expect(normalized.characterModel).toBe('remy');
    expect(normalized.skinTone).toBe(4);
    expect(normalized.hairStyle).toBe(3);
    expect(normalized.hairColor).toBe(6);
    expect(normalized.topColor).toBe(5);
    expect(normalized.bottomColor).toBe(4);
    expect(normalized.shoeColor).toBe(2);
  });

  it('preserves each valid preset', () => {
    for (const model of CHARACTER_MODELS) {
      expect(
        normalizeAppearance({ ...LEGACY_APPEARANCE, characterModel: model }).characterModel,
      ).toBe(model);
    }
  });

  it('falls back to remy for invalid, non-string, and null values', () => {
    const invalidValues: unknown[] = ['unknown', '', 0, 3, null, undefined, { model: 'kate' }];
    for (const characterModel of invalidValues) {
      const normalized = normalizeAppearance({
        ...LEGACY_APPEARANCE,
        characterModel,
      } as Partial<AvatarAppearance>);
      expect(normalized.characterModel).toBe('remy');
    }
  });

  it('keeps the existing index clamping while normalizing', () => {
    const normalized = normalizeAppearance({
      characterModel: 'kate',
      skinTone: 99,
      hairStyle: -4,
      hairColor: 99,
      topColor: -1,
      bottomColor: 99,
      shoeColor: -1,
    } as Partial<AvatarAppearance>);
    expect(normalized.characterModel).toBe('kate');
    expect(normalized.skinTone).toBe(5);
    expect(normalized.hairStyle).toBe(0);
    expect(normalized.hairColor).toBe(6);
    expect(normalized.topColor).toBe(0);
    expect(normalized.bottomColor).toBe(5);
    expect(normalized.shoeColor).toBe(0);
  });

  it('counts only the options the panel can select', () => {
    // 11 facial hair + 2 presets + hairstyle 10 + skin 6 + hair color 7 + top 7 + bottom 6 +
    // shoes 5 + eyes 9.
    expect(SELECTABLE_AVATAR_OPTION_COUNT).toBe(63);
  });
});

describe('facial hair normalization (TASK-060)', () => {
  it('gives older saves none and clamps unknown values', () => {
    expect(normalizeAppearance(LEGACY_APPEARANCE).facialHair).toBe(0);
    expect(normalizeAppearance({ ...LEGACY_APPEARANCE, facialHair: 3 }).facialHair).toBe(3);
    for (const facialHair of [-1, 9, Number.NaN]) {
      const out = normalizeAppearance({ ...LEGACY_APPEARANCE, facialHair }).facialHair!;
      expect(FACIAL_HAIR_LABELS.map((_, index) => index)).toContain(out);
    }
  });
});

describe('eye colour normalization (TASK-062)', () => {
  it('gives older saves the default eyes and clamps unknown values', () => {
    expect(EYE_COLOR_LABELS).toHaveLength(EYE_COLORS.length);
    expect(normalizeAppearance(LEGACY_APPEARANCE).eyeColor).toBe(0);
    expect(normalizeAppearance({ ...LEGACY_APPEARANCE, eyeColor: 4 }).eyeColor).toBe(4);
    for (const eyeColor of [-1, 99, Number.NaN]) {
      const out = normalizeAppearance({ ...LEGACY_APPEARANCE, eyeColor }).eyeColor!;
      expect(EYE_COLORS[out]).toBeDefined();
    }
  });
});
