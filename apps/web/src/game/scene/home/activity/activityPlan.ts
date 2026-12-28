import {
  getRecipe,
  pathLength,
  type CookStep,
  type HomePieces,
  type HomeUse,
  type RecipeDefinition,
} from '@the-simsis/game-config';
import type { HomeItem, Vec2 } from '@the-simsis/game-types';
import { bodyAt, type BodyMoment, type Phase } from '../assembly/track';
import type { ActivityRequest } from '../../../world/homeActivity';

/**
 * What the character does with the furniture, piece by piece, and when (TASK-087). Pure: `ActivityStage`
 * moves the things and the hands by it.
 */

/** One thing done at one place. `kitchenActs.ts` and `tableActs.ts` show each of them. */
export type Act =
  // Cooking.
  | 'take-food'
  | 'put-food'
  | 'take-tools'
  | 'put-tools'
  | 'chop'
  | 'lift-pan'
  | 'stir'
  | 'pan-off'
  | 'pour'
  | 'garnish'
  | 'lift-dish'
  | 'load-oven'
  | 'watch-oven'
  | 'empty-oven'
  | 'put-dish'
  // Serving and storing.
  | 'take-plate'
  | 'dish-up'
  | 'dish-up-inside'
  | 'take-portion'
  | 'take-portion-inside'
  | 'store-dish'
  // Washing up.
  | 'pick-plate'
  | 'scrub'
  | 'put-plate'
  | 'load-plate'
  // The wardrobe.
  | 'open-doors'
  | 'close-doors';

/** Where it is done: a piece of furniture, or wherever the plate is. */
export type Place = HomeUse | 'plate';

export interface Beat {
  readonly act: Act;
  readonly place: Place;
  /** With the walk there when `isWhole`, and otherwise after it. */
  readonly seconds: number;
}

const beat = (act: Act, place: Place, seconds: number): Beat => ({ act, place, seconds });

const isOnHob = ({ steps }: RecipeDefinition): boolean => steps.includes('cook');

/** What there is to do in each step of a recipe. The seconds are shares of the step, with the walks. */
function stepBeats(step: CookStep, recipe: RecipeDefinition): Beat[] {
  switch (step) {
    case 'gather':
      return [beat('take-food', 'fridge', 6.1), beat('put-food', 'worktop', 3.4)];
    case 'tools':
      return [beat('take-tools', 'cupboard', 4.6), beat('put-tools', 'worktop', 2.9)];
    case 'chop':
      return [beat('chop', 'worktop', 10)];
    case 'cook':
      return [beat('lift-pan', 'worktop', 1.8), beat('stir', 'hob', 12.2)];
    case 'oven-in':
      return isOnHob(recipe)
        ? [
            beat('pan-off', 'hob', 1.4),
            beat('pour', 'worktop', 2.4),
            beat('lift-dish', 'worktop', 0.8),
            beat('load-oven', 'oven', 3.4),
          ]
        : [beat('lift-dish', 'worktop', 2), beat('load-oven', 'oven', 6)];
    case 'bake':
      return [beat('watch-oven', 'oven', 10)];
    case 'oven-out':
      return [beat('empty-oven', 'oven', 4.8), beat('put-dish', 'worktop', 3.2)];
    case 'finish':
      return isOnHob(recipe)
        ? [beat('pan-off', 'hob', 1.8), beat('pour', 'worktop', 3.2)]
        : [beat('garnish', 'worktop', 5)];
  }
}

/** Everything a recipe takes, in order. Each step lasts what the room says, however far the pieces are. */
export function cookingBeats(recipe: RecipeDefinition): Beat[] {
  return recipe.steps.flatMap((step) => stepBeats(step, recipe));
}

/** What there is to do for anything but cooking. The walks come on top of the seconds. */
function errandBeats(request: Exclude<ActivityRequest, { kind: 'cook' }>): Beat[] {
  switch (request.kind) {
    case 'dress':
      return [beat('open-doors', 'wardrobe', 1.9)];
    case 'store':
      return [beat('lift-dish', 'worktop', 1.5), beat('store-dish', 'fridge', 4.4)];
    case 'serve': {
      const isInside = request.dish.place === 'fridge';
      if (getRecipe(request.dish.recipeId)!.servedOn === 'hand') {
        return isInside
          ? [beat('take-portion-inside', 'fridge', 3.6)]
          : [beat('take-portion', 'worktop', 1.8)];
      }
      return [
        beat('take-plate', 'cupboard', 3.8),
        isInside ? beat('dish-up-inside', 'fridge', 6) : beat('dish-up', 'worktop', 5),
      ];
    }
    case 'wash':
      return [
        beat('pick-plate', 'plate', 1.8),
        ...(request.how === 'sink'
          ? [beat('scrub', 'sink', 7), beat('put-plate', 'cupboard', 4)]
          : [beat('load-plate', 'dishwasher', 5.6)]),
      ];
  }
}

export interface BeatPlan {
  readonly beats: readonly Beat[];
  /** Each beat lasts the same whatever the walk is. */
  readonly isWhole: boolean;
}

export function planBeats(request: ActivityRequest): BeatPlan {
  return request.kind === 'cook'
    ? { beats: cookingBeats(getRecipe(request.recipeId)!), isWhole: true }
    : { beats: errandBeats(request), isWhole: false };
}

/** The pieces of furniture somebody will use, whichever way each of them is asked for. */
export function usedPieces(request: ActivityRequest, pieces: HomePieces): Map<HomeUse, HomeItem> {
  const used = new Map<HomeUse, HomeItem>();
  for (const { place } of planBeats(request).beats) {
    const item = place === 'plate' ? undefined : pieces[place];
    if (item) used.set(place as HomeUse, item);
  }
  return used;
}

/** Closing the wardrobe, once the editor of the character is closed. */
export const CLOSING_BEAT: Beat = beat('close-doors', 'wardrobe', 1.3);

// ---------------------------------------------------------------------------
// Where and when
// ---------------------------------------------------------------------------

/** Metres a second from one place to the next, with the first and last steps, and radians a second. */
const PACE = 1.4;
const TURN_PACE = 3.6;
/** The most of a beat that goes in walking, when its time is fixed. */
const MOST_WALKING = 0.5;

/** Where a beat is done, and how somebody gets there from the one before. */
export interface BeatSpot {
  readonly path: readonly Vec2[];
  readonly heading: number;
}

export interface TimedBeat {
  readonly beat: Beat;
  /** In seconds since the first one: the walk, the act and the end. */
  readonly from: number;
  readonly actsAt: number;
  readonly to: number;
}

const angleBetween = (from: number, to: number): number =>
  Math.abs(Math.atan2(Math.sin(to - from), Math.cos(to - from)));

/** When each beat happens, and where the body is meanwhile. */
export class ActivityTimeline {
  readonly beats: readonly TimedBeat[];
  readonly seconds: number;
  private readonly phases: readonly Phase[];

  constructor(
    { beats, isWhole }: BeatPlan,
    spots: readonly BeatSpot[],
    /** Where the body looks when it begins. */
    private readonly heading: number,
  ) {
    let clock = 0;
    let before = heading;
    const phases: Phase[] = [];
    this.beats = beats.map((entry, index) => {
      const spot = spots[index]!;
      const wanted = Math.max(
        pathLength(spot.path) / PACE,
        angleBetween(before, spot.heading) / TURN_PACE,
      );
      const walk = isWhole ? Math.min(entry.seconds * MOST_WALKING, wanted) : wanted;
      const from = clock;
      const actsAt = from + walk;
      const to = isWhole ? from + entry.seconds : actsAt + entry.seconds;
      phases.push(
        { act: 'walk', from, to: actsAt, path: spot.path, heading: spot.heading },
        { act: 'place', from: actsAt, to, path: spot.path.slice(-1), heading: spot.heading },
      );
      clock = to;
      before = spot.heading;
      return { beat: entry, from, actsAt, to };
    });
    this.phases = phases;
    this.seconds = clock;
  }

  /** The beat that is under way. The last one when all of them are done. */
  indexAt(seconds: number): number {
    const found = this.beats.findIndex((entry) => seconds < entry.to);
    return found < 0 ? this.beats.length - 1 : found;
  }

  /** How far the act of a beat is, from 0 while walking there to 1. */
  progress(index: number, seconds: number): number {
    const { actsAt, to } = this.beats[index]!;
    return Math.min(1, Math.max(0, (seconds - actsAt) / (to - actsAt)));
  }

  bodyAt(seconds: number): BodyMoment {
    return bodyAt(this.phases, seconds, this.heading);
  }
}
