import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { planSurroundings } from './surroundingsPlan';
import { buildSurroundings } from './surroundingsScene';

const plan = planSurroundings({
  building: 1,
  unit: 3,
  residents: [{ building: 1, unit: 4, name: 'Next door' }],
});

describe('the scene around a flat', () => {
  it('has the street at the foot of the building and leaves the place of the flat empty', () => {
    const { scene, dispose } = buildSurroundings(plan);
    scene.updateMatrixWorld(true);
    const under = (x: number, z: number) => {
      const ray = new THREE.Raycaster(new THREE.Vector3(x, 30, z), new THREE.Vector3(0, -1, 0));
      const hits = ray.intersectObjects(scene.children, false);
      // The shade is a plane over everything.
      return hits.find(({ object }) => object.renderOrder === 0)!.point.y;
    };
    expect(under(-12, 0)).toBeCloseTo(-plan.drop - 0.05, 1);
    expect(under(9, 1)).toBeCloseTo(-plan.drop, 1);
    expect(under(0, 0)).toBeLessThan(-0.3);
    dispose();
  });

  it('gives back everything it made', () => {
    const { scene, dispose } = buildSurroundings(plan);
    const alive = new Set<THREE.BufferGeometry | THREE.Material>();
    scene.traverse((object) => {
      if (!(object instanceof THREE.Mesh)) return;
      for (const resource of [object.geometry, object.material] as const) {
        alive.add(resource);
        resource.addEventListener('dispose', () => alive.delete(resource));
      }
    });
    expect(alive.size).toBeGreaterThan(20);
    dispose();
    expect(alive.size).toBe(0);
  });
});
