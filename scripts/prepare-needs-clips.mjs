#!/usr/bin/env node
/**
 * TASK-055 needs clips: turns the user-provided Mixamo FBX downloads under
 * `assets-src/mixamo/animations/needs/` into the five shipped animation-only GLBs.
 *
 * Opt-in host utility, never imported by the app, build, container, or quality gate.
 * It needs Assimp (`assimp` on PATH) and the workspace glTF Transform CLI/core 4.5.1.
 *
 * Per clip: Assimp export → glTF Transform optimize (no geometry or texture compression, so the
 * keyframes stay exact) → one edit pass that can trim a time window, mirror left/right, or
 * reverse time, then keeps only rotation channels (the runtime plays quaternion tracks only),
 * prunes the orphaned accessors, and renames the clip to its runtime role.
 *
 * Usage: node scripts/prepare-needs-clips.mjs [--work-dir <dir>] [--out-dir <dir>]
 */

import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SOURCE_DIR = path.join(ROOT, 'assets-src', 'mixamo', 'animations', 'needs');
const DEFAULT_OUT_DIR = path.join(ROOT, 'apps', 'web', 'public', 'assets', 'models', 'animations');

/**
 * The shipped clips. Times are source seconds measured on the Assimp export:
 * - `drinking.fbx` sips with the left hand between 2.0 s and 5.75 s; the game holds the cup in
 *   the right hand, so the window is mirrored.
 * - `sitting drinking.fbx` is seated from 4 s and sips with the right hand 7.5–11.5 s.
 * - `lying down.fbx` slides back onto the bed 1.0–2.25 s and lies back 2.25–4.0 s; played
 *   backwards it is the bed exit, which ends facing forward (the floor `getting up.fbx` ends
 *   turned about 50 degrees and is not shipped).
 */
export const NEEDS_CLIPS = [
  { source: 'drinking.fbx', out: 'drink.glb', clip: 'Drink', trim: [1.6, 6.1], mirror: true },
  {
    source: 'sitting drinking.fbx',
    out: 'sitting-drink.glb',
    clip: 'SittingDrink',
    trim: [7.2, 11.7],
  },
  { source: 'laying sleeping.fbx', out: 'sleeping.glb', clip: 'Sleeping' },
  { source: 'lying down.fbx', out: 'lie-down.glb', clip: 'LieDown' },
  { source: 'lying down.fbx', out: 'wake-up.glb', clip: 'WakeUp', reverse: true },
];

/** `mixamorig:LeftHand` ↔ `mixamorig:RightHand`; names without a side are unchanged. */
export function mirrorBoneName(name) {
  if (/Left/.test(name)) return name.replace(/Left/g, 'Right');
  if (/Right/.test(name)) return name.replace(/Right/g, 'Left');
  return name;
}

/** Mirrors a local rotation across the body's X = 0 plane (mirror-symmetric bone frames). */
export function mirrorQuaternion([x, y, z, w]) {
  return [x, -y, -z, w];
}

function sampleAt(times, values, size, t) {
  const out = new Array(size);
  if (t <= times[0]) {
    for (let k = 0; k < size; k++) out[k] = values[k];
    return out;
  }
  const last = times.length - 1;
  if (t >= times[last]) {
    for (let k = 0; k < size; k++) out[k] = values[last * size + k];
    return out;
  }
  let i = 0;
  while (times[i + 1] < t) i++;
  const span = times[i + 1] - times[i];
  const a = span > 0 ? (t - times[i]) / span : 0;
  // Quaternions: take the short arc, lerp, renormalize (nlerp; exact at the keys).
  let sign = 1;
  if (size === 4) {
    let dot = 0;
    for (let k = 0; k < 4; k++) dot += values[i * 4 + k] * values[(i + 1) * 4 + k];
    if (dot < 0) sign = -1;
  }
  for (let k = 0; k < size; k++) {
    const v0 = values[i * size + k];
    const v1 = sign * values[(i + 1) * size + k];
    out[k] = v0 + (v1 - v0) * a;
  }
  if (size === 4) {
    const length = Math.hypot(out[0], out[1], out[2], out[3]) || 1;
    for (let k = 0; k < 4; k++) out[k] /= length;
  }
  return out;
}

/**
 * Keeps the keys inside [start, end], adds interpolated boundary keys, and shifts time so the
 * window starts at 0. Returns plain arrays.
 */
export function trimKeys(times, values, size, start, end) {
  if (!(end > start)) throw new Error(`invalid trim window [${start}, ${end}]`);
  const outTimes = [0];
  const outValues = [...sampleAt(times, values, size, start)];
  for (let i = 0; i < times.length; i++) {
    const t = times[i];
    if (t <= start + 1e-6 || t >= end - 1e-6) continue;
    outTimes.push(t - start);
    for (let k = 0; k < size; k++) outValues.push(values[i * size + k]);
  }
  outTimes.push(end - start);
  outValues.push(...sampleAt(times, values, size, end));
  return { times: outTimes, values: outValues };
}

/** Plays the keys backwards over `duration`: key time t becomes duration - t. */
export function reverseKeys(times, values, size, duration) {
  const outTimes = [];
  const outValues = [];
  for (let i = times.length - 1; i >= 0; i--) {
    outTimes.push(Math.max(0, duration - times[i]));
    for (let k = 0; k < size; k++) outValues.push(values[i * size + k]);
  }
  return { times: outTimes, values: outValues };
}

function run(command, args) {
  const result = spawnSync(command, args, { stdio: ['ignore', 'pipe', 'pipe'], encoding: 'utf8' });
  if (result.status !== 0) {
    throw new Error(`${command} ${args.join(' ')} failed:\n${result.stderr || result.stdout}`);
  }
}

function parseArgs(argv) {
  const options = { workDir: '/tmp/simsis-needs-clips', outDir: DEFAULT_OUT_DIR };
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--work-dir') options.workDir = path.resolve(argv[++i]);
    else if (argv[i] === '--out-dir') options.outDir = path.resolve(argv[++i]);
    else throw new Error(`unknown argument ${argv[i]}`);
  }
  return options;
}

async function editClip(input, output, spec) {
  const { NodeIO } = await import('@gltf-transform/core');
  const io = new NodeIO();
  const document = await io.read(input);
  const root = document.getRoot();
  const animations = root.listAnimations();
  if (animations.length !== 1) throw new Error(`${input}: expected one animation`);
  const animation = animations[0];
  const nodesByName = new Map(root.listNodes().map((node) => [node.getName(), node]));
  let duration = 0;
  for (const channel of animation.listChannels()) {
    const times = channel.getSampler().getInput().getArray();
    duration = Math.max(duration, times[times.length - 1]);
  }

  for (const channel of animation.listChannels()) {
    const sampler = channel.getSampler();
    if (channel.getTargetPath() !== 'rotation') {
      channel.dispose();
      continue;
    }
    if (sampler.getInterpolation() !== 'LINEAR') {
      throw new Error(`${input}: ${sampler.getInterpolation()} sampler is not supported`);
    }
    const inputAccessor = sampler.getInput();
    const outputAccessor = sampler.getOutput();
    let times = Array.from(inputAccessor.getArray());
    let values = Array.from(outputAccessor.getArray());
    if (spec.trim) ({ times, values } = trimKeys(times, values, 4, spec.trim[0], spec.trim[1]));
    if (spec.reverse) ({ times, values } = reverseKeys(times, values, 4, duration));
    if (spec.mirror) {
      for (let i = 0; i < values.length; i += 4) {
        const mirrored = mirrorQuaternion(values.slice(i, i + 4));
        for (let k = 0; k < 4; k++) values[i + k] = mirrored[k];
      }
      const name = channel.getTargetNode()?.getName() ?? '';
      const counterpart = nodesByName.get(mirrorBoneName(name));
      if (!counterpart) throw new Error(`${input}: no mirror bone for ${name}`);
      channel.setTargetNode(counterpart);
    }
    // Fresh accessors: the optimize pass may share one input accessor between samplers.
    sampler.setInput(
      document
        .createAccessor()
        .setType('SCALAR')
        .setArray(new Float32Array(times))
        .setBuffer(inputAccessor.getBuffer()),
    );
    sampler.setOutput(
      document
        .createAccessor()
        .setType('VEC4')
        .setArray(new Float32Array(values))
        .setBuffer(outputAccessor.getBuffer()),
    );
  }

  for (const sampler of animation.listSamplers()) {
    if (sampler.listParents().every((parent) => parent === animation)) {
      const used = animation.listChannels().some((channel) => channel.getSampler() === sampler);
      if (!used) sampler.dispose();
    }
  }
  for (const accessor of root.listAccessors()) {
    if (accessor.listParents().every((parent) => parent === root)) accessor.dispose();
  }
  animation.setName(spec.clip);
  await io.write(output, document);
}

async function main() {
  const options = parseArgs(process.argv.slice(2));
  mkdirSync(options.workDir, { recursive: true });
  mkdirSync(options.outDir, { recursive: true });
  for (const spec of NEEDS_CLIPS) {
    const base = path.join(options.workDir, path.basename(spec.out, '.glb'));
    run('assimp', ['export', path.join(SOURCE_DIR, spec.source), `${base}.glb`]);
    run('pnpm', [
      'exec',
      'gltf-transform',
      'optimize',
      `${base}.glb`,
      `${base}-opt.glb`,
      '--compress',
      'false',
      '--texture-compress',
      'false',
      '--join',
      'false',
      '--join-named',
      'false',
      '--simplify',
      'false',
      '--palette',
      'false',
    ]);
    const output = path.join(options.outDir, spec.out);
    await editClip(`${base}-opt.glb`, output, spec);
    const bytes = readFileSync(output);
    const hash = createHash('sha256').update(bytes).digest('hex');
    console.log(`${spec.out}\t${spec.clip}\t${bytes.length} B\t${hash}`);
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((error) => {
    console.error(error instanceof Error ? error.message : error);
    process.exit(1);
  });
}
