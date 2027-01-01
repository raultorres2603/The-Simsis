import type { MessageKey } from '@the-simsis/game-config';
import type { ConnectionStatus } from '@the-simsis/game-types';
import { WifiOff } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useTranslation } from '../../state/useGameStore';
import { useRoomStore } from '../../state/useRoomStore';

/** A connection that takes less than this is not a problem that the player has to read about. */
const GRACE_MS = 1_500;

/** What is wrong, or `null`. */
export function connectionProblem(
  status: ConnectionStatus,
  lastError: string | null,
): MessageKey | null {
  switch (status) {
    case 'online':
      return null;
    case 'offline':
      return 'connection.offline';
    case 'connecting':
      return 'chat.connection.connecting';
    case 'reconnecting':
      return 'connection.reconnecting';
    case 'error':
      return lastError === 'room-full' ? 'chat.notice.full' : 'connection.error';
  }
}

/** A notice while the connection fails; nothing at all while it works (TASK-106). */
export function ConnectionNotice() {
  const { t } = useTranslation();
  const status = useRoomStore((state) => state.status);
  const lastError = useRoomStore((state) => state.lastError);
  const isOnline = status === 'online';
  const [isLate, setIsLate] = useState(false);
  useEffect(() => {
    if (isOnline) return undefined;
    const timer = setTimeout(() => setIsLate(true), GRACE_MS);
    return () => {
      clearTimeout(timer);
      setIsLate(false);
    };
  }, [isOnline]);

  const problem = connectionProblem(status, lastError);
  const isShown = problem !== null && (isLate || status === 'error');
  return (
    <div role="status">
      {isShown ? (
        <div className="connection-notice hud-card">
          <WifiOff size={20} aria-hidden="true" />
          <p>{t(problem)}</p>
          {status === 'error' ? (
            <button
              type="button"
              className="button button--ghost"
              onClick={() => window.location.reload()}
            >
              {t('connection.reload')}
            </button>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
