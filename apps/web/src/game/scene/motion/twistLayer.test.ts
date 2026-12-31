import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { splitTwist, createTwistRig } from '../../makehuman/twistWeights';
import { loadRig } from '../rig.testutil';
import { createTwistLayer, twistAngle } from './twistLayer';

describe('twist joints', () => {
  it('turn part of the way with the hand and leave the rest of the arm alone', () => {
    const outer = loadRig('male.glb');
    const layer = createTwistLayer(outer)!;
    const hand = outer.getObjectByName('mixamorigLeftHand')!;
    const twist = outer.getObjectByName('mixamorigLeftForeArmTwist')!;
    const along = hand.position.clone().normalize();
    layer.apply();
    expect(twist.quaternion.angleTo(new THREE.Quaternion())).toBeCloseTo(0, 4);
    hand.quaternion.premultiply(new THREE.Quaternion().setFromAxisAngle(along, 1));
    layer.apply();
    expect(twistAngle(twist.quaternion, along)).toBeCloseTo(0.6, 3);
  });

  it('needs the joints', () => {
    expect(createTwistLayer(new THREE.Group())).toBeNull();
  });
});

describe('the share of the skin that twists', () => {
  const names = ['LeftForeArm', 'LeftHand', 'LeftForeArmTwist', 'Spine'];
  const points: Record<string, [number, number, number]> = {
    LeftForeArm: [0, 0, 0],
    LeftHand: [10, 0, 0],
  };
  const rig = createTwistRig(names, (name) => points[name]);

  it('grows from the elbow to the wrist and keeps the total', () => {
    const shareAt = (x: number) => {
      const [joints, weights] = [
        [0, 3, 0, 0],
        [0.8, 0.2, 0, 0],
      ];
      splitTwist(rig, [x, 1, 0], joints, weights);
      expect(weights.reduce((sum, weight) => sum + weight, 0)).toBeCloseTo(1);
      return joints.reduce((sum, joint, k) => sum + (joint === 2 ? weights[k]! : 0), 0);
    };
    expect(shareAt(0)).toBe(0);
    expect(shareAt(5)).toBeGreaterThan(0.2);
    expect(shareAt(10)).toBeCloseTo(0.8);
  });

  it('keeps the total of a vertex that already has four bones', () => {
    const [joints, weights] = [
      [0, 3, 1, 4],
      [0.4, 0.3, 0.2, 0.1],
    ];
    splitTwist(rig, [6, 0, 0], joints, weights);
    expect(joints).toContain(2);
    expect(weights.reduce((sum, weight) => sum + weight, 0)).toBeCloseTo(1);
  });

  it('leaves the skin behind the shoulder to the collarbone and not to the arm', () => {
    const arm = createTwistRig(['LeftShoulder', 'LeftArm', 'LeftArmTwist', 'Spine2'], (name) =>
      name === 'LeftArm' ? [0, 0, 0] : name === 'LeftForeArm' ? [10, 0, 0] : undefined,
    );
    const shares = (x: number) => {
      const [joints, weights] = [
        [1, 3, 0, 0],
        [0.7, 0.3, 0, 0],
      ];
      splitTwist(arm, [x, 1, 0], joints, weights);
      const of = (joint: number) =>
        joints.reduce((sum, other, k) => sum + (other === joint ? weights[k]! : 0), 0);
      return { collar: of(0), arm: of(1) + of(2), spine: of(3) };
    };
    expect(shares(-4).arm).toBeCloseTo(0);
    expect(shares(-4).collar).toBeCloseTo(0.7);
    expect(shares(0).arm).toBeCloseTo(0.5);
    expect(shares(4)).toEqual({ collar: 0, arm: 0.7, spine: 0.3 });
  });
});
