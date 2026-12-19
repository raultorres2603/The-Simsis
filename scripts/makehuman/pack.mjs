#!/usr/bin/env node
// TASK-062: turns the raw meshes from build_meshes.py into the files the game ships.
//
//   node scripts/makehuman/pack.mjs <raw dir> <library root> [--only id,id] [--out dir]
//
// Output (apps/web/public/assets/makehuman):
//   bodies/<sex>.glb      skeleton + body, eyes, lashes, brows and the default outfit
//   worn/<id>.<sex>.glb   one wearable: unskinned geometry with joint indices into that skeleton,
//                         plus `extras.hidden`, a bit set of the body vertices it covers
//   textures/<id>.webp    shared by both bodies
// and apps/web/src/game/makehuman/wornAssets.json with what the runtime must know per item.
import { createRequire } from 'node:module';
import { existsSync, readFileSync, realpathSync } from 'node:fs';
import { mkdir, readFile, stat, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Document, NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS, EXTMeshoptCompression } from '@gltf-transform/extensions';
import { solveRig } from './rig.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '../..');
// gltf-transform's CLI already depends on these; the repository does not add them itself.
const cli = createRequire(
  realpathSync(join(root, 'node_modules/@gltf-transform/cli/package.json')),
);
// The ES build, so it shares one `@gltf-transform/core` with the import above.
const load = async (name) => {
  const path = cli.resolve(name);
  const esm = path.replace(/\.cjs$/, '.js');
  return import(existsSync(esm) ? esm : path);
};
const { weld, quantize, dedup, prune } = await load('@gltf-transform/functions');
const { MeshoptEncoder, MeshoptDecoder, MeshoptSimplifier } = await load('meshoptimizer');
const sharp = (await load('sharp')).default;
await Promise.all([MeshoptEncoder.ready, MeshoptDecoder.ready, MeshoptSimplifier.ready]);

const argv = process.argv.slice(2);
const option = (name) => (argv.includes(name) ? argv[argv.indexOf(name) + 1] : null);
const [rawDir, library] = argv;
const only = option('--only')?.split(',');
const publicDir = option('--out') ?? join(root, 'apps/web/public/assets/makehuman');
const config = JSON.parse(readFileSync(option('--config') ?? join(here, 'catalog.json'), 'utf8'));
const rigs = JSON.parse(readFileSync(join(here, 'rigs.json'), 'utf8'));
const UNITS = 100;
const BODY_VERTICES = 13380;
/** Linear mean every tintable texture is normalised to; the runtime divides by it. */
const TINT_MEAN = 0.6;
const io = new NodeIO()
  .registerExtensions(ALL_EXTENSIONS)
  .registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder });

for (const dir of ['bodies', 'worn', 'textures'])
  await mkdir(join(publicDir, dir), { recursive: true });

function readRaw(sex, id) {
  const path = join(rawDir, sex, `${id}.json`);
  if (!existsSync(path)) return null;
  const meta = JSON.parse(readFileSync(path, 'utf8'));
  const file = readFileSync(join(rawDir, sex, `${id}.bin`));
  const buffer = file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength);
  let offset = 0;
  const take = (Type, count) => {
    const view = new Type(buffer, offset, count);
    offset += count * 4;
    return view;
  };
  const n = meta.vertices;
  return bindLooseVertices({
    meta,
    position: take(Float32Array, n * 3).map((value) => value * UNITS),
    normal: take(Float32Array, n * 3),
    uv: take(Float32Array, n * 2),
    weight: take(Float32Array, n * 4),
    joint: take(Uint32Array, n * 4),
    vertexId: take(Uint32Array, n),
    index: take(Uint32Array, meta.indices),
  });
}

/** A vertex no bone took would stay at the hips: it copies the bones of the nearest one that has some. */
function bindLooseVertices(raw) {
  const { position, weight, joint } = raw;
  const n = raw.meta.vertices;
  const sum = (v) => weight[v * 4] + weight[v * 4 + 1] + weight[v * 4 + 2] + weight[v * 4 + 3];
  const bound = Array.from({ length: n }, (_, v) => sum(v) > 0.5);
  for (let v = 0; v < n; v += 1) {
    if (bound[v]) continue;
    let nearest = -1;
    let best = Infinity;
    for (let u = 0; u < n; u += 1) {
      if (!bound[u]) continue;
      const d = Math.hypot(...[0, 1, 2].map((k) => position[v * 3 + k] - position[u * 3 + k]));
      if (d < best) [best, nearest] = [d, u];
    }
    if (nearest < 0) throw new Error('a mesh without any bone weight');
    weight.set(weight.slice(nearest * 4, nearest * 4 + 4), v * 4);
    joint.set(joint.slice(nearest * 4, nearest * 4 + 4), v * 4);
  }
  return raw;
}

/** Byte weights that sum to exactly 255, so no vertex drifts towards the origin. */
function byteWeights(weights) {
  const out = new Uint8Array(weights.length);
  for (let i = 0; i < weights.length; i += 4) {
    let sum = 0;
    for (let k = 0; k < 4; k += 1) sum += out[i + k] = Math.round(weights[i + k] * 255);
    out[i] += 255 - sum;
  }
  return out;
}

const smoothstep = (from, to, value) => {
  const t = Math.min(1, Math.max(0, (value - from) / (to - from)));
  return t * t * (3 - 2 * t);
};

/**
 * Every garment was fitted to the bare body, so two garments that meet share one
 * surface and flicker through each other. This separates them along the normals:
 * a top lies over the waistband, a hem over the shoe, a tall boot over the trousers.
 */
function separateLayers(raw, slot, rig, under = false) {
  const { position, normal, joint, weight, meta } = raw;
  const hips = rig['mixamorig:Hips'].head[1] * UNITS;
  const ankle = rig['mixamorig:LeftFoot'].head[1] * UNITS;
  let highest = 0;
  for (let v = 0; v < meta.vertices; v += 1) highest = Math.max(highest, position[v * 3 + 1]);
  // Socks end a hand above the ankle and go under the trousers; a boot goes over them.
  const boot = !under && highest > ankle + 22;
  for (let v = 0; v < meta.vertices; v += 1) {
    const y = position[v * 3 + 1];
    let offset = 0;
    if (slot === 'top') {
      let best = 0;
      for (let k = 1; k < 4; k += 1) if (weight[v * 4 + k] > weight[v * 4 + best]) best = k;
      if (/Arm|Hand/.test(meta.joints[joint[v * 4 + best]])) continue;
      offset = 1.3 * smoothstep(hips + 20, hips + 10, y);
    } else if (slot === 'bottom' || slot === 'full') {
      offset = 0.5 * smoothstep(ankle + 14, ankle + 4, y);
      if (slot === 'bottom') offset -= 1.3 * smoothstep(hips + 1, hips + 6, y);
    } else if (slot === 'shoes') {
      offset = (boot ? 0.9 : under ? -1.2 : -0.8) * smoothstep(ankle - 1, ankle + 3, y);
    }
    if (offset) for (let k = 0; k < 3; k += 1) position[v * 3 + k] += normal[v * 3 + k] * offset;
  }
}

/**
 * Hair that touches the shoulder took some weight from the arm there, and a lowered
 * arm pulled single vertices out of the hair. It follows the upper back instead.
 */
function hairOffArms(raw) {
  const { joint, meta } = raw;
  let back = meta.joints.indexOf('mixamorig:Spine2');
  if (back < 0) back = meta.joints.push('mixamorig:Spine2') - 1;
  for (let i = 0; i < joint.length; i += 1)
    if (/Shoulder|Arm|Hand/.test(meta.joints[joint[i]])) joint[i] = back;
}

/**
 * How trousers and footwear meet, in units above the ankle joint. `shaft` is the top
 * of a boot. `hem` is the lowest edge of trousers and `wide` says that their leg does
 * not fit inside a boot. A skirt and short trousers have neither.
 */
function legShape(raw, item, rig) {
  const slot = slotOf(item);
  const { position, meta } = raw;
  const foot = rig['mixamorig:LeftFoot'].head.map((value) => value * UNITS);
  const knee = rig['mixamorig:LeftLeg'].head.map((value) => value * UNITS);
  let low = Infinity;
  let high = -Infinity;
  let inner = Infinity;
  let radius = 0;
  for (let v = 0; v < meta.vertices; v += 1) {
    const y = position[v * 3 + 1] - foot[1];
    low = Math.min(low, y);
    high = Math.max(high, y);
    if (y < 8 || y > 30) continue;
    const x = Math.abs(position[v * 3]);
    inner = Math.min(inner, x);
    if (y > 16) continue;
    const t = y / (knee[1] - foot[1]);
    const z = position[v * 3 + 2] - foot[2] - (knee[2] - foot[2]) * t;
    radius = Math.max(radius, Math.hypot(x - Math.abs(foot[0] + (knee[0] - foot[0]) * t), z));
  }
  const round = (value) => Math.round(value * 10) / 10;
  if (slot === 'shoes') return !item.under && high > 18 ? { shaft: round(high) } : {};
  if (slot !== 'bottom' && slot !== 'full') return {};
  if (low > 15 || (inner < 3 && !item.flared)) return {};
  return { hem: round(low), wide: Boolean(item.flared) || radius > 9 };
}

const slotOf = (item) =>
  item.layer ??
  { 'default-top': 'top', 'default-shoes': 'shoes' }[item.id] ??
  (item.id.startsWith('default-') ? 'bottom' : item.id.split('-')[0]);

function simplifyIndex(raw, maxTriangles, error) {
  const { index, position } = raw;
  if (!maxTriangles || index.length / 3 <= maxTriangles) return index;
  const attributes = new Float32Array(raw.meta.vertices * 5);
  for (let i = 0; i < raw.meta.vertices; i += 1) {
    attributes.set(raw.normal.subarray(i * 3, i * 3 + 3), i * 5);
    attributes.set(raw.uv.subarray(i * 2, i * 2 + 2), i * 5 + 3);
  }
  const target = maxTriangles * 3;
  const [simple] = MeshoptSimplifier.simplifyWithAttributes(
    index,
    position,
    3,
    attributes,
    5,
    [0.5, 0.5, 0.5, 1, 1],
    null,
    target,
    error ?? 0.02,
  );
  if (simple.length <= target * 1.15) return simple;
  // Many loose shells (beads, hair cards): the topology-free mode may merge and drop them.
  const [loose] = MeshoptSimplifier.simplifySloppy(simple, position, 3, null, target, 0.05);
  return loose.length > 0 ? loose : simple;
}

function addPrimitive(document, buffer, raw, joints, options = {}) {
  const accessor = (type, array, normalized = false) =>
    document
      .createAccessor()
      .setType(type)
      .setArray(array)
      .setNormalized(normalized)
      .setBuffer(buffer);
  const order = new Map(joints.map((name, i) => [name, i]));
  const map = raw.meta.joints.map((name) => order.get(name));
  const jointIndex = new Uint8Array(raw.joint.length);
  for (let i = 0; i < jointIndex.length; i += 1)
    jointIndex[i] = raw.weight[i] > 0 ? map[raw.joint[i]] : 0;
  const index = simplifyIndex(raw, options.maxTriangles, options.simplifyError);
  const primitive = document
    .createPrimitive()
    .setAttribute('POSITION', accessor('VEC3', new Float32Array(raw.position)))
    .setAttribute('NORMAL', accessor('VEC3', new Float32Array(raw.normal)))
    .setAttribute('TEXCOORD_0', accessor('VEC2', new Float32Array(raw.uv)))
    .setAttribute('JOINTS_0', accessor('VEC4', jointIndex))
    .setAttribute('WEIGHTS_0', accessor('VEC4', byteWeights(raw.weight), true))
    .setIndices(accessor('SCALAR', new Uint32Array(index)));
  if (options.vertexIds)
    primitive.setAttribute('_VID', accessor('SCALAR', new Uint16Array(raw.vertexId)));
  return primitive;
}

async function finish(document, path, quantizePosition) {
  // The body keeps float positions: the wardrobe measures them directly in bind space.
  await document.transform(
    weld(),
    prune({ keepAttributes: true, keepLeaves: true, keepExtras: true }),
    dedup(),
    quantize({
      pattern: quantizePosition ? /^(POSITION|NORMAL|TEXCOORD_0)$/ : /^(NORMAL|TEXCOORD_0)$/,
      quantizePosition: 14,
      quantizeNormal: 10,
      quantizeTexcoord: 12,
    }),
  );
  document
    .createExtension(EXTMeshoptCompression)
    .setRequired(true)
    .setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.QUANTIZE });
  await io.write(path, document);
}

const toLinear = (v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
const toSrgb = (v) => (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055);
const LINEAR = Float32Array.from({ length: 256 }, (_, i) => toLinear(i / 255));

/**
 * Divides out the mean colour (or luminance) so one texture takes any palette colour.
 * `contrast` below 1 pulls the detail towards the mean.
 */
function normalise(data, { grey, contrast = 1 }) {
  const mean = [0, 0, 0];
  let total = 0;
  for (let i = 0; i < data.length; i += 4) {
    const a = data[i + 3] / 255;
    if (a < 0.5) continue;
    for (let k = 0; k < 3; k += 1) mean[k] += LINEAR[data[i + k]];
    total += 1;
  }
  for (let k = 0; k < 3; k += 1) mean[k] = Math.max(mean[k] / Math.max(total, 1), 0.002);
  const weights = [0.2126, 0.7152, 0.0722];
  const meanLuma = mean.reduce((sum, value, k) => sum + value * weights[k], 0);
  for (let i = 0; i < data.length; i += 4) {
    const linear = [0, 1, 2].map((k) => LINEAR[data[i + k]]);
    const luma = linear.reduce((sum, value, k) => sum + value * weights[k], 0) / meanLuma;
    for (let k = 0; k < 3; k += 1) {
      const relative = grey ? luma : linear[k] / mean[k];
      const value = TINT_MEAN * Math.max(relative, 0) ** contrast;
      data[i + k] = Math.round(255 * Math.min(1, toSrgb(value)));
    }
  }
}

/** Throws paint over a plain garment: the same drops on every run. */
async function splatter(image, base) {
  const { width, height, data } = image;
  const tint = [1, 3, 5].map((at) => parseInt(base.slice(at, at + 2), 16) / 255);
  for (let i = 0; i < data.length; i += 4) for (let k = 0; k < 3; k += 1) data[i + k] *= tint[k];
  let state = 62;
  const random = () => (state = (state * 48271) % 2147483647) / 2147483647;
  const paints = ['#ffffff', '#33414f', '#ef4d7a', '#2ec4d6'];
  let drops = '';
  for (let i = 0; i < 260; i += 1) {
    const r = width * (0.002 + 0.022 * random() ** 4);
    drops += `<circle cx="${width * random()}" cy="${height * random()}" r="${r}" fill="${paints[i % 4]}"/>`;
  }
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}">${drops}</svg>`;
  image.data = await sharp(image.data, { raw: { width, height, channels: 4 } })
    .composite([{ input: Buffer.from(svg) }])
    .raw()
    .toBuffer();
}

/** Average colour of the opaque pixels: the flat colour of the item in the distance. */
function meanColor(data) {
  const mean = [0, 0, 0];
  let total = 0;
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] < 128) continue;
    for (let k = 0; k < 3; k += 1) mean[k] += LINEAR[data[i + k]];
    total += 1;
  }
  return hex(mean.map((value) => toSrgb(value / Math.max(total, 1))));
}

const hex = (color) =>
  `#${color
    .slice(0, 3)
    .map((v) =>
      Math.round(Math.min(1, Number(v)) * 255)
        .toString(16)
        .padStart(2, '0'),
    )
    .join('')}`;

async function rgba(path, size) {
  const image = sharp(path, { limitInputPixels: 2 ** 28 })
    .toColourspace('srgb')
    .ensureAlpha();
  const info = await image.metadata();
  const scale = Math.min(1, size / Math.max(info.width, info.height));
  const width = Math.max(4, Math.round(info.width * scale));
  const height = Math.max(4, Math.round(info.height * scale));
  const data = await image.resize(width, height, { fit: 'fill' }).raw().toBuffer();
  return { data, width, height };
}

async function writeTexture(name, image, quality = 80) {
  const file = join(publicDir, 'textures', `${name}.webp`);
  await sharp(image.data, { raw: { width: image.width, height: image.height, channels: 4 } })
    // `exact` keeps the colour under transparent pixels; see `bleedEdges`.
    .webp({ quality, alphaQuality: 85, effort: 6, exact: true })
    .toFile(file);
  return (await stat(file)).size;
}

/**
 * Fills the colour of transparent pixels from their opaque neighbours. Those pixels
 * are usually black, and the smaller mipmaps would mix that black into every edge.
 */
async function bleedEdges(image) {
  const { data, width, height } = image;
  const raw = { width, height, channels: 4 };
  const masked = Buffer.from(data);
  for (let i = 0; i < data.length; i += 4) {
    const solid = data[i + 3] >= 128;
    for (let k = 0; k < 3; k += 1) masked[i + k] = solid ? data[i + k] : 0;
    masked[i + 3] = solid ? 255 : 0;
  }
  // sharp premultiplies while it resizes, so each small copy averages solid pixels only.
  const copies = [];
  for (const divisor of [4, 16, 64, 256]) {
    const small = await sharp(masked, { raw })
      .resize(Math.max(1, Math.ceil(width / divisor)), Math.max(1, Math.ceil(height / divisor)), {
        fit: 'fill',
        kernel: 'cubic',
      })
      .raw()
      .toBuffer({ resolveWithObject: true });
    copies.push(small);
  }
  for (let y = 0; y < height; y += 1)
    for (let x = 0; x < width; x += 1) {
      const i = (y * width + x) * 4;
      if (data[i + 3] >= 128) continue;
      for (const { data: copy, info } of copies) {
        const cx = Math.min(info.width - 1, Math.floor((x / width) * info.width));
        const cy = Math.min(info.height - 1, Math.floor((y / height) * info.height));
        const j = (cy * info.width + cx) * 4;
        if (copy[j + 3] < 24) continue;
        for (let k = 0; k < 3; k += 1) data[i + k] = copy[j + k];
        break;
      }
    }
}

/** Multiplies the saturated pixels (the iris) of an eye texture. */
function tintIris(data, factor) {
  for (let i = 0; i < data.length; i += 4) {
    const high = Math.max(data[i], data[i + 1], data[i + 2]);
    const low = Math.min(data[i], data[i + 1], data[i + 2]);
    const mix = Math.min(1, Math.max(0, ((high - low) / Math.max(high, 1) - 0.18) * 5));
    for (let k = 0; k < 3; k += 1) data[i + k] *= 1 + (factor[k] - 1) * mix;
  }
}

/** Writes the colour (and normal) texture of an item and reports how it must be drawn. */
async function packTextures(item, material) {
  const size = item.textureSize ?? 512;
  const out = { map: false, normal: false, cutout: false, tint: Boolean(item.tint) };
  const diffuse = item.texture ? join(library, item.texture) : material.diffuseTexture;
  if (diffuse) {
    const image = await rgba(diffuse, size);
    if (material.transparencymapTexture && material.transparencymapTexture !== diffuse) {
      const mask = await sharp(material.transparencymapTexture)
        .resize(image.width, image.height, { fit: 'fill' })
        .greyscale()
        .raw()
        .toBuffer({ resolveWithObject: true });
      for (let i = 0; i < image.width * image.height; i += 1)
        image.data[i * 4 + 3] = mask.data[i * mask.info.channels];
    }
    let transparent = 0;
    for (let i = 3; i < image.data.length; i += 4) transparent += image.data[i] < 128 ? 1 : 0;
    out.cutout = item.opaque ? false : transparent / (image.data.length / 4) > 0.002;
    if (!out.cutout) for (let i = 3; i < image.data.length; i += 4) image.data[i] = 255;
    if (item.tint) normalise(image.data, { grey: true, contrast: item.contrast ?? 0.6 });
    if (item.splatter) await splatter(image, item.splatter);
    if (!item.embedded && !item.tint) out.color = meanColor(image.data);
    if (out.cutout) await bleedEdges(image);
    await writeTexture(item.id, image);
    out.map = true;
  } else if (material.diffuseColor) {
    out.color = hex(material.diffuseColor);
  }
  if (material.normalmapTexture && item.normal !== false) {
    await writeTexture(`${item.id}.normal`, await rgba(material.normalmapTexture, size), 78);
    out.normal = true;
  }
  return out;
}

function hiddenBits(hidden, compact = false) {
  const bits = new Uint8Array(Math.ceil(BODY_VERTICES / 8));
  for (const v of hidden) bits[v >> 3] |= 1 << (v & 7);
  if (!compact) return Buffer.from(bits).toString('base64');

  // The runtime fills omitted bytes with zeros. Keep every covered vertex and
  // leave the GLB's compressed geometry, normals, UVs and weights untouched.
  const length = bits.findLastIndex((byte) => byte !== 0) + 1;
  return Buffer.from(bits.subarray(0, length)).toString('base64');
}

const byId = new Map(config.items.map((item) => [item.id, item]));

async function packBody(sex) {
  const body = readRaw(sex, 'body');
  const solved = solveRig(rigs[sex], body.meta.rig, UNITS);
  const document = new Document();
  const buffer = document.createBuffer();
  const nodes = solved.nodes.map((node) =>
    document.createNode(node.name).setTranslation(node.t).setRotation(node.r),
  );
  solved.nodes.forEach((node, i) => node.parent >= 0 && nodes[node.parent].addChild(nodes[i]));
  const scene = document.createScene('Scene').addChild(nodes[0]);
  const skin = document
    .createSkin()
    .setSkeleton(nodes[0])
    .setInverseBindMatrices(
      document
        .createAccessor()
        .setType('MAT4')
        .setArray(new Float32Array(solved.inverseBind))
        .setBuffer(buffer),
    );
  const nodeByName = new Map(solved.nodes.map((node, i) => [node.name, nodes[i]]));
  for (const name of solved.joints) skin.addJoint(nodeByName.get(name));
  const hidden = {};
  let legs = {};
  const add = (name, raw, options) => {
    const primitive = addPrimitive(document, buffer, raw, solved.joints, options);
    primitive.setMaterial(document.createMaterial(`${name}Material`).setRoughnessFactor(0.8));
    const mesh = document.createMesh(name).addPrimitive(primitive);
    scene.addChild(document.createNode(name).setMesh(mesh).setSkin(skin));
  };
  add('Body', body, { vertexIds: true });
  for (const [name, id] of Object.entries(config.bodies[sex].parts)) {
    const raw = readRaw(sex, id);
    if (!raw) throw new Error(`${sex}: missing body part ${id}`);
    separateLayers(raw, slotOf(byId.get(id)), body.meta.rig, byId.get(id).under);
    add(name, raw, { maxTriangles: byId.get(id).maxTriangles });
    if (name === 'Bottoms') legs = legShape(raw, byId.get(id), body.meta.rig);
    if (['Tops', 'Bottoms', 'Shoes'].includes(name)) hidden[name] = hiddenBits(raw.meta.hidden);
  }
  scene.setExtras({ hidden, ...legs });
  await finish(document, join(publicDir, 'bodies', `${sex}.glb`), false);
  return solved.joints;
}

/** The sRGB skin texture, normalised, with plain underwear painted where the body is bare. */
async function packSkin(name, source, sex) {
  const size = 1024;
  const image = await rgba(join(library, source), size);
  normalise(image.data, { grey: false, contrast: 0.9 });
  const raw = readRaw(sex, 'body');
  const { position, uv, index, meta, joint, weight } = raw;
  const hips = meta.rig['mixamorig:Hips'].head[1] * UNITS;
  const leg = meta.rig['mixamorig:LeftUpLeg'].head[1] * UNITS;
  const chest = meta.rig['mixamorig:Spine2'].head[1] * UNITS;
  const neck = meta.rig['mixamorig:Neck'].head[1] * UNITS;
  const covered = (v) => {
    const y = position[v * 3 + 1];
    let best = 0;
    for (let k = 1; k < 4; k += 1) if (weight[v * 4 + k] > weight[v * 4 + best]) best = k;
    if (/Arm|Hand|Shoulder/.test(meta.joints[joint[v * 4 + best]])) return false;
    if (y > leg - 13 && y < hips + 7) return true;
    return sex === 'female' && y > chest - 8 && y < chest + (neck - chest) * 0.12;
  };
  let path = '';
  for (let i = 0; i < index.length; i += 3) {
    const triangle = [index[i], index[i + 1], index[i + 2]];
    if (!triangle.every(covered)) continue;
    const points = triangle.map(
      (v) => `${(uv[v * 2] * image.width).toFixed(1)} ${(uv[v * 2 + 1] * image.height).toFixed(1)}`,
    );
    path += `M${points.join('L')}Z`;
  }
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${image.width}" height="${image.height}"><path d="${path}" fill="#4a4d55" stroke="#4a4d55" stroke-width="2"/></svg>`;
  await sharp(image.data, { raw: { width: image.width, height: image.height, channels: 4 } })
    .composite([{ input: Buffer.from(svg) }])
    .removeAlpha()
    .webp({ quality: 84, effort: 6 })
    .toFile(join(publicDir, 'textures', `skin-${name}-${sex}.webp`));
}

const report = {};
const joints = {};
for (const sex of ['male', 'female']) joints[sex] = await packBody(sex);
if (!only || only.includes('shared')) {
  for (const sex of ['male', 'female'])
    for (const [name, source] of Object.entries(config.bodies[sex].skins))
      await packSkin(name, source, sex);
  for (const [name, source] of Object.entries(config.eyes)) {
    const image = await rgba(join(library, source.path ?? source), 256);
    if (source.iris) tintIris(image.data, source.iris);
    await writeTexture(`eye-${name}`, image, 86);
  }
}

const bodyRigs = Object.fromEntries(
  ['male', 'female'].map((sex) => [sex, readRaw(sex, 'body').meta.rig]),
);
const manifestPath = join(root, 'apps/web/src/game/makehuman/wornAssets.json');
const manifest =
  only && existsSync(manifestPath) ? JSON.parse(await readFile(manifestPath, 'utf8')) : {};
for (const item of config.items) {
  if (only && !only.includes(item.id)) continue;
  const entry = { bodies: [] };
  for (const sex of ['male', 'female']) {
    const raw = readRaw(sex, item.raw ?? item.id);
    if (!raw || (item.bodies && !item.bodies.includes(sex))) continue;
    if (!entry.texture) entry.texture = await packTextures(item, raw.meta.material);
    if (item.embedded) continue;
    if (slotOf(item) === 'hair') hairOffArms(raw);
    separateLayers(raw, slotOf(item), bodyRigs[sex], item.under);
    const document = new Document();
    const buffer = document.createBuffer();
    const primitive = addPrimitive(document, buffer, raw, joints[sex], item);
    const mesh = document.createMesh(item.id).addPrimitive(primitive);
    const scene = document
      .createScene('Scene')
      .addChild(document.createNode(item.id).setMesh(mesh));
    scene.setExtras({
      hidden: hiddenBits(raw.meta.hidden, true),
      ...legShape(raw, item, bodyRigs[sex]),
      ...(item.open ? { open: true } : {}),
      ...(item.hood ? { hood: true } : {}),
    });
    const path = join(publicDir, 'worn', `${item.id}.${sex}.glb`);
    await finish(document, path, true);
    entry.bodies.push(sex);
    const triangles = primitive.getIndices().getCount() / 3;
    entry.triangles = Math.max(entry.triangles ?? 0, triangles);
    report[`${item.id}.${sex}`] = {
      triangles,
      from: raw.index.length / 3,
      bytes: (await stat(path)).size,
      unweighted: raw.meta.unweighted,
    };
  }
  if (entry.texture) manifest[item.id] = entry;
}
await mkdir(dirname(manifestPath), { recursive: true });
await writeFile(
  manifestPath,
  `${JSON.stringify(Object.fromEntries(Object.entries(manifest).sort(([a], [b]) => (a < b ? -1 : 1))), null, 2)}\n`,
);
console.table(report);
