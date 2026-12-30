import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import type { BodyRig, RigBone } from '../wardrobe/bodyRig';
import { crouchOf } from './crouch';

/** Two legs whose knees are bent by these degrees, seen from the side. */
function legs(left: number, right: number): BodyRig {
  const bones: THREE.Bone[] = [];
  const boneIndex = new Map<RigBone, number>();
  const add = (name: RigBone, y: number, z: number) => {
    const bone = new THREE.Bone();
    bone.matrixWorld.makeTranslation(0, y, z);
    boneIndex.set(name, bones.push(bone) - 1);
  };
  for (const [side, bend] of [
    ['Left', left],
    ['Right', right],
  ] as const) {
    const turn = THREE.MathUtils.degToRad(bend);
    add(`${side}UpLeg`, 0.9, 0);
    add(`${side}Leg`, 0.5, 0);
    add(`${side}Foot`, 0.5 - Math.cos(turn) * 0.4, -Math.sin(turn) * 0.4);
  }
  return { skeleton: { bones }, boneIndex } as unknown as BodyRig;
}

describe('crouch', () => {
  it.each([
    ['standing', 0, 0],
    ['seated', 90, 85],
    ['running, with one heel up', 130, 40],
  ])('leaves the cloth free when %s', (_, left, right) => {
    expect(crouchOf(legs(left, right))).toBe(0);
  });

  it('takes the cloth to the bones with both knees folded, without a jump', () => {
    const steps = [95, 100, 105, 110, 115, 120].map((bend) => crouchOf(legs(bend, bend)));
    expect(steps[0]).toBe(0);
    expect(steps.at(-1)).toBe(1);
    steps.slice(1).forEach((now, i) => {
      expect(now).toBeGreaterThanOrEqual(steps[i]!);
      expect(now - steps[i]!).toBeLessThan(0.35);
    });
  });
});
