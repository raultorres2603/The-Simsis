import { getAnchoredExecution } from '@the-simsis/game-config';
import { Coffee, Sandwich, Sun } from 'lucide-react';
import { useCallback, useSyncExternalStore } from 'react';
import {
  isServing,
  requestEatHeldItem,
  requestStandUp,
} from '../../game/interactions/actionExecutor';
import { getLocalActionSnapshot, subscribeLocalAction } from '../../game/interactions/localActions';
import { heldItemName } from '../../game/world/heldItem';
import { useTranslation } from '../../state/useGameStore';
import { useRoomStore } from '../../state/useRoomStore';
import { useWorldStore } from '../../state/useWorldStore';

/**
 * Eat/Drink for the held café item and Wake while asleep (TASK-055). Both buttons only ask the
 * room; the server decides whether anything is consumed or restored.
 */
export function CareButtons() {
  const { t } = useTranslation();
  const held = useWorldStore((state) => state.heldItem);
  const online = useRoomStore((state) => state.status === 'online');
  const local = useSyncExternalStore(
    subscribeLocalAction,
    getLocalActionSnapshot,
    getLocalActionSnapshot,
  );
  const seatedAction = local.seated?.actionId ?? null;
  const sleeping = seatedAction !== null && getAnchoredExecution(seatedAction)?.pose === 'lying';

  const wake = useCallback(() => requestStandUp(), []);

  if (!held && !sleeping) return null;

  const busy = held !== null && (held.status !== 'held' || isServing());
  const unavailable = !online || sleeping || busy;
  const HeldIcon = held?.kind === 'food' ? Sandwich : Coffee;
  const heldLabel = held ? t(held.kind === 'food' ? 'cafe.eatNow' : 'cafe.drinkNow') : '';

  return (
    <div className="care-buttons">
      {sleeping ? (
        <button type="button" className="emote-button care-button" onClick={wake}>
          <Sun size={20} aria-hidden="true" />
          <span className="emote-button__label">{t('needs.wake')}</span>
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
