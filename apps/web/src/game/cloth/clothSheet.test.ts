import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { ClothSheet } from './clothSheet';
import { FABRICS } from './fabrics';

const [COLUMNS, ROWS] = [9, 9];

function sheet(): ClothSheet {
  const cloth = new ClothSheet({
    width: 0.6,
    length: 0.6,
    columns: COLUMNS,
    rows: ROWS,
    fabric: FABRICS.cotton,
    stepSeconds: 1 / 60,
  });
  cloth.lay((u, v, out) => out.set((u - 0.5) * 0.6, 1.4 - v * 0.6, 0));
  return cloth;
}

const heightOf = (cloth: ClothSheet, column: number, row: number) =>
  cloth.geometry.getAttribute('position').getY(row * COLUMNS + column);

describe('a sheet of cloth', () => {
  it('hangs from the two corners that are held and falls when they are released', () => {
    const cloth = sheet();
    const corners = [0, COLUMNS - 1] as const;
    corners.forEach((column, i) =>
      cloth.hold(column, 0, new THREE.Vector3(i ? 0.3 : -0.3, 1.4, 0)),
    );
    for (let frame = 0; frame < 120; frame += 1) cloth.update(1 / 60);
    expect(heightOf(cloth, 0, 0)).toBeCloseTo(1.4, 4);
    expect(heightOf(cloth, 4, ROWS - 1)).toBeGreaterThan(1.4 - 0.6 * 1.15);
    corners.forEach((column) => cloth.release(column, 0));
    for (let frame = 0; frame < 20; frame += 1) cloth.update(1 / 60);
    expect(heightOf(cloth, 0, 0)).toBeLessThan(1.2);
    cloth.dispose();
  });

  it('has a direction for the light at each point', () => {
    const cloth = sheet();
    cloth.hold(0, 0, new THREE.Vector3(0, 1.4, 0));
    for (let frame = 0; frame < 60; frame += 1) cloth.update(1 / 60);
    const normals = cloth.geometry.getAttribute('normal');
    for (let i = 0; i < normals.count; i += 1) {
      const length = Math.hypot(normals.getX(i), normals.getY(i), normals.getZ(i));
      expect(length).toBeCloseTo(1, 3);
    }
    cloth.dispose();
  });
});
