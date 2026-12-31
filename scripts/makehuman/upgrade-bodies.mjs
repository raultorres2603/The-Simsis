#!/usr/bin/env node
// TASK-089: gives the packed bodies the canonical skeleton, a face that moves, teeth and a tongue.
//
//   node scripts/makehuman/upgrade-bodies.mjs <raw dir> <library root> [--from dir] [--out dir]
//
// `<raw dir>/<sex>/face.json` comes from `build_face.py`. `--from` holds the bodies `pack.mjs` wrote.
// The vertices of the body, their ids and the order of its joints stay as they are, so every fitted
// garment keeps working; new joints go at the end.
import { readFileSync } from 'node:fs';
import { stat } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { EXTMeshoptCompression } from '@gltf-transform/extensions';
import { io, load, MeshoptEncoder, MeshoptSimplifier, sharp } from './gltf-tools.mjs';
import { SHAPE_REACH } from '../../apps/web/src/game/scene/face/faceShapes.ts';
import { canonicalRig, EYE_JOINTS, TWIST_JOINTS } from './canonical-rig.mjs';
import { positionShoulders, PREFIX, solveRig, THREE } from './rig.mjs';
import { createTwistRig, splitTwist } from '../../apps/web/src/game/makehuman/twistWeights.ts';

const { quantize, prune, dedup, reorder } = await load('@gltf-transform/functions');
const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const argv = process.argv.slice(2);
const option = (name) => (argv.includes(name) ? argv[argv.indexOf(name) + 1] : null);
const [rawDir, library] = argv;
const shipped = join(root, 'apps/web/public/assets/makehuman');
const fromDir = option('--from') ?? join(shipped, 'bodies');
const outDir = option('--out') ?? join(shipped, 'bodies');
const face = JSON.parse(readFileSync(new URL('face.json', import.meta.url), 'utf8'));
const UNITS = 100;
/** Positions and shape movements are rounded to this, in centimetres: 40 µm cannot be seen, and the
 *  bytes that become zero are most of what the file saves. */
const STEP = 1 / 256;
const round = (value) => Math.round(value / STEP) * STEP;
const MOUTH_TRIANGLES = { Teeth: 900, Tongue: 200 };

const accessorOf = (primitive, name) => primitive.getAttribute(name);
const meshNode = (document, name) =>
  document
    .getRoot()
    .listNodes()
    .find((node) => node.getMesh() && node.getName() === name);

/** Where each joint sits in the bind pose, in bind units. */
function jointPoints(skin) {
  const matrices = skin.getInverseBindMatrices().getArray();
  const point = new THREE.Vector3();
  return Object.fromEntries(
    skin.listJoints().map((joint, i) => {
      const bind = new THREE.Matrix4().fromArray(matrices, i * 16).invert();
      return [joint.getName(), { head: point.setFromMatrixPosition(bind).toArray() }];
    }),
  );
}

/** Joints that roll part of the way: node transforms and inverse bind matrices. */
function twistJoints(solved) {
  const byName = new Map(solved.nodes.map((node) => [node.name, node]));
  return TWIST_JOINTS.map(({ name, parent, towards, at }) => {
    const local = new THREE.Vector3(...byName.get(PREFIX + towards).t).multiplyScalar(at);
    const index = solved.joints.indexOf(PREFIX + parent) * 16;
    const inverse = new THREE.Matrix4()
      .makeTranslation(-local.x, -local.y, -local.z)
      .multiply(new THREE.Matrix4().fromArray(solved.inverseBind, index));
    return {
      name: PREFIX + name,
      parent: PREFIX + parent,
      t: local.toArray(),
      inverse: inverse.toArray(),
    };
  });
}

function replaceSkeleton(document, solved, twists, joints) {
  const skin = document.getRoot().listSkins()[0];
  const scene = document.getRoot().listScenes()[0];
  for (const joint of skin.listJoints()) skin.removeJoint(joint);
  for (const node of document.getRoot().listNodes()) if (!node.getMesh()) node.dispose();
  const nodes = solved.nodes.map((node) =>
    document.createNode(node.name).setTranslation(node.t).setRotation(node.r),
  );
  solved.nodes.forEach((node, i) => node.parent >= 0 && nodes[node.parent].addChild(nodes[i]));
  const byName = new Map(nodes.map((node) => [node.getName(), node]));
  for (const twist of twists) {
    const node = document.createNode(twist.name).setTranslation(twist.t);
    byName.get(twist.parent).addChild(node);
    byName.set(twist.name, node);
  }
  scene.addChild(nodes[0]);
  skin.setSkeleton(nodes[0]);
  for (const name of joints) skin.addJoint(byName.get(name));
  const matrices = [...solved.inverseBind, ...twists.flatMap((twist) => twist.inverse)];
  skin.getInverseBindMatrices().setArray(new Float32Array(matrices));
}

/** Nearest raw vertex of each packed one: packing split, reordered and dropped vertices. */
function matchVertices(positions, neutral) {
  const cells = new Map();
  const cell = (p, k) => Math.floor(p[k] / 0.4);
  neutral.forEach((p, i) => {
    const key = [0, 1, 2].map((k) => cell(p, k)).join();
    if (!cells.has(key)) cells.set(key, []);
    cells.get(key).push(i);
  });
  const match = [];
  for (let v = 0; v < positions.length; v += 3) {
    const p = positions.slice(v, v + 3);
    let [best, distance] = [-1, Infinity];
    for (let x = -1; x <= 1; x += 1)
      for (let y = -1; y <= 1; y += 1)
        for (let z = -1; z <= 1; z += 1) {
          const key = [cell(p, 0) + x, cell(p, 1) + y, cell(p, 2) + z].join();
          for (const i of cells.get(key) ?? []) {
            const d = Math.hypot(...neutral[i].map((c, k) => c - p[k]));
            if (d < distance) [best, distance] = [i, d];
          }
        }
    if (distance > 0.05) throw new Error(`vertex ${v / 3} is ${distance} away from the raw mesh`);
    match.push(best);
  }
  return match;
}

const scaled = (points) => points.map((p) => p.map((c) => c * UNITS));

/** Adds the shapes that move this mesh; `source` maps its vertices to those of the raw mesh. */
function addShapes(document, buffer, node, part, source, shapes) {
  const primitive = node.getMesh().listPrimitives()[0];
  const names = [];
  for (const { name } of face.shapes) {
    const rows = new Map((shapes[name][part] ?? []).map(([i, ...delta]) => [i, delta]));
    // Shares of the longest movement: whole numbers are half the size of fractions once compressed.
    const values = new Int16Array(source.length * 3);
    const share = (d) => Math.round((round(d * UNITS) / SHAPE_REACH) * 32767);
    source.forEach((i, v) => {
      const delta = rows.get(i);
      if (delta) values.set(delta.map(share), v * 3);
    });
    if (!values.some(Boolean)) continue;
    const position = document
      .createAccessor()
      .setType('VEC3')
      .setArray(values)
      .setNormalized(true)
      .setBuffer(buffer);
    primitive.addTarget(document.createPrimitiveTarget(name).setAttribute('POSITION', position));
    names.push(name);
  }
  node.getMesh().setExtras({ targetNames: names });
}

/** Moves the triangles that any shape touches out of the body into a mesh of their own. */
function splitFace(document, buffer, bodyNode, skin, shapes) {
  const body = bodyNode.getMesh().listPrimitives()[0];
  const ids = accessorOf(body, '_VID').getArray();
  const moving = new Set();
  for (const shape of Object.values(shapes)) for (const [i] of shape.Body ?? []) moving.add(i);
  const index = body.getIndices().getArray();
  const [stay, go] = [[], []];
  for (let i = 0; i < index.length; i += 3) {
    const triangle = [index[i], index[i + 1], index[i + 2]];
    (triangle.some((v) => moving.has(ids[v])) ? go : stay).push(...triangle);
  }
  body.getIndices().setArray(new Uint16Array(stay));
  const used = [...new Set(go)].sort((a, b) => a - b);
  const slot = new Map(used.map((v, i) => [v, i]));
  const primitive = document.createPrimitive().setMaterial(body.getMaterial());
  for (const name of body.listSemantics()) {
    const from = accessorOf(body, name);
    const size = from.getElementSize();
    const array = new (from.getArray().constructor)(used.length * size);
    used.forEach((v, i) => array.set(from.getArray().slice(v * size, v * size + size), i * size));
    const accessor = document
      .createAccessor()
      .setType(from.getType())
      .setArray(array)
      .setNormalized(from.getNormalized())
      .setBuffer(buffer);
    primitive.setAttribute(name, accessor);
  }
  const indices = new Uint16Array(go.map((v) => slot.get(v)));
  primitive.setIndices(
    document.createAccessor().setType('SCALAR').setArray(indices).setBuffer(buffer),
  );
  const mesh = document.createMesh('Face').addPrimitive(primitive);
  const node = document.createNode('Face').setMesh(mesh).setSkin(skin);
  document.getRoot().listScenes()[0].addChild(node);
  return { node, source: used.map((v) => ids[v]) };
}

/** Teeth and tongue, simplified, fixed to the head and moved by the jaw shapes. */
function addMouthPart(document, buffer, name, raw, skin, headJoint) {
  const neutral = scaled(raw.neutral[name]);
  const corners = new Map();
  const [position, uv, source, index] = [[], [], [], []];
  raw.faces[name].forEach((triangle, t) =>
    triangle.forEach((v, k) => {
      const key = [v, ...raw.uvs[name][t][k]].join();
      if (!corners.has(key)) {
        corners.set(key, source.length);
        source.push(v);
        position.push(...neutral[v]);
        uv.push(raw.uvs[name][t][k][0], 1 - raw.uvs[name][t][k][1]);
      }
      index.push(corners.get(key));
    }),
  );
  const limit = MOUTH_TRIANGLES[name] * 3;
  const points = new Float32Array(position);
  const [simple] = MeshoptSimplifier.simplify(new Uint32Array(index), points, 3, limit, 0.05);
  const used = [...new Set(simple)];
  const slot = new Map(used.map((v, i) => [v, i]));
  const geometry = new THREE.BufferGeometry();
  const pick = (values, size) =>
    new Float32Array(used.flatMap((v) => values.slice(v * size, v * size + size)));
  geometry.setAttribute('position', new THREE.BufferAttribute(pick(position, 3), 3));
  geometry.setIndex([...simple].map((v) => slot.get(v)));
  geometry.computeVertexNormals();
  const accessor = (type, array, normalized = false) =>
    document
      .createAccessor()
      .setType(type)
      .setArray(array)
      .setNormalized(normalized)
      .setBuffer(buffer);
  const joints = new Uint8Array(used.length * 4);
  const weights = new Uint8Array(used.length * 4);
  for (let v = 0; v < used.length; v += 1) [joints[v * 4], weights[v * 4]] = [headJoint, 255];
  const material = document.createMaterial(`${name}Material`).setRoughnessFactor(0.35);
  const primitive = document
    .createPrimitive()
    .setAttribute('POSITION', accessor('VEC3', geometry.attributes.position.array))
    .setAttribute('NORMAL', accessor('VEC3', geometry.attributes.normal.array))
    .setAttribute('TEXCOORD_0', accessor('VEC2', pick(uv, 2)))
    .setAttribute('JOINTS_0', accessor('VEC4', joints))
    .setAttribute('WEIGHTS_0', accessor('VEC4', weights, true))
    .setIndices(accessor('SCALAR', new Uint16Array(geometry.index.array)))
    .setMaterial(material);
  const mesh = document.createMesh(name).addPrimitive(primitive);
  const node = document.createNode(name).setMesh(mesh).setSkin(skin);
  document.getRoot().listScenes()[0].addChild(node);
  return { node, source: used.map((v) => source[v]) };
}

/** Every eyeball turns with its own joint instead of being part of the head. */
function bindEyes(document, joints) {
  const eyes = meshNode(document, 'Eyes').getMesh().listPrimitives()[0];
  const position = accessorOf(eyes, 'POSITION').getArray();
  const [joint, weight] = ['JOINTS_0', 'WEIGHTS_0'].map((name) => accessorOf(eyes, name));
  const [toJoint, toWeight] = [
    new Uint8Array(joint.getArray().length),
    new Uint8Array(weight.getArray().length),
  ];
  for (let v = 0; v < position.length / 3; v += 1) {
    toJoint[v * 4] = joints.indexOf(PREFIX + EYE_JOINTS[position[v * 3] > 0 ? 0 : 1]);
    toWeight[v * 4] = 255;
  }
  joint.setArray(toJoint);
  weight.setArray(toWeight).setNormalized(true);
}

/** The twist joints take over part of the arms of every skinned mesh of the file. */
function twistMeshes(document, joints, measured) {
  const names = joints.map((name) => name.slice(PREFIX.length));
  const rig = createTwistRig(names, (name) => measured[PREFIX + name]?.head);
  for (const node of document.getRoot().listNodes()) {
    if (!node.getMesh()) continue;
    const primitive = node.getMesh().listPrimitives()[0];
    const [joint, weight] = ['JOINTS_0', 'WEIGHTS_0'].map((name) => accessorOf(primitive, name));
    const position = accessorOf(primitive, 'POSITION').getArray();
    const [toJoint, toWeight] = [joint.getArray().slice(), weight.getArray().slice()];
    for (let v = 0; v < position.length / 3; v += 1) {
      const slot = v * 4;
      const own = [...toJoint.slice(slot, slot + 4)];
      const share = [...toWeight.slice(slot, slot + 4)].map((value) => value / 255);
      if (!splitTwist(rig, [...position.slice(v * 3, v * 3 + 3)], own, share)) continue;
      const bytes = share.map((value) => Math.round(value * 255));
      bytes[bytes.indexOf(Math.max(...bytes))] += 255 - bytes.reduce((sum, value) => sum + value);
      toJoint.set(own, slot);
      toWeight.set(bytes, slot);
    }
    joint.setArray(toJoint);
    weight.setArray(toWeight);
  }
}

async function upgrade(sex) {
  const document = await io.read(join(fromDir, `${sex}.glb`));
  const skin = document.getRoot().listSkins()[0];
  const buffer = document.getRoot().listBuffers()[0];
  const legacy = skin.listJoints().map((joint) => joint.getName());
  const measured = jointPoints(skin);
  positionShoulders(measured, sex);
  if (argv.includes('--rebind')) {
    const order = legacy.slice(0, -TWIST_JOINTS.length);
    const solved = solveRig({ ...canonicalRig(), joints: order }, measured, 1);
    const twists = twistJoints(solved);
    if (twists.some(({ name }, i) => legacy[order.length + i] !== name))
      throw new Error('Expected canonical body with trailing twist joints');
    replaceSkeleton(document, solved, twists, legacy);
    await writeBody(document, sex, legacy);
    return;
  }
  if (legacy.some((name) => name.endsWith('Twist')))
    throw new Error(`${sex}.glb is already upgraded: pass the output of pack.mjs with --from`);
  const raw = JSON.parse(readFileSync(join(rawDir, sex, 'face.json'), 'utf8'));
  for (const eye of EYE_JOINTS)
    measured[PREFIX + eye] = {
      head: raw.eyes[eye.replace('Eye', '')].center.map((c) => c * UNITS),
    };
  const rig = canonicalRig();
  const order = [...new Set([...legacy, ...EYE_JOINTS.map((eye) => PREFIX + eye)])];
  const solved = solveRig({ ...rig, joints: order }, measured, 1);
  const twists = twistJoints(solved);
  const joints = [...order, ...twists.map((twist) => twist.name)];
  replaceSkeleton(document, solved, twists, joints);
  bindEyes(document, joints);

  const bodyNode = meshNode(document, 'Body');
  const { node: faceNode, source } = splitFace(document, buffer, bodyNode, skin, raw.shapes);
  addShapes(document, buffer, faceNode, 'Body', source, raw.shapes);
  for (const name of ['Eyelashes', 'Eyebrows']) {
    const node = meshNode(document, name);
    const positions = accessorOf(node.getMesh().listPrimitives()[0], 'POSITION').getArray();
    const match = matchVertices(positions, scaled(raw.neutral[name]));
    addShapes(document, buffer, node, name, match, raw.shapes);
  }
  const headJoint = joints.indexOf(`${PREFIX}Head`);
  for (const name of ['Teeth', 'Tongue']) {
    const part = addMouthPart(document, buffer, name, raw, skin, headJoint);
    addShapes(document, buffer, part.node, name, part.source, raw.shapes);
  }
  twistMeshes(document, joints, measured);

  for (const mesh of document.getRoot().listMeshes()) {
    const position = accessorOf(mesh.listPrimitives()[0], 'POSITION');
    position.setArray(position.getArray().map(round));
  }
  await document.transform(
    prune({ keepAttributes: true, keepLeaves: true, keepExtras: true }),
    dedup(),
    // Neighbours next to each other: the same mesh in fewer bytes. Garments know the skin by `_VID`.
    reorder({ encoder: MeshoptEncoder, target: 'size' }),
    quantize({ pattern: /^(NORMAL|TEXCOORD_0)$/, quantizeNormal: 10, quantizeTexcoord: 12 }),
  );
  await writeBody(document, sex, joints);
}

async function writeBody(document, sex, joints) {
  document
    .createExtension(EXTMeshoptCompression)
    .setRequired(true)
    .setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.QUANTIZE });
  const out = join(outDir, `${sex}.glb`);
  await io.write(out, document);
  console.log(sex, (await stat(out)).size, 'bytes,', joints.length, 'joints');
}

for (const sex of ['male', 'female']) await upgrade(sex);
if (!argv.includes('--rebind'))
  await sharp(join(library, 'unpacked/makehuman_system_assets/teeth/teeth_base/teeth.png'))
    .resize(256, 256, { fit: 'fill' })
    .webp({ quality: 82, effort: 6 })
    .toFile(join(outDir, '../textures/teeth.webp'));
