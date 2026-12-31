import * as THREE from 'three';
import { expect, it } from 'vitest';
import { limitHip, limitShoulder } from './jointLimits';

const down = new THREE.Vector3(0, -1, 0);
const front = new THREE.Vector3(0, 0, 1);
const frame = new THREE.Quaternion().setFromEuler(new THREE.Euler(0.7, -0.5, 1.2));
const degrees = THREE.MathUtils.radToDeg;

it('bounds swing and twist together on both sides of a tilted chest', () => {
  for (const sign of [-1, 1]) {
    for (let i = 0; i < 180; i++) {
      const arm = new THREE.Vector3(Math.cos(i), Math.sin(i * 3), Math.sin(i)).normalize();
      const fore = arm.clone().cross(down).normalize();
      limitShoulder(frame, arm.applyQuaternion(frame), fore.applyQuaternion(frame), sign);
      arm.applyQuaternion(frame.clone().invert());
      fore.applyQuaternion(frame.clone().invert());
      const swing = degrees(arm.angleTo(down));
      expect(swing).toBeLessThanOrEqual(160.001);
      expect((-arm.z * swing) / Math.hypot(arm.x, arm.z)).toBeLessThanOrEqual(50.001);
      expect(degrees(arm.angleTo(fore))).toBeCloseTo(90);
      const neutral = front
        .clone()
        .applyQuaternion(new THREE.Quaternion().setFromUnitVectors(down, arm));
      const twist =
        sign * degrees(Math.atan2(neutral.clone().cross(fore).dot(arm), neutral.dot(fore)));
      expect(twist).toBeGreaterThanOrEqual(-80.001);
      expect(twist).toBeLessThanOrEqual(70.001);
    }
  }
});

it('leaves an arm over the head when it goes a little behind it', () => {
  const still = new THREE.Quaternion();
  const arm = new THREE.Vector3(0.1, 0.83, -0.55).normalize();
  const fore = new THREE.Vector3(0, 0.5, 1).normalize();
  limitShoulder(still, arm, fore, 1);
  expect(degrees(arm.angleTo(down))).toBeGreaterThan(140);
  expect(arm.x).toBeGreaterThan(0);
});

it('limits hip extension and abduction in pelvis space without opening the knee', () => {
  const thigh = new THREE.Vector3(1, 0, -0.5).normalize().applyQuaternion(frame);
  const shin = down.clone().applyQuaternion(frame);
  limitHip(frame, thigh, shin);
  expect(degrees(thigh.angleTo(shin))).toBeCloseTo(90);
  thigh.applyQuaternion(frame.clone().invert());
  expect(degrees(Math.asin(thigh.x))).toBeCloseTo(40);
  expect(degrees(Math.atan2(thigh.z, -thigh.y))).toBeCloseTo(-20);
});
