import type { BathroomAct, HomeItem, HomeStructure, Vec2 } from '@the-simsis/game-types';
import { getFurniture } from './furniture';
import { pieceCentre } from './homeGrid';
import type { House } from './homeLayout';
import { homePlan, type Doorway } from './homeStructure';
import {
  DRESS,
  Script,
  UNDRESS,
  clothesSpot,
  gridOf,
  homeRoomAt,
  towards,
  type ClothesSpot,
  type ErrandPlace,
  type ErrandStep,
} from './homeErrand';
import { kindOf, pointOnPiece } from './kitchen';
import { planRoute } from './navigation';
import { NEED_MAX, type NeedId } from './needs';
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
  const route = planRoute(gridOf(house.world.geometry), from, spots.filter(isOutside));
  return route?.exact ? route.goal : { ...entries[0]!.position };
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

export type BathroomStep = ErrandStep<BathroomStepId>;
export type BathroomPlace = ErrandPlace;

export interface BathroomPlan {
  readonly act: BathroomAct;
  readonly steps: readonly BathroomStep[];
  readonly seconds: number;
  /** The part that counts for the need, and that may be cut short. */
  readonly main: { readonly from: number; readonly to: number };
  readonly clothes: ClothesSpot | null;
  readonly end: { readonly position: Vec2; readonly heading: number };
}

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

function finish(
  { steps, seconds, end }: Script<BathroomStepId>,
  act: BathroomAct,
  clothes: ClothesSpot | null,
): BathroomPlan {
  const main = steps.find(({ id }) => id === 'relieve' || id === 'wash')!;
  return { act, steps, seconds, main: { from: main.actsAt, to: main.to }, clothes, end };
}

/** From the front of the toilet to the feet of who sits on it. */
const SEATED_FEET = 0.17;

function standAtToilet(
  script: Script<BathroomStepId>,
  stand: Vec2,
  facing: number,
): Script<BathroomStepId> {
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
  script: Script<BathroomStepId>,
  { item }: BathroomPlace,
  stand: Vec2,
  seconds: number,
): Script<BathroomStepId> {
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

/** Under the shower, and in the bathtub: standing in it, and where the feet are of who lies there. */
const INSIDE = { shower: { x: 0.02, z: -0.12 }, feet: { x: 0.34, z: 0 } } as const;

function planShower(
  script: Script<BathroomStepId>,
  item: HomeItem,
  { point: stand }: Stand,
  clothes: ClothesSpot,
): Script<BathroomStepId> {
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
  script: Script<BathroomStepId>,
  item: HomeItem,
  { point: stand, aside }: Stand,
  clothes: ClothesSpot,
): Script<BathroomStepId> {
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
  const script = new Script<BathroomStepId>(from, heading, house.world.geometry);
  const facing = pieceCentre(getFurniture(item.sku)!, item.at!).rotation + Math.PI;
  switch (act) {
    case 'pee-standing':
      return finish(standAtToilet(script, stand, facing), act, null);
    case 'pee-seated':
    case 'poo':
      return finish(sitOnToilet(script, place, stand, act === 'poo' ? 12 : 6.5), act, null);
    case 'shower':
    case 'bath': {
      const clothes = clothesSpot(place, stand);
      const plan = act === 'shower' ? planShower : planBath;
      return finish(plan(script, item, found, clothes), act, clothes);
    }
  }
}
