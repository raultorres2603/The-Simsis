import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import {
  applyHandToMouth,
  applyLyingTransform,
  findRightArmChain,
  handToMouthWeight,
  isLyingAction,
  lyingProgress,
  lyingQuaternion,
} from './proceduralPose';

describe('procedural lying pose (TASK-055)', () => {
  it('lies only for sleep', () => {
    expect(isLyingAction('sleep')).toBe(true);
    expect(isLyingAction('sit')).toBe(false);
    expect(isLyingAction('eat')).toBe(false);
    expect(isLyingAction(null)).toBe(false);
  });

  it('follows the enter/exit vertical progress and holds flat while asleep', () => {
    expect(lyingProgress('sitDown', 'sleep', 0, true)).toBe(0);
    expect(lyingProgress('sitDown', 'sleep', 1, true)).toBe(1);
    expect(lyingProgress('sitDown', 'sleep', 0.5, true)).toBeCloseTo(0.5);
    expect(lyingProgress('sitting', 'sleep', 0, true)).toBe(1);
    expect(lyingProgress('standUp', 'sleep', 1, false)).toBe(0);
    expect(lyingProgress('sitting', 'sit', 0, true)).toBe(0);
    expect(lyingProgress('none', 'sleep', 1, false)).toBe(0);
    expect(lyingProgress('sitDown', 'sleep', Number.NaN, true)).toBe(0);
  });

  it('lays the body face up with the head towards -X, pivoting at the hip', () => {
    const target = new THREE.Group();
    applyLyingTransform(target, 1, 1, 0.3);
    expect(target.quaternion.angleTo(lyingQuaternion())).toBeLessThan(1e-6);
    const up = new THREE.Vector3(0, 1, 0).applyQuaternion(target.quaternion);
    expect(up.x).toBeCloseTo(-1);
    const forward = new THREE.Vector3(0, 0, 1).applyQuaternion(target.quaternion);
    expect(forward.y).toBeCloseTo(1);
    // The hip joint stays where it was, slid by the inset towards -Z.
    const hip = new THREE.Vector3(0, 1, 0).applyQuaternion(target.quaternion).add(target.position);
    expect(hip.x).toBeCloseTo(0);
    expect(hip.y).toBeCloseTo(1);
    expect(hip.z).toBeCloseTo(-0.3);
  });

  it('only turns a licensed lying clip so its head (-Z) points to the headboard (-X)', () => {
    const target = new THREE.Group();
    applyLyingTransform(target, 1, 1, 0.3, 'yaw');
    // The clip lays the Hip down with the head towards local -Z and the face up.
    const head = new THREE.Vector3(0, 0, -1).applyQuaternion(target.quaternion);
    expect(head.x).toBeCloseTo(-1);
    expect(head.z).toBeCloseTo(0);
    const faceUp = new THREE.Vector3(0, 1, 0).applyQuaternion(target.quaternion);
    expect(faceUp.y).toBeCloseTo(1);
    // A turn about Y keeps the hip joint in place apart from the inset slide.
    const hip = new THREE.Vector3(0, 1, 0).applyQuaternion(target.quaternion).add(target.position);
    expect(hip.x).toBeCloseTo(0);
    expect(hip.y).toBeCloseTo(1);
    expect(hip.z).toBeCloseTo(-0.3);
  });

  it('resets to identity at zero and ignores non-finite input', () => {
    const target = new THREE.Group();
    applyLyingTransform(target, 1, 1, 0.3);
    applyLyingTransform(target, 0, 1, 0.3);
    expect(target.position.lengthSq()).toBe(0);
    expect(target.quaternion.equals(new THREE.Quaternion())).toBe(true);
    applyLyingTransform(target, Number.NaN, Number.POSITIVE_INFINITY, Number.NaN);
    expect(target.position.lengthSq()).toBe(0);
  });
});

describe('hand-to-mouth gesture (TASK-055)', () => {
  it('raises, holds and lowers inside the duration', () => {
    expect(handToMouthWeight(0, 2600)).toBe(0);
    expect(handToMouthWeight(325, 2600)).toBeCloseTo(0.5);
    expect(handToMouthWeight(1300, 2600)).toBe(1);
    expect(handToMouthWeight(2600, 2600)).toBe(0);
    expect(handToMouthWeight(-5, 2600)).toBe(0);
    expect(handToMouthWeight(100, 0)).toBe(0);
    expect(handToMouthWeight(Number.NaN, 2600)).toBe(0);
  });

  function rig() {
    const root = new THREE.Group();
    const spine = new THREE.Bone();
    spine.name = 'mixamorigSpine';
    spine.position.set(0, 1, 0);
    const head = new THREE.Bone();
    head.name = 'mixamorigHead';
    head.position.set(0, 0.6, 0);
    const arm = new THREE.Bone();
    arm.name = 'mixamorigRightArm';
    arm.position.set(-0.2, 0.45, 0);
    const forearm = new THREE.Bone();
    forearm.name = 'mixamorigRightForeArm';
    forearm.position.set(0, -0.28, 0);
    const hand = new THREE.Bone();
    hand.name = 'mixamorigRightHand';
    hand.position.set(0, -0.25, 0);
    root.add(spine);
    spine.add(head, arm);
    arm.add(forearm);
    forearm.add(hand);
    root.updateMatrixWorld(true);
    return { root, hand, head };
  }

  it('finds the right arm chain and brings the hand towards the mouth', () => {
    const { root, hand, head } = rig();
    const chain = findRightArmChain(root);
    expect(chain).not.toBeNull();
    const headWorld = head.getWorldPosition(new THREE.Vector3());
    const before = hand.getWorldPosition(new THREE.Vector3()).distanceTo(headWorld);
    applyHandToMouth(root, chain!, 1);
    root.updateMatrixWorld(true);
    const after = hand.getWorldPosition(new THREE.Vector3()).distanceTo(headWorld);
    expect(after).toBeLessThan(before);
  });

  it('returns null for a rig without the arm bones', () => {
    expect(findRightArmChain(new THREE.Group())).toBeNull();
  });
});
