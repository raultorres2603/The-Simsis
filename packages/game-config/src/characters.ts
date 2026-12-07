import type { CharacterModel } from '@the-simsis/game-types';
import type { MessageKey } from './i18n';

/**
 * Selectable player presets. The runtime maps this closed union to fixed asset
 * paths; it must never be interpolated into a URL or used as a file path.
 */
export const CHARACTER_MODELS = ['remy', 'kate'] as const;

export type { CharacterModel };

export const DEFAULT_CHARACTER_MODEL: CharacterModel = 'remy';

export const CHARACTER_MODEL_LABELS: Record<CharacterModel, MessageKey> = {
  remy: 'avatar.character.remy',
  kate: 'avatar.character.kate',
};

export function isCharacterModel(value: unknown): value is CharacterModel {
  return typeof value === 'string' && (CHARACTER_MODELS as readonly string[]).includes(value);
}
