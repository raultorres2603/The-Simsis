import {
  advanceNeeds,
  NEED_IDS,
  NEEDS_BALANCE,
  needStatus,
  type MessageKey,
  type NeedId,
  type NeedStatus,
  type NeedsValues,
} from '@the-simsis/game-config';
import type { NeedsSnapshot } from '../../state/useRoomStore';

/**
 * Display-only interpolation of the owner's needs (TASK-055).
 *
 * The room is authoritative. Between snapshots the HUD extends the last server values with the
 * same shared rates, but never further than one server step, and not at all while offline (no
 * offline decay). The next snapshot always replaces whatever was shown.
 */
export function displayNeeds(snapshot: NeedsSnapshot, now: number, online: boolean): NeedsValues {
  if (!online || snapshot.frozen) return advanceNeeds(snapshot.values, snapshot.activity, 0);
  const elapsed = Math.min(
    Math.max(0, now - snapshot.receivedAt),
    NEEDS_BALANCE.maxElapsedPerStepMs,
  );
  return advanceNeeds(snapshot.values, snapshot.activity, elapsed);
}

export interface NeedRow {
  readonly id: NeedId;
  /** Whole number shown to the player, 0..100. */
  readonly value: number;
  readonly status: NeedStatus;
  readonly labelKey: MessageKey;
  readonly statusKey: MessageKey;
}

const LABEL_KEYS: Record<NeedId, MessageKey> = {
  hunger: 'needs.hunger',
  thirst: 'needs.thirst',
  energy: 'needs.energy',
  bladder: 'needs.bladder',
  hygiene: 'needs.hygiene',
};

const STATUS_KEYS: Record<NeedStatus, MessageKey> = {
  normal: 'needs.status.normal',
  low: 'needs.status.low',
  critical: 'needs.status.critical',
  empty: 'needs.status.empty',
};

export function needRows(values: NeedsValues): readonly NeedRow[] {
  return NEED_IDS.map((id) => {
    // Round up so "0" appears only when the need is really empty; the status follows the shown
    // number so "25" never reads Critical.
    const value = Math.max(0, Math.min(100, Math.ceil(values[id])));
    const status = needStatus(value);
    return { id, value, status, labelKey: LABEL_KEYS[id], statusKey: STATUS_KEYS[status] };
  });
}

/** Hints shown in the expanded panel for needs that are not fine. */
export function needHints(rows: readonly NeedRow[]): readonly MessageKey[] {
  const hints: MessageKey[] = [];
  const low = (id: NeedId) => rows.some((row) => row.id === id && row.status !== 'normal');
  if (low('hunger') || low('thirst')) hints.push('needs.hint.food');
  if (low('energy')) hints.push('needs.hint.sleep');
  if (low('bladder')) hints.push('needs.hint.toilet');
  if (low('hygiene')) hints.push('needs.hint.wash');
  return hints;
}
