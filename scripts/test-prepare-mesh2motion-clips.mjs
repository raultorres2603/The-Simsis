#!/usr/bin/env node
/** Offline tests for the pure helpers of `prepare-mesh2motion-clips.mjs`. */

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import {
  MESH2MOTION_CLIPS,
  dropWrappedKey,
  helperOffsets,
  loopSeamDegrees,
  multiplyMatrices,
  multiplyQuaternions,
  reduceKeys,
  runtimeBoneName,
  toRuntimeRotation,
} from './prepare-mesh2motion-clips.mjs';
import { VARIANT_SETS } from '../packages/game-config/src/characterVariants.ts';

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
    [
      ['Consume_Item', 'Eat', 'eat.glb'],
      ['Idle_Subtle', 'IdleRelaxed', 'idle-relaxed.glb'],
      ['Idle_FoldArms', 'IdleArmsFolded', 'idle-arms-folded.glb'],
      ['Idle_Listening', 'IdleHandOnHip', 'idle-hand-on-hip.glb'],
      ['Idle_ShakeOff', 'IdleShake', 'idle-shake.glb'],
      ['Idle_Talking', 'TalkingGesture', 'talking-gesture.glb'],
      ['Head_Nod', 'TalkingNod', 'talking-nod.glb'],
      ['Greeting', 'WaveGreeting', 'wave-greeting.glb'],
      ['Sitting_Talking', 'SittingChat', 'sitting-chat.glb'],
    ],
  );
});

test('drops the baked repeat of the first frame from a one-shot clip', () => {
  const trimmed = dropWrappedKey([0, 1, 2], [0, 0, 0, 1, 0, 0, 1, 0, 0, 0, 0, 1]);
  assert.deepEqual(Array.from(trimmed.times), [0, 1]);
  assert.equal(trimmed.values.length, 8);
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

test('drops rotation keys that interpolation reproduces, keeping the turns', () => {
  const q = (degrees) => axisAngle([0, 0, 1], degrees);
  // A steady turn to 20°, then back: only the ends and the corner matter.
  const values = [0, 5, 10, 15, 20, 10, 0].flatMap(q);
  const reduced = reduceKeys([0, 1, 2, 3, 4, 5, 6], values);
  assert.deepEqual(reduced.times, [0, 4, 6]);
  assert.equal(reduced.values.length, 12);
  assert.deepEqual(reduceKeys([0, 1, 2], [q(0), q(0), q(0)].flat()).times, [0, 2]);
});

/** Closest a hand gets to the head over a shipped clip on Kate, in shoulder widths. */
async function closestHandToHead(clipFile) {
  const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
  const read = (file) =>
    io.read(fileURLToPath(new URL(`../apps/web/public/assets/models/${file}`, import.meta.url)));
  const rig = (await read('characters/kate.glb')).getRoot().listNodes();
  const [clip] = (await read(`animations/${clipFile}`)).getRoot().listAnimations();
  const tracks = clip.listChannels().map((channel) => {
    const sampler = channel.getSampler();
    return [channel.getTargetNode().getName(), sampler.getInput(), sampler.getOutput()];
  });
  const rotate = (q, v) => {
    const inverse = [-q[0], -q[1], -q[2], q[3]];
    return multiplyQuaternions(multiplyQuaternions(q, [...v, 0]), inverse).slice(0, 3);
  };
  const times = new Set(tracks.flatMap(([, input]) => Array.from(input.getArray())));
  let closest = Infinity;
  for (const time of times) {
    // Nearest earlier key is precise enough for a distance check.
    const pose = new Map(
      tracks.map(([bone, input, output]) => {
        const keys = Array.from(input.getArray());
        const key = Math.max(
          0,
          keys.findLastIndex((value) => value <= time),
        );
        const q = output.getElement(key, []);
        const length = Math.hypot(...q);
        return [bone, q.map((value) => value / length)];
      }),
    );
    const world = (node) => {
      const parent = node.getParentNode();
      const rotation = pose.get(node.getName()) ?? node.getRotation();
      if (!parent) return { q: rotation, p: node.getTranslation(), s: node.getScale() };
      const base = world(parent);
      const offset = rotate(
        base.q,
        node.getTranslation().map((value, i) => value * base.s[i]),
      );
      return {
        q: multiplyQuaternions(base.q, rotation),
        p: base.p.map((value, i) => value + offset[i]),
        s: node.getScale().map((value, i) => value * base.s[i]),
      };
    };
    const at = (bone) => world(rig.find((node) => node.getName() === `mixamorig:${bone}`)).p;
    const distance = (a, b) => Math.hypot(...a.map((value, i) => value - b[i]));
    const width = distance(at('LeftArm'), at('RightArm'));
    for (const hand of ['LeftHand', 'RightHand']) {
      closest = Math.min(closest, distance(at(hand), at('Head')) / width);
    }
  }
  return closest;
}

test('the eating clip brings a hand to the mouth', async () => {
  const closest = await closestHandToHead('eat.glb');
  assert.ok(closest < 0.8, `closest hand is ${closest.toFixed(2)} shoulder widths from the head`);
});

/**
 * Lying postures are bone offsets over the sleeping clip. A wrong offset lifts a leg into the air,
 * so knees and feet must stay near the hips' height (the mattress plane) on both rigs.
 */
test('every sleeping posture keeps knees and feet on the mattress', async () => {
  const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
  const read = (file) =>
    io.read(fileURLToPath(new URL(`../apps/web/public/assets/models/${file}`, import.meta.url)));
  const [sleeping] = (await read('animations/sleeping.glb')).getRoot().listAnimations();
  const pose = new Map(
    sleeping
      .listChannels()
      .filter((channel) => channel.getTargetPath() === 'rotation')
      .map((channel) => [
        channel.getTargetNode().getName(),
        channel.getSampler().getOutput().getElement(0, []),
      ]),
  );
  const inverse = ([x, y, z, w]) => [-x, -y, -z, w];
  const rotate = (q, v) =>
    multiplyQuaternions(multiplyQuaternions(q, [...v, 0]), inverse(q)).slice(0, 3);
  // Degrees to a quaternion, XYZ order, as three.js builds the offset.
  const fromEuler = ([x, y, z]) =>
    multiplyQuaternions(
      multiplyQuaternions(axisAngle([1, 0, 0], x), axisAngle([0, 1, 0], y)),
      axisAngle([0, 0, 1], z),
    );

  for (const who of ['kate', 'remy']) {
    const rig = (await read(`characters/${who}.glb`)).getRoot().listNodes();
    const bone = (name) => rig.find((node) => node.getName() === `mixamorig:${name}`);
    for (const variant of VARIANT_SETS.sleeping.variants) {
      const world = (node) => {
        const parent = node.getParentNode();
        const name = node.getName();
        let rotation = pose.get(name) ?? node.getRotation();
        const offset = variant.bones?.[name.replace('mixamorig:', '')];
        if (offset) {
          let rest = [0, 0, 0, 1];
          for (let p = parent; p; p = p.getParentNode()) {
            rest = multiplyQuaternions(p.getRotation(), rest);
          }
          rotation = multiplyQuaternions(
            multiplyQuaternions(multiplyQuaternions(inverse(rest), fromEuler(offset)), rest),
            rotation,
          );
        }
        if (!parent) return { q: rotation, p: node.getTranslation(), s: node.getScale() };
        const base = world(parent);
        const moved = rotate(
          base.q,
          node.getTranslation().map((value, i) => value * base.s[i]),
        );
        return {
          q: multiplyQuaternions(base.q, rotation),
          p: base.p.map((value, i) => value + moved[i]),
          s: node.getScale().map((value, i) => value * base.s[i]),
        };
      };
      const at = (name) => world(bone(name)).p;
      const hips = at('Hips');
      const width = Math.hypot(...at('LeftArm').map((value, i) => value - at('RightArm')[i]));
      for (const name of ['LeftLeg', 'RightLeg', 'LeftFoot', 'RightFoot']) {
        const height = (at(name)[1] - hips[1]) / width;
        assert.ok(
          Math.abs(height) < 0.5,
          `${who} ${variant.id}: ${name} is ${height.toFixed(2)} shoulder widths off the hips`,
        );
      }
    }
  }
});
