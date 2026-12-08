import { describe, expect, it } from 'vitest';
import { BoxGeometry, Mesh, Object3D } from 'three';
import { ensureBoxUVs, ensureMeshBoxUVs } from './geometryUV';

function boxWithoutUVs(size = 2): BoxGeometry {
  const geometry = new BoxGeometry(size, size, size);
  geometry.deleteAttribute('uv');
  return geometry;
}

function attributeSnapshot(geometry: BoxGeometry): {
  position: number[];
  normal: number[];
  index: number[] | null;
  box: [number, number, number, number, number, number];
} {
  geometry.computeBoundingBox();
  const bounds = geometry.boundingBox;
  return {
    position: Array.from(geometry.getAttribute('position').array),
    normal: Array.from(geometry.getAttribute('normal').array),
    index: geometry.index ? Array.from(geometry.index.array) : null,
    box: bounds
      ? [bounds.min.x, bounds.min.y, bounds.min.z, bounds.max.x, bounds.max.y, bounds.max.z]
      : [0, 0, 0, 0, 0, 0],
  };
}

describe('ensureBoxUVs', () => {
  it('projects each vertex with its dominant normal axis in tile units', () => {
    const geometry = boxWithoutUVs(1.5);
    expect(ensureBoxUVs(geometry, 0.75)).toBe(true);

    const position = geometry.getAttribute('position');
    const normal = geometry.getAttribute('normal');
    const uv = geometry.getAttribute('uv');
    expect(uv.count).toBe(position.count);

    let checkedTop = 0;
    for (let index = 0; index < position.count; index += 1) {
      const nx = Math.abs(normal.getX(index));
      const ny = Math.abs(normal.getY(index));
      const nz = Math.abs(normal.getZ(index));
      const x = position.getX(index);
      const y = position.getY(index);
      const z = position.getZ(index);
      let expectedU: number;
      let expectedV: number;
      if (ny >= nx && ny >= nz) {
        expectedU = x / 0.75;
        expectedV = z / 0.75;
        checkedTop += 1;
      } else if (nx >= nz) {
        expectedU = z / 0.75;
        expectedV = y / 0.75;
      } else {
        expectedU = x / 0.75;
        expectedV = y / 0.75;
      }
      expect(uv.getX(index)).toBeCloseTo(expectedU, 6);
      expect(uv.getY(index)).toBeCloseTo(expectedV, 6);
    }
    expect(checkedTop).toBeGreaterThan(0);
  });

  it('is idempotent and leaves an existing UV attribute untouched', () => {
    const geometry = boxWithoutUVs();
    expect(ensureBoxUVs(geometry)).toBe(true);
    const before = Array.from(geometry.getAttribute('uv').array);
    expect(ensureBoxUVs(geometry)).toBe(false);
    expect(Array.from(geometry.getAttribute('uv').array)).toEqual(before);
  });

  it('preserves position, normal, index data, and bounds', () => {
    const geometry = boxWithoutUVs(2.4);
    const before = attributeSnapshot(geometry);
    ensureBoxUVs(geometry, 0.75);
    const after = attributeSnapshot(geometry);
    expect(after.position).toEqual(before.position);
    expect(after.normal).toEqual(before.normal);
    expect(after.index).toEqual(before.index);
    expect(after.box).toEqual(before.box);
  });

  it('scales UVs from the tile size without altering geometry', () => {
    const coarse = boxWithoutUVs();
    const fine = boxWithoutUVs();
    ensureBoxUVs(coarse, 1.5);
    ensureBoxUVs(fine, 0.75);
    for (let index = 0; index < coarse.getAttribute('uv').count; index += 1) {
      expect(fine.getAttribute('uv').getX(index)).toBeCloseTo(
        coarse.getAttribute('uv').getX(index) * 2,
        6,
      );
    }
  });

  it('refuses a non-positive tile size', () => {
    const geometry = boxWithoutUVs();
    expect(() => ensureBoxUVs(geometry, 0)).toThrow(/positive tile size/);
    expect(() => ensureBoxUVs(geometry, Number.NaN)).toThrow(/positive tile size/);
  });

  it('does nothing when position or normal data is missing', () => {
    const noNormal = boxWithoutUVs();
    noNormal.deleteAttribute('normal');
    expect(ensureBoxUVs(noNormal)).toBe(false);
    expect(noNormal.getAttribute('uv')).toBeUndefined();

    const noPosition = new BoxGeometry(1, 1, 1);
    noPosition.deleteAttribute('uv');
    noPosition.deleteAttribute('position');
    expect(ensureBoxUVs(noPosition)).toBe(false);
  });
});

describe('ensureMeshBoxUVs', () => {
  it('augments one shared geometry once for several clones', () => {
    const geometry = boxWithoutUVs();
    const first = new Mesh(geometry);
    const second = new Mesh(geometry);
    const third = new Mesh(geometry);
    const root = new Object3D();
    root.add(first, second, third);

    expect(ensureMeshBoxUVs(root)).toBe(1);
    expect(geometry.getAttribute('uv')).toBeDefined();
    expect(ensureMeshBoxUVs(root)).toBe(0);
  });

  it('ignores objects without geometry and already-UV geometry', () => {
    const root = new Object3D();
    root.add(new Object3D());
    const geometry = new BoxGeometry(1, 1, 1);
    root.add(new Mesh(geometry));
    expect(ensureMeshBoxUVs(root)).toBe(0);
  });
});
