import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import {
  applyLyingTransform,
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
