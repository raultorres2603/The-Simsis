import { COOK_STEP_SECONDS, RECIPES, cookSeconds, getRecipe } from '@the-simsis/game-config';
import { describe, expect, it } from 'vitest';
import { ActivityTimeline, cookingBeats, planBeats, type BeatSpot } from './activityPlan';

const dish = (recipeId: 'roast-chicken' | 'ham-baguette', place: 'worktop' | 'fridge') => ({
  id: 'd',
  recipeId,
  servings: 2,
  cookedServings: 2,
  place,
  goesOffAt: 0,
});
const acts = (request: Parameters<typeof planBeats>[0]) =>
  planBeats(request).beats.map(({ act }) => act);

describe('the beats of a recipe', () => {
  it('fill each step exactly, so the hands end when the room says', () => {
    for (const recipe of RECIPES) {
      const total = cookingBeats(recipe).reduce((sum, { seconds }) => sum + seconds, 0);
      expect(total, recipe.id).toBeCloseTo(cookSeconds(recipe));
      let clock = 0;
      const ends = new Set(
        cookingBeats(recipe).map(({ seconds }) => (clock += seconds).toFixed(3)),
      );
      let end = 0;
      for (const step of recipe.steps) {
        end += COOK_STEP_SECONDS[step];
        expect(ends.has(end.toFixed(3)), `${recipe.id} ${step}`).toBe(true);
      }
    }
  });

  it('are done with what the recipe needs: another animation for each kind of dish', () => {
    const cook = (recipeId: (typeof RECIPES)[number]['id']) =>
      acts({ kind: 'cook', recipeId, servings: 2 });
    expect(cook('garden-salad')).not.toContain('stir');
    expect(cook('grilled-salmon')).toEqual(expect.arrayContaining(['chop', 'stir', 'pour']));
    expect(cook('roast-chicken')).toEqual(
      expect.arrayContaining(['chop', 'load-oven', 'watch-oven', 'empty-oven']),
    );
    const lasagna = cook('vegetable-lasagna');
    // Out of the pan and into the dish before the oven.
    expect(lasagna.indexOf('pour')).toBeLessThan(lasagna.indexOf('load-oven'));
    expect(lasagna.indexOf('stir')).toBeLessThan(lasagna.indexOf('pour'));
  });
});

describe('the other errands', () => {
  it('take a plate only for what is served on one', () => {
    expect(acts({ kind: 'serve', dish: dish('roast-chicken', 'worktop') })).toEqual([
      'take-plate',
      'dish-up',
    ]);
    expect(acts({ kind: 'serve', dish: dish('ham-baguette', 'fridge') })).toEqual([
      'take-portion-inside',
    ]);
  });

  it('put a clean plate back in the cabinet, or a dirty one in the dishwasher', () => {
    const plate = { id: 'p', recipeId: 'roast-chicken', x: 0, z: 0 } as const;
    const wash = (how: 'sink' | 'dishwasher') => planBeats({ kind: 'wash', plate, how }).beats;
    expect(wash('sink').map(({ place }) => place)).toEqual(['plate', 'sink', 'cupboard']);
    expect(wash('dishwasher').map(({ place }) => place)).toEqual(['plate', 'dishwasher']);
  });
});

describe('the timeline', () => {
  const spots = (count: number, metres: number): BeatSpot[] =>
    Array.from({ length: count }, (_, index) => ({
      path: [
        { x: index * metres, z: 0 },
        { x: (index + 1) * metres, z: 0 },
      ],
      heading: 0,
    }));

  it('lasts what the recipe lasts, with the pieces together or far apart', () => {
    const plan = planBeats({ kind: 'cook', recipeId: 'roast-chicken', servings: 2 });
    for (const metres of [0.1, 2, 9]) {
      const timeline = new ActivityTimeline(plan, spots(plan.beats.length, metres), 0);
      expect(timeline.seconds).toBeCloseTo(cookSeconds(getRecipe('roast-chicken')!));
      for (const { from, actsAt, to } of timeline.beats) {
        // There is always time left for the hands.
        expect(to - actsAt).toBeGreaterThanOrEqual((to - from) / 2 - 1e-9);
      }
    }
  });

  it('takes as long as the walk of an errand, and never jumps', () => {
    const plan = planBeats({ kind: 'store', dish: dish('roast-chicken', 'worktop') });
    const near = new ActivityTimeline(plan, spots(2, 0.2), 0);
    const far = new ActivityTimeline(plan, spots(2, 6), 0);
    expect(far.seconds).toBeGreaterThan(near.seconds + 5);
    let last = far.bodyAt(0).position;
    for (let seconds = 0; seconds < far.seconds; seconds += 0.05) {
      const { position } = far.bodyAt(seconds);
      expect(Math.hypot(position.x - last.x, position.z - last.z)).toBeLessThan(0.15);
      last = position;
    }
    expect(last.x).toBeCloseTo(12, 1);
    expect(far.progress(1, far.seconds)).toBe(1);
    expect(far.indexAt(far.seconds + 5)).toBe(1);
  });
});
