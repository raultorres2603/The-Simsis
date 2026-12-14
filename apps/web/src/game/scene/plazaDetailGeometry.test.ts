import type * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import {
  createFlowerHeadGeometry,
  createFountainArcGeometry,
  createPlazaPlanterGeometry,
} from './plazaDetailGeometry';

function triangles(geometry: THREE.BufferGeometry): number {
  return (geometry.index?.count ?? geometry.getAttribute('position').count) / 3;
}

describe('plaza detail geometry', () => {
  it('builds petalled flowers above Low and keeps the same deterministic shape', () => {
    const low = createFlowerHeadGeometry('low');
    const medium = createFlowerHeadGeometry('medium');
    const ultra = createFlowerHeadGeometry('ultra');
    expect(triangles(low)).toBe(20);
    expect(triangles(medium)).toBeGreaterThan(triangles(low));
    expect(medium.getAttribute('position').array).toEqual(ultra.getAttribute('position').array);
    low.dispose();
    medium.dispose();
    ultra.dispose();
  });

  it('shares a complete timber planter inside the existing collider footprint', () => {
    const planter = createPlazaPlanterGeometry();
    planter.wood.computeBoundingBox();
    planter.soil.computeBoundingBox();
    expect(triangles(planter.wood)).toBeGreaterThan(100);
    expect(planter.wood.boundingBox?.max.x).toBeLessThanOrEqual(1.2401);
    expect(planter.wood.boundingBox?.max.z).toBeLessThanOrEqual(1.2401);
    expect(planter.wood.boundingBox?.min.y).toBeGreaterThanOrEqual(-0.01);
    expect(planter.soil.boundingBox?.max.y).toBeLessThanOrEqual(0.38);
    planter.wood.dispose();
    planter.soil.dispose();
  });

  it('adds merged curved fountain streams from Medium, with more range on Ultra', () => {
    expect(createFountainArcGeometry('low')).toBeNull();
    const medium = createFountainArcGeometry('medium');
    const ultra = createFountainArcGeometry('ultra');
    expect(medium).not.toBeNull();
    expect(ultra).not.toBeNull();
    if (!medium || !ultra) return;
    expect(triangles(ultra)).toBeGreaterThan(triangles(medium));
    ultra.computeBoundingBox();
    expect(ultra.boundingBox?.max.y).toBeLessThan(3.2);
    expect(ultra.boundingBox?.min.y).toBeGreaterThan(0.5);
    expect(ultra.boundingBox?.max.x).toBeLessThan(2.9);
    medium.dispose();
    ultra.dispose();
  });
});
