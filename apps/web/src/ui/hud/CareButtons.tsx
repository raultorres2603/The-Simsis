import { ArrowUpFromLine, Coffee, Sandwich, Sun } from 'lucide-react';
import { useEffect, useState, useSyncExternalStore } from 'react';
import {
  isServing,
  requestEatHeldItem,
  requestStandUp,
} from '../../game/interactions/actionExecutor';
import { getLocalActionSnapshot, subscribeLocalAction } from '../../game/interactions/localActions';
import type { BedView } from '../../game/world/bed';
import { heldItemName } from '../../game/world/heldItem';
import { useTranslation } from '../../state/useGameStore';
import { useRoomStore } from '../../state/useRoomStore';
import { useWorldStore, type HeldItem } from '../../state/useWorldStore';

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
 * Eating or drinking what is in the hand (TASK-055). The server decides whether it restores
 * anything.
 */
function EatButton({ held }: { held: HeldItem }) {
  const { t } = useTranslation();
  const isFood = held.kind === 'food';
  const Icon = isFood ? Sandwich : Coffee;
  const label = t(isFood ? 'cafe.eatNow' : 'cafe.drinkNow');
  return (
    <button
      type="button"
      className="care-button hud-surface"
      aria-label={`${label} · ${t('cafe.holdingItem', { item: heldItemName(held) })}`}
      onClick={requestEatHeldItem}
    >
      <Icon size={20} aria-hidden="true" />
      {label}
    </button>
  );
}

/** Getting up from a seat or a bed, or changing one's mind before lying down. */
function StandButton({ bed }: { bed: BedView | undefined }) {
  const { t } = useTranslation();
  const isLying = useIsLying(bed);
  const label = bed ? (isLying ? 'needs.wake' : 'bed.cancel') : 'actions.stand';
  const Icon = isLying ? Sun : ArrowUpFromLine;
  return (
    <button type="button" className="care-button hud-surface" onClick={() => requestStandUp()}>
      <Icon size={20} aria-hidden="true" />
      {t(label)}
    </button>
  );
}

/** What the character can do with itself, each only while it can be done (TASK-106). */
export function CareButtons() {
  const held = useWorldStore((state) => state.heldItem);
  const online = useRoomStore((state) => state.status === 'online');
  const selfId = useRoomStore((state) => state.selfId);
  const bed = useWorldStore((state) => (selfId ? state.beds[selfId] : undefined));
  const { seated } = useSyncExternalStore(
    subscribeLocalAction,
    getLocalActionSnapshot,
    getLocalActionSnapshot,
  );

  const canGetUp = bed ? bed.leavesAt === null : seated !== null;
  const canEat = held?.status === 'held' && online && !bed && !isServing();
  if (!canGetUp && !canEat) return null;
  return (
    <div className="care-buttons">
      {canEat ? <EatButton held={held} /> : null}
      {canGetUp ? <StandButton bed={bed} /> : null}
    </div>
  );
}
