// Writes animation-only GLBs on the canonical skeleton (TASK-089).
import { Document } from '@gltf-transform/core';
import { io } from '../makehuman/gltf-tools.mjs';
import { canonicalRig } from '../makehuman/canonical-rig.mjs';
import { PREFIX } from '../makehuman/rig.mjs';
import { reduceKeys } from '../prepare-mesh2motion-clips.mjs';

/** Degrees a joint may stray between two kept keys. */
const TOLERANCE_DEGREES = 0.25;
/** Hips move less than this between two kept keys, as a share of the height of the hips. */
const HIPS_TOLERANCE = 0.0004;

/** Keeps the keys that a straight line between their neighbours would miss. */
function reducePath(times, values) {
  const keep = [0];
  const last = times.length - 1;
  const strays = (from, to) => {
    for (let i = from + 1; i < to; i += 1) {
      const share = (times[i] - times[from]) / (times[to] - times[from]);
      for (let k = 0; k < 3; k += 1) {
        const line = values[from * 3 + k] + (values[to * 3 + k] - values[from * 3 + k]) * share;
        if (Math.abs(line - values[i * 3 + k]) > HIPS_TOLERANCE) return true;
      }
    }
    return false;
  };
  for (let i = 2; i <= last; i += 1) if (strays(keep.at(-1), i)) keep.push(i - 1);
  if (last > 0) keep.push(last);
  return {
    times: keep.map((i) => times[i]),
    values: keep.flatMap((i) => values.slice(i * 3, i * 3 + 3)),
  };
}

/**
 * @param clips `{ name, bones: { <bone without prefix>: { times, values } }, hips?: { times, values } }`.
 * `values` are quaternions relative to the parent bone; `hips` are offsets from the resting place of
 * the hips divided by their height, so that the same clip fits both bodies.
 */
export async function writeClips(path, clips) {
  const document = new Document();
  const buffer = document.createBuffer();
  const rig = canonicalRig();
  const nodes = rig.nodes.map((node) => document.createNode(node.name));
  rig.nodes.forEach((node, i) => node.parent >= 0 && nodes[node.parent].addChild(nodes[i]));
  document.createScene('Scene').addChild(nodes[0]);
  const byName = new Map(nodes.map((node) => [node.getName(), node]));
  for (const clip of clips) {
    const animation = document.createAnimation(clip.name);
    const add = (node, target, type, array, times, normalized) => {
      const input = document
        .createAccessor()
        .setType('SCALAR')
        .setArray(new Float32Array(times))
        .setBuffer(buffer);
      const output = document
        .createAccessor()
        .setType(type)
        .setArray(array)
        .setNormalized(normalized)
        .setBuffer(buffer);
      const sampler = document
        .createAnimationSampler()
        .setInput(input)
        .setOutput(output)
        .setInterpolation('LINEAR');
      animation.addSampler(sampler).addChannel(
        document
          .createAnimationChannel()
          .setTargetNode(byName.get(PREFIX + node))
          .setTargetPath(target)
          .setSampler(sampler),
      );
    };
    for (const [bone, track] of Object.entries(clip.bones)) {
      const { times, values } = reduceKeys(track.times, track.values, TOLERANCE_DEGREES);
      const packed = Int16Array.from(values, (value) => Math.round(value * 32767));
      add(bone, 'rotation', 'VEC4', packed, times, true);
    }
    if (clip.hips) {
      const { times, values } = reducePath(clip.hips.times, clip.hips.values);
      add('Hips', 'translation', 'VEC3', new Float32Array(values), times, false);
    }
  }
  await document.transform(
    (
      await import('../makehuman/gltf-tools.mjs').then(({ load }) =>
        load('@gltf-transform/functions'),
      )
    ).dedup(),
  );
  await io.write(path, document);
}
