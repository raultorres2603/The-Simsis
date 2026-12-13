import {
  createNavGrid,
  getWorld,
  walkabilityGrid,
  type WalkabilityGrid,
  type WorldDefinition,
  type MapId,
} from '@the-simsis/game-config';
import { useWorldStore } from '../../state/useWorldStore';

const navGrids = new Map<MapId, WalkabilityGrid>([['plaza', walkabilityGrid]]);

/** Nav grid of a map, built on first use and reused afterwards. */
export function getNavGrid(map: MapId): WalkabilityGrid {
  let grid = navGrids.get(map);
  if (!grid) {
    grid = createNavGrid(getWorld(map).geometry);
    navGrids.set(map, grid);
  }
  return grid;
}

/** World rules for the map the player is in. Read it per frame; never cache it. */
export function getActiveWorld(): WorldDefinition {
  return getWorld(useWorldStore.getState().mapId);
}

export function getActiveNavGrid(): WalkabilityGrid {
  return getNavGrid(useWorldStore.getState().mapId);
}
