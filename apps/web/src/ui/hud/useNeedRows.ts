import { NEEDS_SYNC } from '@the-simsis/game-config';
import { useEffect, useMemo, useState } from 'react';
import { useRoomStore } from '../../state/useRoomStore';
import { displayNeeds, needRows, type NeedRow } from './needsDisplay';

/** The needs to show, looked at again on a slow timer and never per frame. `null` without any. */
export function useNeedRows(): readonly NeedRow[] | null {
  const needs = useRoomStore((state) => state.needs);
  const online = useRoomStore((state) => state.status === 'online');
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    if (!needs || !online) return undefined;
    const timer = window.setInterval(() => setNow(Date.now()), NEEDS_SYNC.hudRefreshMs);
    return () => window.clearInterval(timer);
  }, [needs, online]);

  return useMemo(
    () => (needs ? needRows(displayNeeds(needs, now, online)) : null),
    [needs, now, online],
  );
}
