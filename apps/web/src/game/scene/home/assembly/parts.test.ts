import { FURNITURE, assemblySteps } from '@the-simsis/game-config';
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import type { DetailLevel } from '../../../settings/GraphicsConfig';
import { boundsOf, triangleCount, type SlotGeometries } from '../../mall/geometryKit';
import { PieceLibrary, disposeHomeGeometries } from '../homeGeometry';
import { disposeSteps, furnitureSteps, type FurnitureStep } from './parts';

const IN_PARTS = FURNITURE.filter((piece) => assemblySteps(piece) > 0);

/** The box around every part in its place. */
function builtBox(steps: readonly FurnitureStep[]): THREE.Box3 {
  const box = new THREE.Box3();
  for (const { part } of steps) {
    if (part) box.union(new THREE.Box3().setFromCenterAndSize(part.centre, part.size));
  }
  return box;
}

describe('the parts of a piece of furniture', () => {
  for (const detail of ['low', 'high'] satisfies DetailLevel[]) {
    it(`are as many as its steps, and each one can be seen (${detail})`, () => {
      for (const piece of IN_PARTS) {
        const steps = furnitureSteps(piece, detail);
        expect(steps.length, piece.sku).toBe(assemblySteps(piece));
        steps.forEach(({ how, part }, index) => {
          if (how.turnsOver) expect(part).toBeNull();
          else expect(triangleCount(part!.geometries), `${piece.sku} ${index}`).toBeGreaterThan(0);
        });
        disposeSteps(steps);
      }
    });
  }

  it('together are the piece as the home draws it', () => {
    const library = new PieceLibrary('low');
    for (const piece of IN_PARTS) {
      const whole = library.single(piece);
      const expected = boundsOf(whole as SlotGeometries);
      const steps = furnitureSteps(piece, 'low');
      const built = builtBox(steps);
      expect(built.min.distanceTo(expected.min), piece.sku).toBeLessThan(0.001);
      expect(built.max.distanceTo(expected.max), piece.sku).toBeLessThan(0.001);
      disposeSteps(steps);
      disposeHomeGeometries(whole);
    }
    library.dispose();
  });

  it('are turned over once at most', () => {
    for (const piece of IN_PARTS) {
      const steps = furnitureSteps(piece, 'low');
      const turns = steps.filter(({ how }) => how.turnsOver);
      expect(turns.length, piece.sku).toBeLessThanOrEqual(1);
      disposeSteps(steps);
    }
  });
});
