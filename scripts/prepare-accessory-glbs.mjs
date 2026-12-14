#!/usr/bin/env node
/**
 * TASK-040 slice 40E: closed intake conversion for the four 3DAssets.dev CC0
 * accessory GLBs.
 *
 * Opt-in host tool, never imported by the app, build, CI, or container startup.
 * It does NOT touch the network. The four source GLBs are fetched once, by hand,
 * from the literal CDN URLs below (see docs/reviews/TASK-040/40E.md) into an
 * external directory; this script then
 *   1. refuses any source whose SHA-256 differs from the pinned value,
 *   2. bakes the node transforms into the vertices and expands the
 *      KHR_mesh_quantization integers to plain float32,
 *   3. merges every primitive into one primitive with one material, carrying
 *      the original per-material base colour as COLOR_0 (spec 5.2: one
 *      material per accessory), and
 *   4. writes an uncompressed GLB (no Draco, Meshopt, KTX2, or texture).
 * It checks the spec 5.2 caps (<= 60 KB, <= 3000 triangles, 1 material) on the
 * result and prints one JSON record per asset.
 *
 * Usage: node scripts/prepare-accessory-glbs.mjs --source <dir> [--output <dir>]
 * Node 24 built-ins only.
 */

import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

export const MAX_BYTES = 60 * 1024;
export const MAX_TRIANGLES = 3000;

/** The closed allowlist. Nothing outside these records is converted. */
export const ACCESSORY_SOURCES = Object.freeze([
  {
    key: 'knitBeanie',
    sourceFile: 'beanie.glb',
    slug: 'snowboard-gear-and-freestyle-riders-beanie-39bf44ab',
    assetId: '27164',
    cdnUrl: 'https://cdn.3dassets.dev/assets/27164/v1/model.glb',
    sourceBytes: 23_232,
    sourceSha256: '36bf2785c0f793b2c54da0047db204da3aa8208fa3d68eda3ff090e6fc3a17fc',
    output: 'knit-beanie.glb',
    nodeName: 'knit-beanie',
  },
  {
    key: 'bucketHat',
    sourceFile: 'hat.glb',
    slug: 'harbor-and-tackle-fishing-hat-05d4dad9',
    assetId: '19577',
    cdnUrl: 'https://cdn.3dassets.dev/assets/19577/v1/model.glb',
    sourceBytes: 23_748,
    sourceSha256: '76896529a924bd8ac432f9fbd1698f30bd4d79c7c4b293f84877f2c35776f435',
    output: 'bucket-hat.glb',
    nodeName: 'bucket-hat',
    // The source's "rubber" node is a loose ring that sticks out in front of
    // the brim; it is left out of the derivative.
    omitNodes: ['rubber'],
  },
  {
    key: 'sportSunglasses',
    sourceFile: 'sunglasses.glb',
    slug: 'beach-surf-and-paddle-kit-sport-sunglasses-b28a0db7',
    assetId: '39447',
    cdnUrl: 'https://cdn.3dassets.dev/assets/39447/v1/model.glb',
    sourceBytes: 24_056,
    sourceSha256: 'b1ad95b5864a76d0895f64ab33dbfd0fb87c4e978f54e531cd1f58bbdec6164d',
    output: 'sport-sunglasses.glb',
    nodeName: 'sport-sunglasses',
  },
  {
    key: 'skateBackpack',
    sourceFile: 'backpack.glb',
    slug: 'skate-park-and-street-sports-skate-backpack-81ef550e',
    assetId: '33538',
    cdnUrl: 'https://cdn.3dassets.dev/assets/33538/v1/model.glb',
    sourceBytes: 9_620,
    sourceSha256: 'ca71a4472c91896a176c59d27ef754a120af0629fd467ff6cd008423fcbaea75',
    output: 'skate-backpack.glb',
    nodeName: 'skate-backpack',
  },
]);

const COMPONENT = {
  5120: { bytes: 1, read: (v, o) => v.getInt8(o), max: 127 },
  5121: { bytes: 1, read: (v, o) => v.getUint8(o), max: 255 },
  5122: { bytes: 2, read: (v, o) => v.getInt16(o, true), max: 32767 },
  5123: { bytes: 2, read: (v, o) => v.getUint16(o, true), max: 65535 },
  5125: { bytes: 4, read: (v, o) => v.getUint32(o, true), max: 4294967295 },
  5126: { bytes: 4, read: (v, o) => v.getFloat32(o, true), max: 1 },
};
const TYPE_SIZE = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 };

function fail(message) {
  throw new Error(message);
}

export function sha256(buffer) {
  return createHash('sha256').update(buffer).digest('hex');
}

export function parseGlb(buffer) {
  if (buffer.length < 20 || buffer.readUInt32LE(0) !== 0x46546c67) fail('not a GLB');
  if (buffer.readUInt32LE(4) !== 2) fail('GLB version must be 2');
  if (buffer.readUInt32LE(8) !== buffer.length) fail('GLB length header mismatch');
  const jsonLength = buffer.readUInt32LE(12);
  if (buffer.readUInt32LE(16) !== 0x4e4f534a) fail('first chunk must be JSON');
  const json = JSON.parse(buffer.subarray(20, 20 + jsonLength).toString('utf8'));
  const binHeader = 20 + jsonLength;
  if (buffer.readUInt32LE(binHeader + 4) !== 0x004e4942) fail('second chunk must be BIN');
  const binLength = buffer.readUInt32LE(binHeader);
  const bin = buffer.subarray(binHeader + 8, binHeader + 8 + binLength);
  return { json, bin };
}

function readAccessor(json, bin, index) {
  const accessor = json.accessors[index];
  const spec = COMPONENT[accessor.componentType];
  const width = TYPE_SIZE[accessor.type];
  if (!spec || !width) fail(`unsupported accessor ${index}`);
  if (accessor.sparse) fail('sparse accessors are not supported');
  const view = json.bufferViews[accessor.bufferView];
  const stride = view.byteStride ?? spec.bytes * width;
  const base = (view.byteOffset ?? 0) + (accessor.byteOffset ?? 0);
  const data = new DataView(bin.buffer, bin.byteOffset, bin.byteLength);
  const out = new Float64Array(accessor.count * width);
  for (let i = 0; i < accessor.count; i += 1) {
    for (let c = 0; c < width; c += 1) {
      const raw = spec.read(data, base + i * stride + c * spec.bytes);
      out[i * width + c] = accessor.normalized ? Math.max(raw / spec.max, -1) : raw;
    }
  }
  return out;
}

/** Local matrix of a node limited to translation + uniform scale (all inputs). */
function nodeTransform(node) {
  if (node.matrix || node.rotation) fail(`node ${node.name} has a matrix/rotation`);
  const [sx, sy, sz] = node.scale ?? [1, 1, 1];
  if (Math.abs(sx - sy) > 1e-6 || Math.abs(sx - sz) > 1e-6) fail(`node ${node.name} scale`);
  return { t: node.translation ?? [0, 0, 0], s: sx };
}

export function convertAccessory(source, record) {
  const { json, bin } = parseGlb(source);
  const required = json.extensionsRequired ?? [];
  if (required.some((name) => name !== 'KHR_mesh_quantization')) {
    fail(`${record.key}: unexpected required extension ${required.join(',')}`);
  }
  if ((json.textures ?? []).length > 0 || (json.images ?? []).length > 0) {
    fail(`${record.key}: textures are not expected`);
  }
  if ((json.animations ?? []).length > 0 || (json.skins ?? []).length > 0) {
    fail(`${record.key}: animation/skin is not expected`);
  }

  const positions = [];
  const normals = [];
  const colors = [];
  const indices = [];
  let anyIndexed = false;
  let vertexCount = 0;

  const walk = (nodeIndex, parent) => {
    const node = json.nodes[nodeIndex];
    if ((record.omitNodes ?? []).includes(node.name)) return;
    const local = nodeTransform(node);
    const world = {
      t: [0, 1, 2].map((a) => parent.t[a] + parent.s * local.t[a]),
      s: parent.s * local.s,
    };
    if (node.mesh !== undefined) {
      for (const primitive of json.meshes[node.mesh].primitives) {
        if ((primitive.mode ?? 4) !== 4) fail('only triangle lists are supported');
        const position = readAccessor(json, bin, primitive.attributes.POSITION);
        const normal = readAccessor(json, bin, primitive.attributes.NORMAL);
        const base = json.materials[primitive.material ?? 0].pbrMetallicRoughness.baseColorFactor;
        const count = position.length / 3;
        for (let i = 0; i < count; i += 1) {
          for (let a = 0; a < 3; a += 1) {
            positions.push(world.t[a] + world.s * position[i * 3 + a]);
            normals.push(normal[i * 3 + a]);
            colors.push(base[a]);
          }
        }
        if (primitive.indices !== undefined) {
          anyIndexed = true;
          for (const value of readAccessor(json, bin, primitive.indices)) {
            indices.push(vertexCount + value);
          }
        } else {
          for (let i = 0; i < count; i += 1) indices.push(vertexCount + i);
        }
        vertexCount += count;
      }
    }
    for (const child of node.children ?? []) walk(child, world);
  };
  for (const root of json.scenes[json.scene ?? 0].nodes) walk(root, { t: [0, 0, 0], s: 1 });

  // Normalise the normals (uniform scale keeps directions, but the integer
  // quantization leaves them slightly off unit length).
  for (let i = 0; i < vertexCount; i += 1) {
    const length = Math.hypot(normals[i * 3], normals[i * 3 + 1], normals[i * 3 + 2]) || 1;
    for (let a = 0; a < 3; a += 1) normals[i * 3 + a] /= length;
  }

  const min = [Infinity, Infinity, Infinity];
  const max = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < vertexCount; i += 1) {
    for (let a = 0; a < 3; a += 1) {
      min[a] = Math.min(min[a], positions[i * 3 + a]);
      max[a] = Math.max(max[a], positions[i * 3 + a]);
    }
  }

  const chunks = [];
  const bufferViews = [];
  const accessors = [];
  let offset = 0;
  const pushView = (typed, target, accessor) => {
    const bytes = Buffer.from(typed.buffer, typed.byteOffset, typed.byteLength);
    const padded = Buffer.alloc(Math.ceil(bytes.length / 4) * 4);
    bytes.copy(padded);
    bufferViews.push({ buffer: 0, byteOffset: offset, byteLength: bytes.length, target });
    accessors.push({ bufferView: bufferViews.length - 1, ...accessor });
    chunks.push(padded);
    offset += padded.length;
  };
  const round = (list) => Float32Array.from(list);
  pushView(round(positions), 34962, {
    componentType: 5126,
    count: vertexCount,
    type: 'VEC3',
    min: min.map((v) => Math.fround(v)),
    max: max.map((v) => Math.fround(v)),
  });
  pushView(round(normals), 34962, { componentType: 5126, count: vertexCount, type: 'VEC3' });
  pushView(round(colors), 34962, { componentType: 5126, count: vertexCount, type: 'VEC3' });
  if (anyIndexed) {
    if (vertexCount > 65535) fail('too many vertices for uint16 indices');
    pushView(Uint16Array.from(indices), 34963, {
      componentType: 5123,
      count: indices.length,
      type: 'SCALAR',
    });
  }

  const outJson = {
    asset: { version: '2.0', generator: 'scripts/prepare-accessory-glbs.mjs (TASK-040 40E)' },
    scene: 0,
    scenes: [{ nodes: [0] }],
    nodes: [{ name: record.nodeName, mesh: 0 }],
    meshes: [
      {
        name: record.nodeName,
        primitives: [
          {
            attributes: { POSITION: 0, NORMAL: 1, COLOR_0: 2 },
            ...(anyIndexed ? { indices: 3 } : {}),
            material: 0,
            mode: 4,
          },
        ],
      },
    ],
    materials: [
      {
        name: 'accessory-vertex-color',
        pbrMetallicRoughness: {
          baseColorFactor: [1, 1, 1, 1],
          metallicFactor: 0,
          roughnessFactor: 0.8,
        },
      },
    ],
    accessors,
    bufferViews,
    buffers: [{ byteLength: offset }],
  };

  const jsonBytes = Buffer.from(JSON.stringify(outJson), 'utf8');
  const jsonPadded = Buffer.concat([
    jsonBytes,
    Buffer.alloc((4 - (jsonBytes.length % 4)) % 4, 0x20),
  ]);
  const binPadded = Buffer.concat(chunks);
  const total = 12 + 8 + jsonPadded.length + 8 + binPadded.length;
  const header = Buffer.alloc(12);
  header.writeUInt32LE(0x46546c67, 0);
  header.writeUInt32LE(2, 4);
  header.writeUInt32LE(total, 8);
  const jsonHead = Buffer.alloc(8);
  jsonHead.writeUInt32LE(jsonPadded.length, 0);
  jsonHead.writeUInt32LE(0x4e4f534a, 4);
  const binHead = Buffer.alloc(8);
  binHead.writeUInt32LE(binPadded.length, 0);
  binHead.writeUInt32LE(0x004e4942, 4);
  const glb = Buffer.concat([header, jsonHead, jsonPadded, binHead, binPadded]);

  const triangles = (anyIndexed ? indices.length : vertexCount) / 3;
  if (glb.length > MAX_BYTES) fail(`${record.key}: ${glb.length} B exceeds ${MAX_BYTES} B`);
  if (triangles > MAX_TRIANGLES) fail(`${record.key}: ${triangles} triangles exceed the cap`);
  return {
    glb,
    triangles,
    vertices: vertexCount,
    materials: 1,
    boundingBox: {
      min: min.map((v) => Number(v.toFixed(6))),
      max: max.map((v) => Number(v.toFixed(6))),
    },
  };
}

function main() {
  const args = process.argv.slice(2);
  let source = null;
  let output = path.join(ROOT, 'apps/web/public/assets/models/accessories');
  for (let i = 0; i < args.length; i += 1) {
    if (args[i] === '--source') source = args[++i];
    else if (args[i] === '--output') output = path.resolve(args[++i]);
    else fail(`Unknown argument ${args[i]}`);
  }
  if (!source) fail('--source <directory with the downloaded GLBs> is required');
  const sourceDir = realpathSync(source);
  const relative = path.relative(ROOT, sourceDir);
  if (!relative.startsWith('..') && !path.isAbsolute(relative)) {
    fail('--source must be outside the repository (raw sources never enter Git)');
  }
  mkdirSync(output, { recursive: true });
  const records = [];
  for (const record of ACCESSORY_SOURCES) {
    const file = path.join(sourceDir, record.sourceFile);
    if (!existsSync(file)) fail(`missing ${record.sourceFile}`);
    const bytes = readFileSync(file);
    if (bytes.length !== record.sourceBytes || sha256(bytes) !== record.sourceSha256) {
      fail(`${record.sourceFile}: bytes/SHA-256 differ from the pinned CDN record`);
    }
    const result = convertAccessory(bytes, record);
    writeFileSync(path.join(output, record.output), result.glb);
    records.push({
      key: record.key,
      slug: record.slug,
      assetId: record.assetId,
      path: `/assets/models/accessories/${record.output}`,
      bytes: result.glb.length,
      sha256: sha256(result.glb),
      triangles: result.triangles,
      vertices: result.vertices,
      materials: result.materials,
      boundingBox: result.boundingBox,
    });
  }
  console.log(JSON.stringify(records, null, 2));
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    main();
  } catch (error) {
    console.error(`Error: ${error instanceof Error ? error.message : String(error)}`);
    process.exitCode = 1;
  }
}
