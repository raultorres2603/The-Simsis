import type {
  HomeChanges,
  HomeItem,
  HomePlacement,
  HomeStructure,
  Vec2,
} from '@the-simsis/game-types';
import {
  MAX_HOME_ITEMS,
  WALL_PIECE_CLEARANCE,
  assemblyCoins,
  assemblySteps,
  getFurniture,
  resaleValue,
  type FurnitureDefinition,
} from './furniture';
import { cellsToWorld, footprint, frontArea, type GridRect } from './homeGrid';
import {
  STARTER_STRUCTURE,
  applyStructureChanges,
  cellIndex,
  homePlan,
  structureChanges,
  structureCost,
  type HomePlan,
  type HomeRoom,
  type HomeWorkLine,
} from './homeStructure';
import { TERRACE_DOOR_ZONE, homeAreaOf, isWithin } from './homeTerrace';
import { getSeatStaging, seatingObject, type InteractableObject } from './interactables';
import { createWorldNavGrid, planRoute } from './navigation';
import { cellToWorld } from './pathfinding';
import { isBodyWalkable } from './world';
import { HOUSE_BOUNDS, HOUSE_DOOR_X, STARTER_HOME_ITEMS, houseWorldWith } from './worlds/house';
import type { WorldDefinition } from './worlds/types';

/**
 * The rules of the home editor (TASK-076). The browser runs them to colour the grid and the room
 * runs them again before it saves, so an accepted home can always be walked and used.
 */

/** What a home is made of, as the player leaves it. */
export interface HomeDesign {
  readonly items: readonly HomeItem[];
  readonly structure: HomeStructure;
}

/** A furnished home: its map and its seats and beds. */
export interface House {
  readonly world: WorldDefinition;
  readonly objects: readonly InteractableObject[];
}

export function buildHouse({ items, structure }: HomeDesign): House {
  const world = houseWorldWith(items, structure);
  return {
    world,
    objects: world.seating.map((spec) =>
      seatingObject('house', spec, world.fixtures, world.geometry),
    ),
  };
}

export const STARTER_HOME: HomeDesign = {
  items: STARTER_HOME_ITEMS,
  structure: STARTER_STRUCTURE,
};
export const STARTER_HOUSE: House = buildHouse(STARTER_HOME);

export type HomeIssue =
  | 'outside'
  | 'wall'
  | 'overlap'
  /** Something stands where a character needs to stand. */
  | 'use'
  | 'door'
  | 'needs-wall'
  | 'needs-surface'
  | 'unreachable';

/** Half the thickness of an inner wall, and a little: a piece may touch the line a wall is on. */
const WALL_SLACK = 0.06;

function overlaps(a: GridRect, b: GridRect, slack = 0): boolean {
  return (
    a.minX + slack < b.maxX &&
    b.minX + slack < a.maxX &&
    a.minZ + slack < b.maxZ &&
    b.minZ + slack < a.maxZ
  );
}

/** Kept free, in metres, to arrive home. So are the `doorZones` of the plan. */
const ENTRANCE_ZONE: GridRect = {
  minX: HOUSE_DOOR_X - 0.8,
  maxX: HOUSE_DOOR_X + 0.95,
  minZ: HOUSE_BOUNDS.minZ,
  maxZ: HOUSE_BOUNDS.minZ + 2,
};

/** The front door opens (TASK-082), so nothing hangs in front of it either. */
const FRONT_DOOR_ZONE: GridRect = {
  minX: HOUSE_DOOR_X - 0.5,
  maxX: HOUSE_DOOR_X + 0.5,
  minZ: HOUSE_BOUNDS.minZ,
  maxZ: HOUSE_BOUNDS.minZ + 0.5,
};

/** Nothing hangs on the door to the terrace either: no wall is behind. */
const NOTHING_HANGS: readonly GridRect[] = [FRONT_DOOR_ZONE, TERRACE_DOOR_ZONE];

const crossesWall = (cells: GridRect, { walls }: HomePlan): boolean => {
  const area = cellsToWorld(cells);
  return walls.some((wall) => overlaps(area, wall, WALL_SLACK));
};

/** True when a wall runs behind the whole piece. */
export function backsOntoWall(
  piece: FurnitureDefinition,
  at: HomePlacement,
  structure: HomeStructure,
): boolean {
  const area = cellsToWorld(footprint(piece, at));
  const alongX = at.rotation % 2 === 0;
  const line = [area.minZ, area.minX, area.maxZ, area.maxX][at.rotation]!;
  const [from, to] = alongX ? [area.minX, area.maxX] : [area.minZ, area.maxZ];
  const outer = alongX
    ? line === HOUSE_BOUNDS.minZ || line === HOUSE_BOUNDS.maxZ
    : line === HOUSE_BOUNDS.minX || line === HOUSE_BOUNDS.maxX;
  return (
    outer ||
    homePlan(structure).walls.some((wall) =>
      alongX
        ? wall.minZ < line && wall.maxZ > line && wall.minX <= from && wall.maxX >= to
        : wall.minX < line && wall.maxX > line && wall.minZ <= from && wall.maxZ >= to,
    )
  );
}

interface Placed {
  readonly id: string;
  readonly piece: FurnitureDefinition;
  readonly at: HomePlacement;
  readonly area: GridRect;
}

function placedPieces(items: readonly HomeItem[]): Placed[] {
  return items.flatMap(({ id, sku, at }) => {
    const piece = getFurniture(sku);
    return piece && at ? [{ id, piece, at, area: footprint(piece, at) }] : [];
  });
}

/** The piece a `top` piece stands on. */
function supportOf(top: Placed, all: readonly Placed[]): Placed | undefined {
  return all.find(
    ({ piece, area }) =>
      piece.layer === 'floor' && piece.surface !== undefined && isWithin(top.area, area),
  );
}

/** How high above the floor a piece is drawn: only what stands on another one is raised. */
export function restingHeight(item: HomeItem, items: readonly HomeItem[]): number {
  const [self] = placedPieces([item]);
  return self?.piece.layer === 'top'
    ? (supportOf(self, placedPieces(items))?.piece.surface ?? 0)
    : 0;
}

/** The pieces that stand on another one, and so move with it. */
export function piecesOn(id: string, items: readonly HomeItem[]): readonly string[] {
  const all = placedPieces(items);
  const base = all.find((entry) => entry.id === id);
  if (base?.piece.surface === undefined) return [];
  return all
    .filter(({ piece, area }) => piece.layer === 'top' && isWithin(area, base.area))
    .map((entry) => entry.id);
}

/** Height of the highest point, standing where it stands. */
function topOf(entry: Placed, all: readonly Placed[]): number {
  const base = entry.piece.layer === 'top' ? (supportOf(entry, all)?.piece.surface ?? 0) : 0;
  return base + entry.piece.height;
}

function ownIssue(
  entry: Placed,
  all: readonly Placed[],
  structure: HomeStructure,
): HomeIssue | null {
  const plan = homePlan(structure);
  const { piece, at, area } = entry;
  const part = homeAreaOf(area);
  if (!part) return 'outside';
  if (piece.layer === 'top') return supportOf(entry, all) ? null : 'needs-surface';
  if (crossesWall(area, plan)) return 'wall';
  const metres = cellsToWorld(area);
  const blocks = (zone: GridRect) => overlaps(metres, zone, 1e-6);
  if (piece.layer === 'wall' && NOTHING_HANGS.some(blocks)) return 'door';
  if (piece.layer === 'floor') {
    if ([ENTRANCE_ZONE, TERRACE_DOOR_ZONE, ...plan.doorZones].some(blocks)) return 'door';
  }
  if (piece.needsWall && !backsOntoWall(piece, at, structure)) return 'needs-wall';
  const front = frontArea(piece, at);
  return front && (!isWithin(front, part) || crossesWall(front, plan)) ? 'use' : null;
}

function pairIssue(a: Placed, b: Placed, all: readonly Placed[]): HomeIssue | null {
  if (a.piece.layer === b.piece.layer) {
    if (overlaps(a.area, b.area)) return 'overlap';
    if (a.piece.layer !== 'floor') return null;
    const blocked = (used: Placed, other: Placed) => {
      const front = frontArea(used.piece, used.at);
      return front !== null && overlaps(front, other.area);
    };
    return blocked(a, b) || blocked(b, a) ? 'use' : null;
  }
  const wall = a.piece.layer === 'wall' ? a : b.piece.layer === 'wall' ? b : null;
  if (!wall) return null;
  const other = wall === a ? b : a;
  return other.piece.layer !== 'rug' &&
    topOf(other, all) > WALL_PIECE_CLEARANCE &&
    overlaps(a.area, b.area)
    ? 'overlap'
    : null;
}

/** What is wrong with where each piece is, by its cells alone. Cheap enough for every move. */
export function placementIssues({ items, structure }: HomeDesign): Map<string, HomeIssue> {
  const all = placedPieces(items);
  const issues = new Map<string, HomeIssue>();
  const add = (id: string, issue: HomeIssue | null) => {
    if (issue && !issues.has(id)) issues.set(id, issue);
  };
  for (const entry of all) add(entry.id, ownIssue(entry, all, structure));
  all.forEach((a, index) => {
    for (const b of all.slice(index + 1)) {
      const issue = pairIssue(a, b, all);
      add(a.id, issue);
      add(b.id, issue);
    }
  });
  return issues;
}

/**
 * The issue each placement of one piece would have among `others`: what `placementIssues` says of that
 * piece, without comparing the others with each other. Trying every place in a full flat needs it.
 */
export function placementChecker(
  item: Pick<HomeItem, 'id' | 'sku'>,
  { items: others, structure }: HomeDesign,
): (at: HomePlacement) => HomeIssue | null {
  const piece = getFurniture(item.sku);
  const placed = placedPieces(others);
  return (at) => {
    if (!piece) return null;
    const entry: Placed = { id: item.id, piece, at, area: footprint(piece, at) };
    const all = [...placed, entry];
    let issue = ownIssue(entry, all, structure);
    for (let index = 0; !issue && index < placed.length; index += 1) {
      issue = pairIssue(entry, placed[index]!, all);
    }
    return issue;
  };
}

/** Points of a use area where a character could stand, the middle one first. */
function standingPoints(cells: GridRect): Vec2[] {
  const { minX, maxX, minZ, maxZ } = cellsToWorld(cells);
  const x = (minX + maxX) / 2;
  const z = (minZ + maxZ) / 2;
  const wide = maxX - minX > maxZ - minZ;
  return [0, 0.25, -0.25].map((side) => ({ x: x + (wide ? side : 0), z: z + (wide ? 0 : side) }));
}

/** Every issue of a home, walking to each piece from the front door included. */
export function homeIssues(home: HomeDesign): Map<string, HomeIssue> {
  const issues = placementIssues(home);
  if (issues.size > 0) return issues;
  const { world, objects } = buildHouse(home);
  const grid = createWorldNavGrid(world.geometry);
  const from = world.entries[0]!.position;
  const reachable = (goals: readonly Vec2[]) => planRoute(grid, from, goals)?.exact === true;
  for (const { id, piece, at } of placedPieces(home.items)) {
    if (piece.use === 0) continue;
    const seats = objects.find((object) => object.id === id);
    const ok = seats
      ? seats.seats.some((seat) => reachable(getSeatStaging(seats, seat.index)))
      : reachable(standingPoints(frontArea(piece, at)!));
    if (!ok) issues.set(id, 'unreachable');
  }
  return issues;
}

/**
 * Where a body ends up after the furniture changed: where it was, or the nearest place it can walk
 * home from when a piece now stands there or closes it in.
 */
export function clearSpot(house: House, position: Vec2, rotation: number): Vec2 {
  const { geometry, entries } = house.world;
  const grid = createWorldNavGrid(geometry);
  const door = entries[0]!.position;
  const leads = (spot: Vec2) => planRoute(grid, door, [spot])?.exact === true;
  if (isBodyWalkable(position, rotation, undefined, geometry) && leads(position)) return position;
  const cells: Vec2[] = [];
  grid.cells.forEach((open, index) => {
    const column = index % grid.columns;
    if (open) cells.push(cellToWorld(column, (index - column) / grid.columns, grid));
  });
  const away = (spot: Vec2) => Math.hypot(spot.x - position.x, spot.z - position.z);
  return cells.sort((a, b) => away(a) - away(b)).find(leads) ?? { ...door };
}

export interface HomeTicketLine {
  readonly sku: string;
  readonly count: number;
  /** Of the whole line, in coins. */
  readonly coins: number;
}

/** A piece bought in parts, and what the workers charge to put it together (TASK-084). */
export interface HomeAssemblyLine {
  readonly id: string;
  readonly sku: string;
  readonly coins: number;
  /** Whether the player asked for it: only then it is part of the total. */
  readonly isOrdered: boolean;
}

export interface HomeTicket {
  readonly changes: HomeChanges;
  readonly bought: readonly HomeTicketLine[];
  readonly assembly: readonly HomeAssemblyLine[];
  readonly sold: readonly HomeTicketLine[];
  readonly works: readonly HomeWorkLine[];
  /** To pay, in coins; negative when the player receives money. */
  readonly total: number;
}

function samePlace(a: HomePlacement | null, b: HomePlacement | null): boolean {
  return a === b || (!!a && !!b && a.x === b.x && a.z === b.z && a.rotation === b.rotation);
}

function tally(lines: readonly { sku: string; coins: number }[]): HomeTicketLine[] {
  const bySku = new Map<string, HomeTicketLine>();
  for (const { sku, coins } of lines) {
    const line = bySku.get(sku) ?? { sku, count: 0, coins: 0 };
    bySku.set(sku, { sku, count: line.count + 1, coins: line.coins + coins });
  }
  return [...bySku.values()];
}

function assemblyLines(bought: readonly HomeItem[]): HomeAssemblyLine[] {
  return bought.flatMap(({ id, sku, assembly }) => {
    const piece = getFurniture(sku);
    if (!piece || assemblySteps(piece) === 0) return [];
    return [{ id, sku, coins: assemblyCoins(piece), isOrdered: assembly?.by === 'workers' }];
  });
}

/** What changes from one home to another, and what it costs. New pieces are in `after` only. */
export function homeTicket(before: HomeDesign, after: HomeDesign): HomeTicket {
  const old = new Map(before.items.map((item) => [item.id, item]));
  const kept = new Set(after.items.map((item) => item.id));
  const sold = before.items.filter((item) => !kept.has(item.id));
  const bought = after.items.filter((item) => !old.has(item.id));
  const works = structureCost(before.structure, after.structure);
  const structure = structureChanges(before.structure, after.structure);
  const buyLines = bought.map(({ sku }) => ({ sku, coins: getFurniture(sku)?.priceCoins ?? 0 }));
  const assembly = assemblyLines(bought);
  const ordered = assembly.filter((line) => line.isOrdered);
  const sellLines = sold.map(({ sku, paidCoins }) => ({ sku, coins: resaleValue(paidCoins) ?? 0 }));
  const sum = (lines: readonly { coins: number }[]) =>
    lines.reduce((total, line) => total + line.coins, 0);
  return {
    changes: {
      moves: after.items
        .filter((item) => old.has(item.id) && !samePlace(old.get(item.id)!.at, item.at))
        .map(({ id, at }) => ({ id, at })),
      sells: sold.map((item) => item.id),
      buys: bought.map(({ sku, at }) => ({ sku, at })),
      ...(ordered.length > 0
        ? { assembly: ordered.map((line) => bought.findIndex((item) => item.id === line.id)) }
        : {}),
      ...(structure ? { structure } : {}),
    },
    bought: tally(buyLines),
    assembly,
    sold: tally(sellLines),
    works,
    total: sum(buyLines) + sum(ordered) + sum(works) - sum(sellLines),
  };
}

export function hasHomeChanges({ moves, sells, buys, structure }: HomeChanges): boolean {
  return moves.length + sells.length + buys.length > 0 || structure !== undefined;
}

/** What is bought, on order. Null when there is no such product, or no assembly for it. */
function boughtPieces({ buys, assembly = [] }: HomeChanges): HomeItem[] | null {
  const items: HomeItem[] = [];
  const ordered = new Set(assembly);
  if (assembly.some((index) => index >= buys.length)) return null;
  for (const [index, { sku, at }] of buys.entries()) {
    const piece = getFurniture(sku);
    const inParts = piece !== undefined && assemblySteps(piece) > 0;
    if (!piece || (ordered.has(index) && !inParts)) return null;
    const by = ordered.has(index) ? 'workers' : 'player';
    items.push({
      id: `new-${index}`,
      sku,
      at,
      paidCoins: piece.priceCoins,
      ...(inParts ? { assembly: { by, done: 0 } } : {}),
    });
  }
  return items;
}

/**
 * The home after a save, or null when the request makes no sense: a piece that is not there, one
 * named twice, a landlord's piece sold, an unknown product, assembling what comes whole, too many pieces,
 * or half a door.
 */
export function applyHomeChanges(
  { items, structure: before }: HomeDesign,
  changes: HomeChanges,
): HomeDesign | null {
  const structure = applyStructureChanges(before, changes.structure);
  if (!structure) return null;
  const byId = new Map(items.map((item) => [item.id, item]));
  const named = [...changes.moves.map((move) => move.id), ...changes.sells];
  if (new Set(named).size !== named.length || named.some((id) => !byId.has(id))) return null;
  if (changes.sells.some((id) => byId.get(id)!.paidCoins === null)) return null;
  const bought = boughtPieces(changes);
  if (!bought) return null;
  for (const { id, at } of changes.moves) byId.set(id, { ...byId.get(id)!, at });
  for (const id of changes.sells) byId.delete(id);
  const next = [...byId.values(), ...bought];
  return next.length <= MAX_HOME_ITEMS ? { items: next, structure } : null;
}

export type RoomUse = 'bathroom' | 'bedroom' | 'kitchen-living' | 'kitchen' | 'living' | 'room';

/** What a room is for, judging by its furniture. */
export function roomUse(room: HomeRoom, items: readonly HomeItem[]): RoomUse {
  const cells = new Set(room.cells);
  const inRoom = placedPieces(items).filter(
    // The cells of the terrace have no number: with a negative column it would be the one of another.
    ({ area }) => area.minX >= 0 && cells.has(cellIndex(area.minX, area.minZ)),
  );
  const has = (...skus: string[]) =>
    inRoom.some(({ piece }) => skus.some((sku) => piece.sku.startsWith(sku)));
  if (has('toilet', 'shower', 'washbasin')) return 'bathroom';
  if (has('bed-')) return 'bedroom';
  const [kitchen, living] = [
    has('kitchen-', 'oven-', 'fridge-'),
    has('sofa-', 'armchair-', 'tv-unit'),
  ];
  if (kitchen && living) return 'kitchen-living';
  return kitchen ? 'kitchen' : living ? 'living' : 'room';
}
