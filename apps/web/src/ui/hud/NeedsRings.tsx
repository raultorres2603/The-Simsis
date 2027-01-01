import { HeartPulse } from 'lucide-react';
import { memo } from 'react';
import { useGameStore, useTranslation } from '../../state/useGameStore';
import { useRoomStore } from '../../state/useRoomStore';
import { IconButton } from '../components/IconButton';
import { NEED_ICONS } from './needIcons';
import type { NeedRow } from './needsDisplay';
import { useNeedRows } from './useNeedRows';

/** The ring empties as the need does. Its length is 100, so the value is the dash. */
function Ring({ value }: { value: number }) {
  return (
    <svg className="need-ring__ring" viewBox="0 0 36 36" aria-hidden="true" focusable="false">
      <circle cx="18" cy="18" r="16" className="need-ring__track" />
      {value > 0 ? (
        <circle
          cx="18"
          cy="18"
          r="16"
          pathLength={100}
          strokeDasharray={`${value} 100`}
          className="need-ring__left"
        />
      ) : null}
    </svg>
  );
}

/**
 * One need: a small icon while it is fine; larger, with its name and its state written, when it is
 * not.
 */
const NeedRing = memo(function NeedRing({ row, isOpen }: { row: NeedRow; isOpen: boolean }) {
  const { t } = useTranslation();
  const toggleNeeds = useGameStore((state) => state.toggleNeeds);
  const Icon = NEED_ICONS[row.id];
  const need = t(row.labelKey);
  const status = t(row.statusKey);
  const label = t('needs.value', { need, value: row.value, status });
  return (
    <button
      type="button"
      className="need-ring"
      data-status={row.status}
      data-tip={label}
      aria-label={label}
      aria-expanded={isOpen}
      onClick={toggleNeeds}
    >
      <span className="need-ring__icon">
        <Ring value={row.value} />
        <Icon size={16} aria-hidden="true" />
      </span>
      {row.status === 'normal' ? null : (
        <span className="need-ring__text">
          <span>{need}</span>
          <strong>{status}</strong>
        </span>
      )}
    </button>
  );
});

/**
 * The five needs at a glance (TASK-106). Any of them opens the five with their values and advice.
 */
export function NeedsRings() {
  const { t } = useTranslation();
  const rows = useNeedRows();
  const availability = useRoomStore((state) => state.needsAvailability);
  const isOpen = useGameStore((state) => state.needsOpen);
  const toggleNeeds = useGameStore((state) => state.toggleNeeds);

  if (!rows) {
    if (availability === 'none') return null;
    return (
      <IconButton
        label={t('needs.unavailable')}
        className="hud-control needs-rings--none"
        expanded={isOpen}
        onClick={toggleNeeds}
      >
        <HeartPulse size={20} aria-hidden="true" />
      </IconButton>
    );
  }

  const urgent = rows
    .filter((row) => row.status === 'critical' || row.status === 'empty')
    .map((row) => `${t(row.labelKey)}: ${t(row.statusKey)}`)
    .join('. ');
  return (
    <>
      <div className="needs-rings" role="group" aria-label={t('needs.title')}>
        {rows.map((row) => (
          <NeedRing key={row.id} row={row} isOpen={isOpen} />
        ))}
      </div>
      {/* Announces only band changes into critical/empty, not every value update. */}
      <p className="sr-only" aria-live="polite">
        {urgent}
      </p>
    </>
  );
}
