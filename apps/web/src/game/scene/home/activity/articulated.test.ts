import { FURNITURE, getFurniture } from '@the-simsis/game-config';
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import type { HomePalette } from '../HomeFurniture';
import { ArticulatedPiece } from './articulated';

const material = new THREE.MeshBasicMaterial();
const palette = { get: () => material } as unknown as HomePalette;
const open = (sku: string, rotation = 0) =>
  new ArticulatedPiece(
    { id: sku, sku, at: { x: 10, z: 10, rotation }, paidCoins: null },
    palette,
    'low',
  );

const OPENS: readonly (readonly [string, readonly string[]])[] = [
  ['fridge-white', ['door']],
  ['oven-hob', ['door']],
  ['dishwasher', ['door', 'rack']],
  ['kitchen-base', ['door-0', 'door-1']],
  ['kitchen-wall-unit', ['door-0', 'door-1']],
  ['wardrobe', ['door-0', 'door-1']],
];

describe('furniture that opens', () => {
  it.each(OPENS)('%s has its doors, and they open to the front', (sku, ids) => {
    const piece = open(sku);
    const front = new THREE.Vector3(0, 0, 1);
    for (const id of ids) {
      const closed = piece.handle(id, new THREE.Vector3());
      piece.open(id, 1);
      const opened = piece.handle(id, new THREE.Vector3());
      expect(opened.clone().sub(closed).dot(front), `${sku} ${id}`).toBeGreaterThan(0.2);
      piece.open(id, 0);
      expect(piece.handle(id, new THREE.Vector3()).distanceTo(closed)).toBeLessThan(1e-6);
    }
    piece.dispose();
  });

  it('turns with the piece', () => {
    const { halfZ } = getFurniture('wardrobe')!.model as { halfZ: number };
    const piece = open('wardrobe', 1);
    const back = piece.point(0, 0, -halfZ);
    const front = piece.point(0, 0, halfZ);
    // A quarter turn looks to +x.
    expect(front.x - back.x).toBeCloseTo(halfZ * 2);
    expect(front.z).toBeCloseTo(back.z);
  });

  it('is as big closed as the piece it stands for', () => {
    for (const [sku] of OPENS) {
      const definition = FURNITURE.find((piece) => piece.sku === sku)!;
      const piece = open(sku);
      const box = new THREE.Box3().setFromObject(piece.group);
      expect(box.max.y, sku).toBeLessThanOrEqual(definition.height + 0.25);
      const { halfX } = definition.model as { halfX: number };
      expect(box.max.x - box.min.x, sku).toBeLessThanOrEqual(halfX * 2 + 0.02);
    }
  });
});
