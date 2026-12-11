import { describe, expect, it } from 'vitest';
import { DEFAULT_APPEARANCE } from '@the-simsis/game-config';
import {
  buildAvatarSavePayload,
  createAvatarDraft,
  isAvatarDraftDirty,
  isValidAvatarName,
  updateDraftAppearance,
  updateDraftName,
  type AvatarOpening,
} from './avatarDraft';

const OPENING: AvatarOpening = {
  playerName: 'Invitada',
  locale: 'es',
  appearance: { ...DEFAULT_APPEARANCE },
};

describe('avatar draft isolation', () => {
  it('captures a copy so later opening-state changes cannot leak in', () => {
    const opening = { ...OPENING, appearance: { ...OPENING.appearance } };
    const draft = createAvatarDraft(opening);
    opening.appearance.skinTone = 5;
    expect(draft.appearance.skinTone).toBe(OPENING.appearance.skinTone);
  });

  it('updates appearance immutably and returns a new draft', () => {
    const draft = createAvatarDraft(OPENING);
    const next = updateDraftAppearance(draft, { topColor: 4, characterModel: 'kate' });

    expect(next).not.toBe(draft);
    expect(next.appearance).not.toBe(draft.appearance);
    expect(draft.appearance.topColor).toBe(OPENING.appearance.topColor);
    expect(next.appearance.topColor).toBe(4);
    expect(next.appearance.characterModel).toBe('kate');
  });

  it('clamps out-of-range indices through the shared normalizer', () => {
    const draft = createAvatarDraft(OPENING);
    const next = updateDraftAppearance(draft, { skinTone: 999, shoeColor: -4 });
    expect(next.appearance.skinTone).toBe(5);
    expect(next.appearance.shoeColor).toBe(0);
  });

  it('keeps the typed name but caps it at 20 characters', () => {
    const draft = createAvatarDraft(OPENING);
    const next = updateDraftName(draft, 'x'.repeat(40));
    expect(next.playerName).toHaveLength(20);
    expect(draft.playerName).toBe('Invitada');
  });

  it('reports dirty only when a value really changed', () => {
    const draft = createAvatarDraft(OPENING);
    expect(isAvatarDraftDirty(draft, OPENING)).toBe(false);
    expect(isAvatarDraftDirty(updateDraftName(draft, 'Otra'), OPENING)).toBe(true);
    expect(isAvatarDraftDirty(updateDraftAppearance(draft, { skinTone: 1 }), OPENING)).toBe(true);
  });

  it('applies the shared 2-20 display-name rule', () => {
    expect(isValidAvatarName('  In  ')).toBe(true);
    expect(isValidAvatarName('A')).toBe(false);
    expect(isValidAvatarName('x'.repeat(21))).toBe(false);
    expect(isValidAvatarName('bad <name>')).toBe(false);
  });

  it('builds a trimmed save payload with the opening locale', () => {
    const draft = updateDraftName(createAvatarDraft(OPENING), '  Remy  ');
    expect(buildAvatarSavePayload(draft, OPENING)).toEqual({
      playerName: 'Remy',
      locale: 'es',
      appearance: OPENING.appearance,
    });
  });

  it('refuses an invalid name without touching the store', () => {
    const draft = updateDraftName(createAvatarDraft(OPENING), 'A');
    expect(buildAvatarSavePayload(draft, OPENING)).toBeNull();
  });
});
