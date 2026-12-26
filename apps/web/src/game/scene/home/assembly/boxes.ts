import { isBoxed } from '@the-simsis/game-config';
import type { HomeItem } from '@the-simsis/game-types';

/** Which boxes there are at home (TASK-084). Pure. */

const NONE: ReadonlySet<string> = new Set();

/**
 * Whether a piece is in parts: for the player, or for the workers who are on their way. `missing` has what
 * is on order or not finished by them.
 */
export function isUnbuilt(item: HomeItem, missing: ReadonlySet<string> = NONE): boolean {
  return isBoxed(item) || (item.assembly?.by === 'called-workers' && missing.has(item.id));
}

/** The boxes that stand in their place, whoever is going to open them. */
export function boxesAtHome(
  items: readonly HomeItem[],
  missing: ReadonlySet<string> = NONE,
): HomeItem[] {
  return items.filter((item) => {
    if (!item.at || !item.assembly) return false;
    return item.assembly.by === 'called-workers'
      ? missing.has(item.id)
      : isBoxed(item) && !missing.has(item.id);
  });
}
