#!/usr/bin/env node
/** Offline tests for the pure helpers of `prepare-mesh2motion-clips.mjs`. */

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import {
  MESH2MOTION_CLIPS,
  helperOffsets,
  loopSeamDegrees,
  multiplyMatrices,
  multiplyQuaternions,
  runtimeBoneName,
  toRuntimeRotation,
} from './prepare-mesh2motion-clips.mjs';

const close = (actual, expected, epsilon = 1e-9) =>
  actual.forEach((value, index) =>
    assert.ok(Math.abs(value - expected[index]) < epsilon, `${actual} != ${expected}`),
  );

/** Same rotation regardless of quaternion sign. */
const sameRotation = (a, b) => {
  const dot = a.reduce((sum, v, i) => sum + v * b[i], 0);
  assert.ok(Math.abs(Math.abs(dot) - 1) < 1e-9, `${a} != ${b}`);
};

const axisAngle = ([x, y, z], degrees) => {
  const half = (degrees * Math.PI) / 360;
  return [x * Math.sin(half), y * Math.sin(half), z * Math.sin(half), Math.cos(half)];
};

test('restores the runtime mixamorig: names and keeps other names', () => {
  assert.equal(runtimeBoneName('mixamorigLeftArm'), 'mixamorig:LeftArm');
  assert.equal(runtimeBoneName('mixamorig:Hips'), 'mixamorig:Hips');
  assert.equal(runtimeBoneName('root'), 'root');
});

test('multiplies quaternions as composed rotations', () => {
  const quarter = axisAngle([0, 1, 0], 90);
  close(multiplyQuaternions([0, 0, 0, 1], quarter), quarter);
  sameRotation(multiplyQuaternions(quarter, quarter), axisAngle([0, 1, 0], 180));
});

test('removes the helper rest offset: H⁻¹ · (H · q) = q', () => {
  const offset = axisAngle([0.6, 0, 0.8], 22);
  const local = axisAngle([1, 0, 0], 35);
  sameRotation(toRuntimeRotation(offset, multiplyQuaternions(offset, local)), local);
  // Bones without helpers pass through (normalized).
  close(toRuntimeRotation(undefined, [0, 0, 0, 2]), [0, 0, 0, 1]);
});

test('measures the loop seam between the first and last key', () => {
  const first = axisAngle([0, 0, 1], 0);
  const last = axisAngle([0, 0, 1], 10);
  assert.ok(Math.abs(loopSeamDegrees([...first, ...last]) - 10) < 1e-6);
  // q and -q are the same rotation: no seam.
  assert.ok(loopSeamDegrees([0, 0, 0, 1, 0, 0, 0, -1]) < 1e-6);
});

test('collects the top-down helper chain above each base bone', () => {
  const node = (name, rotation, parent = null) => ({
    getName: () => name,
    getRotation: () => rotation,
    getParentNode: () => parent,
  });
  const pre = axisAngle([0, 0, 1], 30);
  const rot = axisAngle([1, 0, 0], 15);
  const spine = node('mixamorig:Spine', [0, 0, 0, 1]);
  const translation = node('mixamorig:Arm_$AssimpFbx$_Translation', [0, 0, 0, 1], spine);
  const preRotation = node('mixamorig:Arm_$AssimpFbx$_PreRotation', pre, translation);
  const rotation = node('mixamorig:Arm_$AssimpFbx$_Rotation', rot, preRotation);
  const arm = node('mixamorig:Arm', [0, 0, 0, 1], rotation);
  const offsets = helperOffsets([spine, translation, preRotation, rotation, arm]);
  assert.deepEqual([...offsets.keys()], ['mixamorig:Arm']);
  sameRotation(offsets.get('mixamorig:Arm'), multiplyQuaternions(pre, rot));
});

test('multiplies column-major glTF matrices', () => {
  const identity = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
  const translate = (x, y, z) => [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, x, y, z, 1];
  assert.deepEqual(multiplyMatrices(identity, translate(1, 2, 3)), translate(1, 2, 3));
  assert.deepEqual(multiplyMatrices(translate(1, 0, 0), translate(0, 2, 0)), translate(1, 2, 0));
});

test('ships the Mesh2Motion clips under semantic roles only', () => {
  assert.deepEqual(
    MESH2MOTION_CLIPS.map((clip) => [clip.library, clip.clip, clip.out]),
    [['Consume', 'Eat', 'eat.glb']],
  );
});

test('composes quaternions in a · b order (order-sensitive values)', () => {
  const x90 = axisAngle([1, 0, 0], 90);
  const y90 = axisAngle([0, 1, 0], 90);
  close(multiplyQuaternions(x90, y90), [0.5, 0.5, 0.5, 0.5]);
  close(multiplyQuaternions(y90, x90), [0.5, 0.5, -0.5, 0.5]);
  // H⁻¹ · q with H = X90 and q = Y90.
  close(toRuntimeRotation(x90, y90), [-0.5, 0.5, -0.5, 0.5]);
});

test('ships eat.glb as one animation-only Eat clip with rotation channels', () => {
  const bytes = readFileSync(
    new URL('../apps/web/public/assets/models/animations/eat.glb', import.meta.url),
  );
  assert.equal(bytes.readUInt32LE(0), 0x46546c67, 'glTF binary magic');
  const jsonLength = bytes.readUInt32LE(12);
  const gltf = JSON.parse(bytes.subarray(20, 20 + jsonLength).toString('utf8'));
  for (const key of ['meshes', 'skins', 'textures', 'images', 'materials', 'cameras']) {
    assert.equal(gltf[key]?.length ?? 0, 0, `${key} must be empty`);
  }
  assert.deepEqual(gltf.extensionsRequired ?? [], []);
  assert.equal(gltf.animations.length, 1);
  const [animation] = gltf.animations;
  assert.equal(animation.name, 'Eat');
  assert.ok(animation.channels.length > 0);
  for (const channel of animation.channels) {
    assert.equal(channel.target.path, 'rotation');
    assert.match(gltf.nodes[channel.target.node].name, /^mixamorig:/);
  }
});
