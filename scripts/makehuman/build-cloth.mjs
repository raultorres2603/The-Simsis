#!/usr/bin/env node
/**
 * TASK-096: writes the simulation mesh of every garment in `cloth.json`, from the files that
 * `pack.mjs` left in `apps/web/public/assets/makehuman/`. It needs no Blender.
 *
 *   node scripts/makehuman/build-cloth.mjs [--check] [--only id,id] [--verbose]
 *
 * `--check` writes nothing and fails when a file is missing, left over or out of date.
 * The layout of a file is read by `apps/web/src/game/cloth/clothFile.ts`.
 */
import { existsSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildTube } from './clothGrid.mjs';
import { io } from './gltf-tools.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const ASSETS = resolve(HERE, '../../apps/web/public/assets/makehuman');
/** The garments the game asks a cloth file for. */
const LIST = resolve(HERE, '../../apps/web/src/game/cloth/clothGarments.json');
const SEXES = ['female', 'male'];
const VERSION = 2;
/** Vertices of the MakeHuman base mesh, by the number the body files keep in `_VID`. */
const BODY_VERTICES = 13380;
/**
 * The skin that shows when the hem lifts is drawn: where the cloth hangs this far from it and no
 * higher than this above the hem, by how much each part moves. Further up nobody sees it, and it
 * would come through the folds.
 */
const BARE_GAP = 4;
const BARE_HEIGHT = {
  skirt: 35,
  coat: 35,
  hem: 10,
  ends: 0,
  legLeft: 10,
  legRight: 10,
  sleeveLeft: 20,
  sleeveRight: 20,
};
export const FABRICS = ['cotton', 'denim', 'silk', 'wool', 'knit'];
export const PARTS = [
  'skirt',
  'coat',
  'hem',
  'ends',
  'legLeft',
  'legRight',
  'sleeveLeft',
  'sleeveRight',
];

const isArm = (joint) => /Shoulder|Arm|Hand/.test(joint);
const isLeg = (joint) => /UpLeg|Leg|Foot|Toe/.test(joint);

/** A mesh as world points with, for each vertex, its share of weight by joint name. */
function readMesh(node, jointNames) {
  const matrix = node.getWorldMatrix();
  const primitive = node.getMesh().listPrimitives()[0];
  const position = primitive.getAttribute('POSITION');
  const joint = primitive.getAttribute('JOINTS_0');
  const weight = primitive.getAttribute('WEIGHTS_0');
  const points = [];
  const weights = [];
  const [p, j, w] = [[], [], []];
  for (let i = 0; i < position.getCount(); i += 1) {
    position.getElement(i, p);
    points.push(
      [0, 1, 2].map(
        (k) => matrix[k] * p[0] + matrix[4 + k] * p[1] + matrix[8 + k] * p[2] + matrix[12 + k],
      ),
    );
    joint.getElement(i, j);
    weight.getElement(i, w);
    const share = {};
    for (let k = 0; k < 4; k += 1)
      if (w[k] > 0) share[jointNames[j[k]]] = (share[jointNames[j[k]]] ?? 0) + w[k];
    weights.push(share);
  }
  const index = primitive.getIndices();
  const triangles = [];
  for (let i = 0; i < index.getCount(); i += 3)
    triangles.push([index.getScalar(i), index.getScalar(i + 1), index.getScalar(i + 2)]);
  return { points, weights, triangles };
}

async function readBody(sex) {
  const root = (await io.read(join(ASSETS, 'bodies', `${sex}.glb`))).getRoot();
  const skin = root.listSkins()[0];
  const names = skin.listJoints().map((node) => node.getName().replace(/^mixamorig:?/, ''));
  // Where a joint is when the mesh is not deformed: the inverse of its bind matrix.
  const inverse = skin.getInverseBindMatrices();
  const joints = {};
  names.forEach((name, i) => {
    const m = inverse.getElement(i, []);
    joints[name] = [0, 1, 2].map(
      (k) => -(m[k * 4] * m[12] + m[k * 4 + 1] * m[13] + m[k * 4 + 2] * m[14]),
    );
  });
  const node = root.listNodes().find((entry) => entry.getName() === 'Body');
  const id = node.getMesh().listPrimitives()[0].getAttribute('_VID');
  const ids = Array.from({ length: id.getCount() }, (_, i) => id.getScalar(i));
  return { names, joints, ids, mesh: readMesh(node, names) };
}

const shareOf = (share, test) =>
  Object.entries(share).reduce((sum, [name, value]) => sum + (test(name) ? value : 0), 0);

/** The nearest body vertex, through a grid of cubes. */
function nearestIn(points) {
  const SIZE = 6;
  const cells = new Map();
  const key = (x, y, z) => `${x},${y},${z}`;
  for (const point of points) {
    const id = key(...point.map((value) => Math.floor(value / SIZE)));
    if (!cells.has(id)) cells.set(id, []);
    cells.get(id).push(point);
  }
  return (point) => {
    const [cx, cy, cz] = point.map((value) => Math.floor(value / SIZE));
    let best = Infinity;
    for (let reach = 0; reach <= 5 && best > reach * SIZE - SIZE; reach += 1) {
      for (let x = -reach; x <= reach; x += 1)
        for (let y = -reach; y <= reach; y += 1)
          for (let z = -reach; z <= reach; z += 1) {
            if (Math.max(Math.abs(x), Math.abs(y), Math.abs(z)) !== reach) continue;
            for (const other of cells.get(key(cx + x, cy + y, cz + z)) ?? [])
              best = Math.min(best, Math.hypot(...point.map((value, k) => value - other[k])));
          }
    }
    return best;
  };
}

/** Which vertices a kind of part takes, its axis, its grid and the body it hangs around. */
function describePart(kind, body, garment) {
  const { joints } = body;
  const waist = joints.Spine[1];
  const lowest = (test) =>
    garment.points.reduce(
      (low, point, i) => (test(garment.weights[i]) ? Math.min(low, point[1]) : low),
      Infinity,
    );
  if (['skirt', 'coat', 'hem', 'ends'].includes(kind)) {
    const takes = (share) => shareOf(share, isArm) < 0.3;
    const chest = joints.Spine2[1];
    const start = {
      skirt: waist,
      coat: waist,
      hem: mid(joints.Spine, joints.Spine1)[1],
      ends: chest,
    }[kind];
    const end = lowest(takes);
    const around = (y) => {
      const near = garment.points.filter(
        (point, i) => Math.abs(point[1] - y) < 6 && takes(garment.weights[i]),
      );
      const z = near.map((point) => point[2]);
      return near.length > 0 ? (Math.min(...z) + Math.max(...z)) / 2 : 0;
    };
    return {
      takes,
      axis: { from: [0, start, around(start)], to: [0, end, around(end + 6)], front: [0, 0, 1] },
      columns: kind === 'ends' ? 9 : 32,
      rows: 17,
      body: (share) => shareOf(share, isArm) < 0.3,
    };
  }
  const side = kind.endsWith('Left') ? 'Left' : 'Right';
  if (kind.startsWith('leg')) {
    const mine = (name) => name.startsWith(side) && isLeg(name);
    const [hip, ankle] = [joints[`${side}UpLeg`], joints[`${side}Foot`]];
    const takes = (share) => shareOf(share, mine) > 0.5;
    const end = lowest(takes);
    const t = (hip[1] - end) / (hip[1] - ankle[1]);
    const to = hip.map((value, k) => mix(value, ankle[k], t));
    return {
      takes,
      axis: { from: hip.map((value, k) => mix(value, to[k], 0.12)), to, front: [0, 0, 1] },
      columns: 14,
      rows: 11,
      isClosed: true,
      body: (share) => shareOf(share, mine) > 0.5,
    };
  }
  const mine = (name) => name.startsWith(side) && isArm(name);
  const [shoulder, wrist] = [joints[`${side}Arm`], joints[`${side}Hand`]];
  const takes = (share) => shareOf(share, mine) > 0.6;
  const reach = garment.points.reduce(
    (far, point, i) => (takes(garment.weights[i]) ? Math.max(far, Math.abs(point[0])) : far),
    0,
  );
  const t = (reach - Math.abs(shoulder[0])) / (Math.abs(wrist[0]) - Math.abs(shoulder[0]));
  const to = shoulder.map((value, k) => mix(value, wrist[k], t));
  return {
    takes,
    axis: { from: shoulder.map((value, k) => mix(value, to[k], 0.2)), to, front: [0, 0, 1] },
    columns: 12,
    rows: 9,
    isClosed: true,
    body: (share) => shareOf(share, mine) > 0.5,
  };
}

const mix = (a, b, t) => a + (b - a) * t;
const mid = (a, b) => a.map((value, k) => mix(value, b[k], 0.5));

function buildGarment(spec, body, garment) {
  const vertexCount = garment.points.length;
  const partOf = new Uint8Array(vertexCount);
  const coordinates = new Uint16Array(vertexCount * 2);
  const parts = [];
  const bare = new Uint8Array(Math.ceil(BODY_VERTICES / 8));
  for (const kind of spec.parts) {
    const part = describePart(kind, body, garment);
    const mine = garment.weights.map((share, i) => partOf[i] === 0 && part.takes(share));
    const triangles = garment.triangles
      .filter((corners) => corners.every((corner) => mine[corner]))
      .map((corners) => corners.map((corner) => garment.points[corner]));
    const gapAt = nearestIn(body.mesh.points.filter((_, i) => part.body(body.mesh.weights[i])));
    const vertices = mine.flatMap((isMine, i) => (isMine ? [i] : []));
    const tube = buildTube(
      { ...part, ...spec, triangles, vertices: vertices.map((i) => garment.points[i]) },
      gapAt,
    );
    parts.push({ kind, ...tube });
    body.mesh.points.forEach((point, i) => {
      if (!part.body(body.mesh.weights[i]) || tube.gapUnder(point) < BARE_GAP) return;
      if (tube.aboveHem(point) > BARE_HEIGHT[kind]) return;
      bare[body.ids[i] >> 3] |= 1 << (body.ids[i] & 7);
    });
    tube.coordinates.forEach((place, k) => {
      if (!place) return;
      partOf[vertices[k]] = parts.length;
      coordinates[vertices[k] * 2] = Math.round(place[0] * 65535);
      coordinates[vertices[k] * 2 + 1] = Math.round(place[1] * 65535);
    });
  }
  return { fabric: spec.fabric, vertexCount, parts, partOf, coordinates, bare };
}

/**
 * Little endian. Header, then each part, then the part of every vertex in half a byte, `u` and `v`
 * of those that have one, and the skin to show.
 */
function encode({ fabric, vertexCount, parts, partOf, coordinates, bare }) {
  const loose = coordinates.filter((_, i) => partOf[i >> 1] > 0);
  const halves = Buffer.alloc(Math.ceil(vertexCount / 2));
  partOf.forEach((part, i) => {
    halves[i >> 1] |= part << ((i & 1) * 4);
  });
  const size =
    8 +
    parts.reduce((sum, { columns, rows }) => sum + 4 + columns * rows * 8, 0) +
    halves.length +
    loose.length * 2 +
    bare.length;
  const bytes = Buffer.alloc(size);
  let at = bytes.write('CLO', 0, 'latin1');
  at = bytes.writeUInt8(VERSION, at);
  at = bytes.writeUInt8(FABRICS.indexOf(fabric), at);
  at = bytes.writeUInt8(parts.length, at);
  at = bytes.writeUInt16LE(vertexCount, at);
  for (const { kind, isOpen, columns, rows } of parts) {
    at = bytes.writeUInt8(PARTS.indexOf(kind), at);
    at = bytes.writeUInt8(isOpen ? 1 : 0, at);
    at = bytes.writeUInt8(columns, at);
    at = bytes.writeUInt8(rows, at);
  }
  // Hundredths of a bind unit: a tenth of a millimetre.
  for (const { places, gaps } of parts)
    places.forEach((place, i) => {
      for (const value of [...place, Math.min(gaps[i], 300)])
        at = bytes.writeInt16LE(Math.round(value * 100), at);
    });
  at += halves.copy(bytes, at);
  for (const value of loose) at = bytes.writeUInt16LE(value, at);
  Buffer.from(bare).copy(bytes, at);
  return bytes;
}

async function main() {
  const args = process.argv.slice(2);
  const isCheck = args.includes('--check');
  const only = args.includes('--only') ? args[args.indexOf('--only') + 1].split(',') : null;
  const { garments } = JSON.parse(readFileSync(join(HERE, 'cloth.json'), 'utf8'));
  const expected = new Set();
  const stale = [];
  for (const sex of SEXES) {
    const body = await readBody(sex);
    for (const [id, spec] of Object.entries(garments)) {
      const source = join(ASSETS, 'worn', `${id}.${sex}.glb`);
      if (!existsSync(source)) continue;
      const name = `${id}.${sex}.cloth`;
      expected.add(name);
      if (only && !only.includes(id)) continue;
      const root = (await io.read(source)).getRoot();
      const node = root.listNodes().find((entry) => entry.getMesh());
      const garment = buildGarment(spec, body, readMesh(node, body.names));
      if (args.includes('--verbose'))
        for (const { kind, isOpen, gaps, top, columns } of garment.parts)
          console.log(
            `${name} ${kind}${isOpen ? ' open' : ''} from ${top.toFixed(0)}, gap by row:`,
            Array.from({ length: gaps.length / columns }, (_, row) =>
              Math.round(Math.max(...gaps.slice(row * columns, (row + 1) * columns))),
            ).join(' '),
          );
      const bytes = encode(garment);
      const path = join(ASSETS, 'worn', name);
      if (existsSync(path) && readFileSync(path).equals(bytes)) continue;
      if (isCheck) stale.push(name);
      else writeFileSync(path, bytes);
    }
  }
  for (const name of readdirSync(join(ASSETS, 'worn'))) {
    if (!name.endsWith('.cloth') || expected.has(name)) continue;
    if (isCheck) stale.push(name);
    else rmSync(join(ASSETS, 'worn', name));
  }
  const list = `${JSON.stringify(Object.keys(garments), null, 2)}\n`;
  if (isCheck && readFileSync(LIST, 'utf8') !== list) stale.push('clothGarments.json');
  if (!isCheck) writeFileSync(LIST, list);
  if (stale.length > 0) throw new Error(`out of date, run build-cloth.mjs: ${stale.join(', ')}`);
  console.log(`${expected.size} cloth files ${isCheck ? 'checked' : 'ready'}`);
}

await main();
