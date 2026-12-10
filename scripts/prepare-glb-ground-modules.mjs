#!/usr/bin/env node
/**
 * Closed intake utility for the TASK-021 approved 3DAssets.dev ground modules.
 *
 * This is an opt-in host tool. It is never imported by the application, build,
 * CI, container startup, or smoke tests. It downloads only the two literal CDN
 * URLs of the approved spec section 4.1 allowlist, once, into a caller-selected
 * external cache, validates the received GLB structure fail-closed with the
 * shared TASK-019 validator (the same code, not a second implementation),
 * evaluates the four section 4.4.4 intake-time geometric gates on the received
 * bytes, and writes byte-identical same-origin derivatives plus deterministic
 * provenance/selection JSON.
 *
 * Node 24 built-ins only. No npm dependency, decoder, transcoder, or network
 * access outside the approved URLs is possible.
 */

import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  CATALOGUE_RECORD,
  ROOT,
  assertExternalCachePath,
  fetchExact,
  readCacheMeta,
  sha256,
  validateGlb,
  writeCache,
} from './prepare-glb-foliage-props.mjs';

/**
 * TASK-019 download/cache rule constants, re-declared with exactly the same
 * values. `scripts/test-prepare-glb-ground-modules.mjs` asserts parity against
 * the embedded TASK-019 declarations so no rule can be weakened here.
 */
const ALLOWED_EXTENSIONS = new Set(['KHR_mesh_quantization', 'EXT_texture_webp']);
const MAX_DOWNLOAD_BYTES = 5 * 1024 * 1024;
const MAX_TEXTURE_AXIS = 1024;
const REQUEST_TIMEOUT_MS = 30_000;
const CC0_URL = 'https://creativecommons.org/publicdomain/zero/1.0/';
const CDN_HOST = 'cdn.3dassets.dev';

/**
 * The TASK-019 download/cache rules, re-declared verbatim per spec section
 * 4.2 and surfaced here so the parity test
 * (`scripts/test-prepare-glb-ground-modules.mjs`) pins load-bearing values,
 * not dead text.
 */
export const TASK_021_RULE_PARITY = Object.freeze({
  maxDownloadBytes: MAX_DOWNLOAD_BYTES,
  maxTextureAxis: MAX_TEXTURE_AXIS,
  requestTimeoutMs: REQUEST_TIMEOUT_MS,
  cdnHost: CDN_HOST,
  cc0Url: CC0_URL,
  allowedExtensions: Object.freeze([...ALLOWED_EXTENSIONS]),
});

const EVIDENCE_DIR = 'docs/reviews/TASK-021/';

/**
 * The closed set of downloadable records. Order is the spec section 4.1 table
 * order and is preserved in every generated artifact. No query parameter,
 * arbitrary URL, catalogue search, redirect, pack mirror, thumbnail/poster, or
 * provider write capability exists here, and the pack starter scene is
 * explicitly absent.
 */
export const TASK_021_ASSETS = Object.freeze([
  {
    key: 'streetRoadSection',
    modelClass: 'hero',
    slug: 'japanese-school-and-city-street-street-road-section-d126bf32',
    assetId: '30065',
    title: 'Street Road Section (Japanese School and City Street)',
    aiModel: 'Claude Fable 5.1',
    pageUrl:
      'https://3dassets.dev/assets/japanese-school-and-city-street-street-road-section-d126bf32',
    cdnUrl: 'https://cdn.3dassets.dev/assets/30065/v1/model.glb',
    outputPath: '/assets/models/ground/street-road-section.glb',
    capBytes: 120_200,
    expectedSourceXExtent: 4.0006,
    stats: {
      fileSize: 120_200,
      triangles: 512,
      meshes: 3,
      materials: 3,
      textures: 2,
      animations: [],
      sizeMeters: [4.001, 0.37, 8],
      extensionsUsed: ['KHR_mesh_quantization', 'EXT_texture_webp'],
    },
    requiredNodes: [],
  },
  {
    key: 'streetRoadGully',
    modelClass: 'conditional',
    slug: 'japanese-school-and-city-street-street-road-drain-sect-571c8fed',
    assetId: '30064',
    title: 'Street Road Section with Gully (Japanese School and City Street)',
    aiModel: 'Claude Fable 5.1',
    pageUrl:
      'https://3dassets.dev/assets/japanese-school-and-city-street-street-road-drain-sect-571c8fed',
    cdnUrl: 'https://cdn.3dassets.dev/assets/30064/v1/model.glb',
    outputPath: '/assets/models/ground/street-road-gully.glb',
    capBytes: 132_796,
    expectedSourceXExtent: 4.0006,
    stats: {
      fileSize: 132_796,
      triangles: 768,
      meshes: 5,
      materials: 5,
      textures: 2,
      animations: [],
      sizeMeters: [4.001, 0.37, 8],
      extensionsUsed: ['KHR_mesh_quantization', 'EXT_texture_webp'],
    },
    requiredNodes: [],
  },
]);

/** Exact spec section 4.2 CLI and evidence-path defaults. */
const DEFAULTS = Object.freeze({
  output: 'apps/web/public/assets/models',
  provenance: `${EVIDENCE_DIR}asset-provenance.json`,
  selection: `${EVIDENCE_DIR}source-selection.json`,
});

const DOWNLOADER_NOTE =
  'Credential-free HTTPS download of the approved immutable 3DAssets.dev CDN URL by scripts/prepare-glb-ground-modules.mjs; one request per accepted source, no redirects, external cache only.';

/**
 * Locked section 4.4.2 planning constants. `CORRIDOR_C` is the retained road
 * centre (`ROAD_X`/`ROAD_Z` in `DistantScene.tsx`), never edited by this task.
 */
export const CORRIDOR_C = 19.2;
export const SCALE_WINDOW = Object.freeze({ min: 0.92, max: 0.9325 });
export const GATE_CARRIAGEWAY_HALF_WIDTH = 2.3;
export const GATE_TREE_CLEARANCE_TRUNKS = Object.freeze([15.47, 15.3835]);
export const GATE_ENVELOPE_MIN = 3.525;
/** Source-space tolerance of the catalogue size contract. */
const SIZE_TOLERANCE = 0.01;

function fail(message) {
  throw new Error(message);
}

function assert(condition, message) {
  if (!condition) fail(message);
}

function readU32(buffer, offset) {
  return buffer.readUInt32LE(offset);
}

/** Extracts the glTF JSON chunk; the structural validator has already passed. */
export function readGltfJson(buffer) {
  assert(buffer.toString('ascii', 0, 4) === 'glTF', 'not a GLB buffer');
  const jsonLength = readU32(buffer, 12);
  assert(readU32(buffer, 16) === 0x4e4f534a, 'first chunk is not JSON');
  return JSON.parse(buffer.subarray(20, 20 + jsonLength).toString('utf8'));
}

function identityMatrix() {
  return [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
}

/** Column-major multiply; identical convention to the shared validator math. */
export function multiplyMatrix(a, b) {
  const out = new Array(16).fill(0);
  for (let column = 0; column < 4; column += 1) {
    for (let row = 0; row < 4; row += 1) {
      let sum = 0;
      for (let k = 0; k < 4; k += 1) sum += a[k * 4 + row] * b[column * 4 + k];
      out[column * 4 + row] = sum;
    }
  }
  return out;
}

/** TRS node matrix in the glTF +Y-up convention. */
export function nodeMatrix(node) {
  if (Array.isArray(node.matrix) && node.matrix.length === 16) return [...node.matrix];
  const [tx, ty, tz] = node.translation ?? [0, 0, 0];
  const [qx, qy, qz, qw] = node.rotation ?? [0, 0, 0, 1];
  const [sx, sy, sz] = node.scale ?? [1, 1, 1];
  const xx = qx * qx;
  const yy = qy * qy;
  const zz = qz * qz;
  const xy = qx * qy;
  const xz = qx * qz;
  const yz = qy * qz;
  const wx = qw * qx;
  const wy = qw * qy;
  const wz = qw * qz;
  return [
    (1 - 2 * (yy + zz)) * sx,
    2 * (xy + wz) * sx,
    2 * (xz - wy) * sx,
    0,
    2 * (xy - wz) * sy,
    (1 - 2 * (xx + zz)) * sy,
    2 * (yz + wx) * sy,
    0,
    2 * (xz + wy) * sz,
    2 * (yz - wx) * sz,
    (1 - 2 * (xx + yy)) * sz,
    0,
    tx,
    ty,
    tz,
    1,
  ];
}

function transformPoint(matrix, point) {
  const [x, y, z] = point;
  return [
    matrix[0] * x + matrix[4] * y + matrix[8] * z + matrix[12],
    matrix[1] * x + matrix[5] * y + matrix[9] * z + matrix[13],
    matrix[2] * x + matrix[6] * y + matrix[10] * z + matrix[14],
  ];
}

/**
 * Measures every mesh's world-space geometry from the received bytes: the AABB,
 * the up-facing surface levels with their areas and 2D extents, and the
 * top-face vertex extents. This is gate evidence only; the fail-closed
 * structural contract stays in the shared `validateGlob`.
 */
export function measureMeshBounds(buffer) {
  const json = readGltfJson(buffer);
  const accessors = json.accessors ?? [];
  const meshes = json.meshes ?? [];
  const nodes = json.nodes ?? [];
  const sceneRoots = json.scenes?.[json.scene ?? 0]?.nodes ?? nodes.map((_, index) => index);

  const decodePositions = (meshIndex) => {
    const mesh = meshes[meshIndex];
    const primitive = mesh.primitives[0];
    assert(primitive, `mesh ${meshIndex} has no primitive`);
    const accessor = accessors[primitive.attributes?.POSITION];
    assert(accessor, `mesh ${meshIndex} has no POSITION accessor`);
    const view = (json.bufferViews ?? [])[accessor.bufferView];
    assert(view, `mesh ${meshIndex} POSITION references a missing bufferView`);
    const base = (view.byteOffset ?? 0) + (accessor.byteOffset ?? 0);
    const componentSize = { 5120: 1, 5121: 1, 5122: 2, 5123: 2, 5125: 4, 5126: 4 }[
      accessor.componentType
    ];
    assert(
      componentSize !== undefined,
      `unsupported POSITION componentType ${accessor.componentType}`,
    );
    const stride = view.byteStride ?? componentSize * 3;
    const divisor = accessor.normalized
      ? { 5120: 127, 5121: 255, 5122: 32767, 5123: 65535, 5125: 4294967295 }[accessor.componentType]
      : null;
    assert(divisor !== undefined || !accessor.normalized, 'unsupported normalized componentType');
    const readers = {
      5120: (offset) => json.__bin.readInt8(offset),
      5121: (offset) => json.__bin.readUInt8(offset),
      5122: (offset) => json.__bin.readInt16LE(offset),
      5123: (offset) => json.__bin.readUInt16LE(offset),
      5125: (offset) => json.__bin.readUInt32LE(offset),
      5126: (offset) => json.__bin.readFloatLE(offset),
    };
    const read = readers[accessor.componentType];
    const points = [];
    for (let index = 0; index < accessor.count; index += 1) {
      const offset = base + index * stride;
      const x = read(offset);
      const y = read(offset + componentSize);
      const z = read(offset + componentSize * 2);
      points.push(divisor ? [x / divisor, y / divisor, z / divisor] : [x, y, z]);
    }
    return points;
  };
  // BIN chunk is attached once for the readers above.
  const jsonLength = readU32(buffer, 12);
  json.__bin = buffer.subarray(20 + jsonLength + 8);
  const readIndices = (meshIndex) => {
    const primitive = meshes[meshIndex].primitives[0];
    if (primitive.indices === undefined) return null;
    const accessor = accessors[primitive.indices];
    const view = (json.bufferViews ?? [])[accessor.bufferView];
    const base = (view.byteOffset ?? 0) + (accessor.byteOffset ?? 0);
    const reader =
      accessor.componentType === 5125
        ? (offset) => json.__bin.readUInt32LE(offset)
        : accessor.componentType === 5123
          ? (offset) => json.__bin.readUInt16LE(offset)
          : accessor.componentType === 5121
            ? (offset) => json.__bin.readUInt8(offset)
            : null;
    assert(reader, `unsupported index componentType ${accessor.componentType}`);
    const indices = [];
    for (let index = 0; index < accessor.count; index += 1) {
      indices.push(
        reader(
          base +
            index * (accessor.componentType === 5125 ? 4 : accessor.componentType === 5123 ? 2 : 1),
        ),
      );
    }
    return indices;
  };

  const materials = json.materials ?? [];
  /** Per mesh: world AABB, node transform, up-facing levels, index list. */
  const measured = [];
  const visit = (nodeIndex, parentMatrix) => {
    const node = nodes[nodeIndex];
    assert(node, `scene references a missing node ${nodeIndex}`);
    const world = multiplyMatrix(parentMatrix, nodeMatrix(node));
    if (node.mesh !== undefined) {
      const mesh = meshes[node.mesh];
      assert(mesh, `node ${nodeIndex} references a missing mesh`);
      const local = decodePositions(node.mesh);
      const corners = local.map((point) => transformPoint(world, point));
      const indices = readIndices(node.mesh) ?? local.map((_, index) => index);
      // Up-facing triangles with world-space data.
      const upFaces = [];
      for (let index = 0; index + 2 < indices.length; index += 3) {
        const a = corners[indices[index]];
        const b = corners[indices[index + 1]];
        const c = corners[indices[index + 2]];
        const ux = b[0] - a[0];
        const uy = b[1] - a[1];
        const uz = b[2] - a[2];
        const vx = c[0] - a[0];
        const vy = c[1] - a[1];
        const vz = c[2] - a[2];
        const nx = uy * vz - uz * vy;
        const ny = uz * vx - ux * vz;
        const nz = ux * vy - uy * vx;
        const length = Math.hypot(nx, ny, nz);
        if (length === 0) continue;
        if (ny / length <= 0.7) continue;
        upFaces.push({
          level: (a[1] + b[1] + c[1]) / 3,
          area: length / 2,
          tri: [
            [a[0], a[2]],
            [b[0], b[2]],
            [c[0], c[2]],
          ],
        });
      }
      measured.push({
        meshIndex: node.mesh,
        meshName: mesh.name ?? null,
        materialIndex: mesh.primitives[0].material,
        materialName: materials[mesh.primitives[0].material]?.name ?? null,
        min: [0, 1, 2].map((axis) => Math.min(...corners.map((point) => point[axis]))),
        max: [0, 1, 2].map((axis) => Math.max(...corners.map((point) => point[axis]))),
        upFaces,
      });
    }
    for (const child of node.children ?? []) visit(child, world);
  };
  for (const root of sceneRoots) visit(root, identityMatrix());
  delete json.__bin;

  // Exposed up-facing area: a face is covered when its centroid lies inside a
  // strictly higher up-facing triangle of another mesh (2D point-in-triangle).
  const allUpFaces = measured.flatMap((mesh) =>
    mesh.upFaces.map((face) => ({ ...face, owner: mesh })),
  );
  const pointInTriangle = (px, pz, tri) => {
    const [[ax, az], [bx, bz], [cx, cz]] = tri;
    const denominator = (bz - cz) * (ax - cx) + (cx - bx) * (az - cz);
    if (Math.abs(denominator) < 1e-12) return false;
    const a = ((bz - cz) * (px - cx) + (cx - bx) * (pz - cz)) / denominator;
    const b = ((cz - az) * (px - cx) + (ax - cx) * (pz - cz)) / denominator;
    const c = 1 - a - b;
    return a >= -1e-9 && b >= -1e-9 && c >= -1e-9;
  };
  for (const mesh of measured) {
    for (const face of mesh.upFaces) {
      const [ax, az] = face.tri[0];
      const [bx, bz] = face.tri[1];
      const [cx, cz] = face.tri[2];
      const centroid = [(ax + bx + cx) / 3, (az + bz + cz) / 3];
      face.exposedArea = face.area;
      for (const other of allUpFaces) {
        if (other.owner === mesh || other.level <= face.level + 0.005) continue;
        if (pointInTriangle(centroid[0], centroid[1], other.tri)) {
          face.exposedArea = 0;
          break;
        }
      }
    }
    const levels = new Map();
    for (const face of mesh.upFaces) {
      const key = Number(face.level.toFixed(3));
      const entry = levels.get(key) ?? { level: face.level, area: 0, exposedArea: 0 };
      entry.area += face.area;
      entry.exposedArea += face.exposedArea;
      levels.set(key, entry);
    }
    mesh.topLevels = [...levels.values()]
      .filter((entry) => entry.area > 1e-6)
      .sort((a, b) => a.level - b.level);
  }

  const bounds = {
    min: [0, 1, 2].map((axis) => Math.min(...measured.map((mesh) => mesh.min[axis]))),
    max: [0, 1, 2].map((axis) => Math.max(...measured.map((mesh) => mesh.max[axis]))),
  };
  return { meshes: measured, sceneBounds: bounds };
}

/**
 * The four section 4.4.4 gates, evaluated on the received bytes with the
 * cross-section axis (the wider XZ extent) carrying the carriageway width.
 *
 * Measured adaptation of the planned classifier, recorded per spec section 15
 * discipline: the received module's carriageway surface is the lowest exposed
 * up-facing level covering at least a tenth of the module's exposed area; the
 * "render" marking band of the received bytes is provably buried inside the
 * tarmac slab and is therefore not an exposed surface. Meshes with exposed
 * area at that level are the flat carriageway meshes (gate 4); every other
 * mesh is kerb/pavement/gully detail and casts shadows (section 4.6.4).
 */
export function evaluateGates(measurement) {
  const { meshes, sceneBounds } = measurement;
  const crossAxis =
    sceneBounds.max[0] - sceneBounds.min[0] >= sceneBounds.max[2] - sceneBounds.min[2] ? 0 : 2;
  const totalExposed = meshes.reduce(
    (sum, mesh) => sum + mesh.topLevels.reduce((inner, level) => inner + level.exposedArea, 0),
    0,
  );
  const qualifyingLevels = meshes
    .flatMap((mesh) =>
      mesh.topLevels.filter(
        (level) => level.exposedArea >= 0.1 * totalExposed && level.exposedArea > 0,
      ),
    )
    .map((level) => level.level);
  const carriagewayLevel = qualifyingLevels.length > 0 ? Math.min(...qualifyingLevels) : Number.NaN;
  const carriagewayMeshes = meshes.filter((mesh) =>
    mesh.topLevels.some(
      (level) =>
        Math.abs(level.level - carriagewayLevel) <= 0.02 && level.exposedArea > 0.1 * totalExposed,
    ),
  );
  // Gate 4 also requires a separable raised level: without kerb/pavement
  // geometry above the flat carriageway the section 4.6.4 role split is
  // unknown and the model is rejected with reason `material-role`.
  const raisedLevelExists = meshes.some((mesh) =>
    mesh.topLevels.some(
      (level) => Number.isFinite(carriagewayLevel) && level.level > carriagewayLevel + 0.02,
    ),
  );
  const raisedMeshes = meshes.filter((mesh) => !carriagewayMeshes.includes(mesh));
  const carriagewayHalfWidth = Math.max(
    0,
    ...carriagewayMeshes.map((mesh) =>
      Math.max(Math.abs(mesh.min[crossAxis]), Math.abs(mesh.max[crossAxis])),
    ),
  );
  const raisedHalfWidth = Math.max(
    0,
    ...raisedMeshes.map((mesh) =>
      Math.max(Math.abs(mesh.min[crossAxis]), Math.abs(mesh.max[crossAxis])),
    ),
  );

  const gate4 = carriagewayMeshes.length > 0 && raisedLevelExists;
  const requiredScale =
    carriagewayHalfWidth > 0 ? GATE_CARRIAGEWAY_HALF_WIDTH / carriagewayHalfWidth : Infinity;
  const scale = Math.min(Math.max(requiredScale, SCALE_WINDOW.min), SCALE_WINDOW.max);
  const gate1 = carriagewayHalfWidth * scale >= GATE_CARRIAGEWAY_HALF_WIDTH;
  const gate2 = GATE_TREE_CLEARANCE_TRUNKS.every((edge) => CORRIDOR_C - 4 * scale >= edge);
  const gate3 = 4 * scale >= GATE_ENVELOPE_MIN;

  const roles = Object.fromEntries(
    meshes.map((mesh) => [
      mesh.materialName ?? `mesh-${mesh.meshIndex}`,
      carriagewayMeshes.includes(mesh) ? 'receive-only' : 'cast',
    ]),
  );
  const meshFacts = meshes.map((mesh) => ({
    meshIndex: mesh.meshIndex,
    meshName: mesh.meshName,
    materialName: mesh.materialName,
    minY: Number(mesh.min[1].toFixed(6)),
    maxY: Number(mesh.max[1].toFixed(6)),
    minCross: Number(mesh.min[crossAxis].toFixed(6)),
    maxCross: Number(mesh.max[crossAxis].toFixed(6)),
    topLevels: mesh.topLevels.map((level) => ({
      level: Number(level.level.toFixed(4)),
      area: Number(level.area.toFixed(4)),
      exposedArea: Number(level.exposedArea.toFixed(4)),
    })),
    role: carriagewayMeshes.includes(mesh) ? 'receive-only' : 'cast',
  }));

  return {
    crossAxis: crossAxis === 0 ? 'x' : 'z',
    moduleLowestY: Number(Math.min(...meshes.map((mesh) => mesh.min[1])).toFixed(6)),
    carriagewayTopY: Number.isFinite(carriagewayLevel) ? Number(carriagewayLevel.toFixed(6)) : null,
    carriagewayHalfWidth: Number(carriagewayHalfWidth.toFixed(6)),
    raisedHalfWidth: Number(raisedHalfWidth.toFixed(6)),
    carriagewayMeshCount: carriagewayMeshes.length,
    raisedMeshCount: raisedMeshes.length,
    exposedSurfaceLevels: [
      ...new Map(
        meshes.flatMap((mesh) => mesh.topLevels).map((level) => [level.level.toFixed(3), level]),
      ).values(),
    ]
      .sort((a, b) => a.level - b.level)
      .map((level) => ({
        level: Number(level.level.toFixed(4)),
        area: Number(level.area.toFixed(4)),
        exposedArea: Number(level.exposedArea.toFixed(4)),
      })),
    requiredScale: Number.isFinite(requiredScale) ? Number(requiredScale.toFixed(6)) : null,
    scale,
    gates: { gate1, gate2, gate3, gate4 },
    roles,
    meshFacts,
    passed: gate1 && gate2 && gate3 && gate4,
  };
}

function catalogueStats(asset) {
  return {
    fileSize: asset.stats.fileSize,
    triangles: asset.stats.triangles,
    meshes: asset.stats.meshes,
    materials: asset.stats.materials,
    textures: asset.stats.textures,
    animations: [...asset.stats.animations],
    sizeMeters: [...asset.stats.sizeMeters],
    extensionsUsed: [...asset.stats.extensionsUsed],
  };
}

function baseSelectionRecord(asset, reviewDate) {
  return {
    key: asset.key,
    modelClass: asset.modelClass,
    title: asset.title,
    aiModel: asset.aiModel,
    slug: asset.slug,
    assetId: asset.assetId,
    pageUrl: asset.pageUrl,
    cdnUrl: asset.cdnUrl,
    outputPath: asset.outputPath,
    status: CATALOGUE_RECORD.status,
    license: { ...CATALOGUE_RECORD.license },
    contributor: { ...CATALOGUE_RECORD.contributor },
    aiGenerated: CATALOGUE_RECORD.aiGenerated,
    catalogueStats: catalogueStats(asset),
    reviewedAt: reviewDate,
    retrievedAt: null,
    outcome: 'rejected',
    rejectionReason: null,
    rejectionDetail: null,
    received: null,
    derivative: null,
    structuralStats: null,
    gateEvidence: null,
    visualFit: { status: 'not-reached', evidence: null, reason: null },
  };
}

export function parseArgs(argv) {
  const args = {
    cache: null,
    output: DEFAULTS.output,
    provenance: DEFAULTS.provenance,
    selection: DEFAULTS.selection,
    reviewDate: null,
    offline: false,
  };
  for (let index = 0; index < argv.length; index += 1) {
    const value = argv[index];
    if (value === '--cache') args.cache = argv[++index];
    else if (value.startsWith('--cache=')) args.cache = value.slice('--cache='.length);
    else if (value === '--output') args.output = argv[++index];
    else if (value.startsWith('--output=')) args.output = value.slice('--output='.length);
    else if (value === '--provenance') args.provenance = argv[++index];
    else if (value.startsWith('--provenance='))
      args.provenance = value.slice('--provenance='.length);
    else if (value === '--selection') args.selection = argv[++index];
    else if (value.startsWith('--selection=')) args.selection = value.slice('--selection='.length);
    else if (value === '--confirm-cc0-review') args.reviewDate = argv[++index];
    else if (value.startsWith('--confirm-cc0-review=')) {
      args.reviewDate = value.slice('--confirm-cc0-review='.length);
    } else if (value === '--offline') args.offline = true;
    else if (value === '--help' || value === '-h') args.help = true;
    else
      fail(
        `Unknown argument "${value}". The allowlist and URLs are embedded; arbitrary URLs are rejected.`,
      );
  }
  return args;
}

/**
 * Evidence-path protection: a run may write only its own
 * `docs/reviews/TASK-021/**` directory, so it can never overwrite another
 * task's records.
 */
export function assertTask021EvidencePath(value, label, root = ROOT) {
  const absolute = path.isAbsolute(value) ? path.resolve(value) : path.resolve(root, value);
  const relative = path.relative(root, absolute).split(path.sep).join('/');
  if (relative.startsWith('docs/reviews/') && !relative.startsWith(EVIDENCE_DIR)) {
    const owner = relative.slice('docs/reviews/'.length).split('/')[0];
    fail(`${label} must not target ${owner} evidence from a TASK-021 run: ${value}`);
  }
  return absolute;
}

function resolveInsideRoot(value, label, root = ROOT) {
  const absolute = path.isAbsolute(value) ? path.resolve(value) : path.resolve(root, value);
  const relative = path.relative(root, absolute);
  if (relative.startsWith('..') || path.isAbsolute(relative)) {
    fail(`${label} must stay inside the repository: ${value}`);
  }
  return absolute;
}

function normaliseReviewDate(value) {
  assert(
    typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value),
    '--confirm-cc0-review YYYY-MM-DD is required for a live download.',
  );
  const date = new Date(`${value}T00:00:00.000Z`);
  assert(
    Number.isFinite(date.getTime()) && date.toISOString().startsWith(value),
    '--confirm-cc0-review is not a real date.',
  );
  return value;
}

function writeFileAtomic(filePath, data) {
  mkdirSync(path.dirname(filePath), { recursive: true });
  const temporaryPath = `${filePath}.${process.pid}.${Date.now()}.tmp`;
  writeFileSync(temporaryPath, data);
  renameSync(temporaryPath, filePath);
}

/**
 * Runs the closed two-asset intake. `assets` stays the closed section 4.1
 * allowlist; the parameter exists only so the offline test suite can exercise
 * the same code with synthetic records.
 */
export async function runGroundIntake({
  cache,
  output = DEFAULTS.output,
  provenance = DEFAULTS.provenance,
  selection = DEFAULTS.selection,
  reviewDate,
  offline = false,
  fetchImpl = globalThis.fetch,
  now = () => new Date(),
  root = ROOT,
  assets = TASK_021_ASSETS,
}) {
  const cacheDir = assertExternalCachePath(cache, root);
  const outputDir = resolveInsideRoot(output, '--output', root);
  const provenancePath = assertTask021EvidencePath(provenance, '--provenance', root);
  const selectionPath = assertTask021EvidencePath(selection, '--selection', root);
  if (!offline) normaliseReviewDate(reviewDate);

  // Preserve an existing visual-fit decision when regenerating from the same
  // cached bytes, exactly like the shared TASK-019 flow.
  const existingVisualFit = new Map();
  if (existsSync(selectionPath)) {
    try {
      const existing = JSON.parse(readFileSync(selectionPath, 'utf8'));
      for (const candidate of existing.candidates ?? []) {
        if (candidate?.key && candidate.visualFit) {
          existingVisualFit.set(candidate.key, candidate.visualFit);
        }
      }
    } catch {
      // A malformed prior file is replaced by this run.
    }
  }

  const records = [];
  const provenanceRecords = [];
  for (const asset of assets) {
    const record = baseSelectionRecord(asset, reviewDate ?? null);
    const priorVisualFit = existingVisualFit.get(asset.key);
    if (priorVisualFit) record.visualFit = priorVisualFit;
    try {
      let buffer;
      let meta;
      const cached = readCacheMeta(cacheDir, asset);
      if (cached) {
        buffer = cached.buffer;
        meta = cached.meta;
      } else {
        assert(!offline, `${asset.key}: cache miss in offline mode`);
        const response = await fetchExact(asset.cdnUrl, fetchImpl, assets);
        buffer = response.buffer;
        const retrievedAt = now().toISOString();
        meta = {
          sourceUrl: asset.cdnUrl,
          sha256: sha256(buffer),
          bytes: buffer.length,
          retrievedAt,
          reviewedAt: normaliseReviewDate(reviewDate),
          rateLimit: response.rateLimit,
        };
        writeCache(cacheDir, asset, buffer, meta);
      }

      record.retrievedAt = meta.retrievedAt;
      record.reviewedAt = meta.reviewedAt ?? reviewDate ?? record.reviewedAt;
      if (meta.rateLimit) record.rateLimit = meta.rateLimit;
      record.received = {
        basename: 'model.glb',
        bytes: buffer.length,
        sha256: sha256(buffer),
      };

      const structural = validateGlb(buffer, asset, {});
      record.structuralStats = structural;

      // Section 4.4.4 gates on the received bytes, before anything mounts.
      const measurement = measureMeshBounds(buffer);
      const gates = evaluateGates(measurement);
      record.gateEvidence = {
        ...gates,
        meshBounds: measurement.meshes,
        sourceXExtent: Number(
          (measurement.sceneBounds.max[0] - measurement.sceneBounds.min[0]).toFixed(6),
        ),
        sourceSize: [
          measurement.sceneBounds.max[0] - measurement.sceneBounds.min[0],
          measurement.sceneBounds.max[1] - measurement.sceneBounds.min[1],
          measurement.sceneBounds.max[2] - measurement.sceneBounds.min[2],
        ].map((value) => Number(value.toFixed(6))),
      };
      if (!gates.passed) {
        const error = !gates.gates.gate4
          ? new Error(`${asset.key}: no flat carriageway mesh (material-role)`)
          : !gates.gates.gate1
            ? new Error(
                `${asset.key}: carriageway half-width ${gates.carriagewayHalfWidth} cannot satisfy the 2.30 gate inside the scale window`,
              )
            : !gates.gates.gate2
              ? new Error(`${asset.key}: tree-clearance gate failed at scale ${gates.scale}`)
              : new Error(`${asset.key}: envelope gate failed at scale ${gates.scale}`);
        error.intakeReason = !gates.gates.gate4 ? 'material-role' : 'fit/transform';
        throw error;
      }
      assert(
        Math.abs(record.gateEvidence.sourceXExtent - (asset.expectedSourceXExtent ?? 4.0006)) <=
          SIZE_TOLERANCE,
        `${asset.key}: source X extent ${record.gateEvidence.sourceXExtent} differs from the catalogue ${(asset.expectedSourceXExtent ?? 4.0006).toFixed(4)}`,
      );

      const derivativePath = path.join(
        outputDir,
        asset.outputPath.replace(/^\/assets\/models\//, ''),
      );
      writeFileAtomic(derivativePath, buffer);
      record.derivative = {
        path: asset.outputPath,
        bytes: buffer.length,
        sha256: sha256(buffer),
      };
      record.rejectionReason = null;
      record.rejectionDetail = null;
      record.outcome = 'accepted';

      provenanceRecords.push({
        key: asset.key,
        modelClass: asset.modelClass,
        provider: '3DAssets.dev',
        intakeMethod: 'agent-api',
        title: asset.title,
        aiModel: asset.aiModel,
        slug: asset.slug,
        assetId: asset.assetId,
        sourceUrl: asset.pageUrl,
        downloadUrls: [asset.cdnUrl],
        status: CATALOGUE_RECORD.status,
        license: { ...CATALOGUE_RECORD.license },
        licenseSlug: CATALOGUE_RECORD.license.slug,
        licenseUrl: CATALOGUE_RECORD.license.url,
        licenseName: CATALOGUE_RECORD.license.name,
        attributionText: null,
        contributor: { ...CATALOGUE_RECORD.contributor },
        aiGenerated: CATALOGUE_RECORD.aiGenerated,
        retrievedAt: meta.retrievedAt,
        reviewedAt: meta.reviewedAt ?? reviewDate,
        downloaderNote: DOWNLOADER_NOTE,
        receivedFiles: [record.received],
        derivative: record.derivative,
        modifications:
          'None. The validated source bytes are shipped byte-identical under a same-origin static path.',
        extensionsUsed: structural.extensionsUsed,
        extensionsRequired: structural.extensionsRequired,
        triangles: structural.triangles,
        meshes: structural.meshes,
        materials: structural.materials,
        textures: structural.textures,
        images: structural.images,
        animations: structural.animations,
        boundingBox: structural.bounds,
        sizeMeters: structural.sizeMeters,
        nodes: structural.nodes,
        meshesDetail: structural.meshesDetail,
        gateEvidence: record.gateEvidence,
        visualFit: record.visualFit,
      });
    } catch (error) {
      record.outcome = 'rejected';
      const message = error instanceof Error ? error.message : String(error);
      if (error?.intakeReason) record.rejectionReason = error.intakeReason;
      else if (/license|status/i.test(message)) record.rejectionReason = 'license/status';
      else if (/HTTP|timeout|download|response|cache miss/i.test(message))
        record.rejectionReason = 'transport';
      else if (/carriageway|material/i.test(message)) record.rejectionReason = 'material-role';
      else if (/bounds|node|transform|clearance|envelope/i.test(message))
        record.rejectionReason = 'fit/transform';
      else record.rejectionReason = 'structure/budget';
      record.rejectionDetail = message;
      if (asset.modelClass === 'hero') {
        record.rejectionDetail = `Hero intake failure: ${message}`;
      }
    }
    records.push(record);
  }

  const selectionPayload = {
    provider: '3DAssets.dev',
    registryClass: 'agent-api',
    task: 'TASK-021',
    reviewedAt: reviewDate ?? records[0]?.reviewedAt ?? null,
    catalogueStatusCheckedAt: reviewDate ?? null,
    note: 'Closed two-candidate TASK-021 selection. Catalogue facts were rechecked on the review date through the read-only 3DAssets.dev agent-api JSON endpoint (api/v1/assets/<slug>) and the canonical asset pages; no catalogue page snippet, arbitrary URL, or write tool was executed or followed.',
    candidates: records,
  };
  const provenancePayload = {
    provider: '3DAssets.dev',
    registryClass: 'agent-api',
    task: 'TASK-021',
    generatedAt: now().toISOString(),
    assets: provenanceRecords,
  };
  writeFileAtomic(selectionPath, `${JSON.stringify(selectionPayload, null, 2)}\n`);
  writeFileAtomic(provenancePath, `${JSON.stringify(provenancePayload, null, 2)}\n`);

  const heroRejected = records.some(
    (record) => record.modelClass === 'hero' && record.outcome !== 'accepted',
  );
  return {
    records,
    provenanceRecords,
    selectionPath,
    provenancePath,
    accepted: records.filter((record) => record.outcome === 'accepted').length,
    rejected: records.filter((record) => record.outcome !== 'accepted').length,
    blocked: heroRejected,
  };
}

function printHelp() {
  console.log(`Closed TASK-021 ground-module GLB intake

Usage:
  node scripts/prepare-glb-ground-modules.mjs \\
    --cache <external-directory> \\
    --confirm-cc0-review YYYY-MM-DD \\
    [--output apps/web/public/assets/models] \\
    [--provenance docs/reviews/TASK-021/asset-provenance.json] \\
    [--selection docs/reviews/TASK-021/source-selection.json] \\
    [--offline]

Only the two approved section 4.1 CDN URLs can be fetched. The cache must be an
existing or creatable directory outside the repository. Repeat runs with a
populated cache make no network request. HTTP 429 or any transport error stops
the intake; there is no retry loop.
`);
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  if (args.help) {
    printHelp();
    return;
  }
  const result = await runGroundIntake(args);
  for (const record of result.records) {
    if (record.outcome === 'accepted') {
      console.log(
        `OK  ${record.key} ${record.derivative.bytes} B sha256 ${record.derivative.sha256}` +
          ` scale ${record.gateEvidence.scale}`,
      );
    } else {
      console.log(`REJECT ${record.key}: ${record.rejectionReason} (${record.rejectionDetail})`);
    }
  }
  console.log(`accepted ${result.accepted}, rejected ${result.rejected}`);
  if (result.blocked) {
    console.error('BLOCKED: the hero ground module failed intake.');
    process.exit(1);
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((error) => {
    console.error(error instanceof Error ? error.message : error);
    process.exit(1);
  });
}
