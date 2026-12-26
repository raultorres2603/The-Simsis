import { useGameStore } from '../../../../state/useGameStore';

/** Development only: `MallProbe` stops the clock to look at one moment. */
export const deliveryClock: { frozenAt: number | null } = { frozenAt: null };

/** Seconds since the door was opened, or null while it is closed. Read it per frame. */
export function deliverySeconds(): number | null {
  if (deliveryClock.frozenAt !== null) return deliveryClock.frozenAt;
  const startedAt = useGameStore.getState().home?.delivery?.startedAt ?? null;
  return startedAt === null ? null : (Date.now() - startedAt) / 1000;
}
