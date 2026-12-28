import { CONSUMABLE_RESTORE, getDrink, getFood, type ConsumableKind } from './cafe';
import type { MessageKey } from './i18n';
import { getRecipe } from './recipes';

/**
 * How long each café item, or serving of a home dish (TASK-087), takes to finish and what the body does
 * meanwhile (TASK-070).
 *
 * Presentation only: the room consumes the receipt and restores the need when it accepts the
 * action. Every client derives the same bites from the item id, so no timing crosses the wire.
 */

/** `hand`: standing, walking or on any seat. `table`: seated by the dine action. */
export type MealPlace = 'hand' | 'table';

/** The motion used for one portion. */
export type MealStyle = 'sip' | 'bite' | 'fork' | 'forkKnife';

/** Something to eat, from a café or from the kitchen of a home. */
export interface EdibleDefinition {
  readonly nameKey: MessageKey;
  readonly portions: number;
  /** What it is eaten with at a table. */
  readonly cutlery: 'none' | 'fork' | 'forkKnife';
  /** In a bowl or on a plate of its own: away from a table it is eaten with the fork too. */
  readonly isDished: boolean;
}

export function getEdible(itemId: string): EdibleDefinition | undefined {
  const food = getFood(itemId);
  if (food) return { ...food, isDished: food.shape === 'bowl' };
  const recipe = getRecipe(itemId);
  return recipe && { ...recipe, isDished: recipe.servedOn === 'plate' };
}

export function mealKind(itemId: string): ConsumableKind | null {
  if (getDrink(itemId)) return 'drink';
  return getEdible(itemId) ? 'food' : null;
}

/** The need an item gives back, and how much. */
export function mealRestore(
  kind: ConsumableKind,
  itemId: string,
): { readonly need: 'hunger' | 'thirst'; readonly amount: number } {
  const recipe = getRecipe(itemId);
  return recipe ? { need: 'hunger', amount: recipe.hunger } : CONSUMABLE_RESTORE[kind];
}

/** Bites or sips of an item; 0 for an unknown id. */
export function mealPortions(itemId: string): number {
  return getDrink(itemId)?.portions ?? getEdible(itemId)?.portions ?? 0;
}

export function mealStyle(itemId: string, place: MealPlace): MealStyle | null {
  if (getDrink(itemId)) return 'sip';
  const food = getEdible(itemId);
  if (!food) return null;
  if (place === 'table' && food.cutlery !== 'none') return food.cutlery;
  return food.isDished ? 'fork' : 'bite';
}

interface PortionTiming {
  readonly seconds: number;
  /** Fractions of the portion: work on the plate, raise, stay at the mouth, lower, then chew. */
  readonly raise: number;
  readonly mouth: number;
  readonly lower: number;
  readonly rest: number;
}

export const PORTION_TIMING: Readonly<Record<MealStyle, PortionTiming>> = {
  sip: { seconds: 3, raise: 0.05, mouth: 0.3, lower: 0.6, rest: 0.85 },
  bite: { seconds: 2.8, raise: 0.05, mouth: 0.3, lower: 0.45, rest: 0.7 },
  fork: { seconds: 2.6, raise: 0.25, mouth: 0.5, lower: 0.62, rest: 0.85 },
  forkKnife: { seconds: 3.6, raise: 0.42, mouth: 0.6, lower: 0.7, rest: 0.88 },
};

/** Picking the item or the cutlery up, and putting it down at the end. */
export const MEAL_SETTLE_SECONDS = 0.6;

export interface MealProgress {
  /** Index of the portion being eaten; unlike `taken`, it holds until the mouth is left. */
  readonly portion: number;
  /** Portions already swallowed. */
  readonly taken: number;
  /** 0 at rest, 1 at the mouth. */
  readonly reach: number;
  /** 0..1 while cutting or stabbing on the plate, otherwise 0. */
  readonly work: number;
  /** True while the fork carries a mouthful. */
  readonly loaded: boolean;
  /** True while a mouthful is being chewed. */
  readonly chewing: boolean;
  /** 0..1 pick-up at the start and put-down at the end. */
  readonly grip: number;
  readonly done: boolean;
}

export function mealDurationMs(itemId: string, place: MealPlace): number {
  const style = mealStyle(itemId, place);
  if (!style) return 0;
  const portions = mealPortions(itemId) * PORTION_TIMING[style].seconds;
  return Math.round((portions + MEAL_SETTLE_SECONDS * 2) * 1000);
}

function ramp(value: number, from: number, to: number): number {
  const t = Math.min(1, Math.max(0, (value - from) / (to - from)));
  return t * t * (3 - 2 * t);
}

/** Pure sample of a meal at `elapsedMs`; null for an unknown item. */
export function mealProgress(
  itemId: string,
  place: MealPlace,
  elapsedMs: number,
): MealProgress | null {
  const style = mealStyle(itemId, place);
  if (!style) return null;
  const portions = mealPortions(itemId);
  const timing = PORTION_TIMING[style];
  const total = mealDurationMs(itemId, place) / 1000;
  const seconds = Number.isFinite(elapsedMs) ? Math.max(0, elapsedMs / 1000) : 0;
  const grip =
    ramp(seconds, 0, MEAL_SETTLE_SECONDS) * (1 - ramp(seconds, total - MEAL_SETTLE_SECONDS, total));
  const eating = seconds - MEAL_SETTLE_SECONDS;
  const index = Math.floor(eating / timing.seconds);
  if (eating < 0) {
    return {
      portion: 0,
      taken: 0,
      reach: 0,
      work: 0,
      loaded: false,
      chewing: false,
      grip,
      done: false,
    };
  }
  if (index >= portions) {
    return {
      portion: portions - 1,
      taken: portions,
      reach: 0,
      work: 0,
      loaded: false,
      chewing: false,
      grip,
      done: seconds >= total,
    };
  }

  const t = eating / timing.seconds - index;
  // The mouthful is gone halfway through the stay at the mouth.
  const swallowed = t >= (timing.mouth + timing.lower) / 2;
  const reach = ramp(t, timing.raise, timing.mouth) * (1 - ramp(t, timing.lower, timing.rest));
  const usesPlate = style === 'fork' || style === 'forkKnife';
  const work = usesPlate && t < timing.raise ? Math.sin((t / timing.raise) * Math.PI) : 0;
  return {
    portion: index,
    taken: index + (swallowed ? 1 : 0),
    reach,
    work,
    loaded: usesPlate && t >= timing.raise * 0.6 && !swallowed,
    chewing: style !== 'sip' && (t >= timing.lower || (index > 0 && t < timing.raise)),
    grip,
    done: false,
  };
}
