import type { HomeItem, Vec2 } from '@the-simsis/game-types';
import { getFurniture, type FurnitureDefinition, type FurnitureLayer } from './furniture';
import { cellsToWorld, footprint, pieceCentre, type GridRect } from './homeGrid';
import { buildHouse, restingHeight, type HomeDesign } from './homeLayout';
import { homePlan } from './homeStructure';
import { createWorldNavGrid, planRoute, type Route } from './navigation';
import { cellToWorld, type WalkabilityGrid } from './pathfinding';
import { HOUSE_BOUNDS, HOUSE_DOOR_X } from './worlds/house';

/**
 * The visit of the workers who bring what was bought (TASK-082): who carries each piece, by where and
 * when. The room works it out once, to tell the database when each piece is installed; the browser
 * works it out again to move the workers. Both start from the saved home, so they agree.
 */

/** Seconds to open a box and leave the piece ready. */
const UNPACK_SECONDS = { appliance: 25, other: 15 } as const;
/** One worker up to this many seconds of unpacking, two up to the second figure, three beyond. */
const CREW_LIMITS = [120, 300] as const;
/** From the hand truck, or the arms, to the place of the piece. */
const DROP_SECONDS = 2;
/** The workers say hello before they go in. */
export const GREETING_SECONDS = 3.5;
/** Metres a second with a load and without it. */
export const LOADED_SPEED = 1.15;
const FREE_SPEED = 1.5;
/** Two workers never cross in the doorway. */
const DOORWAY_SECONDS = 1.6;

/** Where the player stands to open: beside the way in, on the side of the handle and clear of the leaf. */
export const DELIVERY_DOOR_SPOT: Vec2 = { x: 4.45, z: -2.8 };
/** How near that spot the room wants the player who opens. */
export const DELIVERY_DOOR_REACH = 1.5;

const DOORWAY: Vec2 = { x: HOUSE_DOOR_X, z: HOUSE_BOUNDS.minZ };
/** Behind the wall, out of sight, and then in front of the door. */
const LANDING: readonly Vec2[] = [{ x: 4.5, z: -3.95 }, { x: HOUSE_DOOR_X, z: -3.95 }, DOORWAY];
const INSIDE: Vec2 = { x: HOUSE_DOOR_X, z: -2.75 };

/** Distance between a worker and the edge of the place of the piece. */
const STAND_GAP = { min: 0.2, ideal: 0.35, max: 1.4 } as const;
/** What standing at the side of a piece counts, in metres, against standing in front. */
const SIDE_PENALTY = 0.45;
/** Metres two workers keep between them, and what standing closer counts. */
const ELBOW_ROOM = 0.6;
const CROWD_PENALTY = 2;
/** Height at which a hanging piece is unpacked when there is furniture below, at most. */
const WORKTOP_HEIGHT = 0.92;

const LAYER_ORDER: Readonly<Record<FurnitureLayer, number>> = { rug: 0, floor: 1, wall: 2, top: 3 };

export interface DeliveryJob {
  readonly itemId: string;
  readonly sku: string;
  /** From 0. */
  readonly worker: number;
  /** All the times are in seconds since the door was opened. The worker comes in. */
  readonly startsAt: number;
  /** Beside the place of the piece, with the box. */
  readonly arrivesAt: number;
  /** The box is down. */
  readonly opensAt: number;
  /** The piece can be used, and the worker leaves with the cardboard. */
  readonly installedAt: number;
  readonly goneAt: number;
  /** From the landing to where the worker stands. */
  readonly route: readonly Vec2[];
  readonly facing: number;
  /** Where the box is opened. A hanging piece goes up from it. */
  readonly box: {
    readonly x: number;
    readonly y: number;
    readonly z: number;
    readonly rotation: number;
  };
}

export interface DeliveryPlan {
  readonly crew: number;
  readonly jobs: readonly DeliveryJob[];
  /** Everybody has left. */
  readonly endsAt: number;
}

interface Load {
  readonly item: HomeItem;
  readonly piece: FurnitureDefinition;
  readonly area: GridRect;
}

export function unpackSeconds(piece: FurnitureDefinition): number {
  return piece.category === 'appliances' ? UNPACK_SECONDS.appliance : UNPACK_SECONDS.other;
}

export function crewSize(pieces: readonly FurnitureDefinition[]): number {
  const work = pieces.reduce((sum, piece) => sum + unpackSeconds(piece), 0);
  return 1 + CREW_LIMITS.filter((limit) => work > limit).length;
}

export function pathLength(points: readonly Vec2[]): number {
  let length = 0;
  for (let index = 1; index < points.length; index += 1) {
    const [from, to] = [points[index - 1]!, points[index]!];
    length += Math.hypot(to.x - from.x, to.z - from.z);
  }
  return length;
}

function loadsOf(items: readonly HomeItem[]): Load[] {
  return items.flatMap((item) => {
    const piece = getFurniture(item.sku);
    return piece && item.at ? [{ item, piece, area: cellsToWorld(footprint(piece, item.at)) }] : [];
  });
}

const overlap = (a: GridRect, b: GridRect): boolean =>
  a.minX < b.maxX && b.minX < a.maxX && a.minZ < b.maxZ && b.minZ < a.maxZ;

/** The point of a rectangle nearest to another. */
const nearestIn = ({ minX, maxX, minZ, maxZ }: GridRect, { x, z }: Vec2): Vec2 => ({
  x: Math.min(maxX, Math.max(minX, x)),
  z: Math.min(maxZ, Math.max(minZ, z)),
});

/** Whether an inner wall stands between two points. */
function isWalled(walls: readonly GridRect[], a: Vec2, b: Vec2): boolean {
  const steps = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 0.04);
  for (let step = 0; step < steps; step += 1) {
    const x = a.x + ((b.x - a.x) * step) / steps;
    const z = a.z + ((b.z - a.z) * step) / steps;
    if (walls.some((w) => x > w.minX && x < w.maxX && z > w.minZ && z < w.maxZ)) return true;
  }
  return false;
}

const standOf = (job: DeliveryJob): Vec2 => job.route.at(-1)!;
const isClose = (a: Vec2, b: Vec2): boolean => Math.hypot(a.x - b.x, a.z - b.z) < ELBOW_ROOM;

/**
 * The way to the best place to work on a piece: close to it, in front, on its side of the walls and away
 * from where others are working.
 */
function routeBeside(
  { item, piece, area }: Load,
  grid: WalkabilityGrid,
  walls: readonly GridRect[],
  others: readonly Vec2[],
): Route | null {
  const centre = pieceCentre(piece, item.at!);
  const front = { x: Math.sin(centre.rotation), z: Math.cos(centre.rotation) };
  const depth = Math.abs(front.x) > 0.5 ? area.maxX - area.minX : area.maxZ - area.minZ;
  const middle = { x: (area.minX + area.maxX) / 2, z: (area.minZ + area.maxZ) / 2 };
  const spots: { point: Vec2; score: number }[] = [];
  grid.cells.forEach((open, index) => {
    if (!open) return;
    const column = index % grid.columns;
    const point = cellToWorld(column, (index - column) / grid.columns, grid);
    const edge = nearestIn(area, point);
    const gap = Math.hypot(point.x - edge.x, point.z - edge.z);
    if (gap < STAND_GAP.min || gap > STAND_GAP.max) return;
    const ahead = (point.x - middle.x) * front.x + (point.z - middle.z) * front.z;
    const side = Math.abs((point.x - middle.x) * front.z - (point.z - middle.z) * front.x);
    const crowded = others.some((other) => isClose(other, point));
    const score =
      Math.abs(gap - STAND_GAP.ideal) +
      side / 10 +
      (ahead < depth / 2 ? SIDE_PENALTY : 0) +
      (crowded ? CROWD_PENALTY : 0);
    spots.push({ point, score });
  });
  spots.sort((a, b) => a.score - b.score);
  for (const { point } of spots) {
    if (isWalled(walls, point, nearestIn(area, point))) continue;
    const route = planRoute(grid, INSIDE, [point]);
    if (route?.exact) return route;
  }
  return planRoute(grid, INSIDE, [middle], { snap: true });
}

/** How high the box of a piece is put down: on a table, on the worktop under a cupboard, or on the floor. */
function boxHeight({ item, piece, area }: Load, all: readonly Load[]): number {
  if (piece.layer === 'top') {
    return restingHeight(
      item,
      all.map((load) => load.item),
    );
  }
  if (piece.layer !== 'wall') return 0;
  const below = all.filter((load) => load.piece.layer === 'floor' && overlap(load.area, area));
  return Math.max(
    0,
    ...below.map((load) => Math.min(load.piece.surface ?? load.piece.height, WORKTOP_HEIGHT)),
  );
}

/** Times to the hundredth, so both sides say the same. */
const rounded = (seconds: number): number => Math.round(seconds * 100) / 100;

/** When each door crossing happens, to keep them apart. */
class Doorway {
  private readonly crossings: number[] = [];

  /** The first moment from `from` when a trip crosses the door in and out without meeting anybody. */
  book(from: number, comesIn: number, goesOut: number): number {
    const free = (at: number) =>
      this.crossings.every((other) => Math.abs(other - at) >= DOORWAY_SECONDS);
    let start = from;
    while (!free(start + comesIn) || !free(start + goesOut)) start += 0.25;
    this.crossings.push(start + comesIn, start + goesOut);
    return start;
  }
}

/** The visit that brings the pieces `ids` of a home. Pieces that are stored or unknown are left out. */
export function deliveryPlan(home: HomeDesign, ids: readonly string[]): DeliveryPlan {
  const all = loadsOf(home.items);
  const wanted = new Set(ids);
  const loads = all
    .filter(({ item }) => wanted.has(item.id))
    .sort((a, b) => LAYER_ORDER[a.piece.layer] - LAYER_ORDER[b.piece.layer]);
  const crew = crewSize(loads.map(({ piece }) => piece));
  const grid = createWorldNavGrid(buildHouse(home).world.geometry);
  const { walls } = homePlan(home.structure);

  const freeAt = Array.from({ length: crew }, () => GREETING_SECONDS);
  const doorway = new Doorway();
  const toDoor = pathLength(LANDING);
  const jobs: DeliveryJob[] = [];
  for (const load of loads) {
    const { item, piece, area } = load;
    const worker = freeAt.indexOf(Math.min(...freeAt));
    const busy = jobs.filter((job) => job.installedAt > freeAt[worker]!);
    const inside = routeBeside(load, grid, walls, busy.map(standOf))?.waypoints ?? [];
    const route = [...LANDING, INSIDE, ...inside];
    const length = pathLength(route);
    const carry = length / LOADED_SPEED;
    const unpack = unpackSeconds(piece);

    // What it stands on or over has to be there before.
    const below = jobs.filter((job) => {
      const other = loads.find((entry) => entry.item.id === job.itemId)!;
      return LAYER_ORDER[other.piece.layer] < LAYER_ORDER[piece.layer] && overlap(other.area, area);
    });
    const built = Math.max(0, ...below.map((job) => job.installedAt)) - DROP_SECONDS;
    // Where there is only one spot to work from, whoever is there finishes first.
    const stand = route.at(-1)!;
    const inTheWay = busy.filter((job) => isClose(standOf(job), stand));
    const clear = Math.max(0, ...inTheWay.map((job) => job.installedAt));
    const away = carry + DROP_SECONDS + unpack;
    const startsAt = doorway.book(
      Math.max(freeAt[worker]!, Math.max(built, clear) - carry),
      toDoor / LOADED_SPEED,
      away + (length - toDoor) / FREE_SPEED,
    );
    const { x, z, rotation } = pieceCentre(piece, item.at!);
    const goneAt = startsAt + away + length / FREE_SPEED;
    freeAt[worker] = goneAt;
    jobs.push({
      itemId: item.id,
      sku: item.sku,
      worker,
      startsAt: rounded(startsAt),
      arrivesAt: rounded(startsAt + carry),
      opensAt: rounded(startsAt + carry + DROP_SECONDS),
      installedAt: rounded(startsAt + away),
      goneAt: rounded(goneAt),
      route,
      facing: Math.atan2(x - stand.x, z - stand.z),
      box: { x, y: boxHeight(load, all), z, rotation },
    });
  }
  return { crew, jobs, endsAt: Math.max(0, ...jobs.map((job) => job.goneAt)) };
}
