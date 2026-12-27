import type { HomeItem, Vec2 } from '@the-simsis/game-types';
import { getFurniture } from './furniture';
import { cellsToWorld, footprint, type GridRect } from './homeGrid';
import { buildHouse, piecesOn, type HomeDesign } from './homeLayout';
import { isOutside } from './homeTerrace';
import { isCircleClear, type WorldGeometry } from './world';

/**
 * Putting furniture together (TASK-084): how long each step takes and which pieces are still in a box.
 * Steps and fees are in `furniture.ts`. The owner approved the times on 2026-12-23. The database repeats
 * the pace of the player in `home_assembly_save`; `homeAssembly.test.ts` fails when they differ.
 */

export const WORKER_STEP_SECONDS = 3;
/** The character of the player is no professional: two and a half times more. */
export const PLAYER_STEP_SECONDS = 7.5;

/** How near a box the room wants the player who puts it together, in metres from its place. */
export const ASSEMBLY_REACH = 2;

/** Whether a piece waits, or will wait once delivered, for the player to put it together. */
export function isBoxed({ assembly }: HomeItem): boolean {
  return assembly?.by === 'player';
}

/** Distance from a point to the place of a piece, or null when it has none. */
export function distanceToPiece({ sku, at }: HomeItem, { x, z }: Vec2): number | null {
  const piece = getFurniture(sku);
  if (!piece || !at) return null;
  const { minX, maxX, minZ, maxZ } = cellsToWorld(footprint(piece, at));
  return Math.hypot(Math.max(minX - x, 0, x - maxX), Math.max(minZ - z, 0, z - maxZ));
}

/** Step of the search for a free point of the floor, in metres. */
const SEARCH_STEP = 0.125;
/** How far from its table something may be left on the floor. */
const SEARCH_REACH = 2;

/** The points of the floor around a rectangle, the nearest first. */
function pointsAround({ minX, maxX, minZ, maxZ }: GridRect): Vec2[] {
  const points: { x: number; z: number; away: number }[] = [];
  for (let x = minX - SEARCH_REACH; x <= maxX + SEARCH_REACH; x += SEARCH_STEP) {
    for (let z = minZ - SEARCH_REACH; z <= maxZ + SEARCH_REACH; z += SEARCH_STEP) {
      const away = Math.hypot(Math.max(minX - x, 0, x - maxX), Math.max(minZ - z, 0, z - maxZ));
      if (away > 0) points.push({ x, z, away });
    }
  }
  return points.sort((a, b) => a.away - b.away);
}

interface Parked extends Vec2 {
  readonly radius: number;
}

function freePoint(
  area: GridRect,
  radius: number,
  geometry: WorldGeometry,
  taken: readonly Parked[],
): Vec2 | undefined {
  // On the same side of the wall of the terrace as its table.
  const side = isOutside({ x: area.minX, z: area.minZ });
  return pointsAround(area).find(
    (point) =>
      isOutside(point) === side &&
      isCircleClear(point, radius, geometry) &&
      taken.every(
        (other) => Math.hypot(other.x - point.x, other.z - point.z) > other.radius + radius,
      ),
  );
}

/**
 * What goes on a piece that is not put together yet stands on the floor beside it meanwhile: where, by
 * id. `isUnbuilt` says which pieces cannot hold anything.
 */
export function parkedTops(
  home: HomeDesign,
  isUnbuilt: (item: HomeItem) => boolean,
): ReadonlyMap<string, Vec2> {
  const places = new Map<string, Parked>();
  const bases = home.items.filter((item) => item.at && isUnbuilt(item));
  let geometry: WorldGeometry | null = null;
  for (const base of bases) {
    const area = cellsToWorld(footprint(getFurniture(base.sku)!, base.at!));
    for (const id of piecesOn(base.id, home.items)) {
      const { sku } = home.items.find((item) => item.id === id)!;
      const { width, depth } = getFurniture(sku)!;
      const radius = Math.min(0.3, Math.max(width, depth) * 0.125);
      geometry ??= buildHouse(home).world.geometry;
      const spot = freePoint(area, radius, geometry, [...places.values()]);
      if (spot) places.set(id, { ...spot, radius });
    }
  }
  return places;
}
