import type { HomeItem, HomeStructure, Vec2 } from '@the-simsis/game-types';
import { getFurniture } from './furniture';
import { pathLength } from './homeDelivery';
import { pieceCentre } from './homeGrid';
import { piecesOn, type House } from './homeLayout';
import { cellUnder, homePlan } from './homeStructure';
import { kindOf, pointOnPiece, standsBeside, type RestingSpot } from './kitchen';
import { createWorldNavGrid, planRoute } from './navigation';
import type { WalkabilityGrid } from './pathfinding';
import { isCircleClear, type WorldGeometry } from './world';
import type { FixtureKind } from './worlds/fixtures';

/**
 * What the visits of the bathroom (TASK-091) and of the bed (TASK-098) share: walking from one thing to the
 * next, undressing and where the clothes wait. Pure, for the room and the browser.
 */

/** Index of the inner room of a point, or null outside the walls. */
export function homeRoomAt(structure: HomeStructure, point: Vec2): number | null {
  const cell = cellUnder(point);
  return cell === null ? null : homePlan(structure).roomOf[cell]!;
}

const grids = new WeakMap<WorldGeometry, WalkabilityGrid>();

/** The nav grid of a map, built once. */
export function gridOf(geometry: WorldGeometry): WalkabilityGrid {
  let grid = grids.get(geometry);
  if (!grid) {
    grid = createWorldNavGrid(geometry);
    grids.set(geometry, grid);
  }
  return grid;
}

// ---------------------------------------------------------------------------
// The clothes
// ---------------------------------------------------------------------------

/** Where the clothes wait, and from where they are left and taken. */
export interface ClothesSpot extends RestingSpot {
  readonly rotation: number;
  /** On a hook, or folded on something. */
  readonly isHung: boolean;
  readonly stand: Vec2;
}

/** The best places first. `y` is for what has no `surface` in the catalog; `z` is ahead of its middle. */
const CLOTHES_PLACES: Partial<
  Readonly<Record<FixtureKind, { rank: number; y?: number; z?: number; isHung?: true }>>
> = {
  coatRack: { rank: 0, y: 1.6, isHung: true },
  bedsideTable: { rank: 1 },
  lowTable: { rank: 1 },
  cubeShelf: { rank: 1 },
  dresser: { rank: 1 },
  desk: { rank: 1 },
  mediaUnit: { rank: 1 },
  toilet: { rank: 2, y: 0.46, z: 0.1 },
  laundryBasket: { rank: 3, y: 0.56 },
};
/** Further than this from where one washes, a room without walls is another place. */
const CLOTHES_REACH = 3.2;
/** Room for what is left on the floor. */
const PILE_RADIUS = 0.17;

/** What an errand at a piece of furniture is worked out from. `isUsable` leaves out the furniture that is on order or in its box. */
export interface ErrandPlace {
  readonly item: HomeItem;
  readonly items: readonly HomeItem[];
  readonly house: House;
  readonly structure: HomeStructure;
  readonly isUsable: (item: HomeItem) => boolean;
}

function clothesOn(piece: HomeItem, place: ErrandPlace): (RestingSpot & { rank: number }) | null {
  const definition = getFurniture(piece.sku);
  const kind = piece.at && kindOf(piece);
  const found = kind && CLOTHES_PLACES[kind];
  const y = found ? (found.y ?? definition?.surface) : undefined;
  if (!found || y === undefined || !place.isUsable(piece) || piece.id === place.item.id)
    return null;
  if (piecesOn(piece.id, place.items).length > 0) return null;
  return { ...pointOnPiece(piece, 0, found.z ?? 0), y, rank: found.rank };
}

/** On the floor beside who undresses, out of the way to where they wash. */
function clothesOnFloor(place: ErrandPlace, stand: Vec2): ClothesSpot {
  const { geometry } = place.house.world;
  const centre = pieceCentre(getFurniture(place.item.sku)!, place.item.at!);
  for (const away of [0.45, 0.55, 0.65]) {
    for (let turn = 0; turn < 12; turn += 1) {
      const angle = centre.rotation + Math.PI / 2 + (turn / 12) * Math.PI * 2;
      const spot = { x: stand.x + Math.sin(angle) * away, z: stand.z + Math.cos(angle) * away };
      if (!isCircleClear(spot, PILE_RADIUS, geometry)) continue;
      return { ...spot, y: 0, rotation: centre.rotation, isHung: false, stand };
    }
  }
  return { ...stand, y: 0, rotation: centre.rotation, isHung: false, stand };
}

/** Where the clothes are left: hung if there is a hook, on a table, on the lid of the toilet or on the floor. */
export function clothesSpot(place: ErrandPlace, stand: Vec2): ClothesSpot {
  const { item, items, house, structure } = place;
  const room = homeRoomAt(structure, stand);
  const spots = items
    .flatMap((piece) => {
      const spot = clothesOn(piece, place);
      const away = spot ? Math.hypot(spot.x - stand.x, spot.z - stand.z) : Infinity;
      const isNear = spot && away <= CLOTHES_REACH && homeRoomAt(structure, spot) === room;
      return isNear ? [{ piece, spot, score: spot.rank * 10 + away }] : [];
    })
    .sort((a, b) => a.score - b.score);
  for (const { piece, spot } of spots) {
    const stands = standsBeside(spot, house.world.geometry).filter(
      (point) => homeRoomAt(structure, point) === room,
    );
    const route = planRoute(gridOf(house.world.geometry), stand, stands);
    if (!route?.exact) continue;
    const { rotation } = pieceCentre(getFurniture(piece.sku)!, piece.at!);
    const { x, y, z } = spot;
    const isHung = CLOTHES_PLACES[kindOf(piece)!]!.isHung === true;
    return { x, y, z, rotation, isHung, stand: route.goal };
  }
  return clothesOnFloor({ ...place, item }, stand);
}

// ---------------------------------------------------------------------------
// The steps
// ---------------------------------------------------------------------------

/** One thing done, in seconds since the visit began: the walk there, the act and its end. */
export interface ErrandStep<Id extends string> {
  readonly id: Id;
  readonly from: number;
  readonly actsAt: number;
  readonly to: number;
  /** The walk before it, from where the last one ended. */
  readonly path: readonly Vec2[];
  /** Where the body is during the act: one point, or two when it moves. */
  readonly way: readonly Vec2[];
  readonly heading: number;
}

/** Metres and radians a second of somebody who goes from one thing to the next at home. */
export const ERRAND_PACE = { metres: 1.4, radians: 3.6 } as const;

const angleBetween = (from: number, to: number): number =>
  Math.abs(Math.atan2(Math.sin(to - from), Math.cos(to - from)));

/** Radians turned to walk a path: into it, at each corner and to where one looks at its end. */
function turnsAlong(path: readonly Vec2[], before: number, after: number): number {
  let looks = before;
  let turned = 0;
  for (const [index, to] of path.slice(1).entries()) {
    const from = path[index]!;
    if (Math.hypot(to.x - from.x, to.z - from.z) < 0.01) continue;
    const next = towards(from, to);
    turned += angleBetween(looks, next);
    looks = next;
  }
  return turned + angleBetween(looks, after);
}

/** What is done, its seconds and, when the body moves meanwhile, where to: a point nobody walks to. */
export type ScriptedAct<Id extends string> = readonly [id: Id, seconds: number, to?: Vec2];

/** Writes the steps one after another, each from where the last one ended. */
export class Script<Id extends string> {
  readonly steps: ErrandStep<Id>[] = [];

  /** Seconds since it began. */
  get seconds(): number {
    return this.clock;
  }

  get end(): { readonly position: Vec2; readonly heading: number } {
    return { position: this.at, heading: this.heading };
  }

  constructor(
    private at: Vec2,
    private heading: number,
    private readonly geometry: WorldGeometry,
    /** Seconds that have already gone by. */
    private clock = 0,
  ) {}

  /** Walks somewhere and does some things there, looking the same way. */
  go(stand: Vec2, heading: number, acts: readonly ScriptedAct<Id>[]): this {
    const route = planRoute(gridOf(this.geometry), this.at, [stand]);
    const path = [this.at, ...(route?.exact ? route.waypoints : [stand])];
    const walk = Math.max(
      pathLength(path) / ERRAND_PACE.metres,
      turnsAlong(path, this.heading, heading) / ERRAND_PACE.radians,
    );
    this.at = stand;
    this.heading = heading;
    for (const [index, [id, seconds, to]] of acts.entries()) {
      this.add({ id, seconds, to, ...(index === 0 ? { path, walk } : {}) });
    }
    return this;
  }

  /** Turns to look another way, and does some things. */
  turn(heading: number, acts: readonly ScriptedAct<Id>[]): this {
    this.heading = heading;
    for (const [id, seconds, to] of acts) this.add({ id, seconds, to });
    return this;
  }

  private add(step: {
    id: Id;
    seconds: number;
    to: Vec2 | undefined;
    path?: readonly Vec2[];
    walk?: number;
  }): void {
    const { id, seconds, to, path = [this.at], walk = 0 } = step;
    const from = this.clock;
    const actsAt = from + walk;
    this.clock = actsAt + seconds;
    const way = to ? [this.at, to] : [this.at];
    this.steps.push({ id, from, actsAt, to: this.clock, path, way, heading: this.heading });
    this.at = way.at(-1)!;
  }
}

export const UNDRESS = [
  ['shoes-off', 2.4],
  ['top-off', 2.2],
  ['top-down', 1.5],
  ['bottom-off', 2.3],
  ['bottom-down', 1.4],
] as const;
export const DRESS = [
  ['bottom-on', 2.8],
  ['top-on', 2.6],
  ['shoes-on', 2.4],
] as const;
export type UndressStepId = (typeof UNDRESS)[number][0] | (typeof DRESS)[number][0];

export const towards = (from: Vec2, to: Vec2): number => Math.atan2(to.x - from.x, to.z - from.z);
