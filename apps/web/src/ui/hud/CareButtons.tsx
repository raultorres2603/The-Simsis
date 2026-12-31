import { Coffee, Sandwich, Sun } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import {
  isServing,
  requestEatHeldItem,
  requestStandUp,
} from '../../game/interactions/actionExecutor';
import type { BedView } from '../../game/world/bed';
import { heldItemName } from '../../game/world/heldItem';
import { useTranslation } from '../../state/useGameStore';
import { useRoomStore } from '../../state/useRoomStore';
import { useWorldStore } from '../../state/useWorldStore';

/** Whether somebody lies in a bed already, or still gets ready for it. */
function useIsLying(bed: BedView | undefined): boolean {
  const [lyingId, setLyingId] = useState<number | null>(null);
  useEffect(() => {
    if (!bed?.plan.sleep) return undefined;
    const wait = bed.startedAt + bed.plan.sleep.from * 1000 - Date.now();
    const timer = setTimeout(() => setLyingId(bed.id), Math.max(0, wait));
    return () => clearTimeout(timer);
  }, [bed]);
  return bed !== undefined && lyingId === bed.id;
}

/**
 * Eat/Drink for the held café item and Wake while asleep (TASK-055). Both buttons only ask the
 * room; the server decides whether anything is consumed or restored.
 */
export function CareButtons() {
  const { t } = useTranslation();
  const held = useWorldStore((state) => state.heldItem);
  const online = useRoomStore((state) => state.status === 'online');
  const selfId = useRoomStore((state) => state.selfId);
  const bed = useWorldStore((state) => (selfId ? state.beds[selfId] : undefined));
  const isLying = useIsLying(bed);

  const wake = useCallback(() => requestStandUp(), []);

  if (!held && !bed) return null;

  const busy = held !== null && (held.status !== 'held' || isServing());
  const unavailable = !online || bed !== undefined || busy;
  const HeldIcon = held?.kind === 'food' ? Sandwich : Coffee;
  const heldLabel = held ? t(held.kind === 'food' ? 'cafe.eatNow' : 'cafe.drinkNow') : '';

  return (
    <div className="care-buttons">
      {bed?.leavesAt === null ? (
        <button type="button" className="emote-button care-button" onClick={wake}>
          <Sun size={20} aria-hidden="true" />
          <span className="emote-button__label">{t(isLying ? 'needs.wake' : 'bed.cancel')}</span>
        </button>
      ) : null}
      {held ? (
        <button
          type="button"
          className="emote-button care-button"
          aria-disabled={unavailable ? 'true' : undefined}
          aria-busy={busy ? 'true' : undefined}
          aria-label={`${heldLabel} · ${t('cafe.holdingItem', { item: heldItemName(held) })}`}
          onClick={requestEatHeldItem}
        >
          <HeldIcon size={20} aria-hidden="true" />
          <span className="emote-button__label">{heldLabel}</span>
        </button>
      ) : null}
    </div>
  );
}
