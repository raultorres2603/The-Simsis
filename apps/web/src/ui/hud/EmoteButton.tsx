import { ROOM_LIMITS } from '@the-simsis/game-config';
import { Hand } from 'lucide-react';
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { getLocalActionSnapshot, subscribeLocalAction } from '../../game/interactions/localActions';
import { useGameStore, useTranslation } from '../../state/useGameStore';
import { useRoomStore } from '../../state/useRoomStore';
import { useWorldStore } from '../../state/useWorldStore';
import { roomClient } from '../../net/roomClient';

/**
 * Accessible Wave button rendered in the right-edge action stack.
 *
 * Action, not toggle: no aria-pressed. aria-disabled is true while the local
 * cooldown is active or the room is not online. A blocked activation shows the
 * relevant localized toast via the existing Toast (polite live region).
 */
export function EmoteButton() {
  const { t } = useTranslation();
  const status = useRoomStore((state) => state.status);
  const selfId = useRoomStore((state) => state.selfId);
  const showToast = useGameStore((state) => state.showToast);
  const [coolingDown, setCoolingDown] = useState(false);
  const timerRef = useRef<number | null>(null);
  const localAction = useSyncExternalStore(
    subscribeLocalAction,
    getLocalActionSnapshot,
    getLocalActionSnapshot,
  );

  const isOnline = status === 'online';
  // A bite or sip owns the hands until the item is finished.
  const eating = useWorldStore((state) => state.heldItem?.status === 'consumed');
  const inBed = useWorldStore(({ beds }) => selfId !== null && selfId in beds);
  const actionBlocked = localAction.blocked || eating || inBed;
  const disabled = !isOnline || coolingDown || actionBlocked;

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
        timerRef.current = null;
      }
    };
  }, []);

  const handleClick = useCallback(() => {
    if (!isOnline) {
      showToast(t('emote.wave.unavailable'));
      return;
    }

    if (coolingDown) {
      showToast(t('emote.wave.cooldown'));
      return;
    }

    if (actionBlocked) {
      showToast(t('emote.wave.blocked'));
      return;
    }

    const sent = roomClient.sendEmote('wave');
    if (sent) {
      setCoolingDown(true);
      timerRef.current = window.setTimeout(() => {
        setCoolingDown(false);
        timerRef.current = null;
      }, ROOM_LIMITS.emoteCooldownMs);
    }
  }, [isOnline, coolingDown, actionBlocked, showToast, t]);

  return (
    <button
      type="button"
      className="emote-button"
      aria-label={t('emote.wave')}
      aria-disabled={disabled ? 'true' : undefined}
      onClick={handleClick}
    >
      <Hand size={20} aria-hidden="true" />
      <span className="emote-button__label">{t('emote.wave')}</span>
    </button>
  );
}
