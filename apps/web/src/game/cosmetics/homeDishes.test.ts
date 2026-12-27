import { RECIPES, SERVING_CHOICES } from '@the-simsis/game-config';
import type * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import {
  HOME_PLATE,
  INGREDIENTS,
  dishParts,
  dishVessel,
  panFood,
  radiusAt,
  servingStages,
} from './homeDishes';
import { buildMealItem } from './mealMeshes';

const boxOf = (geometry: THREE.BufferGeometry): THREE.Box3 => {
  geometry.computeBoundingBox();
  return geometry.boundingBox!;
};
const volume = (geometry: THREE.BufferGeometry): number => geometry.getAttribute('position').count;

describe.each(RECIPES.map((recipe) => [recipe.id, recipe] as const))('%s', (id, recipe) => {
  it('is eaten in its mouthfuls, and fits on its plate', () => {
    const stages = servingStages(id);
    expect(stages).toHaveLength(recipe.portions + 1);
    const bites = stages.slice(0, -1).map(volume);
    for (const [index, size] of bites.entries()) {
      if (index > 0) expect(size).toBeLessThan(bites[index - 1]!);
    }
    if (recipe.servedOn === 'hand') return;
    for (const stage of stages) {
      const { min, max } = boxOf(stage);
      const reach = Math.max(-min.x, max.x, -min.z, max.z);
      expect(reach).toBeLessThan(HOME_PLATE.radius);
    }
  });

  it('fills its dish with one part for each serving', () => {
    for (const servings of SERVING_CHOICES) {
      const parts = dishParts(id, servings);
      expect(parts).toHaveLength(servings);
      const vessel = boxOf(dishVessel(id, servings).clone());
      for (const { main, cut } of parts) {
        expect(main ?? cut).not.toBeNull();
        for (const geometry of [main, cut]) {
          if (!geometry) continue;
          const { min, max } = boxOf(geometry);
          expect(min.y).toBeGreaterThan(-0.02);
          expect(max.x).toBeLessThan(vessel.max.x + 0.02);
          expect(min.z).toBeGreaterThan(vessel.min.z - 0.02);
        }
      }
    }
  });

  it('has something to cut, and food for the pan if it goes on the hob', () => {
    expect(INGREDIENTS[id].length).toBeGreaterThan(1);
    for (const ingredient of INGREDIENTS[id]) {
      expect(radiusAt(ingredient, 0.5)).toBeCloseTo(ingredient.radius, 2);
      expect(radiusAt(ingredient, 0)).toBeGreaterThan(0);
      expect(radiusAt(ingredient, 0)).toBeLessThan(ingredient.radius);
    }
    expect(panFood(id) !== null).toBe(recipe.steps.includes('cook'));
  });

  it('is a dish to eat from, or bread for the hand', () => {
    const item = buildMealItem(id)!;
    expect(item.shape).toBe(recipe.servedOn === 'plate' ? 'bowl' : 'bread');
    item.setTaken(recipe.portions);
    const shown = item.object.children.filter((child) => child.visible);
    // The plate and what stays on it, or nothing.
    expect(shown).toHaveLength(recipe.servedOn === 'plate' ? 2 : 0);
  });
});
