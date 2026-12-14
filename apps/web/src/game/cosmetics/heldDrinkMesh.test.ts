import { DRINKS } from '@the-simsis/game-config';
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { buildHeldDrink, heldDrinkMeshCount } from './heldDrinkMesh';

describe('held drink', () => {
  it('builds a vessel for every drink, small enough to hold in one hand', () => {
    for (const drink of DRINKS) {
      const group = buildHeldDrink(drink.id);
      expect(group, drink.id).not.toBeNull();
      const box = new THREE.Box3().setFromObject(group!);
      const size = box.getSize(new THREE.Vector3());
      expect(size.y).toBeGreaterThan(0.05);
      expect(size.y).toBeLessThan(0.2);
      expect(Math.max(size.x, size.z)).toBeLessThan(0.14);
      expect(heldDrinkMeshCount(group!)).toBeGreaterThanOrEqual(2);
    }
  });

  it('shows different vessels for cups, glasses and paper cups', () => {
    const counts = new Set(DRINKS.map((drink) => heldDrinkMeshCount(buildHeldDrink(drink.id)!)));
    expect(counts.size).toBeGreaterThan(1);
  });

  it('returns null for an unknown id', () => {
    expect(buildHeldDrink('nope' as never)).toBeNull();
  });
});
