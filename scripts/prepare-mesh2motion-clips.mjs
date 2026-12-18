#!/usr/bin/env node
/**
 * Mesh2Motion clips: turns animation-only GLB exports from https://app.mesh2motion.org/
 * (stored unmodified under `assets-src/mesh2motion/original/`) into runtime clips that follow
 * the same skeleton convention as the shipped Mixamo action clips.
 *
 * Opt-in host utility, never imported by the app, build, container, or quality gate.
 * See docs/technical/mesh2motion-workflow.md for the browser export steps.
 *
 * Why a conversion is needed: the runtime characters keep Assimp's FBX helper nodes
 * (`<bone>_$AssimpFbx$_Translation/PreRotation/Rotation`), and the Mixamo action clips rotate the
 * base bone *under* those helpers. Mesh2Motion cannot read that hierarchy (it sees 19 roots), so
 * the rig is uploaded with the helpers folded into the bones (`--make-rig`). Its exported
 * rotations therefore include each bone's helper rest offset H; the runtime value is H⁻¹ · q.
 *
 * The reference rig is Kate's, carried by the MakeHuman woman since TASK-062: every shared Mixamo action clip (drink, wave, sit down, sleep...)
 * except `sitting.glb` carries her helper rest rotations, so using it keeps one skeleton standard. Remy plays these clips with
 * the same small shoulder offset as every other shared action clip.
 *
 * Usage:
 *   node scripts/prepare-mesh2motion-clips.mjs --make-rig <out.glb>   # rig to upload
 *   node scripts/prepare-mesh2motion-clips.mjs [--out-dir <dir>] [--force]
 */

import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, renameSync, rmSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SOURCE_DIR = path.join(ROOT, 'assets-src', 'mesh2motion', 'original');
const REFERENCE_RIG = path.join(
  ROOT,
  'apps',
  'web',
  'public',
  'assets',
  'makehuman',
  'bodies',
  'female.glb',
);
const DEFAULT_OUT_DIR = path.join(ROOT, 'apps', 'web', 'public', 'assets', 'models', 'animations');
const HELPER_MARKER = '_$AssimpFbx$_';

/**
 * The shipped clips. `animation` is the clip name inside the Mesh2Motion export (the library
 * name with an `_RT` suffix); `library` is the name shown in the Mesh2Motion library.
 * - `Consume_Item` is a 4.1 s hand-to-mouth motion, so one pass nearly fills the 4.5 s eat action.
 *   The shorter `Consume` in the same export never reaches the mouth on this rig.
 */
export const MESH2MOTION_CLIPS = [
  {
    source: 'kate-consume-pilot.glb',
    animation: 'Consume_Item_RT',
    library: 'Consume_Item',
    out: 'eat.glb',
    clip: 'Eat',
    compact: true,
  },
  variantClip('Idle_Subtle', 'idle-relaxed.glb', 'IdleRelaxed'),
  variantClip('Idle_FoldArms', 'idle-arms-folded.glb', 'IdleArmsFolded'),
  variantClip('Idle_Listening', 'idle-hand-on-hip.glb', 'IdleHandOnHip'),
  variantClip('Idle_ShakeOff', 'idle-shake.glb', 'IdleShake', true),
  variantClip('Idle_Talking', 'talking-gesture.glb', 'TalkingGesture'),
  variantClip('Head_Nod', 'talking-nod.glb', 'TalkingNod'),
  variantClip('Greeting', 'wave-greeting.glb', 'WaveGreeting', true),
  variantClip('Sitting_Talking', 'sitting-chat.glb', 'SittingChat'),
];

/**
 * The variant clips keep only these bones, to fit the repository's asset budget. The runtime
 * holds the fingers in the character's own idle pose instead.
 */
const CORE_BONE =
  /^mixamorig:(Hips|Spine[12]?|Neck|Head|(Left|Right)(Shoulder|Arm|ForeArm|Hand|UpLeg|Leg|Foot|ToeBase))$/;

/** Largest rotation error that key reduction may introduce. */
const KEY_TOLERANCE_DEGREES = 0.5;

const degreesBetween = (a, b) => {
  const dot = Math.abs(a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3]);
  return (Math.acos(Math.min(1, dot / (Math.hypot(...a) * Math.hypot(...b)))) * 360) / Math.PI;
};

/** Drops every rotation key that interpolating between its kept neighbours reproduces. */
export function reduceKeys(times, values, toleranceDegrees = KEY_TOLERANCE_DEGREES) {
  const key = (i) => values.slice(i * 4, i * 4 + 4);
  const fits = (from, to) => {
    const a = key(from);
    const end = key(to);
    const sign = a.reduce((sum, v, k) => sum + v * end[k], 0) < 0 ? -1 : 1;
    for (let i = from + 1; i < to; i++) {
      const t = (times[i] - times[from]) / (times[to] - times[from]);
      const mixed = a.map((v, k) => v + (sign * end[k] - v) * t);
      if (degreesBetween(mixed, key(i)) > toleranceDegrees) return false;
    }
    return true;
  };
  const kept = [0];
  for (let i = 2; i < times.length; i++) {
    if (!fits(kept.at(-1), i)) kept.push(i - 1);
  }
  if (times.length > 1) kept.push(times.length - 1);
  return { times: kept.map((i) => times[i]), values: kept.flatMap(key) };
}

/** One animation of the multi-clip variants export (TASK-057). */
function variantClip(library, out, clip, oneShot = false) {
  return {
    source: 'kate-variants-pilot.glb',
    animation: `${library}_RT`,
    library,
    out,
    clip,
    compact: true,
    ...(oneShot ? { oneShot } : {}),
  };
}

/**
 * Mesh2Motion bakes one extra key at the clip's end that repeats the first frame. That closes a
 * loop, but a one-shot would snap back to its start, so the key is dropped there.
 */
export function dropWrappedKey(times, values) {
  if (times.length < 3) return { times, values };
  const stride = values.length / times.length;
  return { times: times.slice(0, -1), values: values.slice(0, -stride) };
}

/** `mixamorigLeftArm` (Mesh2Motion/three sanitized) → `mixamorig:LeftArm` (runtime GLB). */
export function runtimeBoneName(name) {
  if (name.startsWith('mixamorig:')) return name;
  if (name.startsWith('mixamorig')) return `mixamorig:${name.slice('mixamorig'.length)}`;
  return name;
}

/** Hamilton product a · b for [x, y, z, w] quaternions. */
export function multiplyQuaternions([ax, ay, az, aw], [bx, by, bz, bw]) {
  return [
    aw * bx + ax * bw + ay * bz - az * by,
    aw * by - ax * bz + ay * bw + az * bx,
    aw * bz + ax * by - ay * bx + az * bw,
    aw * bw - ax * bx - ay * by - az * bz,
  ];
}

function normalize(q) {
  const length = Math.hypot(q[0], q[1], q[2], q[3]) || 1;
  return q.map((v) => v / length);
}

/**
 * Converts a local rotation of the collapsed rig into the base-bone rotation the runtime plays:
 * H⁻¹ · q, where H is the bone's helper rest offset. Bones without helpers pass through.
 */
export function toRuntimeRotation(offset, q) {
  if (!offset) return normalize(q);
  const [x, y, z, w] = normalize(offset);
  return normalize(multiplyQuaternions([-x, -y, -z, w], q));
}

/** Largest angle in degrees between the first and last key, used to judge a loop seam. */
export function loopSeamDegrees(values) {
  const last = values.length - 4;
  let dot = 0;
  for (let k = 0; k < 4; k++) dot += values[k] * values[last + k];
  return (2 * Math.acos(Math.min(1, Math.abs(dot))) * 180) / Math.PI;
}

/**
 * Rest offset H per base bone: the product, top-down, of the helper nodes between the bone and
 * its parent bone. Only bones with at least one helper appear.
 */
export function helperOffsets(nodes) {
  const offsets = new Map();
  for (const node of nodes) {
    const name = node.getName();
    if (name.includes(HELPER_MARKER)) continue;
    const chain = [];
    let parent = node.getParentNode();
    while (parent && parent.getName().includes(HELPER_MARKER)) {
      chain.unshift(parent.getRotation());
      parent = parent.getParentNode();
    }
    if (chain.length === 0) continue;
    offsets.set(
      name,
      chain.reduce((acc, q) => multiplyQuaternions(acc, q), [0, 0, 0, 1]),
    );
  }
  return offsets;
}

/** A reader that also opens the meshopt-compressed character bodies. */
export async function openIo() {
  const { NodeIO } = await import('@gltf-transform/core');
  const { ALL_EXTENSIONS } = await import('@gltf-transform/extensions');
  const { MeshoptDecoder } =
    await import('../apps/web/public/libs/meshopt/meshopt_decoder.module.js');
  await MeshoptDecoder.ready;
  return new NodeIO()
    .registerExtensions(ALL_EXTENSIONS)
    .registerDependencies({ 'meshopt.decoder': MeshoptDecoder });
}

/** Column-major 4×4 product a · b (glTF matrix layout). */
export function multiplyMatrices(a, b) {
  const out = new Array(16).fill(0);
  for (let col = 0; col < 4; col++) {
    for (let row = 0; row < 4; row++) {
      let sum = 0;
      for (let k = 0; k < 4; k++) sum += a[k * 4 + row] * b[col * 4 + k];
      out[col * 4 + row] = sum;
    }
  }
  return out;
}

/** Folds every Assimp helper into its children so Mesh2Motion sees one clean skeleton. */
async function makeRig(output) {
  const io = await openIo();
  const document = await io.read(REFERENCE_RIG);
  const root = document.getRoot();
  for (const texture of root.listTextures()) texture.dispose();
  for (const extension of root.listExtensionsUsed()) {
    if (['EXT_texture_webp', 'EXT_meshopt_compression'].includes(extension.extensionName)) {
      extension.dispose();
    }
  }
  for (const animation of root.listAnimations()) animation.dispose();
  for (const helper of root.listNodes().filter((n) => n.getName().includes(HELPER_MARKER))) {
    const parent = helper.getParentNode();
    const scene = root.listScenes().find((s) => s.listChildren().includes(helper));
    const helperMatrix = Array.from(helper.getMatrix());
    for (const child of helper.listChildren()) {
      const matrix = multiplyMatrices(helperMatrix, Array.from(child.getMatrix()));
      helper.removeChild(child);
      child.setMatrix(matrix);
      if (parent) parent.addChild(child);
      else scene.addChild(child);
    }
    helper.dispose();
  }
  await io.write(output, document);
  console.log(`${output}\t${root.listNodes().length} nodes, no helpers`);
}

async function convertClip(spec, output) {
  const io = await openIo();
  const reference = await io.read(REFERENCE_RIG);
  const offsets = helperOffsets(reference.getRoot().listNodes());
  const referenceBones = new Set(
    reference
      .getRoot()
      .listNodes()
      .map((n) => n.getName())
      .filter((n) => !n.includes(HELPER_MARKER)),
  );

  const document = await io.read(path.join(SOURCE_DIR, spec.source));
  const root = document.getRoot();
  if (root.listMeshes().length > 0) throw new Error(`${spec.source}: expected no meshes`);
  const animation = root.listAnimations().find((a) => a.getName() === spec.animation);
  if (!animation) throw new Error(`${spec.source}: no animation ${spec.animation}`);
  for (const other of root.listAnimations()) {
    if (other === animation) continue;
    for (const sampler of other.listSamplers()) sampler.dispose();
    other.dispose();
  }

  for (const node of root.listNodes()) {
    const name = runtimeBoneName(node.getName());
    if (!referenceBones.has(name)) throw new Error(`${spec.source}: unknown bone ${name}`);
    node.setName(name);
  }

  let seam = 0;
  const timeAccessors = new Map();
  const timeAccessor = (times, buffer) => {
    const id = times.join(',');
    if (!timeAccessors.has(id)) {
      timeAccessors.set(
        id,
        document
          .createAccessor()
          .setType('SCALAR')
          .setArray(new Float32Array(times))
          .setBuffer(buffer),
      );
    }
    return timeAccessors.get(id);
  };
  for (const channel of animation.listChannels()) {
    const sampler = channel.getSampler();
    const dropped = spec.compact && !CORE_BONE.test(channel.getTargetNode().getName());
    if (channel.getTargetPath() !== 'rotation' || dropped) {
      channel.dispose();
      continue;
    }
    if (sampler.getInterpolation() !== 'LINEAR') {
      throw new Error(`${spec.source}: ${sampler.getInterpolation()} sampler is not supported`);
    }
    const offset = offsets.get(channel.getTargetNode().getName());
    const input = sampler.getInput();
    let times = Array.from(input.getArray());
    let values = Array.from(sampler.getOutput().getArray());
    if (spec.oneShot) ({ times, values } = dropWrappedKey(times, values));
    for (let i = 0; i < values.length; i += 4) {
      const q = toRuntimeRotation(offset, values.slice(i, i + 4));
      for (let k = 0; k < 4; k++) values[i + k] = q[k];
    }
    seam = Math.max(seam, loopSeamDegrees(values));
    if (spec.compact) ({ times, values } = reduceKeys(times, values));
    // Samplers share the source time accessor, so changed times get their own copy.
    if (spec.compact) sampler.setInput(timeAccessor(times, input.getBuffer()));
    const previous = sampler.getOutput();
    const output4 = document.createAccessor().setType('VEC4').setBuffer(previous.getBuffer());
    // Normalized int16 rotations are core glTF 2.0 and half the size of floats.
    if (spec.compact) {
      output4.setArray(Int16Array.from(values, (v) => Math.round(v * 32767))).setNormalized(true);
    } else {
      output4.setArray(new Float32Array(values));
    }
    sampler.setOutput(output4);
    if (previous.listParents().every((parent) => parent === root)) previous.dispose();
  }
  // Rest rotations too, so a viewer shows the runtime convention.
  for (const node of root.listNodes()) {
    node.setRotation(toRuntimeRotation(offsets.get(node.getName()), node.getRotation()));
  }

  if (spec.compact) {
    for (const node of root.listNodes()) {
      if (!CORE_BONE.test(node.getName())) node.dispose();
    }
  }

  for (const sampler of animation.listSamplers()) {
    if (!animation.listChannels().some((channel) => channel.getSampler() === sampler)) {
      sampler.dispose();
    }
  }
  if (root.listAnimations().length !== 1)
    throw new Error(`${spec.source}: animation cleanup failed`);
  for (const accessor of root.listAccessors()) {
    if (accessor.listParents().every((parent) => parent === root)) accessor.dispose();
  }
  animation.setName(spec.clip);
  await io.write(output, document);
  return seam;
}

function parseArgs(argv) {
  const options = { outDir: DEFAULT_OUT_DIR, force: false, makeRig: null };
  const value = (i) => {
    if (!argv[i + 1] || argv[i + 1].startsWith('--')) throw new Error(`${argv[i]} needs a path`);
    return path.resolve(argv[i + 1]);
  };
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--out-dir') options.outDir = value(i++);
    else if (argv[i] === '--force') options.force = true;
    else if (argv[i] === '--make-rig') options.makeRig = value(i++);
    else throw new Error(`unknown argument ${argv[i]}`);
  }
  return options;
}

async function main() {
  const options = parseArgs(process.argv.slice(2));
  if (options.makeRig) {
    await makeRig(options.makeRig);
    return;
  }
  mkdirSync(options.outDir, { recursive: true });
  for (const spec of MESH2MOTION_CLIPS) {
    const output = path.join(options.outDir, spec.out);
    // Keep the .glb extension: glTF Transform picks binary vs JSON output from it.
    const pending = path.join(options.outDir, `.${spec.out.replace(/\.glb$/, '')}.pending.glb`);
    let seam, bytes, hash;
    try {
      seam = await convertClip(spec, pending);
      bytes = readFileSync(pending);
      hash = createHash('sha256').update(bytes).digest('hex');
      if (existsSync(output) && !options.force) {
        const current = createHash('sha256').update(readFileSync(output)).digest('hex');
        if (current !== hash) {
          throw new Error(`${spec.out} exists with different content; rerun with --force`);
        }
      }
      renameSync(pending, output);
    } finally {
      // Never leave a half-written file in the shipped asset folder.
      rmSync(pending, { force: true });
    }
    console.log(
      `${spec.out}\t${spec.clip}\t${bytes.length} B\t${hash}\tloop seam ${seam.toFixed(1)}°`,
    );
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((error) => {
    console.error(error instanceof Error ? error.message : error);
    process.exit(1);
  });
}
