import type { WallView } from '@the-simsis/game-config';
import { useGameStore } from '../../../state/useGameStore';
import { useWorldStore } from '../../../state/useWorldStore';

/** The wall view of the player; whole walls are cut while the home is edited, to see every room. */
export function useShownWallView(): WallView {
  const view = useGameStore((state) => state.wallView);
  const editing = useWorldStore((state) => state.homeEditor !== null);
  return editing && view === 'full' ? 'half' : view;
}
