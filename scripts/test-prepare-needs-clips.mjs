#!/usr/bin/env node
/** Offline tests for the pure keyframe helpers of `prepare-needs-clips.mjs` (TASK-055). */

import assert from 'node:assert/strict';
import test from 'node:test';
import {
  NEEDS_CLIPS,
  mirrorBoneName,
  mirrorQuaternion,
  reverseKeys,
  trimKeys,
} from './prepare-needs-clips.mjs';

const close = (actual, expected, epsilon = 1e-9) =>
  actual.forEach((value, index) =>
    assert.ok(Math.abs(value - expected[index]) < epsilon, `${actual} != ${expected}`),
  );

test('mirrors bone names between sides and keeps centre bones', () => {
  assert.equal(mirrorBoneName('mixamorig:LeftHand'), 'mixamorig:RightHand');
  assert.equal(mirrorBoneName('mixamorig:RightForeArm'), 'mixamorig:LeftForeArm');
  assert.equal(
    mirrorBoneName('mixamorig:LeftArm_$AssimpFbx$_Rotation'),
    'mixamorig:RightArm_$AssimpFbx$_Rotation',
  );
  assert.equal(mirrorBoneName('mixamorig:Spine1'), 'mixamorig:Spine1');
});

test('mirrors a rotation across the X = 0 plane and is its own inverse', () => {
  const q = [0.1, 0.2, 0.3, Math.sqrt(1 - 0.14)];
  assert.deepEqual(mirrorQuaternion(q), [0.1, -0.2, -0.3, q[3]]);
  assert.deepEqual(mirrorQuaternion(mirrorQuaternion(q)), q);
});

test('trims to a window, interpolates the edges, and starts at zero', () => {
  const times = [0, 1, 2, 3];
  const values = [0, 10, 20, 30];
  const { times: t, values: v } = trimKeys(times, values, 1, 0.5, 2.5);
  close(t, [0, 0.5, 1.5, 2]);
  close(v, [5, 10, 20, 25]);
});

test('trims quaternions along the short arc and keeps them unit length', () => {
  const half = Math.SQRT1_2;
  // Second key is the same rotation written with the opposite sign.
  const values = [0, 0, 0, 1, -0, -half, -0, -half];
  const { values: v } = trimKeys([0, 1], values, 4, 0.5, 1);
  const first = v.slice(0, 4);
  assert.ok(Math.abs(Math.hypot(...first) - 1) < 1e-9);
  // Halfway from identity to +90° about Y is +45° about Y.
  close(first, [0, Math.sin(Math.PI / 8), 0, Math.cos(Math.PI / 8)], 1e-2);
});

test('rejects an empty trim window', () => {
  assert.throws(() => trimKeys([0, 1], [0, 1], 1, 1, 1), /invalid trim window/);
});

test('reverses keys so the last pose plays first', () => {
  const { times, values } = reverseKeys([0, 1, 3], [1, 2, 3, 4, 5, 6], 2, 3);
  close(times, [0, 2, 3]);
  close(values, [5, 6, 3, 4, 1, 2]);
});

test('ships one clip per runtime role with unique outputs', () => {
  const roles = NEEDS_CLIPS.map((spec) => spec.clip);
  assert.deepEqual(roles, ['Drink', 'SittingDrink', 'Sleeping', 'LieDown', 'WakeUp']);
  assert.equal(new Set(NEEDS_CLIPS.map((spec) => spec.out)).size, NEEDS_CLIPS.length);
});
