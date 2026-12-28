import type { RecipeId } from '@the-simsis/game-types';
import type { MessageKey } from './i18n';

/**
 * What can be cooked at home (TASK-087): prices, hunger, how long it keeps and the steps of each recipe.
 *
 * The room and the browser read it here. The database has the price, the time and how long it keeps in
 * `recipes`, filled by `20270101000100_home_kitchen.sql`; `recipes.test.ts` fails when they differ.
 */
export { RECIPE_IDS, type RecipeId } from '@the-simsis/game-types';

/** Things that are done with something of the kitchen. */
export type KitchenStation = 'fridge' | 'cupboard' | 'worktop' | 'hob' | 'oven';

/**
 * One step of a recipe:
 * - `gather`: the ingredients, from the fridge to the worktop
 * - `tools`: the board, the knife and the vessel, from the cabinet
 * - `chop`: cutting, slice by slice, on the worktop
 * - `cook`: on the hob, stirring
 * - `oven-in`, `bake`, `oven-out`: into the lit oven, the wait, and back to the worktop
 * - `finish`: the last touch, on the worktop
 */
export type CookStep =
  'gather' | 'tools' | 'chop' | 'cook' | 'oven-in' | 'bake' | 'oven-out' | 'finish';

/** Seconds of each step, with the walk to where it is done. */
export const COOK_STEP_SECONDS: Readonly<Record<CookStep, number>> = {
  gather: 9.5,
  tools: 7.5,
  chop: 10,
  cook: 14,
  'oven-in': 8,
  bake: 10,
  'oven-out': 8,
  finish: 5,
};

const STEP_STATIONS: Readonly<Record<CookStep, readonly KitchenStation[]>> = {
  gather: ['fridge', 'worktop'],
  tools: ['cupboard', 'worktop'],
  chop: ['worktop'],
  cook: ['hob'],
  'oven-in': ['worktop', 'oven'],
  bake: ['oven'],
  'oven-out': ['oven', 'worktop'],
  finish: ['worktop'],
};

export interface RecipeDefinition {
  readonly id: RecipeId;
  readonly nameKey: MessageKey;
  /** Of one serving, in euro cents. */
  readonly priceCoins: number;
  /** Points of Hunger that a serving gives back. */
  readonly hunger: number;
  /** How long it keeps in the fridge, in seconds connected. */
  readonly keepsSeconds: number;
  readonly steps: readonly CookStep[];
  /** What it is eaten from. What goes on no plate leaves nothing to wash. */
  readonly servedOn: 'plate' | 'hand';
  /** Mouthfuls of a serving. */
  readonly portions: number;
  readonly cutlery: 'none' | 'fork' | 'forkKnife';
}

const hours = (count: number): number => count * 3600;

const COLD = ['gather', 'tools', 'chop', 'finish'] as const satisfies readonly CookStep[];
const ON_THE_HOB = ['gather', 'tools', 'chop', 'cook', 'finish'] as const;
const IN_THE_OVEN = ['gather', 'tools', 'chop', 'oven-in', 'bake', 'oven-out'] as const;
const HOB_AND_OVEN = ['gather', 'tools', 'chop', 'cook', 'oven-in', 'bake', 'oven-out'] as const;

type Row = Omit<RecipeDefinition, 'nameKey'>;

const ROWS: readonly Row[] = [
  {
    id: 'ham-baguette',
    priceCoins: 160,
    hunger: 35,
    keepsSeconds: hours(2),
    steps: COLD,
    servedOn: 'hand',
    portions: 5,
    cutlery: 'none',
  },
  {
    id: 'garden-salad',
    priceCoins: 190,
    hunger: 35,
    keepsSeconds: hours(2),
    steps: COLD,
    servedOn: 'plate',
    portions: 7,
    cutlery: 'fork',
  },
  {
    id: 'potato-omelette',
    priceCoins: 130,
    hunger: 45,
    keepsSeconds: hours(4),
    steps: ON_THE_HOB,
    servedOn: 'plate',
    portions: 6,
    cutlery: 'fork',
  },
  {
    id: 'tomato-pasta',
    priceCoins: 120,
    hunger: 50,
    keepsSeconds: hours(4),
    steps: ON_THE_HOB,
    servedOn: 'plate',
    portions: 7,
    cutlery: 'fork',
  },
  {
    id: 'grilled-salmon',
    priceCoins: 450,
    hunger: 55,
    keepsSeconds: hours(3),
    steps: ON_THE_HOB,
    servedOn: 'plate',
    portions: 6,
    cutlery: 'forkKnife',
  },
  {
    id: 'roast-chicken',
    priceCoins: 280,
    hunger: 65,
    keepsSeconds: hours(4),
    steps: IN_THE_OVEN,
    servedOn: 'plate',
    portions: 6,
    cutlery: 'forkKnife',
  },
  {
    id: 'vegetable-lasagna',
    priceCoins: 240,
    hunger: 60,
    keepsSeconds: hours(5),
    steps: HOB_AND_OVEN,
    servedOn: 'plate',
    portions: 6,
    cutlery: 'forkKnife',
  },
  {
    id: 'margherita-pizza',
    priceCoins: 210,
    hunger: 55,
    keepsSeconds: hours(4),
    steps: IN_THE_OVEN,
    servedOn: 'plate',
    portions: 6,
    cutlery: 'forkKnife',
  },
];

export const RECIPES: readonly RecipeDefinition[] = ROWS.map((row) => ({
  ...row,
  nameKey: `recipe.${row.id}`,
}));

const BY_ID: ReadonlyMap<string, RecipeDefinition> = new Map(
  RECIPES.map((recipe) => [recipe.id, recipe]),
);

export function getRecipe(id: string): RecipeDefinition | undefined {
  return BY_ID.get(id);
}

/** For how many people, or meals, a recipe can be made. Must match `home_cook_start`. */
export const SERVING_CHOICES = [1, 2, 4, 6, 8] as const;
export const MAX_SERVINGS = 8;

/** How long a dish keeps out of the fridge, in seconds connected. Must match `home_cook_save`. */
export const WORKTOP_KEEPS_SECONDS = 30 * 60;
/** Dishes in the fridge at most. Must match `home_dish_store`. */
export const MAX_FRIDGE_DISHES = 8;
/** Plates in a home, clean and dirty. Must match `home_dish_serve`. */
export const PLATE_COUNT = 8;

/** What the whole dish costs, in euro cents. */
export function recipeCoins(recipe: RecipeDefinition, servings: number): number {
  return recipe.priceCoins * servings;
}

export function cookSeconds({ steps }: RecipeDefinition): number {
  return steps.reduce((total, step) => total + COOK_STEP_SECONDS[step], 0);
}

/** What the recipe needs besides the fridge it starts from, in the order it is used. */
export function recipeStations({ steps }: RecipeDefinition): readonly KitchenStation[] {
  const all = new Set(steps.flatMap((step) => STEP_STATIONS[step]));
  all.delete('fridge');
  return [...all];
}

export interface CookMoment {
  /** From 0. The last one when everything is done. */
  readonly index: number;
  readonly step: CookStep;
  /** Seconds of the recipe when the step begins, and since then. */
  readonly startsAt: number;
  readonly seconds: number;
}

/** The step that is under way after so many seconds of cooking. */
export function cookMoment({ steps }: RecipeDefinition, seconds: number): CookMoment {
  let startsAt = 0;
  for (const [index, step] of steps.entries()) {
    const length = COOK_STEP_SECONDS[step];
    if (seconds < startsAt + length || index === steps.length - 1) {
      return { index, step, startsAt, seconds: Math.min(length, Math.max(0, seconds - startsAt)) };
    }
    startsAt += length;
  }
  throw new Error('A recipe has at least one step');
}

/** What is kept of the work when somebody stops: only whole steps, or all of it when it is done. */
export function keptSeconds(recipe: RecipeDefinition, seconds: number): number {
  const total = cookSeconds(recipe);
  return seconds >= total ? total : cookMoment(recipe, seconds).startsAt;
}
