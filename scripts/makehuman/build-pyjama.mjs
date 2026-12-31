#!/usr/bin/env node
// TASK-098: the fabric of the pyjama. Its cut is that of two garments of the pack, so it only needs textures: dots
// on a soft blue, with a white edge wherever the cloth ends.
//
//   node scripts/makehuman/build-pyjama.mjs
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { io, sharp } from './gltf-tools.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const pack = join(root, 'apps/web/public/assets/makehuman');
const SIZE = 512;
/** Texels between dots, and their radius. */
const DOTS = { apart: 15, radius: 1.9 };
/** Metres of the white edge, and how far from a triangle one is looked for. */
const EDGE = 0.011;
const NEAR = 0.08;
/** Metres: what is smaller than this is a hole under a button and not the end of the cloth. */
const SMALLEST_HEM = 0.1;
const FABRIC = [126, 158, 190];
const DOT = [226, 234, 242];
const TRIM = [240, 240, 236];
/** Everything right of here in the shirt is its buttons, but for the pocket and the collar below. */
const BUTTONS = { u: 0.86, v: 0.8 };

const PARTS = [
  { garment: 'top-1800', texture: 'pyjama-top', hasButtons: true },
  { garment: 'bottom-1809', texture: 'pyjama-bottom', hasButtons: false },
];

async function readMesh(garment) {
  const document = await io.read(join(pack, 'worn', `${garment}.male.glb`));
  const node = document
    .getRoot()
    .listNodes()
    .find((entry) => entry.getMesh());
  const primitive = node.getMesh().listPrimitives()[0];
  const scale = node.getWorldScale();
  const position = primitive.getAttribute('POSITION');
  const uv = primitive.getAttribute('TEXCOORD_0');
  // The skeleton is in centimetres.
  const places = Array.from({ length: position.getCount() }, (_, i) =>
    position.getElement(i, []).map((value, axis) => (value * scale[axis]) / 100),
  );
  const uvs = places.map((_, i) => uv.getElement(i, []));
  return { places, uvs, index: [...primitive.getIndices().getArray()] };
}

const isButton = ({ uvs }, corners) =>
  corners.every((corner) => uvs[corner][0] > BUTTONS.u && uvs[corner][1] < BUTTONS.v);

/** The points of the edges that only one triangle of the cloth has. */
function hems(mesh, hasButtons) {
  const { places, index } = mesh;
  const keyOf = (i) => places[i].map((value) => Math.round(value * 2000)).join();
  const edges = new Map();
  for (let i = 0; i < index.length; i += 3) {
    if (hasButtons && isButton(mesh, [index[i], index[i + 1], index[i + 2]])) continue;
    for (const [a, b] of [
      [0, 1],
      [1, 2],
      [2, 0],
    ]) {
      const ends = [index[i + a], index[i + b]];
      const key = ends.map(keyOf).sort().join('|');
      edges.set(key, edges.has(key) ? null : ends);
    }
  }
  const open = [...edges].filter(([, ends]) => ends);
  return outlines(open.map(([key, ends]) => [key.split('|'), ends.map((i) => places[i])]))
    .filter((outline) => extentOf(outline) > SMALLEST_HEM)
    .flat();
}

/** The edges that follow one another, together. Each comes as the keys of its ends and the ends. */
function outlines(edges) {
  const parent = new Map();
  const rootOf = (key) => {
    let at = key;
    while (parent.has(at)) at = parent.get(at);
    return at;
  };
  for (const [[a, b]] of edges) {
    const [from, to] = [rootOf(a), rootOf(b)];
    if (from !== to) parent.set(from, to);
  }
  const groups = Map.groupBy(edges, ([[a]]) => rootOf(a));
  return [...groups.values()].map((group) => group.map(([, ends]) => ends));
}

function extentOf(outline) {
  const points = outline.flat();
  const sides = [0, 1, 2].map((axis) => points.map((point) => point[axis]));
  return Math.max(...sides.map((side) => Math.max(...side) - Math.min(...side)));
}

function distanceTo([a, b], point) {
  const along = b.map((value, k) => value - a[k]);
  const length = along.reduce((sum, value) => sum + value * value, 0) || 1;
  const t = along.reduce((sum, value, k) => sum + value * (point[k] - a[k]), 0) / length;
  const near = a.map((value, k) => value + along[k] * Math.min(1, Math.max(0, t)));
  return Math.hypot(...near.map((value, k) => value - point[k]));
}

function colourAt(x, y, away) {
  if (away < EDGE) return TRIM;
  // Every other row starts half way.
  const row = Math.round(y / DOTS.apart);
  const shift = row % 2 === 0 ? 0 : DOTS.apart / 2;
  const dx = (((x - shift) % DOTS.apart) + DOTS.apart) % DOTS.apart;
  const near = Math.hypot(Math.min(dx, DOTS.apart - dx), y - row * DOTS.apart);
  const share = Math.min(1, Math.max(0, DOTS.radius + 0.5 - near));
  return FABRIC.map((value, k) => value + (DOT[k] - value) * share);
}

function paint(mesh, hasButtons) {
  const pixels = Buffer.alloc(SIZE * SIZE * 3);
  // What no triangle has is plain fabric, for the texels around the seams.
  for (let i = 0; i < SIZE * SIZE; i += 1) pixels.set(FABRIC, i * 3);
  const edges = hems(mesh, hasButtons);
  const { places, uvs, index } = mesh;
  for (let i = 0; i < index.length; i += 3) {
    const corners = [0, 1, 2].map((k) => index[i + k]);
    const at = corners.map((corner) => uvs[corner].map((value) => value * SIZE));
    const area =
      (at[1][0] - at[0][0]) * (at[2][1] - at[0][1]) - (at[2][0] - at[0][0]) * (at[1][1] - at[0][1]);
    if (Math.abs(area) < 1e-6) continue;
    const isTrim = hasButtons && isButton(mesh, corners);
    const middle = [0, 1, 2].map(
      (axis) => corners.reduce((sum, corner) => sum + places[corner][axis], 0) / 3,
    );
    // Only the hems that this triangle can be near of.
    const near = edges.filter((edge) => distanceTo(edge, middle) < NEAR);
    const [low, high] = [0, 1]
      .map((k) => at.map((corner) => corner[k]))
      .reduce(
        ([lo, hi], values) => [
          [...lo, Math.max(0, Math.floor(Math.min(...values)) - 1)],
          [...hi, Math.min(SIZE - 1, Math.ceil(Math.max(...values)) + 1)],
        ],
        [[], []],
      );
    for (let y = low[1]; y <= high[1]; y += 1) {
      for (let x = low[0]; x <= high[0]; x += 1) {
        const shares = [0, 1, 2].map((k) => {
          const [p, q] = [at[(k + 1) % 3], at[(k + 2) % 3]];
          return ((p[0] - x) * (q[1] - y) - (q[0] - x) * (p[1] - y)) / area;
        });
        // A little beyond the triangle, so that no seam shows.
        if (Math.min(...shares) < -0.35) continue;
        const point = [0, 1, 2].map((axis) =>
          corners.reduce((sum, corner, k) => sum + places[corner][axis] * shares[k], 0),
        );
        const away = isTrim ? 0 : Math.min(...near.map((edge) => distanceTo(edge, point)));
        pixels.set(colourAt(x, y, away).map(Math.round), (y * SIZE + x) * 3);
      }
    }
  }
  return pixels;
}

for (const { garment, texture, hasButtons } of PARTS) {
  const pixels = paint(await readMesh(garment), hasButtons);
  const file = join(pack, 'textures', `${texture}.webp`);
  const { size } = await sharp(pixels, { raw: { width: SIZE, height: SIZE, channels: 3 } })
    .webp({ quality: 82, effort: 6 })
    .toFile(file);
  console.log(`${texture}: ${size} bytes`);
}
