import { FURNITURE, STARTER_HOME_ITEMS } from '@the-simsis/game-config';
import type { HomeItem } from '@the-simsis/game-types';
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { PieceLibrary, disposeHomeGeometries, pieceBox, pieceUnderRay } from './homeGeometry';

const place = (sku: string, x: number, z: number, rotation = 0): HomeItem => ({
  id: sku,
  sku,
  at: { x, z, rotation },
  paidCoins: 1,
});

/** A ray with the angle of the game camera, towards a point. */
function rayTo(x: number, y: number, z: number): THREE.Ray {
  const direction = new THREE.Vector3(-23, -27, -23).normalize();
  return new THREE.Ray(new THREE.Vector3(x, y, z).addScaledVector(direction, -30), direction);
}

describe('home geometry', () => {
  it('draws a whole flat with one mesh per material', () => {
    const library = new PieceLibrary('high');
    const home = library.merge(STARTER_HOME_ITEMS);
    const meshes = Object.keys(home).length;
    expect(meshes).toBeLessThan(26);
    // Twice the furniture costs no more draw calls.
    const twice = library.merge([...STARTER_HOME_ITEMS, ...STARTER_HOME_ITEMS]);
    expect(Object.keys(twice)).toHaveLength(meshes);
    disposeHomeGeometries(home);
    disposeHomeGeometries(twice);
    library.dispose();
  });

  it('keeps the colour of each sofa, and the steel of the fridge', () => {
    const library = new PieceLibrary('low');
    const home = library.merge([
      place('sofa-grey', 0, 0),
      place('sofa-terracotta', 20, 0),
      place('fridge-steel', 30, 10),
    ]);
    expect(Object.keys(home)).toEqual(
      expect.arrayContaining(['fabric#6b7d8c', 'fabric#a2674a', 'steel']),
    );
    expect(home.ceramic).toBeUndefined();
    disposeHomeGeometries(home);
    library.dispose();
  });

  it('keeps every piece as tall as the catalog says, which decides what fits over it', () => {
    const library = new PieceLibrary('ultra');
    for (const piece of FURNITURE) {
      const slots = library.single(piece);
      const box = new THREE.Box3();
      for (const geometry of Object.values(slots)) {
        geometry!.computeBoundingBox();
        box.union(geometry!.boundingBox!);
      }
      // Leaves and what is left on top of a wardrobe may stick out.
      const slack = piece.sku === 'plant' || piece.sku === 'wardrobe' ? 0.45 : 0.08;
      expect(box.max.y, piece.sku).toBeLessThanOrEqual(piece.height + slack);
      expect(box.max.y, piece.sku).toBeGreaterThan(piece.height * 0.75 - 0.01);
      disposeHomeGeometries(slots);
    }
    library.dispose();
  });
});

describe('what the pointer touches', () => {
  const base = place('kitchen-base', 20, 0);
  const microwave = place('microwave', 20, 0);
  const all = [base, microwave];

  it('raises what stands on another piece', () => {
    expect(pieceBox(base, all)!.min.y).toBe(0);
    expect(pieceBox(microwave, all)!.min.y).toBe(0.9);
    expect(pieceBox({ ...base, at: null }, all)).toBeNull();
  });

  it('picks the piece the camera sees first', () => {
    const centre = pieceBox(microwave, all)!.getCenter(new THREE.Vector3());
    expect(pieceUnderRay(rayTo(centre.x, centre.y, centre.z), all)?.id).toBe('microwave');
    const front = pieceBox(base, all)!;
    expect(pieceUnderRay(rayTo(0.5, 0.4, front.max.z), all)?.id).toBe('kitchen-base');
    expect(pieceUnderRay(rayTo(4, 0, 2.5), all)).toBeNull();
  });
});
