import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { REQUESTS, stageFor, type Request } from './stage.testutil';

type Stage = ReturnType<typeof stageFor>;

const visible = (root: THREE.Object3D): THREE.Mesh[] => {
  const found: THREE.Mesh[] = [];
  root.traverseVisible((object) => {
    if (object instanceof THREE.Mesh) found.push(object);
  });
  return found;
};

describe('somebody who uses the furniture', () => {
  it.each(REQUESTS)('%s: every moment is right, and nothing jumps', (_name, request) => {
    const stage = stageFor(request);
    let last = stage.update(0).position;
    for (let seconds = 0; seconds <= stage.seconds; seconds += 0.1) {
      const { position, heading, work } = stage.update(seconds);
      const numbers = [position.x, position.z, heading, work?.lean ?? 0, work?.crouch ?? 0];
      for (const hand of [work?.left, work?.right]) {
        if (hand) numbers.push(...hand.wrist.toArray(), ...hand.fingers.toArray());
      }
      expect(numbers.every(Number.isFinite), `${seconds}`).toBe(true);
      const moved = Math.hypot(position.x - last.x, position.z - last.z);
      expect(moved, `${seconds}`).toBeLessThan(0.75);
      last = position;
      stage.group.updateMatrixWorld(true);
      for (const { matrixWorld } of visible(stage.group)) {
        expect(matrixWorld.elements.every(Number.isFinite), `${seconds}`).toBe(true);
      }
    }
    stage.dispose();
    expect(stage.group.parent).toBeNull();
  });

  it('shows the same at a moment whichever way it got there', () => {
    const request: Request = { kind: 'cook', recipeId: 'vegetable-lasagna', servings: 2 };
    const places = (stage: Stage, seconds: number) => {
      stage.update(seconds);
      return visible(stage.group).map((mesh) => {
        mesh.updateWorldMatrix(true, false);
        return new THREE.Vector3().setFromMatrixPosition(mesh.matrixWorld).toArray();
      });
    };
    const stage = stageFor(request);
    const at = places(stage, 40);
    places(stage, 12);
    expect(places(stage, 40)).toEqual(at);
  });

  it('goes on from a step with everything where the ones before left it', () => {
    const request: Request = { kind: 'cook', recipeId: 'roast-chicken', servings: 4 };
    const from = { x: 3.5, z: -1.75 };
    // The cutting begins: the walk is from where they are now, and not from the last place.
    const stage = stageFor(request, 17);
    expect(stage.update(17).position).toEqual(from);
    expect(visible(stage.group).length).toBeGreaterThan(10);
  });

  it('opens the wardrobe and closes it again', () => {
    const stage = stageFor({ kind: 'dress', itemId: 'house-wardrobe' });
    const width = () => {
      stage.group.updateMatrixWorld(true);
      const size = new THREE.Box3().setFromObject(stage.group).getSize(new THREE.Vector3());
      return Math.max(size.x, size.z);
    };
    stage.update(0);
    const closed = width();
    stage.update(stage.seconds);
    expect(width()).toBeGreaterThan(closed + 0.2);
    expect(stage.close(0.1).isDone).toBe(false);
    expect(stage.close(5).isDone).toBe(true);
    expect(width()).toBeCloseTo(closed, 5);
  });
});
