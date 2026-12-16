import { getAnchoredExecution } from '@the-simsis/game-config';
import { Coffee, Sandwich, Sun } from 'lucide-react';
import { useCallback, useSyncExternalStore } from 'react';
import { requestStandUp } from '../../game/interactions/actionExecutor';
import { getLocalActionSnapshot, subscribeLocalAction } from '../../game/interactions/localActions';
import { heldItemName, requestConsume } from '../../game/world/heldItem';
import { roomClient } from '../../net/roomClient';
import { useGameStore, useTranslation } from '../../state/useGameStore';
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
  const showToast = useGameStore((state) => state.showToast);
  const local = useSyncExternalStore(
    subscribeLocalAction,
    getLocalActionSnapshot,
    getLocalActionSnapshot,
  );
  const seatedAction = local.seated?.actionId ?? null;
  const sleeping = seatedAction !== null && getAnchoredExecution(seatedAction)?.pose === 'lying';

  const consume = useCallback(() => {
    const item = useWorldStore.getState().heldItem;
    if (!item || item.status !== 'held') return;
    if (!online) {
      showToast(t('needs.error.unavailable'));
      return;
    }
    if (sleeping) {
      showToast(t('needs.error.busy'));
      return;
    }
    const sent = requestConsume((actionId, orderId) =>
      roomClient.sendAction({ actionId, orderId }),
    );
    if (!sent) showToast(t('needs.error.unavailable'));
  }, [online, showToast, sleeping, t]);

  const wake = useCallback(() => requestStandUp(), []);

  if (!held && !sleeping) return null;

  const busy = held !== null && held.status !== 'held';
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
          onClick={consume}
        >
          <HeldIcon size={20} aria-hidden="true" />
          <span className="emote-button__label">{heldLabel}</span>
        </button>
      ) : null}
    </div>
  );
}
