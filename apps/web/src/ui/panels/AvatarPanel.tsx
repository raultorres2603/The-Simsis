import {
  BOTTOM_COLORS,
  BOTTOM_COLOR_LABELS,
  CHARACTER_MODELS,
  CHARACTER_MODEL_LABELS,
  HAIR_COLORS,
  HAIR_COLOR_LABELS,
  EYE_COLORS,
  EYE_COLOR_LABELS,
  FACIAL_HAIR_LABELS,
  HAIR_STYLE_LABELS,
  SHOE_COLORS,
  SHOE_COLOR_LABELS,
  SKIN_TONES,
  SKIN_TONE_LABELS,
  TOP_COLORS,
  TOP_COLOR_LABELS,
} from '@the-simsis/game-config';
import type { MessageKey } from '@the-simsis/game-config';
import type { AvatarAppearance } from '@the-simsis/game-types';
import { Check, Moon, Sun } from 'lucide-react';
import { useId, useMemo, useState, type KeyboardEvent } from 'react';
import { useGameStore, useTranslation } from '../../state/useGameStore';
import { usePanelClose } from '../components/PanelShell';
import { AssetBoundary } from '../../game/loaders/AssetErrorBoundary';
import { WardrobeTab } from './WardrobeTab';
import { AvatarStage } from '../illustrations/AvatarStage';
import { CharacterStudio } from '../illustrations/CharacterStudio';
import {
  createAvatarDraft,
  buildAvatarSavePayload,
  isAvatarDraftDirty,
  isValidAvatarName,
  updateDraftAppearance,
  updateDraftName,
  type AvatarOpening,
} from './avatarDraft';
import {
  readStudioStage,
  writeStudioStage,
  type StudioStage,
} from '../illustrations/avatarStudioPreference';

interface ColorSwatchesProps {
  label: string;
  labels: readonly MessageKey[];
  palette: readonly string[];
  selected: number;
  onSelect: (index: number) => void;
}

function ColorSwatches({ label, labels, palette, selected, onSelect }: ColorSwatchesProps) {
  const { t } = useTranslation();

  return (
    <div className="swatch-row" role="group" aria-label={label}>
      {palette.map((color, index) => {
        const name = labels[index] ? t(labels[index]) : `${label} ${index + 1}`;
        return (
          <button
            key={color}
            type="button"
            className="swatch"
            style={{ backgroundColor: color }}
            aria-label={name}
            aria-pressed={selected === index}
            title={name}
            onClick={() => onSelect(index)}
          >
            {selected === index ? (
              <Check size={16} aria-hidden="true" className="swatch__check" />
            ) : null}
          </button>
        );
      })}
    </div>
  );
}

function GroupHeader({ id, title, value }: { id: string; title: string; value?: string }) {
  return (
    <header className="creator-group__header">
      <h3 id={id} className="creator-group__title">
        {title}
      </h3>
      {value ? <span className="creator-group__value">{value}</span> : null}
    </header>
  );
}

type AvatarTab = 'creator' | 'wardrobe';
const AVATAR_TABS: readonly AvatarTab[] = ['creator', 'wardrobe'];

/** Arrow keys move between the two tabs (roving tabindex). */
function moveTab(
  event: KeyboardEvent<HTMLButtonElement>,
  current: AvatarTab,
  set: (tab: AvatarTab) => void,
) {
  if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
  event.preventDefault();
  const next = current === 'creator' ? 'wardrobe' : 'creator';
  set(next);
  const sibling = event.currentTarget.parentElement?.querySelector<HTMLButtonElement>(
    `[role="tab"][id$="-${next}"]`,
  );
  sibling?.focus();
}

export function AvatarPanel() {
  const { t } = useTranslation();
  const appearance = useGameStore((state) => state.appearance);
  const playerName = useGameStore((state) => state.playerName);
  const locale = useGameStore((state) => state.locale);
  const setPlayerName = useGameStore((state) => state.setPlayerName);
  const setLocale = useGameStore((state) => state.setLocale);
  const updateAppearance = useGameStore((state) => state.updateAppearance);
  const showToast = useGameStore((state) => state.showToast);
  const equipment = useGameStore((state) => state.equipment);
  const close = usePanelClose();

  const [opening] = useState<AvatarOpening>(() => ({
    playerName,
    locale,
    appearance: { ...appearance },
  }));
  const [draft, setDraft] = useState(() => createAvatarDraft(opening));
  const [stage, setStage] = useState<StudioStage>(readStudioStage);
  const [tab, setTab] = useState<AvatarTab>('creator');
  const barberEquipped = Boolean(equipment.hairStyle || equipment.hairColor);
  const previewEquipment = useMemo(
    () =>
      tab === 'creator' && barberEquipped
        ? { ...equipment, hairStyle: null, hairColor: null }
        : equipment,
    [barberEquipped, equipment, tab],
  );
  const ids = {
    character: useId(),
    skin: useId(),
    hair: useId(),
    outfit: useId(),
    shoes: useId(),
    name: useId(),
    nameHint: useId(),
    tabs: useId(),
  };

  const dirty = isAvatarDraftDirty(draft, opening);
  const canSave = dirty && isValidAvatarName(draft.playerName);

  const updateDraft = (patch: Partial<AvatarAppearance>) => {
    setDraft((current) => updateDraftAppearance(current, patch));
  };

  const toggleStage = () => {
    setStage((current) => {
      const next: StudioStage = current === 'light' ? 'dark' : 'light';
      writeStudioStage(next);
      return next;
    });
  };

  const handleDiscard = () => {
    // The store was never touched: resetting the local draft and closing is the
    // whole discard path. X and Escape take this same path by unmounting.
    setDraft(createAvatarDraft(opening));
    close();
  };

  const handleSave = () => {
    const payload = buildAvatarSavePayload(draft, opening);
    if (!payload) return;
    setPlayerName(payload.playerName);
    setLocale(payload.locale);
    updateAppearance(payload.appearance);
    showToast(t('avatar.saved'));
    close();
  };

  const modelLabel = t(CHARACTER_MODEL_LABELS[draft.appearance.characterModel]);
  const skinLabel = t(SKIN_TONE_LABELS[draft.appearance.skinTone] ?? 'avatar.skin');
  const hairLabel = t(HAIR_COLOR_LABELS[draft.appearance.hairColor] ?? 'avatar.hairColor');
  const topLabel = t(TOP_COLOR_LABELS[draft.appearance.topColor] ?? 'avatar.top');
  const bottomLabel = t(BOTTOM_COLOR_LABELS[draft.appearance.bottomColor] ?? 'avatar.bottom');
  const shoeLabel = t(SHOE_COLOR_LABELS[draft.appearance.shoeColor] ?? 'avatar.shoes');
  const summary = t('avatar.preview.summary', {
    model: modelLabel,
    skin: skinLabel,
    hair: hairLabel,
    top: topLabel,
    bottom: bottomLabel,
    shoes: shoeLabel,
  });

  return (
    <div className="creator-layout">
      <section className="creator-preview" aria-label={t('avatar.preview')}>
        <div className="creator-preview__stage" data-stage={stage}>
          <AssetBoundary
            resetKey={`creator-studio-${stage}`}
            loadingFallback={<AvatarStage appearance={draft.appearance} stage={stage} />}
            errorFallback={<AvatarStage appearance={draft.appearance} stage={stage} />}
          >
            <CharacterStudio
              appearance={draft.appearance}
              equipment={previewEquipment}
              stage={stage}
            />
          </AssetBoundary>
          <button
            type="button"
            className="creator-stage-toggle"
            aria-label={`${t('avatar.stage.toggle')}: ${
              stage === 'light' ? t('avatar.stage.dark') : t('avatar.stage.light')
            }`}
            aria-pressed={stage === 'dark'}
            title={stage === 'light' ? t('avatar.stage.dark') : t('avatar.stage.light')}
            onClick={toggleStage}
          >
            {stage === 'light' ? (
              <Sun size={18} aria-hidden="true" />
            ) : (
              <Moon size={18} aria-hidden="true" />
            )}
          </button>
          <span className="creator-preview__badge">{modelLabel}</span>
        </div>
        <p className="creator-preview__hint">{t('avatar.preview.hint')}</p>
        <p className="sr-only" aria-live="polite">
          {summary}
        </p>
      </section>

      <div className="creator-controls">
        <div className="segmented" role="tablist" aria-label={t('wardrobe.tabs')}>
          {AVATAR_TABS.map((id) => (
            <button
              key={id}
              type="button"
              role="tab"
              id={`${ids.tabs}-${id}`}
              className="segmented__option"
              aria-selected={tab === id}
              aria-controls={`${ids.tabs}-panel`}
              tabIndex={tab === id ? 0 : -1}
              onKeyDown={(event) => moveTab(event, tab, setTab)}
              onClick={() => setTab(id)}
            >
              {t(id === 'creator' ? 'wardrobe.tab.creator' : 'wardrobe.tab.wardrobe')}
            </button>
          ))}
        </div>
        <div
          className="creator-controls__scroll"
          role="tabpanel"
          id={`${ids.tabs}-panel`}
          aria-labelledby={`${ids.tabs}-${tab}`}
        >
          {tab === 'wardrobe' ? <WardrobeTab /> : null}
          {tab === 'creator' ? (
            <>
              <section className="creator-group" aria-labelledby={ids.character}>
                <GroupHeader
                  id={ids.character}
                  title={t('avatar.group.character')}
                  value={modelLabel}
                />
                <div className="creator-field">
                  <label className="creator-field__label" htmlFor={ids.name}>
                    {t('avatar.name')}
                  </label>
                  <input
                    id={ids.name}
                    className="text-input"
                    type="text"
                    value={draft.playerName}
                    minLength={2}
                    maxLength={20}
                    autoComplete="off"
                    aria-describedby={ids.nameHint}
                    aria-invalid={!isValidAvatarName(draft.playerName)}
                    onChange={(event) =>
                      setDraft((current) => updateDraftName(current, event.target.value))
                    }
                  />
                  <p id={ids.nameHint} className="creator-field__hint">
                    {t('avatar.name.hint')}
                  </p>
                </div>
                <div className="segmented" role="group" aria-label={t('avatar.character')}>
                  {CHARACTER_MODELS.map((model) => (
                    <button
                      key={model}
                      type="button"
                      className="segmented__option"
                      aria-pressed={draft.appearance.characterModel === model}
                      onClick={() => updateDraft({ characterModel: model })}
                    >
                      {t(CHARACTER_MODEL_LABELS[model])}
                    </button>
                  ))}
                </div>
              </section>

              <section className="creator-group" aria-labelledby={ids.skin}>
                <GroupHeader id={ids.skin} title={t('avatar.group.skin')} value={skinLabel} />
                <ColorSwatches
                  label={t('avatar.skin')}
                  labels={SKIN_TONE_LABELS}
                  palette={SKIN_TONES}
                  selected={draft.appearance.skinTone}
                  onSelect={(index) => updateDraft({ skinTone: index })}
                />
                <div className="creator-subgroup">
                  <span className="creator-field__label">{t('avatar.eyeColor')}</span>
                  <ColorSwatches
                    label={t('avatar.eyeColor')}
                    labels={EYE_COLOR_LABELS}
                    palette={EYE_COLORS}
                    selected={draft.appearance.eyeColor ?? 0}
                    onSelect={(index) => updateDraft({ eyeColor: index })}
                  />
                </div>
              </section>

              <section className="creator-group" aria-labelledby={ids.hair}>
                <GroupHeader id={ids.hair} title={t('avatar.group.hair')} value={hairLabel} />
                <div className="segmented" role="group" aria-label={t('avatar.hairStyle')}>
                  {HAIR_STYLE_LABELS.map((label, index) => (
                    <button
                      key={label}
                      type="button"
                      className="segmented__option"
                      aria-pressed={draft.appearance.hairStyle === index}
                      onClick={() => updateDraft({ hairStyle: index })}
                    >
                      {t(label)}
                    </button>
                  ))}
                </div>
                <ColorSwatches
                  label={t('avatar.hairColor')}
                  labels={HAIR_COLOR_LABELS}
                  palette={HAIR_COLORS}
                  selected={draft.appearance.hairColor}
                  onSelect={(index) => updateDraft({ hairColor: index })}
                />
                <p className="panel-notice" role="note">
                  {t(barberEquipped ? 'avatar.hair.equippedNote' : 'avatar.hair.note')}
                </p>
                <div className="creator-subgroup">
                  <span className="creator-field__label">{t('avatar.facialHair')}</span>
                  <div className="segmented" role="group" aria-label={t('avatar.facialHair')}>
                    {FACIAL_HAIR_LABELS.map((label, index) => (
                      <button
                        key={label}
                        type="button"
                        className="segmented__option"
                        aria-pressed={(draft.appearance.facialHair ?? 0) === index}
                        onClick={() => updateDraft({ facialHair: index })}
                      >
                        {t(label)}
                      </button>
                    ))}
                  </div>
                </div>
              </section>

              <section className="creator-group" aria-labelledby={ids.outfit}>
                <GroupHeader
                  id={ids.outfit}
                  title={t('avatar.group.outfit')}
                  value={`${topLabel} · ${bottomLabel}`}
                />
                <div className="creator-subgroup">
                  <span className="creator-field__label">{t('avatar.top')}</span>
                  <ColorSwatches
                    label={t('avatar.top')}
                    labels={TOP_COLOR_LABELS}
                    palette={TOP_COLORS}
                    selected={draft.appearance.topColor}
                    onSelect={(index) => updateDraft({ topColor: index })}
                  />
                </div>
                <div className="creator-subgroup">
                  <span className="creator-field__label">{t('avatar.bottom')}</span>
                  <ColorSwatches
                    label={t('avatar.bottom')}
                    labels={BOTTOM_COLOR_LABELS}
                    palette={BOTTOM_COLORS}
                    selected={draft.appearance.bottomColor}
                    onSelect={(index) => updateDraft({ bottomColor: index })}
                  />
                </div>
              </section>

              <section className="creator-group" aria-labelledby={ids.shoes}>
                <GroupHeader id={ids.shoes} title={t('avatar.group.shoes')} value={shoeLabel} />
                <ColorSwatches
                  label={t('avatar.shoes')}
                  labels={SHOE_COLOR_LABELS}
                  palette={SHOE_COLORS}
                  selected={draft.appearance.shoeColor}
                  onSelect={(index) => updateDraft({ shoeColor: index })}
                />
              </section>
            </>
          ) : null}
        </div>

        {tab === 'creator' ? (
          <footer className="creator-actions">
            <button
              type="button"
              className="button button--ghost"
              disabled={!dirty}
              onClick={handleDiscard}
            >
              {t('avatar.discard')}
            </button>
            <button
              type="button"
              className="button button--primary"
              disabled={!canSave}
              onClick={handleSave}
            >
              {t('avatar.save')}
            </button>
          </footer>
        ) : null}
      </div>
    </div>
  );
}
