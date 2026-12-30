import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { bindCloth, type GridSizes } from './clothBinding';
import { decodeClothFile, type ClothFile } from './clothFile';

const BODY_BONES = 60;
const SIZE = [16, 8] as const;
const SIZES: GridSizes = {
  skirt: SIZE,
  coat: SIZE,
  hem: SIZE,
  ends: SIZE,
  legLeft: SIZE,
  legRight: SIZE,
  sleeveLeft: SIZE,
  sleeveRight: SIZE,
};

function read(name: string): ClothFile {
  const url = new URL(`../../../public/assets/makehuman/worn/${name}`, import.meta.url);
  const bytes = readFileSync(url);
  return decodeClothFile(
    bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer,
  );
}

/** Every vertex of the garment on one bone of its own choice. */
function garment(vertexCount: number): THREE.BufferGeometry {
  const index = new Uint16Array(vertexCount * 4);
  const weight = new Float32Array(vertexCount * 4);
  for (let i = 0; i < vertexCount; i += 1) {
    index[i * 4] = i % BODY_BONES;
    weight[i * 4] = 1;
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('skinIndex', new THREE.BufferAttribute(index, 4));
  geometry.setAttribute('skinWeight', new THREE.BufferAttribute(weight, 4));
  return geometry;
}

const sum = (attribute: THREE.BufferAttribute, i: number) =>
  [0, 1, 2, 3].reduce((total, k) => total + attribute.getComponent(i, k), 0);

describe.each(['bottom-1727.female.cloth', 'bottom-1727.male.cloth'])('binding of %s', (name) => {
  const file = read(name);
  const geometry = garment(file.vertexCount);
  const bound = bindCloth(geometry, file, SIZES, BODY_BONES);

  it('ties loose vertices to particles of their part and leaves the others on their bones', () => {
    const source = geometry.getAttribute('skinIndex');
    for (let i = 0; i < file.vertexCount; i += 1) {
      expect(sum(bound.skinWeight, i)).toBeCloseTo(1, 4);
      const part = bound.parts[file.partOf[i]! - 1];
      if (!part) {
        expect(bound.skinIndex.getX(i)).toBe(source.getX(i));
        continue;
      }
      const first = BODY_BONES + part.first;
      for (let k = 0; k < 4; k += 1) {
        const joint = bound.skinIndex.getComponent(i, k);
        expect(joint).toBeGreaterThanOrEqual(first);
        expect(joint).toBeLessThan(first + part.columns * part.rows);
      }
    }
  });

  it('gives every particle a finite place and whole weights on the body', () => {
    expect(bound.count).toBe(bound.parts.length * SIZE[0] * SIZE[1]);
    for (const { places, bones, weights } of bound.parts) {
      expect(places.every(Number.isFinite)).toBe(true);
      expect(Math.max(...bones)).toBeLessThan(BODY_BONES);
      for (let i = 0; i < weights.length; i += 4)
        expect(weights.slice(i, i + 4).reduce((a, b) => a + b, 0)).toBeCloseTo(1, 4);
    }
  });

  it('refuses the file of another garment', () => {
    expect(() => bindCloth(garment(12), file, SIZES, BODY_BONES)).toThrow();
  });
});
