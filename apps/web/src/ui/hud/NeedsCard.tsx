import { X } from 'lucide-react';
import { useId } from 'react';
import { useGameStore, useTranslation } from '../../state/useGameStore';
import { IconButton } from '../components/IconButton';
import { NEED_ICONS } from './needIcons';
import { needHints, type NeedRow } from './needsDisplay';
import { useNeedRows } from './useNeedRows';

function NeedBar({ row }: { row: NeedRow }) {
  const { t } = useTranslation();
  const Icon = NEED_ICONS[row.id];
  const need = t(row.labelKey);
  const status = t(row.statusKey);
  return (
    <li className="need-row" data-status={row.status}>
      <Icon className="need-row__icon" size={16} aria-hidden="true" />
      <span className="need-row__label">{need}</span>
      <span
        className="need-row__track"
        role="meter"
        aria-label={need}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={row.value}
        aria-valuetext={t('needs.value', { need, value: row.value, status })}
      >
        <span className="need-row__fill" style={{ transform: `scaleX(${row.value / 100})` }} />
      </span>
      <span className="need-row__value" aria-hidden="true">
        {row.value}
      </span>
      <span className="need-row__status" aria-hidden="true">
        {status}
      </span>
    </li>
  );
}

/** The five needs with their values, and what to do about the ones that are not fine. */
export function NeedsCard() {
  const { t } = useTranslation();
  const rows = useNeedRows();
  const toggleNeeds = useGameStore((state) => state.toggleNeeds);
  const titleId = useId();
  const hints = rows ? needHints(rows) : [];
  return (
    <section className="needs-card hud-card" aria-labelledby={titleId}>
      <header className="hud-card__header">
        <h2 id={titleId} className="hud-card__title">
          {t('needs.title')}
        </h2>
        <IconButton label={t('panel.close')} className="hud-card__close" onClick={toggleNeeds}>
          <X size={16} aria-hidden="true" />
        </IconButton>
      </header>
      {rows ? (
        <ul className="needs-card__list">
          {rows.map((row) => (
            <NeedBar key={row.id} row={row} />
          ))}
        </ul>
      ) : (
        <p className="needs-card__note">{t('needs.unavailable')}</p>
      )}
      {hints.map((key) => (
        <p key={key} className="needs-card__note">
          {t(key)}
        </p>
      ))}
    </section>
  );
}
