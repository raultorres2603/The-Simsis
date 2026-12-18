import type { AvatarAppearance } from '@the-simsis/game-types';
import { CHARACTER_MODELS, DEFAULT_CHARACTER_MODEL, isCharacterModel } from './characters';
import type { MessageKey } from './i18n';

export const SKIN_TONES = [
  '#f6d3b5',
  '#eebc9a',
  '#d99a72',
  '#b9744f',
  '#8d5435',
  '#5f3724',
] as const;

export const HAIR_COLORS = [
  '#2c211d',
  '#4a2f23',
  '#6b4630',
  '#a06a3d',
  '#d8a15d',
  '#1f2a37',
  '#8c3f4a',
] as const;

export const TOP_COLORS = [
  '#3d5a80',
  '#2f3e46',
  '#c96f5b',
  '#7a9e7e',
  '#e0b45c',
  '#8e7cc3',
  '#f0c7c9',
] as const;

export const BOTTOM_COLORS = [
  '#3b4a6b',
  '#51617a',
  '#6e5b4b',
  '#344e41',
  '#8a8f98',
  '#b0a48a',
] as const;

export const SHOE_COLORS = ['#f7f3ea', '#24262e', '#7c5c48', '#d6d9e0', '#c96f5b'] as const;

/** TASK-062 iris colours; the swatch colour of each iris texture. */
export const EYE_COLORS = [
  '#5a3418',
  '#8a5a2b',
  '#5d7a3a',
  '#3f7d78',
  '#3f74a8',
  '#86b6d9',
  '#27498c',
  '#7d858c',
  '#b9d3dc',
] as const;

// Human-readable names keep swatches from relying on colour alone. Each array
// mirrors the palette above and is exhausted by the i18n dictionary.
export const SKIN_TONE_LABELS: readonly MessageKey[] = [
  'avatar.color.skin.ivory',
  'avatar.color.skin.peach',
  'avatar.color.skin.amber',
  'avatar.color.skin.cinnamon',
  'avatar.color.skin.caramel',
  'avatar.color.skin.ebony',
];

export const HAIR_COLOR_LABELS: readonly MessageKey[] = [
  'avatar.color.hair.jet',
  'avatar.color.hair.darkBrown',
  'avatar.color.hair.brown',
  'avatar.color.hair.lightBrown',
  'avatar.color.hair.blonde',
  'avatar.color.hair.midnight',
  'avatar.color.hair.burgundy',
];

export const TOP_COLOR_LABELS: readonly MessageKey[] = [
  'avatar.color.top.ocean',
  'avatar.color.top.slate',
  'avatar.color.top.coral',
  'avatar.color.top.sage',
  'avatar.color.top.mustard',
  'avatar.color.top.lavender',
  'avatar.color.top.quartz',
];

export const BOTTOM_COLOR_LABELS: readonly MessageKey[] = [
  'avatar.color.bottom.navy',
  'avatar.color.bottom.smoke',
  'avatar.color.bottom.brown',
  'avatar.color.bottom.forest',
  'avatar.color.bottom.grey',
  'avatar.color.bottom.khaki',
];

export const SHOE_COLOR_LABELS: readonly MessageKey[] = [
  'avatar.color.shoe.cream',
  'avatar.color.shoe.black',
  'avatar.color.shoe.leather',
  'avatar.color.shoe.silver',
  'avatar.color.shoe.coral',
];

export const EYE_COLOR_LABELS: readonly MessageKey[] = [
  'avatar.color.eye.brown',
  'avatar.color.eye.hazel',
  'avatar.color.eye.green',
  'avatar.color.eye.teal',
  'avatar.color.eye.blue',
  'avatar.color.eye.lightBlue',
  'avatar.color.eye.deepBlue',
  'avatar.color.eye.grey',
  'avatar.color.eye.ice',
];

export const HAIR_STYLE_LABELS = [
  'avatar.hairStyle.short',
  'avatar.hairStyle.natural',
  'avatar.hairStyle.ponytail',
  'avatar.hairStyle.bun',
  'avatar.hairStyle.long',
  // TASK-062. Saved by index: only append.
  'avatar.hairStyle.bob',
  'avatar.hairStyle.afro',
  'avatar.hairStyle.braid',
  'avatar.hairStyle.spiky',
  'avatar.hairStyle.curly',
] as const;

/** TASK-060. Index 0 (none) is the default for every existing save. */
export const FACIAL_HAIR_LABELS = [
  'avatar.facialHair.none',
  'avatar.facialHair.stubble',
  'avatar.facialHair.moustache',
  'avatar.facialHair.beard',
  'avatar.facialHair.goatee',
  'avatar.facialHair.viking',
  'avatar.facialHair.muttonChops',
  'avatar.facialHair.curled',
  'avatar.facialHair.fullMoustache',
  'avatar.facialHair.scruffy',
  'avatar.facialHair.vikingMoustache',
] as const;

export const AVATAR_OPTION_COUNTS = {
  skinTone: SKIN_TONES.length,
  hairStyle: HAIR_STYLE_LABELS.length,
  hairColor: HAIR_COLORS.length,
  topColor: TOP_COLORS.length,
  bottomColor: BOTTOM_COLORS.length,
  shoeColor: SHOE_COLORS.length,
  facialHair: FACIAL_HAIR_LABELS.length,
  eyeColor: EYE_COLORS.length,
} as const;

/**
 * Options a player can actually pick in the Avatar panel: two character presets,
 * the hairstyles, the facial hair styles and the five color controls. Hairstyle 1 ("Original") is the
 * preset's own GLB haircut; the others are hair cards (TASK-059).
 */
export const SELECTABLE_AVATAR_OPTION_COUNT =
  CHARACTER_MODELS.length +
  AVATAR_OPTION_COUNTS.hairStyle +
  AVATAR_OPTION_COUNTS.skinTone +
  AVATAR_OPTION_COUNTS.hairColor +
  AVATAR_OPTION_COUNTS.topColor +
  AVATAR_OPTION_COUNTS.bottomColor +
  AVATAR_OPTION_COUNTS.shoeColor +
  AVATAR_OPTION_COUNTS.facialHair +
  AVATAR_OPTION_COUNTS.eyeColor;

export const DEFAULT_APPEARANCE: AvatarAppearance = {
  characterModel: DEFAULT_CHARACTER_MODEL,
  skinTone: 2,
  hairStyle: 1,
  hairColor: 1,
  topColor: 1,
  bottomColor: 0,
  shoeColor: 0,
  facialHair: 0,
  eyeColor: 0,
};

export function cycleIndex(index: number, length: number, delta = 1): number {
  if (length <= 0) return 0;
  return (((index + delta) % length) + length) % length;
}

export function paletteColor(palette: readonly string[], index: number): string {
  if (palette.length === 0) return '#ffffff';
  const safeIndex = ((Math.trunc(index) % palette.length) + palette.length) % palette.length;
  return palette[safeIndex] ?? palette[0] ?? '#ffffff';
}

export function clampIndex(index: number, length: number): number {
  if (!Number.isFinite(index) || length <= 0) return 0;
  return Math.min(Math.max(Math.trunc(index), 0), length - 1);
}

export function normalizeAppearance(appearance: Partial<AvatarAppearance>): AvatarAppearance {
  return {
    characterModel: isCharacterModel(appearance.characterModel)
      ? appearance.characterModel
      : DEFAULT_APPEARANCE.characterModel,
    skinTone: clampIndex(appearance.skinTone ?? DEFAULT_APPEARANCE.skinTone, SKIN_TONES.length),
    hairStyle: clampIndex(
      appearance.hairStyle ?? DEFAULT_APPEARANCE.hairStyle,
      HAIR_STYLE_LABELS.length,
    ),
    hairColor: clampIndex(appearance.hairColor ?? DEFAULT_APPEARANCE.hairColor, HAIR_COLORS.length),
    topColor: clampIndex(appearance.topColor ?? DEFAULT_APPEARANCE.topColor, TOP_COLORS.length),
    bottomColor: clampIndex(
      appearance.bottomColor ?? DEFAULT_APPEARANCE.bottomColor,
      BOTTOM_COLORS.length,
    ),
    shoeColor: clampIndex(appearance.shoeColor ?? DEFAULT_APPEARANCE.shoeColor, SHOE_COLORS.length),
    facialHair: clampIndex(appearance.facialHair ?? 0, FACIAL_HAIR_LABELS.length),
    eyeColor: clampIndex(appearance.eyeColor ?? 0, EYE_COLORS.length),
  };
}
