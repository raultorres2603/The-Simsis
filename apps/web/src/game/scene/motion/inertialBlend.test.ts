import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { createInertialBlend } from './inertialBlend';

const FRAME = 1 / 30;
const UP = new THREE.Vector3(0, 1, 0);

/** One bone that a "clip" turns to `angleOf(frame)`; the clip changes at frame 10. */
function play(angleOf: (frame: number) => number, frames = 40): number[] {
  const bone = new THREE.Bone();
  const blend = createInertialBlend([bone], null);
  return Array.from({ length: frames }, (_, frame) => {
    blend.restore();
    bone.quaternion.setFromAxisAngle(UP, angleOf(frame));
    blend.apply(frame === 10, FRAME);
    return 2 * Math.atan2(bone.quaternion.y, bone.quaternion.w);
  });
}

describe('the blend between two motions', () => {
  it('goes from one pose to another without a jump and arrives', () => {
    const shown = play((frame) => (frame < 10 ? 0 : 1));
    expect(shown[9]).toBe(0);
    expect(shown[10]).toBeLessThan(0.35);
    const steps = shown.slice(1).map((value, i) => Math.abs(value - shown[i]!));
    expect(Math.max(...steps)).toBeLessThan(0.35);
    expect(shown.at(-1)).toBeCloseTo(1, 3);
  });

  it('leaves a motion that does not change exactly as it is', () => {
    const angle = (frame: number) => Math.sin(frame / 5);
    play(angle, 10).forEach((value, frame) => expect(value).toBeCloseTo(angle(frame), 6));
  });

  it('gives the clip its pose back', () => {
    const bone = new THREE.Bone();
    const blend = createInertialBlend([bone], null);
    for (let i = 0; i < 3; i += 1) blend.apply(false, FRAME);
    bone.quaternion.setFromAxisAngle(UP, 1);
    blend.apply(true, FRAME);
    expect(bone.quaternion.angleTo(new THREE.Quaternion())).toBeLessThan(0.5);
    blend.restore();
    expect(bone.quaternion.angleTo(new THREE.Quaternion())).toBeCloseTo(1);
  });
});
