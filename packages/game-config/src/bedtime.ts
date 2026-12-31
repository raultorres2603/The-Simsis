import type { BedClothes, Vec2 } from '@the-simsis/game-types';
import {
  DRESS,
  Script,
  UNDRESS,
  clothesSpot,
  towards,
  type ErrandPlace,
  type ErrandStep,
  type ScriptedAct,
} from './homeErrand';
import {
  geometryForObject,
  getSeatPose,
  localToWorld,
  type InteractableObject,
} from './interactables';
import { CHARACTER_STANDING_HALF_WIDTH, isCircleClear } from './world';
import { SEATING_DEFINITIONS, type SeatingKind } from './worlds/seating';

/**
 * Going to bed and getting up (TASK-098): what somebody does, where and when. Pure, for the room and the
 * browser: both work it out from where it began, where the clothes wait and when they were asked to get up. How each step looks is in `scene/home/bed/`.
 */

export type BedtimeStepId =
  | 'pyjama-out'
  | 'shoes-off'
  | 'top-off'
  | 'top-down'
  | 'bottom-off'
  | 'bottom-down'
  | 'pyjama-bottom-on'
  | 'pyjama-top-on'
  | 'blanket-open'
  | 'sit'
  | 'legs-up'
  | 'cover'
  | 'asleep'
  | 'uncover'
  | 'legs-down'
  | 'rise'
  | 'pyjama-top-off'
  | 'pyjama-top-down'
  | 'pyjama-bottom-off'
  | 'pyjama-bottom-down'
  | 'bottom-on'
  | 'top-on'
  | 'shoes-on'
  | 'pyjama-away'
  | 'make-bed';

export type BedtimeStep = ErrandStep<BedtimeStepId>;

export interface BedPlace {
  readonly bed: InteractableObject;
  readonly seatIndex: number;
}

export interface BedtimeStart {
  readonly from: Vec2;
  readonly heading: number;
  readonly clothes: BedClothes;
  /** When they were asked to get up, in seconds since it began. */
  readonly leavesAt: number | null;
}

export interface BedtimePlan {
  readonly steps: readonly BedtimeStep[];
  /** Infinity while nobody has asked for the end. */
  readonly seconds: number;
  /** When they lie covered and the energy begins to come back; null when they got up before. */
  readonly sleep: { readonly from: number; readonly to: number } | null;
  readonly end: { readonly position: Vec2; readonly heading: number };
}

/** Along the bed, the best first: where one reaches under the pillow from. */
const PILLOW_STANDS = [-0.5, -0.35, -0.2] as const;
/** Beside the feet of who sits on the edge, towards the pillow. */
const SHOES = { x: -0.36, ahead: 0.17 } as const;

export const isBed = (object: Pick<InteractableObject, 'type'>): boolean =>
  object.type === 'bed' || object.type === 'doubleBed';

type BedScript = Script<BedtimeStepId>;
type Act = ScriptedAct<BedtimeStepId>;

/** What the places of a bed are, for one who comes to it. */
interface Bedside {
  /** Before the edge one sits on. */
  readonly edge: Vec2;
  readonly pillow: Vec2;
  /** Looking away from the bed, and to it. */
  readonly away: number;
  readonly facing: number;
}

function bedsideOf({ bed, seatIndex }: BedPlace): Bedside | null {
  const pose = isBed(bed) ? getSeatPose(bed, seatIndex, 'sleep') : null;
  if (!pose) return null;
  const { halfDepth } = SEATING_DEFINITIONS[bed.type as SeatingKind];
  const geometry = geometryForObject(bed);
  const pillow = PILLOW_STANDS.map((x) =>
    localToWorld(bed, x, halfDepth + CHARACTER_STANDING_HALF_WIDTH + 0.02),
  ).find((point) => isCircleClear(point, CHARACTER_STANDING_HALF_WIDTH, geometry));
  return {
    edge: pose.approach,
    pillow: pillow ?? pose.approach,
    away: bed.rotation,
    facing: bed.rotation + Math.PI,
  };
}

/**
 * Where the clothes wait, or null when the bed cannot be reached. Without a home around it is a public place,
 * and only the shoes come off.
 */
export function bedClothes(place: BedPlace, home: ErrandPlace | null): BedClothes | null {
  const side = bedsideOf(place);
  if (!side) return null;
  return home
    ? { ...clothesSpot(home, side.edge), isOnlyShoes: false }
    : shoesBeside(place, side.edge);
}

function shoesBeside({ bed }: BedPlace, stand: Vec2): BedClothes {
  const { halfDepth } = SEATING_DEFINITIONS[bed.type as SeatingKind];
  const spot = localToWorld(bed, SHOES.x, halfDepth + SHOES.ahead);
  return { ...spot, y: 0, rotation: bed.rotation, isHung: false, stand, isOnlyShoes: true };
}

const LIE: readonly Act[] = [
  ['sit', 1.4],
  ['legs-up', 2.2],
  ['cover', 4],
];

function writeEntering(script: BedScript, side: Bedside, clothes: BedClothes) {
  if (!clothes.isOnlyShoes) {
    script
      .go(side.pillow, side.facing, [['pyjama-out', 2.4]])
      .go(clothes.stand, towards(clothes.stand, clothes), UNDRESS)
      .go(side.edge, side.facing, [
        ['pyjama-bottom-on', 2.8],
        ['pyjama-top-on', 2.6],
        ['blanket-open', 2.2],
      ]);
  } else {
    script
      .go(side.edge, towards(side.edge, clothes), [['shoes-off', 2.4]])
      .go(side.edge, side.facing, [['blanket-open', 2.2]]);
  }
  return script.go(side.edge, side.away, LIE);
}

/** What has been done and has to be undone. */
type Done = ReadonlySet<BedtimeStepId>;

const when = (done: Done, id: BedtimeStepId, ...acts: Act[]): Act[] => (done.has(id) ? acts : []);

function writeLeaving(script: BedScript, side: Bedside, clothes: BedClothes, done: Done) {
  const goIfAny = (stand: Vec2, heading: number, acts: readonly Act[]) => {
    if (acts.length > 0) script.go(stand, heading, acts);
  };
  goIfAny(side.edge, side.away, [
    ...when(done, 'cover', ['uncover', 3.6]),
    ...when(done, 'legs-up', ['legs-down', 2]),
    ...when(done, 'sit', ['rise', 1.3]),
  ]);
  goIfAny(side.edge, side.facing, [
    ...when(done, 'pyjama-top-on', ['pyjama-top-off', 2.2], ['pyjama-top-down', 1.5]),
    ...when(done, 'pyjama-bottom-on', ['pyjama-bottom-off', 2.3], ['pyjama-bottom-down', 1.4]),
  ]);
  const [bottomOn, topOn, shoesOn] = DRESS;
  goIfAny(clothes.stand, towards(clothes.stand, clothes), [
    ...when(done, 'bottom-off', bottomOn),
    ...when(done, 'top-off', topOn),
    ...when(done, 'shoes-off', shoesOn),
  ]);
  goIfAny(side.pillow, side.facing, when(done, 'pyjama-out', ['pyjama-away', 2.2]));
  goIfAny(side.edge, side.facing, when(done, 'blanket-open', ['make-bed', 2.4]));
}

/** After these the thing taken off is still in the hands, so nobody turns back there. */
const IN_HAND: Done = new Set(['top-off', 'bottom-off']);

/** The steps that are seen to their end before turning back. */
function stepsBefore(steps: readonly BedtimeStep[], leavesAt: number): BedtimeStep[] {
  const last = steps.findIndex(({ id, to }) => to > leavesAt && !IN_HAND.has(id));
  return last < 0 ? [...steps] : steps.slice(0, last + 1);
}

/** Everything somebody does with a bed, or null when it cannot be reached. */
export function planBedtime(place: BedPlace, start: BedtimeStart): BedtimePlan | null {
  const side = bedsideOf(place);
  if (!side) return null;
  const geometry = geometryForObject(place.bed);
  const { from, heading, clothes, leavesAt } = start;
  const script = writeEntering(new Script<BedtimeStepId>(from, heading, geometry), side, clothes);
  const lies = script.seconds;
  const wakes = leavesAt === null ? Infinity : Math.max(leavesAt, lies);
  const asleep: BedtimeStep = {
    id: 'asleep',
    from: lies,
    actsAt: lies,
    to: wakes,
    path: [side.edge],
    way: [side.edge],
    heading: side.away,
  };
  if (leavesAt === null) {
    return {
      steps: [...script.steps, asleep],
      seconds: Infinity,
      sleep: { from: lies, to: Infinity },
      end: script.end,
    };
  }
  const sleeps = leavesAt >= lies;
  const entered = sleeps ? [...script.steps, asleep] : stepsBefore(script.steps, leavesAt);
  const last = entered.at(-1);
  const back = new Script<BedtimeStepId>(
    last?.way.at(-1) ?? from,
    last?.heading ?? heading,
    geometry,
    last?.to ?? 0,
  );
  writeLeaving(back, side, clothes, new Set(entered.map(({ id }) => id)));
  return {
    steps: [...entered, ...back.steps],
    seconds: back.seconds,
    sleep: sleeps ? { from: lies, to: wakes } : null,
    end: back.end,
  };
}
