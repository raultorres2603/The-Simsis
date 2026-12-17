import { useEffect } from 'react';
import { useGameStore } from '../state/useGameStore';
import { roomClient, safeDisplayName } from './roomClient';

/**
 * Opens the room socket once per mount. Appearance/name edits are debounced to
 * avoid flooding the room while the user drags through customization options.
 */
export function useRoomConnection(): void {
  const playerName = useGameStore((state) => state.playerName);
  const appearance = useGameStore((state) => state.appearance);
  const equipment = useGameStore((state) => state.equipment);

  useEffect(() => {
    if (!roomClient.enabled) return;

    roomClient.connect({ name: safeDisplayName(playerName), appearance });
    return () => roomClient.disconnect();
    // The connection is intentionally created once; profile edits are handled below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!roomClient.enabled) return;

    const timer = window.setTimeout(() => {
      roomClient.updateProfile({ name: safeDisplayName(playerName), appearance });
    }, 350);

    return () => window.clearTimeout(timer);
  }, [appearance, playerName]);

  // TASK-060: the store changes only after the database did, so the server reads the new row.
  // 1 s after the last change keeps within the server's limit.
  useEffect(() => {
    if (!roomClient.enabled) return;

    const timer = window.setTimeout(() => roomClient.equipmentChanged(), 1000);
    return () => window.clearTimeout(timer);
  }, [equipment]);
}
