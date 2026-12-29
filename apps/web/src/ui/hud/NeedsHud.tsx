import { NEEDS_SYNC, type NeedId } from '@the-simsis/game-config';
import {
  ChevronDown,
  ChevronUp,
  Droplet,
  ShowerHead,
  Toilet,
  Utensils,
  Zap,
  type LucideIcon,
} from 'lucide-react';
import { memo, useEffect, useId, useMemo, useState } from 'react';
import { useTranslation } from '../../state/useGameStore';
import { useRoomStore } from '../../state/useRoomStore';
import { displayNeeds, needHints, needRows, type NeedRow } from './needsDisplay';

const NEED_ICONS: Record<NeedId, LucideIcon> = {
  hunger: Utensils,
  thirst: Droplet,
  energy: Zap,
  bladder: Toilet,
  hygiene: ShowerHead,
};

const NeedBar = memo(function NeedBar({ row, expanded }: { row: NeedRow; expanded: boolean }) {
  const { t } = useTranslation();
  const Icon = NEED_ICONS[row.id];
  const label = t(row.labelKey);
  const statusLabel = t(row.statusKey);
  const valueText = t('needs.value', { need: label, value: row.value, status: statusLabel });
  return (
    <li className={`need-row need-row--${row.id}`} data-status={row.status}>
      <Icon className="need-row__icon" size={16} aria-hidden="true" />
      <span className={expanded ? 'need-row__label' : 'sr-only'}>{label}</span>
      <span
        className="need-row__track"
        role="meter"
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={row.value}
        aria-valuetext={valueText}
      >
        <span className="need-row__fill" style={{ width: `${row.value}%` }} />
      </span>
      <span className="need-row__value" aria-hidden="true">
        {row.value}
      </span>
      {/* Status is always shown as text when it is not "normal", never by colour alone. */}
      {expanded || row.status !== 'normal' ? (
        <span className="need-row__status" aria-hidden="true">
          {statusLabel}
        </span>
      ) : null}
    </li>
  );
});

/**
 * Compact, expandable needs panel (TASK-055). Reads the owner's snapshot from `useRoomStore` and
 * re-renders on a slow timer only, never per frame.
 */
export function NeedsHud() {
  const { t } = useTranslation();
  const needs = useRoomStore((state) => state.needs);
  const availability = useRoomStore((state) => state.needsAvailability);
  const online = useRoomStore((state) => state.status === 'online');
  const [expanded, setExpanded] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const titleId = useId();
  const detailsId = useId();

  useEffect(() => {
    if (!needs || !online) return;
    const timer = window.setInterval(() => setNow(Date.now()), NEEDS_SYNC.hudRefreshMs);
    return () => window.clearInterval(timer);
  }, [needs, online]);

  const rows = useMemo(
    () => (needs ? needRows(displayNeeds(needs, now, online)) : null),
    [needs, now, online],
  );
  const urgent = useMemo(
    () =>
      rows
        ?.filter((row) => row.status === 'critical' || row.status === 'empty')
        .map((row) => `${t(row.labelKey)}: ${t(row.statusKey)}`)
        .join('. ') ?? '',
    [rows, t],
  );

  if (availability === 'none' && !needs) return null;

  const hints = rows ? needHints(rows) : [];

  return (
    <section
      className="needs-hud"
      aria-labelledby={titleId}
      data-expanded={expanded ? 'true' : undefined}
    >
      <button
        type="button"
        className="needs-hud__toggle"
        aria-expanded={expanded}
        aria-controls={detailsId}
        onClick={() => setExpanded((value) => !value)}
      >
        <span id={titleId} className="needs-hud__title">
          {t('needs.title')}
        </span>
        <span className="sr-only">{t(expanded ? 'needs.collapse' : 'needs.expand')}</span>
        {expanded ? (
          <ChevronDown size={16} aria-hidden="true" />
        ) : (
          <ChevronUp size={16} aria-hidden="true" />
        )}
      </button>
      <div id={detailsId} className="needs-hud__body">
        {rows ? (
          <ul className="needs-hud__list">
            {rows.map((row) => (
              <NeedBar key={row.id} row={row} expanded={expanded} />
            ))}
          </ul>
        ) : (
          <p className="needs-hud__unavailable">{t('needs.unavailable')}</p>
        )}
        {expanded && hints.length > 0 ? (
          <ul className="needs-hud__hints">
            {hints.map((key) => (
              <li key={key}>{t(key)}</li>
            ))}
          </ul>
        ) : null}
      </div>
      {/* Announces only band changes into critical/empty, not every value update. */}
      <p className="sr-only" aria-live="polite">
        {urgent}
      </p>
    </section>
  );
}
