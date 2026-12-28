#!/usr/bin/env node
// TASK-089: moves the clips made for the two old skeletons to the canonical one.
//
//   node scripts/motion/canonical-clips.mjs <folder with the old clips> [--out dir] [--only wave.glb]
//
// A clip that was made for the man's skeleton is turned so that the man's body does exactly what it did
// before. One that was made for the woman's (all the others) stays as it is on her, and the man's body,
// which used to play it with rest rotations up to 22 degrees off, now does the same as hers.
import { readdirSync } from 'node:fs';
import { stat } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  canonicalRig,
  corrections,
  legacyRig,
  worldRotations,
} from '../makehuman/canonical-rig.mjs';
import { io } from '../makehuman/gltf-tools.mjs';
import { PREFIX, THREE } from '../makehuman/rig.mjs';
import { writeClips } from './clip-files.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const argv = process.argv.slice(2);
const option = (name) => (argv.includes(name) ? argv[argv.indexOf(name) + 1] : null);
const [fromDir] = argv;
const outDir = option('--out') ?? join(root, 'apps/web/public/assets/models/animations');
const only = option('--only')?.split(',');
const FPS = 30;
const MADE_FOR_THE_MAN = new Set(['remy-idle.glb', 'remy-walk.glb', 'remy-run.glb', 'sitting.glb']);
const HELPER_ROTATION = '_$AssimpFbx$_Rotation';
/** Joints nothing is bound to, or that the game turns itself. */
const UNUSED = /(Eye|HeadTop_End|Toe_End|Hand\w+4)$/;
/** Degrees: a joint that moves less than this gets a single key. */
const STILL_DEGREES = 0.05;

/** Joint positions of the man's body in the bind pose, read from the packed file. */
async function measuredBody(sex) {
  const file = join(root, `apps/web/public/assets/makehuman/bodies/${sex}.glb`);
  const skin = (await io.read(file)).getRoot().listSkins()[0];
  const matrices = skin.getInverseBindMatrices().getArray();
  return Object.fromEntries(
    skin.listJoints().map((joint, i) => {
      const bind = new THREE.Matrix4().fromArray(matrices, i * 16).invert();
      return [joint.getName(), { head: new THREE.Vector3().setFromMatrixPosition(bind).toArray() }];
    }),
  );
}

/** The rotation tracks the game would play, by node of the old skeleton. */
function tracksOf(animation, source) {
  const names = new Set(source.nodes.map((node) => node.name));
  const tracks = new Map();
  for (const channel of animation.listChannels()) {
    if (channel.getTargetPath() !== 'rotation') continue;
    const node = channel.getTargetNode().getName();
    const base = node.replace(HELPER_ROTATION, '');
    const name = names.has(node) ? node : names.has(base) ? base : null;
    if (!name || (node !== name && tracks.has(name))) continue;
    const sampler = channel.getSampler();
    const [input, output] = [sampler.getInput(), sampler.getOutput()];
    const key = (i) => new THREE.Quaternion(...output.getElement(i, [])).normalize();
    tracks.set(name, { times: [...input.getArray()], key });
  }
  return tracks;
}

function sample({ times, key }, t) {
  let next = times.findIndex((time) => time >= t);
  if (next < 0) next = times.length - 1;
  if (next === 0) return key(0);
  const share = (t - times[next - 1]) / (times[next] - times[next - 1]);
  return key(next - 1).slerp(key(next), Math.min(1, Math.max(0, share)));
}

function convert(animation, source, correction) {
  const target = canonicalRig();
  const tracks = tracksOf(animation, source);
  const duration = Math.max(...[...tracks.values()].map(({ times }) => times.at(-1)));
  const frames = Math.max(1, Math.round(duration * FPS));
  const animated = new Set([...tracks.keys()].map((name) => name.replace(HELPER_ROTATION, '')));
  const bones = {};
  const times = Array.from({ length: frames + 1 }, (_, i) => (i / frames) * duration);
  for (const t of times) {
    const world = worldRotations(source.nodes, (node) =>
      tracks.has(node.name) ? sample(tracks.get(node.name), t) : new THREE.Quaternion(...node.r),
    );
    const turned = target.nodes.map((node) => {
      const from = source.nodes.findIndex((other) => other.name === node.name);
      const turn = correction.get(node.name);
      return turn ? world[from].clone().multiply(turn) : new THREE.Quaternion();
    });
    target.nodes.forEach((node, i) => {
      if (!animated.has(node.name) || UNUSED.test(node.name)) return;
      const local = turned[node.parent].clone().invert().multiply(turned[i]);
      const values = (bones[node.name.slice(PREFIX.length)] ??= []);
      const before = values.slice(-4);
      if (before.length && local.dot(new THREE.Quaternion(...before)) < 0)
        local.set(-local.x, -local.y, -local.z, -local.w);
      values.push(...local.toArray());
    });
  }
  return {
    name: animation.getName(),
    bones: Object.fromEntries(
      Object.entries(bones).map(([name, values]) => [name, stillOrMoving(times, values)]),
    ),
  };
}

function stillOrMoving(times, values) {
  const first = new THREE.Quaternion(...values.slice(0, 4));
  for (let i = 4; i < values.length; i += 4) {
    const angle = first.angleTo(new THREE.Quaternion(...values.slice(i, i + 4)));
    if (THREE.MathUtils.radToDeg(angle) > STILL_DEGREES) return { times, values };
  }
  return { times: [0, times.at(-1)], values: [...values.slice(0, 4), ...values.slice(0, 4)] };
}

const measured = await measuredBody('male');
for (const file of readdirSync(fromDir).filter((name) => name.endsWith('.glb'))) {
  if (only && !only.includes(file)) continue;
  const document = await io.read(join(fromDir, file));
  const source = legacyRig(MADE_FOR_THE_MAN.has(file) ? 'male' : 'female');
  // Any body does for the woman's skeleton: both sides of the correction cancel out.
  const correction = corrections(source, measured);
  const clips = document
    .getRoot()
    .listAnimations()
    .map((animation) => convert(animation, source, correction));
  await writeClips(join(outDir, file), clips);
  const [before, after] = await Promise.all(
    [join(fromDir, file), join(outDir, file)].map(async (path) => (await stat(path)).size),
  );
  console.log(file, before, '->', after);
}
