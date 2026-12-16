import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { completeWithPose, composeSeatedEatClip } from './characterAnimation';
import { createPoseLayer, createVariantPicker } from './variantLayer';

function rig() {
  const root = new THREE.Group();
  const spine = new THREE.Bone();
  spine.name = 'mixamorigSpine';
  root.add(spine);
  return { root, spine };
}

describe('variant picker (TASK-057)', () => {
  it('returns the same slot and variant for the same key and time', () => {
    const first = createVariantPicker('npc:ana')('idle', 1234);
    const second = createVariantPicker('npc:ana')('idle', 1234);
    expect(second.slot).toBe(first.slot);
    expect(second.variant.id).toBe(first.variant.id);
  });
});

describe('pose layer (TASK-057)', () => {
  it('blends an offset in and restores the clip pose before the next mixer update', () => {
    const { root, spine } = rig();
    const layer = createPoseLayer(root);

    layer.apply({ Spine: [20, 0, 0] }, undefined, 0.2, 1);
    expect(spine.quaternion.angleTo(new THREE.Quaternion())).toBeCloseTo(
      THREE.MathUtils.degToRad(20),
      2,
    );

    layer.restore();
    expect(spine.quaternion.angleTo(new THREE.Quaternion())).toBeCloseTo(0);
  });

  it('releases the offset when the pose ends', () => {
    const { root, spine } = rig();
    const layer = createPoseLayer(root);
    layer.apply({ Spine: [20, 0, 0] }, undefined, 0.2, 1);
    layer.restore();

    layer.apply(undefined, undefined, 0.2, 2);

    expect(spine.quaternion.angleTo(new THREE.Quaternion())).toBeCloseTo(0, 2);
  });
});

describe('composeSeatedEatClip (TASK-057)', () => {
  const track = (name: string, last: number) =>
    new THREE.QuaternionKeyframeTrack(name, [0, 1], [0, 0, 0, 1, 0, 0, last, 1]);

  it('takes the arms from eating and holds the legs in the sitting pose', () => {
    const sitting = new THREE.AnimationClip('Sitting', 4, [
      track('mixamorigLeftUpLeg.quaternion', 0.5),
      track('mixamorigRightArm.quaternion', 0.5),
    ]);
    const eat = new THREE.AnimationClip('Eat', 2, [
      track('mixamorigLeftUpLeg.quaternion', 0.9),
      track('mixamorigRightArm.quaternion', 0.9),
    ]);

    const clip = composeSeatedEatClip(sitting, eat);

    expect(clip.duration).toBe(2);
    expect(clip.tracks).toHaveLength(2);
    const values = (name: string) => Array.from(clip.tracks.find((t) => t.name === name)!.values);
    expect(values('mixamorigRightArm.quaternion')[6]).toBeCloseTo(0.9);
    expect(values('mixamorigLeftUpLeg.quaternion')).toEqual([0, 0, 0, 1, 0, 0, 0, 1]);
  });

  it('drops the sitting helper track of a bone that eating moves, so it is not turned twice', () => {
    const sitting = new THREE.AnimationClip('Sitting', 4, [
      track('mixamorigRightArm_$AssimpFbx$_Rotation.quaternion', 0.5),
    ]);
    const eat = new THREE.AnimationClip('Eat', 2, [track('mixamorigRightArm.quaternion', 0.9)]);

    const clip = composeSeatedEatClip(sitting, eat);

    expect(clip.tracks.map((t) => t.name)).toEqual(['mixamorigRightArm.quaternion']);
  });
});

describe('completeWithPose (TASK-057)', () => {
  it('holds the bones a compact clip does not move at the first key of the pose', () => {
    const clip = new THREE.AnimationClip('IdleShake', 2, [
      new THREE.QuaternionKeyframeTrack('a.quaternion', [0, 2], [0, 0, 0, 1, 0, 0, 0, 1]),
    ]);
    const pose = new THREE.AnimationClip('Idle', 1, [
      new THREE.QuaternionKeyframeTrack('a.quaternion', [0, 1], [1, 0, 0, 0, 1, 0, 0, 0]),
      new THREE.QuaternionKeyframeTrack('finger.quaternion', [0, 1], [0, 1, 0, 0, 1, 0, 0, 0]),
    ]);

    const full = completeWithPose(clip, pose);

    expect(full.tracks.map((track) => track.name)).toEqual(['a.quaternion', 'finger.quaternion']);
    expect(Array.from(full.tracks[1]!.values)).toEqual([0, 1, 0, 0, 0, 1, 0, 0]);
    expect(full.duration).toBe(2);
  });

  it('does not hold the helper node of a bone the clip moves', () => {
    const still = (name: string) =>
      new THREE.QuaternionKeyframeTrack(name, [0, 1], [0, 1, 0, 0, 0, 1, 0, 0]);
    const clip = new THREE.AnimationClip('IdleRelaxed', 2, [still('mixamorigLeftArm.quaternion')]);
    const pose = new THREE.AnimationClip('Idle', 1, [
      still('mixamorigLeftArm_$AssimpFbx$_Rotation.quaternion'),
      still('mixamorigLeftHandIndex1_$AssimpFbx$_Rotation.quaternion'),
    ]);

    expect(completeWithPose(clip, pose).tracks.map((t) => t.name)).toEqual([
      'mixamorigLeftArm.quaternion',
      'mixamorigLeftHandIndex1_$AssimpFbx$_Rotation.quaternion',
    ]);
  });
});
