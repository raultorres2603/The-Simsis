import { HOME_GRID, TERRACE_DOORWAY, getFurniture, isOutside } from '@the-simsis/game-config';
import type { Vec2 } from '@the-simsis/game-types';
import { homeCarry, type HomeEditor } from '../../../home/homeEditor';

/**
 * Whether the wall of the terrace is down (TASK-086), so that it does not hide it. Mutable:
 * `TerraceFacade` works it out every frame, and the scene and the pointer read it.
 */
export const facadeView = { isDown: false };

/** How near the door, from inside, the wall comes down, and how far it goes up again, in metres. */
const NEAR_DOOR = { down: 0.45, up: 0.8 } as const;
/** To each side of the gap. */
const BESIDE_DOOR = 0.2;

function isGoingOut({ x, z }: Vec2, wasDown: boolean): boolean {
  const { min, max } = TERRACE_DOORWAY;
  const reach = wasDown ? NEAR_DOOR.up : NEAR_DOOR.down;
  return x < HOME_GRID.originX + reach && z > min - BESIDE_DOOR && z < max + BESIDE_DOOR;
}

/**
 * While the player is outside or in the door, and while furniture is moved, unless what is in hand
 * needs a wall to hang on. The works need it too.
 */
export function facadeIsDown(
  player: Vec2,
  editor: Pick<HomeEditor, 'mode'> | null,
  wasDown: boolean,
): boolean {
  if (!editor) return isOutside(player) || isGoingOut(player, wasDown);
  const [carried] = homeCarry.pieces;
  const hangs = carried !== undefined && getFurniture(carried.sku)?.layer === 'wall';
  return editor.mode === 'furniture' && !hangs;
}
