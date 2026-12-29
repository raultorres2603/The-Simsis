import type { BathroomAct, HomeItem, HomeStructure, Vec2 } from '@the-simsis/game-types';
import { getFurniture } from './furniture';
import { pieceCentre } from './homeGrid';
import { piecesOn, type House } from './homeLayout';
import { cellUnder, homePlan, type Doorway } from './homeStructure';
import { kindOf, pointOnPiece, standsBeside, type RestingSpot } from './kitchen';
import { createWorldNavGrid, planRoute } from './navigation';
import { NEED_MAX, type NeedId } from './needs';
import { pathLength } from './homeDelivery';
import type { WalkabilityGrid } from './pathfinding';
import { CHARACTER_STANDING_HALF_WIDTH, isCircleClear } from './world';
import type { FixtureKind } from './worlds/fixtures';

/**
 * Using a toilet, a shower or a bathtub (TASK-091): where, for how long and with what before and after. Pure,
 * for the room and the browser: both work the same visit out from where it began, so no movement crosses the
 * wire. How each step looks is in `scene/home/bathroom/`.
 */

/** What a piece is for. The room picks between the acts of a toilet. */
export type BathroomUse = 'toilet' | 'shower' | 'bathtub';

const USES: Partial<Readonly<Record<FixtureKind, BathroomUse>>> = {
  toilet: 'toilet',
  shower: 'shower',
  bathtub: 'bathtub',
};

export function bathroomUse(item: Pick<HomeItem, 'sku'>): BathroomUse | null {
  const kind = kindOf(item);
  return (kind && USES[kind]) ?? null;
}

/** How often a toilet is for the longer of the two. */
export const POO_CHANCE = 1 / 3;

/** What somebody does with a piece. `chance` is a number from 0 to 1 that nobody chooses. */
export function pickBathroomAct(use: BathroomUse, isMan: boolean, chance: number): BathroomAct {
  if (use === 'shower') return 'shower';
  if (use === 'bathtub') return 'bath';
  if (chance < POO_CHANCE) return 'poo';
  return isMan ? 'pee-standing' : 'pee-seated';
}

/** Whether the clothes come off, and with them the door is closed. */
export const isWashing = (act: BathroomAct): boolean => act === 'shower' || act === 'bath';

/** What a visit seen to its end gives back. */
export function bathroomRestore(act: BathroomAct): { need: NeedId; amount: number } {
  return { need: isWashing(act) ? 'hygiene' : 'bladder', amount: NEED_MAX };
}

// ---------------------------------------------------------------------------
// The room
// ---------------------------------------------------------------------------

/** Index of the inner room of a point, or null outside the walls. */
export function homeRoomAt(structure: HomeStructure, point: Vec2): number | null {
  const cell = cellUnder(point);
  return cell === null ? null : homePlan(structure).roomOf[cell]!;
}

/**
 * The room that is closed while somebody washes at a piece, or null when there is no door to close: in the
 * room one comes into the home by, and in a public bathroom with many showers, everybody may go on walking.
 */
export function privateRoomOf(item: HomeItem, house: House, structure: HomeStructure) {
  const piece = getFurniture(item.sku);
  if (!piece || !item.at) return null;
  const room = homeRoomAt(structure, pieceCentre(piece, item.at));
  const entrance = homeRoomAt(structure, house.world.entries[0]!.position);
  return room === null || room === entrance ? null : room;
}

/** Whether a step goes into a closed room. Whoever is inside may move, to get out. */
export function entersRoom(structure: HomeStructure, room: number, from: Vec2, to: Vec2): boolean {
  return homeRoomAt(structure, to) === room && homeRoomAt(structure, from) !== room;
}

/** Metres from a door to who waits outside, so that it can close, and to each side of it. */
const WAY_OUT = { away: [0.8, 1.1, 1.5], aside: [0.35, -0.35, 0, 0.8, -0.8] } as const;

const doorPoint = ({ axis, across, min, max }: Doorway, away: number, aside: number): Vec2 => {
  const along = (min + max) / 2 + aside;
  return axis === 'x' ? { x: along, z: across + away } : { x: across + away, z: along };
};

const grids = new WeakMap<House, WalkabilityGrid>();

/** The nav grid of a home, built once. */
function gridOf(house: House): WalkabilityGrid {
  let grid = grids.get(house);
  if (!grid) {
    grid = createWorldNavGrid(house.world.geometry);
    grids.set(house, grid);
  }
  return grid;
}

/** Where somebody who has to leave a room walks to: outside its nearest door. The entrance as a last resort. */
export function wayOut(house: House, structure: HomeStructure, room: number, from: Vec2): Vec2 {
  const { geometry, entries } = house.world;
  const joins = (door: Doorway): boolean =>
    [1, -1].some((side) => homeRoomAt(structure, doorPoint(door, side * 0.3, 0)) === room);
  const spots = homePlan(structure)
    .doorways.filter(joins)
    .flatMap((door) =>
      WAY_OUT.away.flatMap((away) =>
        [away, -away].flatMap((side) => WAY_OUT.aside.map((aside) => doorPoint(door, side, aside))),
      ),
    );
  const isOutside = (spot: Vec2): boolean =>
    homeRoomAt(structure, spot) !== room &&
    isCircleClear(spot, CHARACTER_STANDING_HALF_WIDTH, geometry);
  const route = planRoute(gridOf(house), from, spots.filter(isOutside));
  return route?.exact ? route.goal : { ...entries[0]!.position };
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

/** What a visit is worked out from. `isUsable` leaves out the furniture that is on order or in its box. */
export interface BathroomPlace {
  readonly item: HomeItem;
  readonly items: readonly HomeItem[];
  readonly house: House;
  readonly structure: HomeStructure;
  readonly isUsable: (item: HomeItem) => boolean;
}

function clothesOn(piece: HomeItem, place: BathroomPlace): (RestingSpot & { rank: number }) | null {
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
function clothesOnFloor(place: BathroomPlace, stand: Vec2): ClothesSpot {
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
export function clothesSpot(place: BathroomPlace, stand: Vec2): ClothesSpot {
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
    const route = planRoute(gridOf(house), stand, stands);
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

export type BathroomStepId =
  // The toilet.
  | 'lift-lid'
  | 'open-fly'
  | 'close-fly'
  | 'turn-back'
  | 'trousers-down'
  | 'sit'
  | 'wipe'
  | 'rise'
  | 'trousers-up'
  | 'flush'
  | 'close-lid'
  // Undressing and dressing.
  | 'shoes-off'
  | 'top-off'
  | 'top-down'
  | 'bottom-off'
  | 'bottom-down'
  | 'bottom-on'
  | 'top-on'
  | 'shoes-on'
  // The shower and the bathtub.
  | 'tap-on'
  | 'tap-off'
  | 'step-in'
  | 'step-out'
  | 'lie-down'
  | 'get-up'
  // What it is all for.
  | 'relieve'
  | 'wash';

/** One thing done, in seconds since the visit began: the walk there, the act and its end. */
export interface BathroomStep {
  readonly id: BathroomStepId;
  readonly from: number;
  readonly actsAt: number;
  readonly to: number;
  /** The walk before it, from where the last one ended. */
  readonly path: readonly Vec2[];
  /** Where the body is during the act: one point, or two when it moves. */
  readonly way: readonly Vec2[];
  readonly heading: number;
}

export interface BathroomPlan {
  readonly act: BathroomAct;
  readonly steps: readonly BathroomStep[];
  readonly seconds: number;
  /** The part that counts for the need, and that may be cut short. */
  readonly main: { readonly from: number; readonly to: number };
  readonly clothes: ClothesSpot | null;
  readonly end: { readonly position: Vec2; readonly heading: number };
}

/** Metres and radians a second of somebody who goes from one thing to the next at home. */
export const ERRAND_PACE = { metres: 1.4, radians: 3.6 } as const;

/**
 * Where somebody may stand before a piece: metres to the right of its middle and from its front, the best first.
 * The way into the shower is on the right, between its glass.
 */
const STANDS: Readonly<
  Record<BathroomUse, { readonly aside: readonly number[]; readonly away: readonly number[] }>
> = {
  toilet: { aside: [0], away: [0.33, 0.38, 0.44, 0.5] },
  shower: { aside: [0.22, 0.32, 0.42, 0.52], away: [0.4, 0.34, 0.5, 0.6, 0.75] },
  bathtub: { aside: [0, 0.2, -0.2, 0.4, -0.4], away: [0.36, 0.33, 0.45, 0.6] },
};

interface Stand {
  readonly point: Vec2;
  readonly aside: number;
}

function findStand(item: HomeItem, house: House): Stand | null {
  const use = bathroomUse(item);
  const model = getFurniture(item.sku)?.model;
  if (!use || !item.at || !model || !('fixture' in model)) return null;
  const { aside, away } = STANDS[use];
  const spots = aside.flatMap((side) =>
    away.map((distance) => ({
      point: pointOnPiece(item, side, model.halfZ + distance),
      aside: side,
    })),
  );
  const { geometry } = house.world;
  return (
    spots.find(({ point }) => isCircleClear(point, CHARACTER_STANDING_HALF_WIDTH, geometry)) ?? null
  );
}

/** Where to stand before a piece to use it, or null when there is no room. */
export const bathroomStand = (item: HomeItem, house: House): Vec2 | null =>
  findStand(item, house)?.point ?? null;

const angleBetween = (from: number, to: number): number =>
  Math.abs(Math.atan2(Math.sin(to - from), Math.cos(to - from)));

/** What is done, its seconds and, when the body moves meanwhile, where to: a point nobody walks to. */
type ScriptedAct = readonly [id: BathroomStepId, seconds: number, to?: Vec2];

/** Writes the steps one after another, each from where the last one ended. */
class Script {
  readonly steps: BathroomStep[] = [];
  private clock = 0;

  constructor(
    private at: Vec2,
    private heading: number,
    private readonly house: House,
  ) {}

  /** Walks somewhere and does some things there, looking the same way. */
  go(stand: Vec2, heading: number, acts: readonly ScriptedAct[]): this {
    const route = planRoute(gridOf(this.house), this.at, [stand]);
    const path = [this.at, ...(route?.exact ? route.waypoints : [stand])];
    const walk = Math.max(
      pathLength(path) / ERRAND_PACE.metres,
      angleBetween(this.heading, heading) / ERRAND_PACE.radians,
    );
    this.at = stand;
    this.heading = heading;
    for (const [index, [id, seconds, to]] of acts.entries()) {
      this.add({ id, seconds, to, ...(index === 0 ? { path, walk } : {}) });
    }
    return this;
  }

  /** Turns to look another way, and does some things. */
  turn(heading: number, acts: readonly ScriptedAct[]): this {
    this.heading = heading;
    for (const [id, seconds, to] of acts) this.add({ id, seconds, to });
    return this;
  }

  private add(step: {
    id: BathroomStepId;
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

  finish(act: BathroomAct, clothes: ClothesSpot | null): BathroomPlan {
    const main = this.steps.find(({ id }) => id === 'relieve' || id === 'wash')!;
    return {
      act,
      steps: this.steps,
      seconds: this.clock,
      main: { from: main.actsAt, to: main.to },
      clothes,
      end: { position: this.at, heading: this.heading },
    };
  }
}

/** From the front of the toilet to the feet of who sits on it. */
const SEATED_FEET = 0.17;

function standAtToilet(script: Script, stand: Vec2, facing: number): Script {
  return script.go(stand, facing, [
    ['lift-lid', 1.3],
    ['open-fly', 1.2],
    ['relieve', 6.5],
    ['close-fly', 1.3],
    ['flush', 1.5],
    ['close-lid', 1.3],
  ]);
}

function sitOnToilet(
  script: Script,
  { item }: BathroomPlace,
  stand: Vec2,
  seconds: number,
): Script {
  const { rotation } = pieceCentre(getFurniture(item.sku)!, item.at!);
  const { model } = getFurniture(item.sku)!;
  const front = 'fixture' in model ? model.halfZ : 0;
  const feet = pointOnPiece(item, 0, front + SEATED_FEET);
  const facing = rotation + Math.PI;
  return script
    .go(stand, facing, [['lift-lid', 1.3]])
    .turn(rotation, [
      ['turn-back', 1.1, feet],
      ['trousers-down', 1.7],
      ['sit', 1.2],
      ['relieve', seconds],
      ['wipe', 2.4],
      ['rise', 1.2],
      ['trousers-up', 1.7],
    ])
    .go(stand, facing, [
      ['flush', 1.5],
      ['close-lid', 1.3],
    ]);
}

const UNDRESS = [
  ['shoes-off', 2.4],
  ['top-off', 2.2],
  ['top-down', 1.5],
  ['bottom-off', 2.3],
  ['bottom-down', 1.4],
] as const;
const DRESS = [
  ['bottom-on', 2.8],
  ['top-on', 2.6],
  ['shoes-on', 2.4],
] as const;

const towards = (from: Vec2, to: Vec2): number => Math.atan2(to.x - from.x, to.z - from.z);

/** Under the shower, and in the bathtub: standing in it, and where the feet are of who lies there. */
const INSIDE = { shower: { x: 0.02, z: -0.12 }, feet: { x: 0.34, z: 0 } } as const;

function planShower(
  script: Script,
  item: HomeItem,
  { point: stand }: Stand,
  clothes: ClothesSpot,
): Script {
  const { rotation } = pieceCentre(getFurniture(item.sku)!, item.at!);
  const facing = rotation + Math.PI;
  const inside = pointOnPiece(item, INSIDE.shower.x, INSIDE.shower.z);
  return script
    .go(clothes.stand, towards(clothes.stand, clothes), UNDRESS)
    .go(stand, facing, [
      ['step-in', 1.5, inside],
      ['tap-on', 1.5],
      ['wash', 20],
      ['tap-off', 1.3],
    ])
    .turn(rotation, [['step-out', 1.7, stand]])
    .go(clothes.stand, towards(clothes.stand, clothes), DRESS);
}

function planBath(
  script: Script,
  item: HomeItem,
  { point: stand, aside }: Stand,
  clothes: ClothesSpot,
): Script {
  const { rotation } = pieceCentre(getFurniture(item.sku)!, item.at!);
  const facing = rotation + Math.PI;
  const inside = pointOnPiece(item, aside, 0);
  const feet = pointOnPiece(item, INSIDE.feet.x, INSIDE.feet.z);
  const toTheTap = rotation + Math.PI / 2;
  return script
    .go(stand, facing, [['tap-on', 1.8]])
    .go(clothes.stand, towards(clothes.stand, clothes), UNDRESS)
    .go(stand, facing, [['step-in', 2.8, inside]])
    .turn(toTheTap, [
      ['lie-down', 2, feet],
      ['wash', 26],
    ])
    .turn(rotation, [
      ['get-up', 1.8, inside],
      ['step-out', 2.8, stand],
    ])
    .go(clothes.stand, towards(clothes.stand, clothes), DRESS);
}

/** Everything somebody does from where they stood, or null when the piece cannot be used. */
export function planBathroom(
  act: BathroomAct,
  place: BathroomPlace,
  from: Vec2,
  heading: number,
): BathroomPlan | null {
  const { item, house } = place;
  const found = place.isUsable(item) ? findStand(item, house) : null;
  if (!found) return null;
  const stand = found.point;
  const script = new Script(from, heading, house);
  const facing = pieceCentre(getFurniture(item.sku)!, item.at!).rotation + Math.PI;
  switch (act) {
    case 'pee-standing':
      return standAtToilet(script, stand, facing).finish(act, null);
    case 'pee-seated':
    case 'poo':
      return sitOnToilet(script, place, stand, act === 'poo' ? 12 : 6.5).finish(act, null);
    case 'shower':
    case 'bath': {
      const clothes = clothesSpot(place, stand);
      const plan = act === 'shower' ? planShower : planBath;
      return plan(script, item, found, clothes).finish(act, clothes);
    }
  }
}
