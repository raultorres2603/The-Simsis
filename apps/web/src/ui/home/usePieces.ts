import type { HomePieces } from '@the-simsis/game-config';
import { useMemo } from 'react';
import { usablePieces } from '../../home/homeKitchen';
import { useGameStore } from '../../state/useGameStore';
import { useWorldStore } from '../../state/useWorldStore';

/** What the home has for each thing, worked out again when the furniture or the visit of the workers changes. */
export function usePieces(): HomePieces {
  const items = useGameStore((state) => state.home?.items);
  const missing = useWorldStore((state) => state.delivery?.missing);
  // eslint-disable-next-line react-hooks/exhaustive-deps -- `usablePieces` reads both from the stores
  return useMemo(() => usablePieces(), [items, missing]);
}
