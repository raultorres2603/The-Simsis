import { DRINKS } from '@the-simsis/game-config';
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { buildHeldDrink } from './heldDrinkMesh';

describe('held drink', () => {
  it('builds a vessel for every drink, small enough to hold in one hand', () => {
    for (const drink of DRINKS) {
      const visual = buildHeldDrink(drink.id)!;
      const box = new THREE.Box3().setFromObject(visual.object);
      const size = box.getSize(new THREE.Vector3());
      expect(size.y).toBeGreaterThan(0.05);
      expect(size.y).toBeLessThan(0.2);
      expect(Math.max(size.x, size.z)).toBeLessThan(0.14);
      expect(box.min.y).toBeCloseTo(0, 2);
      expect(visual.size).toBeCloseTo(size.y, 1);
    }
  });

  it('empties sip by sip', () => {
    for (const drink of DRINKS) {
      const visual = buildHeldDrink(drink.id)!;
      const liquid = visual.object.children.at(-1)!;
      let previous = Infinity;
      for (let taken = 0; taken < drink.portions; taken += 1) {
        visual.setTaken(taken);
        expect(liquid.visible).toBe(true);
        expect(liquid.scale.y).toBeLessThan(previous);
        previous = liquid.scale.y;
      }
      visual.setTaken(drink.portions);
      expect(liquid.visible).toBe(false);
    }
  });

  it('returns null for an unknown id', () => {
    expect(buildHeldDrink('nope' as never)).toBeNull();
  });
});
