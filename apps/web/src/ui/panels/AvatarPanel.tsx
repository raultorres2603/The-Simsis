import {
  BOTTOM_COLORS,
  CHARACTER_MODELS,
  CHARACTER_MODEL_LABELS,
  DEFAULT_APPEARANCE,
  HAIR_COLORS,
  SHOE_COLORS,
  SKIN_TONES,
  TOP_COLORS,
} from '@the-simsis/game-config';
import type { AvatarAppearance } from '@the-simsis/game-types';
import { Check } from 'lucide-react';
import { useId, useState } from 'react';
import { useGameStore, useTranslation } from '../../state/useGameStore';
import { usePanelClose } from '../components/PanelShell';
import { AvatarStage } from '../illustrations/AvatarStage';

interface ColorSwatchesProps {
  label: string;
  palette: readonly string[];
  selected: number;
  onSelect: (index: number) => void;
}

function ColorSwatches({ label, palette, selected, onSelect }: ColorSwatchesProps) {
  return (
    <fieldset className="option-group">
      <legend className="option-group__label">{label}</legend>
      <div className="swatch-row">
        {palette.map((color, index) => (
          <button
            key={color}
            type="button"
            className="swatch"
            style={{ backgroundColor: color }}
            aria-label={`${label} ${index + 1}`}
            aria-pressed={selected === index}
            onClick={() => onSelect(index)}
          >
            {selected === index ? (
              <Check size={16} aria-hidden="true" className="swatch__check" />
            ) : null}
          </button>
        ))}
      </div>
    </fieldset>
  );
}

export function AvatarPanel() {
  const { t } = useTranslation();
  const appearance = useGameStore((state) => state.appearance);
  const playerName = useGameStore((state) => state.playerName);
  const setPlayerName = useGameStore((state) => state.setPlayerName);
  const updateAppearance = useGameStore((state) => state.updateAppearance);
  const showToast = useGameStore((state) => state.showToast);
  const close = usePanelClose();

  const [draft, setDraft] = useState<AvatarAppearance>(appearance);
  const [draftName, setDraftName] = useState(playerName);
  const nameId = useId();

  const trimmedName = draftName.trim();
  const canSave = trimmedName.length >= 2 && trimmedName.length <= 20;

  const updateDraft = (patch: Partial<AvatarAppearance>) => {
    setDraft((current) => ({ ...current, ...patch }));
  };

  const handleReset = () => {
    setDraft({ ...DEFAULT_APPEARANCE });
  };

  const handleSave = () => {
    if (!canSave) return;
    setPlayerName(trimmedName);
    updateAppearance(draft);
    showToast(t('avatar.saved'));
    close();
  };

  return (
    <div className="avatar-layout">
      <div className="avatar-preview-pane">
        <h3 className="panel-section-title">{t('avatar.preview')}</h3>
        <AvatarStage appearance={draft} />
      </div>

      <div className="avatar-controls">
        <div className="name-field">
          <label className="option-group__label" htmlFor={nameId}>
            {t('avatar.name')}
          </label>
          <input
            id={nameId}
            className="text-input"
            type="text"
            value={draftName}
            minLength={2}
            maxLength={20}
            autoComplete="off"
            onChange={(event) => setDraftName(event.target.value.slice(0, 20))}
          />
        </div>

        <fieldset className="option-group option-group--wide">
          <legend className="option-group__label">{t('avatar.character')}</legend>
          <div className="hair-options">
            {CHARACTER_MODELS.map((model) => (
              <button
                key={model}
                type="button"
                className="option-button"
                aria-pressed={draft.characterModel === model}
                onClick={() => updateDraft({ characterModel: model })}
              >
                {t(CHARACTER_MODEL_LABELS[model])}
              </button>
            ))}
          </div>
        </fieldset>

        <ColorSwatches
          label={t('avatar.skin')}
          palette={SKIN_TONES}
          selected={draft.skinTone}
          onSelect={(index) => updateDraft({ skinTone: index })}
        />

        <fieldset className="option-group option-group--wide">
          <legend className="option-group__label">{t('avatar.hair')}</legend>
          <p className="panel-notice" role="note">
            {t('avatar.hair.note')}
          </p>
        </fieldset>

        <ColorSwatches
          label={t('avatar.hairColor')}
          palette={HAIR_COLORS}
          selected={draft.hairColor}
          onSelect={(index) => updateDraft({ hairColor: index })}
        />

        <ColorSwatches
          label={t('avatar.top')}
          palette={TOP_COLORS}
          selected={draft.topColor}
          onSelect={(index) => updateDraft({ topColor: index })}
        />

        <ColorSwatches
          label={t('avatar.bottom')}
          palette={BOTTOM_COLORS}
          selected={draft.bottomColor}
          onSelect={(index) => updateDraft({ bottomColor: index })}
        />

        <ColorSwatches
          label={t('avatar.shoes')}
          palette={SHOE_COLORS}
          selected={draft.shoeColor}
          onSelect={(index) => updateDraft({ shoeColor: index })}
        />

        <div className="panel-actions">
          <button type="button" className="button button--ghost" onClick={handleReset}>
            {t('avatar.reset')}
          </button>
          <button
            type="button"
            className="button button--primary"
            disabled={!canSave}
            onClick={handleSave}
          >
            {t('avatar.save')}
          </button>
        </div>
      </div>
    </div>
  );
}
