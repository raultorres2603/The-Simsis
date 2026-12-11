import { normalizeAppearance, type Locale } from '@the-simsis/game-config';
import type { AvatarAppearance } from '@the-simsis/game-types';
import { displayNameSchema } from '@the-simsis/validation';

/**
 * The values captured when the creator opens. The locale travels with the
 * snapshot so Save can hand the existing account persistence the same locale
 * the rest of the UI is using, even though the creator has no locale control.
 */
export interface AvatarOpening {
  playerName: string;
  locale: Locale;
  appearance: AvatarAppearance;
}

/** Purely local editor state. Nothing here touches the store or storage. */
export interface AvatarDraft {
  playerName: string;
  appearance: AvatarAppearance;
}

export function createAvatarDraft(opening: AvatarOpening): AvatarDraft {
  return {
    playerName: opening.playerName,
    appearance: { ...opening.appearance },
  };
}

export function updateDraftName(draft: AvatarDraft, name: string): AvatarDraft {
  return { ...draft, playerName: name.slice(0, 20) };
}

export function updateDraftAppearance(
  draft: AvatarDraft,
  patch: Partial<AvatarAppearance>,
): AvatarDraft {
  return {
    ...draft,
    appearance: normalizeAppearance({ ...draft.appearance, ...patch }),
  };
}

export function isValidAvatarName(name: string): boolean {
  return displayNameSchema.safeParse(name).success;
}

export function isAvatarDraftDirty(draft: AvatarDraft, opening: AvatarOpening): boolean {
  return (
    draft.playerName !== opening.playerName ||
    JSON.stringify(normalizeAppearance(draft.appearance)) !==
      JSON.stringify(normalizeAppearance(opening.appearance))
  );
}

/**
 * The exact values the panel commits through the existing store setters. It
 * re-applies the shared name rule and normalizer, so the DB check remains the
 * last line rather than the only one.
 */
export function buildAvatarSavePayload(
  draft: AvatarDraft,
  opening: AvatarOpening,
): { playerName: string; locale: Locale; appearance: AvatarAppearance } | null {
  const parsed = displayNameSchema.safeParse(draft.playerName);
  if (!parsed.success) return null;
  return {
    playerName: parsed.data,
    locale: opening.locale,
    appearance: normalizeAppearance(draft.appearance),
  };
}
