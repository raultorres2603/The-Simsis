import type { WallView } from '@the-simsis/game-config';
import { useGameStore } from '../../../state/useGameStore';
import { useWorldStore } from '../../../state/useWorldStore';

/**
 * How the inner walls are drawn: the player's choice, except while the home is edited. Then whole
 * walls are cut to see every room, and there is always some wall to paint.
 */
export function useShownWallView(): WallView {
  const view = useGameStore((state) => state.wallView);
  const editing = useWorldStore((state) => state.homeEditor !== null);
  const works = useWorldStore((state) => state.homeEditor?.mode === 'works');
  if (works) return 'half';
  return editing && view === 'full' ? 'half' : view;
}
