import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { createArmRig, createHandTarget } from './armRig';
import { dropArms, loadRig } from './rig.testutil';
import { createWorkLayer, type WorkPose } from './workLayer';

const BODIES = ['male.glb', 'female.glb'] as const;

function setup(file: string) {
  const outer = loadRig(file);
  const scene = outer.children[0]!;
  // As in the game: the body goes down inside the object that places the character.
  const anchor = new THREE.Group();
  anchor.position.set(2, 0, -1);
  anchor.rotation.y = 0.7;
  anchor.add(outer);
  const rig = createArmRig(scene)!;
  const layer = createWorkLayer(scene, rig);
  dropArms(scene);
  const place = (name: string) => {
    anchor.updateMatrixWorld(true);
    const point = scene.getObjectByName(`mixamorig${name}`)!.getWorldPosition(new THREE.Vector3());
    return anchor.worldToLocal(point);
  };
  /** `frames` of a thirtieth of a second. */
  const run = (pose: WorkPose | null, frames = 60) => {
    for (let frame = 0; frame < frames; frame += 1) {
      layer.restore();
      rig.restore();
      outer.position.y = -layer.advance(pose, 1 / 30);
      layer.apply(anchor);
    }
  };
  return { place, run };
}

const hand = (x: number, y: number, z: number) => {
  const target = createHandTarget();
  target.wrist.set(x, y, z);
  return target;
};

describe.each(BODIES)('working with the hands (%s)', (file) => {
  it('takes both hands to where they are told', () => {
    const { place, run } = setup(file);
    run({ left: hand(0.2, 1.1, 0.35), right: hand(-0.2, 1.1, 0.35), lean: 0, crouch: 0 });
    expect(place('LeftHand').distanceTo(new THREE.Vector3(0.2, 1.1, 0.35))).toBeLessThan(0.02);
    expect(place('RightHand').distanceTo(new THREE.Vector3(-0.2, 1.1, 0.35))).toBeLessThan(0.02);
  });

  it('crouches with the feet where they were', () => {
    const { place, run } = setup(file);
    const before = { hips: place('Hips'), foot: place('LeftFoot'), knee: place('LeftLeg') };
    run({ left: hand(0.2, 0.4, 0.5), right: null, lean: 0.6, crouch: 0.4 });
    expect(before.hips.y - place('Hips').y).toBeCloseTo(0.4, 1);
    expect(place('LeftFoot').distanceTo(before.foot)).toBeLessThan(0.03);
    // The knees go forward, not back.
    expect(place('LeftLeg').z).toBeGreaterThan(before.knee.z + 0.1);
  });

  it('leaves the body as the clip has it once it is over', () => {
    const { place, run } = setup(file);
    const bones = ['LeftHand', 'RightHand', 'Head', 'Hips', 'LeftLeg', 'RightFoot'];
    const before = bones.map(place);
    run({ left: hand(0.2, 0.4, 0.5), right: hand(-0.2, 0.4, 0.5), lean: 0.6, crouch: 0.4 });
    run(null, 120);
    bones.map(place).forEach((point, index) => {
      expect(point.distanceTo(before[index]!), bones[index]).toBeLessThan(0.01);
    });
  });
});
