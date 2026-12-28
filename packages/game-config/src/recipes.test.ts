import { describe, expect, it } from 'vitest';
// The database is the authority of prices and times; this test reads the migration as text.
import migration from '../../../supabase/migrations/20270101000100_home_kitchen.sql?raw';
import { CONSUMABLE_HOLD_MS } from './cafe';
import { translations } from './i18n';
import { mealDurationMs, mealKind, mealRestore, mealStyle } from './meals';
import {
  MAX_FRIDGE_DISHES,
  MAX_SERVINGS,
  PLATE_COUNT,
  RECIPES,
  RECIPE_IDS,
  SERVING_CHOICES,
  WORKTOP_KEEPS_SECONDS,
  cookMoment,
  cookSeconds,
  getRecipe,
  keptSeconds,
  recipeCoins,
  recipeStations,
} from './recipes';

describe('the recipes', () => {
  it('are the ones of the protocol, named in both languages', () => {
    expect(RECIPES.map((recipe) => recipe.id)).toEqual([...RECIPE_IDS]);
    for (const { nameKey } of RECIPES) {
      expect(translations.es[nameKey]).toBeTruthy();
      expect(translations.en[nameKey]).toBeTruthy();
    }
  });

  it('cost what the servings cost', () => {
    expect(recipeCoins(getRecipe('roast-chicken')!, 4)).toBe(1_120);
    expect(SERVING_CHOICES.at(-1)).toBe(MAX_SERVINGS);
  });

  it('need the furniture of their steps, in the order it is used', () => {
    const needs = (id: string) => recipeStations(getRecipe(id)!);
    expect(needs('ham-baguette')).toEqual(['worktop', 'cupboard']);
    expect(needs('grilled-salmon')).toEqual(['worktop', 'cupboard', 'hob']);
    expect(needs('roast-chicken')).toEqual(['worktop', 'cupboard', 'oven']);
    expect(needs('vegetable-lasagna')).toEqual(['worktop', 'cupboard', 'hob', 'oven']);
  });

  it('begin with the ingredients and the tools, and are cut before they are cooked', () => {
    for (const { steps } of RECIPES) {
      expect(steps.slice(0, 3)).toEqual(['gather', 'tools', 'chop']);
      // Whatever goes into the oven comes out of it.
      expect(steps.includes('oven-in')).toBe(steps.includes('oven-out'));
    }
  });
});

describe('the time of a recipe', () => {
  const pasta = getRecipe('tomato-pasta')!;

  it('goes from one step to the next', () => {
    expect(cookMoment(pasta, 0)).toEqual({ index: 0, step: 'gather', startsAt: 0, seconds: 0 });
    expect(cookMoment(pasta, 9.5)).toMatchObject({ index: 1, step: 'tools', seconds: 0 });
    expect(cookMoment(pasta, 30)).toMatchObject({ step: 'cook', startsAt: 27, seconds: 3 });
    expect(cookMoment(pasta, 999)).toMatchObject({ index: 4, step: 'finish', seconds: 5 });
  });

  it('keeps only the finished steps of who stops', () => {
    expect(keptSeconds(pasta, 9.4)).toBe(0);
    expect(keptSeconds(pasta, 26)).toBe(17);
    expect(keptSeconds(pasta, 45.9)).toBe(41);
    expect(keptSeconds(pasta, 46)).toBe(46);
    expect(keptSeconds(pasta, 500)).toBe(46);
  });
});

describe('a serving', () => {
  it('is eaten as the food of the cafés and gives back the hunger of its recipe', () => {
    expect(mealKind('roast-chicken')).toBe('food');
    expect(mealRestore('food', 'roast-chicken')).toEqual({ need: 'hunger', amount: 65 });
    expect(mealRestore('food', 'croissant')).toEqual({ need: 'hunger', amount: 35 });
    expect(mealStyle('roast-chicken', 'table')).toBe('forkKnife');
    expect(mealStyle('roast-chicken', 'hand')).toBe('fork');
    expect(mealStyle('ham-baguette', 'table')).toBe('bite');
    for (const { id } of RECIPES) expect(mealDurationMs(id, 'table')).toBeGreaterThan(10_000);
  });
});

describe('the migration', () => {
  it('has the same recipes', () => {
    const block = /insert into public\.recipes [^;]*;/.exec(migration)![0];
    const rows = [...block.matchAll(/\('([^']+)', (\d+), (\d+), (\d+), (true|false)\)/g)];
    expect(rows.map((row) => row.slice(1).join())).toEqual(
      RECIPES.map((recipe) =>
        [
          recipe.id,
          recipe.priceCoins,
          cookSeconds(recipe),
          recipe.keepsSeconds,
          recipe.servedOn === 'plate',
        ].join(),
      ),
    );
  });

  it('has the same limits and times', () => {
    const choices = SERVING_CHOICES.join(', ');
    expect(migration).toContain(`check (servings in (${choices}))`);
    expect(migration).toContain(`p_servings not in (${choices})`);
    expect(migration).toContain(`v_worktop_seconds constant integer := ${WORKTOP_KEEPS_SECONDS};`);
    expect(migration).toContain(`v_max_dishes constant integer := ${MAX_FRIDGE_DISHES};`);
    expect(migration).toContain(`v_plates constant integer := ${PLATE_COUNT};`);
    expect(migration).toContain(`o.user_id = p_user) < ${PLATE_COUNT}`);
    expect(migration).toContain(
      `v_hold interval := interval '${CONSUMABLE_HOLD_MS / 1000} seconds'`,
    );
  });
});
