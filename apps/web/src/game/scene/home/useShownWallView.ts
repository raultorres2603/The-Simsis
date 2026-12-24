import { useGameStore } from '../../../state/useGameStore';
import { useWorldStore } from '../../../state/useWorldStore';
import type { ShownWalls } from './homeSurfaces';

/**
 * How the inner walls are drawn: the player's choice, except while the home is edited. Then whole
 * walls are cut to see every room, there is always some wall to paint, and looking up there is only
 * the part that meets the ceiling.
 */
export function useShownWallView(): ShownWalls {
  const view = useGameStore((state) => state.wallView);
  const editing = useWorldStore((state) => state.homeEditor !== null);
  const works = useWorldStore((state) => state.homeEditor?.mode === 'works');
  const lookUp = useWorldStore((state) => state.homeEditor?.lookUp === true);
  if (lookUp) return 'hanging';
  if (works) return 'half';
  return editing && view === 'full' ? 'half' : view;
}
