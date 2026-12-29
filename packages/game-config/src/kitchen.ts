import type { HomeItem, Vec2 } from '@the-simsis/game-types';
import { getFurniture, type FurnitureDefinition } from './furniture';
import { cellsToWorld, footprint, pieceCentre, type GridRect } from './homeGrid';
import { piecesOn, type House } from './homeLayout';
import { recipeStations, type KitchenStation, type RecipeDefinition } from './recipes';
import { CHARACTER_STANDING_HALF_WIDTH, isCircleClear, type WorldGeometry } from './world';
import { CAFE_TABLE_TOP_Y, type FixtureKind } from './worlds/fixtures';

/**
 * What the furniture of a home is for (TASK-087): which piece does what, where somebody stands to use it
 * and where dishes and plates rest. Pure, for the room and the browser: both choose the same pieces.
 */

/** What somebody can do with a piece of furniture. */
export type HomeUse = KitchenStation | 'sink' | 'dishwasher' | 'wardrobe';

/** The pieces that are good for each thing, the best kind first. */
const USE_KINDS: Readonly<Record<HomeUse, readonly FixtureKind[]>> = {
  fridge: ['fridge'],
  cupboard: ['kitchenBase', 'kitchenWallUnit'],
  worktop: ['kitchenBase'],
  hob: ['ovenHob'],
  oven: ['ovenHob'],
  sink: ['kitchenSink'],
  dishwasher: ['dishwasher'],
  wardrobe: ['wardrobe'],
};

export type HomePieces = Partial<Readonly<Record<HomeUse, HomeItem>>>;

/** Whether a piece can be used: in its place, delivered and put together. */
type IsUsable = (item: HomeItem) => boolean;

export const kindOf = ({ sku }: Pick<HomeItem, 'sku'>): FixtureKind | null => {
  const model = getFurniture(sku)?.model;
  return model && 'fixture' in model ? model.fixture : null;
};

const centreOf = (item: HomeItem): Vec2 => pieceCentre(getFurniture(item.sku)!, item.at!);

/** The nearest first. Ties go by the place and not by the id, which is another one in each home. */
function byDistance(items: readonly HomeItem[], from: Vec2): HomeItem[] {
  const ranked = items.map((item) => {
    const { x, z } = centreOf(item);
    return { item, x, z, away: Math.round(Math.hypot(x - from.x, z - from.z) * 100) };
  });
  return ranked.sort((a, b) => a.away - b.away || a.x - b.x || a.z - b.z).map(({ item }) => item);
}

/** The pieces for one thing that can be used now, in no particular order. */
export function piecesFor(
  use: HomeUse,
  items: readonly HomeItem[],
  isUsable: IsUsable,
): HomeItem[] {
  const kinds = USE_KINDS[use];
  return items.filter((item) => {
    const kind = item.at && kindOf(item);
    return kind !== null && kinds.includes(kind) && isUsable(item);
  });
}

/**
 * The piece of a home for each thing. The worktop is the free one nearest to the hob, and the plates and
 * the pans are in another cabinet when there is one, so that somebody is seen going for them.
 */
export function homePieces(items: readonly HomeItem[], isUsable: IsUsable): HomePieces {
  const all = (use: HomeUse) => piecesFor(use, items, isUsable);
  const nearest = (use: HomeUse, from: Vec2) => byDistance(all(use), from)[0];
  const door = { x: 0, z: 0 };
  const hob = nearest('hob', door);
  const sink = nearest('sink', hob ? centreOf(hob) : door);
  const heart = hob ?? sink;
  const middle = heart ? centreOf(heart) : door;
  const free = all('worktop').filter((item) => piecesOn(item.id, items).length === 0);
  const worktop = byDistance(free, middle)[0];
  const cabinets = all('cupboard').filter((item) => item !== worktop);
  const beside = worktop ? centreOf(worktop) : middle;
  const [floor, wall] = [true, false].map(
    (onFloor) =>
      byDistance(
        cabinets.filter((item) => (getFurniture(item.sku)!.layer === 'floor') === onFloor),
        beside,
      )[0],
  );
  const pieces: Record<HomeUse, HomeItem | undefined> = {
    fridge: nearest('fridge', middle),
    cupboard: floor ?? wall ?? worktop,
    worktop,
    hob,
    oven: hob,
    sink,
    dishwasher: nearest('dishwasher', middle),
    wardrobe: nearest('wardrobe', door),
  };
  return Object.fromEntries(Object.entries(pieces).filter(([, item]) => item !== undefined));
}

/** What a home lacks to make a recipe, in the order it would be used. */
export function missingFor(recipe: RecipeDefinition, pieces: HomePieces): KitchenStation[] {
  const needs: readonly KitchenStation[] = ['fridge', ...recipeStations(recipe)];
  return needs.filter((station) => !pieces[station]);
}

// ---------------------------------------------------------------------------
// Where to stand
// ---------------------------------------------------------------------------

/** From the front of a piece to the middle of the body: closer than the first one there is no room. */
const STAND = { closest: 0.33, furthest: 1.05, step: 0.03 } as const;

/** Half the depth of the drawn piece, from its centre to its front. */
function halfDepth(piece: FurnitureDefinition): number {
  return 'fixture' in piece.model ? piece.model.halfZ : 0;
}

/**
 * Where to stand in front of a piece, `away` metres from its front if there is room, or else as near to
 * that as there is, and `aside` to the right of who uses it if that is free too. Null when there is no
 * room at all.
 */
export function standBefore(
  item: HomeItem,
  away: number,
  geometry: WorldGeometry,
  aside = 0,
): Vec2 | null {
  const piece = getFurniture(item.sku);
  if (!piece || !item.at) return null;
  const at = (distance: number, side: number): Vec2 =>
    pointOnPiece(item, side, halfDepth(piece) + distance);
  const isFree = (point: Vec2) => isCircleClear(point, CHARACTER_STANDING_HALF_WIDTH, geometry);
  const distances: number[] = [];
  for (let distance = away; distance >= STAND.closest; distance -= STAND.step)
    distances.push(distance);
  for (let distance = away + STAND.step; distance <= STAND.furthest; distance += STAND.step) {
    distances.push(distance);
  }
  const found = distances.find((distance) => isFree(at(distance, 0)));
  if (found === undefined) return null;
  const beside = at(found, aside);
  return aside !== 0 && isFree(beside) ? beside : at(found, 0);
}

/** How near a plate somebody has to be to take it, from the middle of the body. */
const PLATE_REACH = { closest: 0.34, furthest: 1.05 } as const;
const ANGLES = 16;

/** The places from where a point can be reached with the hands, the nearest to it first. */
export function standsBeside(point: Vec2, geometry: WorldGeometry): Vec2[] {
  const stands: Vec2[] = [];
  for (let away = PLATE_REACH.closest; away <= PLATE_REACH.furthest; away += 0.1) {
    for (let turn = 0; turn < ANGLES; turn += 1) {
      const angle = (turn / ANGLES) * Math.PI * 2;
      const stand = { x: point.x + Math.sin(angle) * away, z: point.z + Math.cos(angle) * away };
      if (isCircleClear(stand, CHARACTER_STANDING_HALF_WIDTH, geometry)) stands.push(stand);
    }
  }
  return stands;
}

// ---------------------------------------------------------------------------
// Where things rest
// ---------------------------------------------------------------------------

/** A point on something, or on the floor. */
export interface RestingSpot extends Vec2 {
  readonly y: number;
}

/** From the middle of the worktop to the dish that is on it, looking at its front: across and ahead. */
export const DISH_OFFSET = { x: 0.17, z: 0.02 } as const;

/** A point given in the frame of a piece, in the world: +x on the right of who sees its front, +z ahead. */
export function pointOnPiece(item: HomeItem, x: number, z: number): Vec2 {
  const centre = pieceCentre(getFurniture(item.sku)!, item.at!);
  const [cos, sin] = [Math.cos(centre.rotation), Math.sin(centre.rotation)];
  return { x: centre.x + x * cos + z * sin, z: centre.z - x * sin + z * cos };
}

/** Where the dish that has just been cooked is. */
export function dishSpot({ worktop }: HomePieces): (RestingSpot & { rotation: number }) | null {
  if (!worktop) return null;
  const piece = getFurniture(worktop.sku)!;
  return {
    ...pointOnPiece(worktop, DISH_OFFSET.x, DISH_OFFSET.z),
    y: piece.surface!,
    rotation: pieceCentre(piece, worktop.at!).rotation,
  };
}

const contains = ({ minX, maxX, minZ, maxZ }: GridRect, { x, z }: Vec2): boolean =>
  x >= minX && x <= maxX && z >= minZ && z <= maxZ;

/** Height of the furniture with a top that is under a point, or null. */
function surfaceUnder(items: readonly HomeItem[], point: Vec2): number | null {
  for (const { sku, at } of items) {
    const piece = getFurniture(sku);
    if (!at || piece?.layer !== 'floor' || piece.surface === undefined) continue;
    if (!contains(cellsToWorld(footprint(piece, at)), point)) continue;
    return kindOf({ sku }) === 'diningTable' ? CAFE_TABLE_TOP_Y : piece.surface;
  }
  return null;
}

/** Room for a plate on the floor. */
const PLATE_ROOM = 0.13;

/**
 * Where a plate is now. It is kept by its place alone: if its table has been moved away it is on the floor,
 * and if something else stands there now, beside it.
 */
export function plateSpot(items: readonly HomeItem[], house: House, plate: Vec2): RestingSpot {
  const { x, z } = plate;
  const { geometry } = house.world;
  const surface = surfaceUnder(items, plate);
  if (surface !== null) return { x, z, y: surface };
  if (isCircleClear(plate, 0.01, geometry)) return { x, z, y: 0 };
  for (let away = 0.1; away < 3; away += 0.1) {
    for (let turn = 0; turn < ANGLES; turn += 1) {
      const angle = (turn / ANGLES) * Math.PI * 2;
      const point = { x: x + Math.sin(angle) * away, z: z + Math.cos(angle) * away };
      if (isCircleClear(point, PLATE_ROOM, geometry)) return { ...point, y: 0 };
    }
  }
  return { x, z, y: 0 };
}

/** Where somebody who eats without a table leaves the plate: ahead of them, or beside. */
export function plateBeside(
  items: readonly HomeItem[],
  house: House,
  { x, z }: Vec2,
  rotation: number,
): Vec2 {
  const { geometry } = house.world;
  for (const away of [0.5, 0.62, 0.4]) {
    for (const turn of [0, 0.7, -0.7, 1.4, -1.4]) {
      const angle = rotation + turn;
      const point = { x: x + Math.sin(angle) * away, z: z + Math.cos(angle) * away };
      if (surfaceUnder(items, point) !== null) return point;
      if (isCircleClear(point, PLATE_ROOM, geometry)) return point;
    }
  }
  return { x, z };
}

/** Two plates this close are in the same place. */
const SAME_PLACE = 0.2;

/** The dirty plate that is in the way of eating at a place, if there is one. */
export function plateInTheWay<P extends Vec2>(plates: readonly P[], spot: Vec2): P | undefined {
  return plates.find(({ x, z }) => Math.hypot(x - spot.x, z - spot.z) < SAME_PLACE);
}
