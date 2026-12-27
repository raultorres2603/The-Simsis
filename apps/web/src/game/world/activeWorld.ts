import {
  STARTER_HOUSE,
  buildHouse,
  createWorldNavGrid,
  getInteractableById,
  getInteractablesForMap,
  getWorld,
  isBoxed,
  type HomeDesign,
  type House,
  type InteractableObject,
  type WalkabilityGrid,
  type WorldDefinition,
  type MapId,
} from '@the-simsis/game-config';
import { useGameStore } from '../../state/useGameStore';
import { useWorldStore } from '../../state/useWorldStore';

const navGrids = new Map<MapId, WalkabilityGrid>();
let house: { design: HomeDesign; built: House; grid: WalkabilityGrid | null } | null = null;

function activeHouse() {
  const { home } = useGameStore.getState();
  if (!home) return (house = null);
  const { items, structure } = home;
  if (house?.design.items !== items || house.design.structure !== structure) {
    const design = { items, structure };
    house = { design, built: buildHouse(design), grid: null };
  }
  return house;
}

/**
 * The player's flat with its own furniture (TASK-076) and walls (TASK-077). It is the starter flat until the account's
 * home has been read.
 */
export function getActiveHouse(): House {
  return activeHouse()?.built ?? STARTER_HOUSE;
}

/** Nav grid of a map, built on first use and reused until the home changes. */
export function getNavGrid(map: MapId): WalkabilityGrid {
  const own = map === 'house' ? activeHouse() : null;
  if (own) return (own.grid ??= createWorldNavGrid(own.built.world.geometry));
  let grid = navGrids.get(map);
  if (!grid) {
    grid = createWorldNavGrid(getWorld(map).geometry);
    navGrids.set(map, grid);
  }
  return grid;
}

/** World rules for the map the player is in. Read it per frame; never cache it. */
export function getActiveWorld(): WorldDefinition {
  const { mapId } = useWorldStore.getState();
  return mapId === 'house' ? getActiveHouse().world : getWorld(mapId);
}

export function getActiveNavGrid(): WalkabilityGrid {
  return getNavGrid(useWorldStore.getState().mapId);
}

/** The seats and beds of the flat, without the ones on order (TASK-082) or in their box (TASK-084). */
function usableObjects(): readonly InteractableObject[] {
  const { objects } = getActiveHouse();
  const missing = useWorldStore.getState().delivery?.missing;
  const boxes = useGameStore.getState().home?.items.filter(isBoxed) ?? [];
  if (!missing?.size && boxes.length === 0) return objects;
  const closed = new Set([...(missing ?? []), ...boxes.map((item) => item.id)]);
  return objects.filter((object) => !closed.has(object.id));
}

/** The seats and beds of the map the player is in. */
export function getActiveInteractables(): readonly InteractableObject[] {
  const { mapId } = useWorldStore.getState();
  return mapId === 'house' ? usableObjects() : getInteractablesForMap(mapId);
}

/** A seat or bed by id: of the player's own flat at home, of the map catalog anywhere else. */
export function findInteractable(id: string): InteractableObject | null {
  if (useWorldStore.getState().mapId !== 'house') return getInteractableById(id);
  return usableObjects().find((object) => object.id === id) ?? null;
}
