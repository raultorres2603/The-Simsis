#!/usr/bin/env node
/**
 * Offline tests for the TASK-021 closed ground-module GLB intake utility.
 *
 * Every test uses synthetic buffers and a fake fetch. Real network creation is
 * never attempted; redirects, arbitrary URLs, oversized bodies, and rate-limit
 * responses are exercised through the injected implementation only.
 */

import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import { deflateSync } from 'node:zlib';
import {
  assertTask021EvidencePath,
  evaluateGates,
  measureMeshBounds,
  parseArgs,
  runGroundIntake,
  TASK_021_ASSETS,
  TASK_021_RULE_PARITY,
} from './prepare-glb-ground-modules.mjs';
import {
  assertExternalCachePath,
  fetchExact,
  isAllowlistedUrl,
  validateGlb,
} from './prepare-glb-foliage-props.mjs';

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

/* ------------------------------------------------------------------ *
 * Synthetic buffer builders (same shape as the TASK-019 offline suite).
 * ------------------------------------------------------------------ */

function pad4(buffer) {
  const remainder = buffer.length % 4;
  return remainder === 0 ? buffer : Buffer.concat([buffer, Buffer.alloc(4 - remainder)]);
}

function padJson(buffer) {
  const remainder = buffer.length % 4;
  return remainder === 0 ? buffer : Buffer.concat([buffer, Buffer.alloc(4 - remainder, 0x20)]);
}

function float32(values) {
  const buffer = Buffer.alloc(values.length * 4);
  values.forEach((value, index) => buffer.writeFloatLE(value, index * 4));
  return buffer;
}

function uint16(values) {
  const buffer = Buffer.alloc(values.length * 2);
  values.forEach((value, index) => buffer.writeUInt16LE(value, index * 2));
  return buffer;
}

/** Minimal valid 1x1 RGB PNG; dimensions can be overridden for negative tests. */
function pngBytes(width = 1, height = 1, colourType = 2) {
  const signature = Buffer.from('89504e470d0a1a0a', 'hex');
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;
  ihdr[9] = colourType;
  const raw = Buffer.from([0, 255, 0, 0]);
  const idat = deflateSync(raw);
  const chunk = (type, data) => {
    const length = Buffer.alloc(4);
    length.writeUInt32BE(data.length, 0);
    return Buffer.concat([length, Buffer.from(type, 'ascii'), data, Buffer.alloc(4)]);
  };
  return Buffer.concat([
    signature,
    chunk('IHDR', ihdr),
    chunk('IDAT', idat),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

/** Minimal extended-format WebP; `alpha` sets the VP8X alpha flag. */
function webpBytes({ width = 1, height = 1, alpha = false } = {}) {
  const vp8x = Buffer.alloc(10);
  vp8x[0] = alpha ? 0x10 : 0x00;
  vp8x.writeUIntLE(width - 1, 4, 3);
  vp8x.writeUIntLE(height - 1, 7, 3);
  const chunk = (fourcc, data) => {
    const header = Buffer.alloc(8);
    header.write(fourcc, 0, 'ascii');
    header.writeUInt32LE(data.length, 4);
    const padded = data.length % 2 === 0 ? data : Buffer.concat([data, Buffer.alloc(1)]);
    return Buffer.concat([header, padded]);
  };
  const body = Buffer.concat([chunk('VP8X', vp8x)]);
  const riff = Buffer.alloc(12);
  riff.write('RIFF', 0, 'ascii');
  riff.writeUInt32LE(4 + body.length, 4);
  riff.write('WEBP', 8, 'ascii');
  return Buffer.concat([riff, body]);
}

/**
 * Builds a synthetic ground-module GLB where every mesh carries its own
 * world-space box, so the section 4.4.4 gate measurement has something real to
 * classify. Each mesh is one flat quad (2 triangles) at the top of its box.
 */
function buildGroundGlb(meshes, options = {}) {
  const {
    materials = meshes.map((mesh) => mesh.materialName),
    textures = 0,
    extensionsUsed = [],
    alphaMode = 'OPAQUE',
    imageWidth = 1,
    imageMime = 'image/png',
    multiPrimitive = false,
    noNormals = false,
    noUvs = false,
    externalImageUri = false,
    dropMesh = null,
    nodeTransform = null,
  } = options;

  const chunks = [];
  const views = [];
  const accessors = [];
  let offset = 0;
  const addView = (buffer) => {
    const padded = pad4(buffer);
    views.push({ buffer: 0, byteOffset: offset, byteLength: buffer.length });
    offset += padded.length;
    chunks.push(padded);
    return views.length - 1;
  };

  const images = [];
  const textureDefs = [];
  const imageBytes =
    imageMime === 'image/webp'
      ? webpBytes({ width: imageWidth, height: imageWidth })
      : pngBytes(imageWidth, imageWidth);
  for (let index = 0; index < textures; index += 1) {
    const imageView = addView(imageBytes);
    if (externalImageUri) images.push({ uri: 'https://example.invalid/image.png' });
    else images.push({ bufferView: imageView, mimeType: imageMime });
    textureDefs.push({
      source: index,
      ...(imageMime === 'image/webp'
        ? { extensions: { EXT_texture_webp: { source: index } } }
        : {}),
    });
  }

  const materialDefs = materials.map((name, index) => ({
    name,
    alphaMode:
      alphaMode === 'BLEND' && index === 0
        ? 'BLEND'
        : alphaMode === 'MASK' && index === 0
          ? 'MASK'
          : 'OPAQUE',
    pbrMetallicRoughness: {
      baseColorFactor: [1, 1, 1, 1],
      metallicFactor: 0,
      roughnessFactor: 0.9,
      ...(textures > 0 && index === 0 ? { baseColorTexture: { index: 0 } } : {}),
    },
  }));

  const primitives = meshes.map((mesh, meshIndex) => {
    if (meshIndex === dropMesh) return null;
    const [minX, minY, minZ] = mesh.min;
    const [maxX, maxY, maxZ] = mesh.max;
    // Top-face quad corners wound so the triangles face +Y.
    const positions = [minX, minY, minZ, minX, maxY, maxZ, maxX, maxY, maxZ, maxX, minY, minZ];
    const normals = [0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0];
    const uvs = [0, 0, 1, 0, 1, 1, 0, 1];
    const positionView = addView(float32(positions));
    const positionAccessor =
      accessors.push({
        bufferView: positionView,
        componentType: 5126,
        count: 4,
        type: 'VEC3',
        min: mesh.min,
        max: mesh.max,
      }) - 1;
    const attributes = { POSITION: positionAccessor };
    if (!noNormals) {
      const normalView = addView(float32(normals));
      attributes.NORMAL =
        accessors.push({ bufferView: normalView, componentType: 5126, count: 4, type: 'VEC3' }) - 1;
    }
    if (!noUvs) {
      const uvView = addView(float32(uvs));
      attributes.TEXCOORD_0 =
        accessors.push({ bufferView: uvView, componentType: 5126, count: 4, type: 'VEC2' }) - 1;
    }
    const indexView = addView(uint16([0, 1, 2, 0, 2, 3]));
    const indexAccessor =
      accessors.push({ bufferView: indexView, componentType: 5123, count: 6, type: 'SCALAR' }) - 1;
    const primitive = {
      attributes,
      material: mesh.materialIndex ?? meshIndex,
      indices: indexAccessor,
      mode: 4,
    };
    return multiPrimitive && meshIndex === 0 ? [primitive, { ...primitive }] : [primitive];
  });

  const nodes = [{ name: 'root', children: meshes.map((_, index) => index + 1) }];
  meshes.forEach((mesh, index) => {
    nodes.push({
      name: mesh.name ?? `mesh-node-${index}`,
      mesh: index,
      ...(nodeTransform ?? {}),
    });
  });

  const keptPrimitives = primitives.filter((value) => value !== null);
  const json = {
    asset: { version: '2.0', generator: 'task021-test' },
    scene: 0,
    scenes: [{ nodes: [0] }],
    nodes,
    meshes: meshes
      .map((mesh, index) => ({
        name: mesh.name ?? `mesh-${index}`,
        primitives: primitives[index] ?? [{ attributes: {}, material: 0, mode: 4 }],
      }))
      .filter((mesh, index) => index !== dropMesh),
    materials: materialDefs,
    accessors,
    bufferViews: views,
    buffers: [{ byteLength: Math.max(1, offset) }],
    ...(textures > 0 ? { textures: textureDefs, images } : {}),
    ...(extensionsUsed.length > 0 ? { extensionsUsed } : {}),
  };
  if (multiPrimitive)
    json.meshes = keptPrimitives.map((entries, index) => ({
      name: `mesh-${index}`,
      primitives: entries,
    }));

  const jsonBuffer = padJson(Buffer.from(JSON.stringify(json), 'utf8'));
  const bin = Buffer.concat(chunks);
  const header = Buffer.alloc(12);
  header.write('glTF', 0, 'ascii');
  header.writeUInt32LE(2, 4);
  header.writeUInt32LE(12 + 8 + jsonBuffer.length + 8 + bin.length, 8);
  const jsonHeader = Buffer.alloc(8);
  jsonHeader.writeUInt32LE(jsonBuffer.length, 0);
  jsonHeader.write('JSON', 4, 'ascii');
  const binHeader = Buffer.alloc(8);
  binHeader.writeUInt32LE(bin.length, 0);
  binHeader.write('BIN\0', 4, 'ascii');
  return Buffer.concat([header, jsonHeader, jsonBuffer, binHeader, bin]);
}

/** The section 4.4.2 cross-section, expressed in source metres. */
function roadMeshes({ carriagewayHalfWidth = 2.5, kerbOuter = 4.0, top = 0.370044 } = {}) {
  return [
    {
      name: 'carriageway',
      materialIndex: 0,
      min: [-carriagewayHalfWidth, 0, -4],
      max: [carriagewayHalfWidth, 0, 4],
    },
    {
      name: 'kerb',
      materialIndex: 1,
      min: [carriagewayHalfWidth, 0, -4],
      max: [kerbOuter, top, 4],
    },
    {
      name: 'pavement',
      materialIndex: 2,
      min: [-kerbOuter, 0, -4],
      max: [-carriagewayHalfWidth, top, 4],
    },
  ];
}

function syntheticGroundAsset(key, buffer, overrides = {}) {
  const meshCount = overrides.meshes ?? 3;
  const materialCount = overrides.materials ?? meshCount;
  const base = {
    key,
    modelClass: overrides.modelClass ?? (key === 'streetRoadSection' ? 'hero' : 'conditional'),
    slug: overrides.slug ?? `synthetic-${key}`,
    assetId: overrides.assetId ?? key,
    title: overrides.title ?? `Synthetic ${key}`,
    pageUrl: overrides.pageUrl ?? `https://3dassets.dev/assets/synthetic-${key}`,
    cdnUrl:
      overrides.cdnUrl ??
      `https://cdn.3dassets.dev/assets/${overrides.assetId ?? key}/v1/model.glb`,
    outputPath: overrides.outputPath ?? `/assets/models/ground/${key}.glb`,
    capBytes: buffer.length,
    expectedSourceXExtent: overrides.expectedSourceXExtent,
    stats: {
      fileSize: buffer.length,
      triangles: overrides.triangles ?? meshCount * 2,
      meshes: meshCount,
      materials: materialCount,
      textures: overrides.textures ?? 0,
      animations: overrides.animations ?? [],
      sizeMeters: overrides.sizeMeters ?? [8, 0.370044, 8],
      extensionsUsed: overrides.extensionsUsed ?? [],
    },
    requiredNodes: [],
  };
  return { ...base, buffer };
}

const TEST_ASSETS = Object.freeze([
  syntheticGroundAsset(
    'streetRoadSection',
    buildGroundGlb(roadMeshes(), { materials: ['asphalt', 'kerb', 'pavement'] }),
    {
      materials: 3,
      sizeMeters: [8, 0.370044, 8],
      expectedSourceXExtent: 8,
    },
  ),
  syntheticGroundAsset(
    'streetRoadGully',
    buildGroundGlb(
      roadMeshes().concat([
        { name: 'gully', materialIndex: 3, min: [2.6, 0, -3.2], max: [2.86, 0.02, -2.8] },
        { name: 'cover', materialIndex: 4, min: [2.6, 0, 2.8], max: [2.86, 0.02, 3.2] },
      ]),
      { materials: ['asphalt', 'kerb', 'pavement', 'gully', 'cover'] },
    ),
    { materials: 5, meshes: 5, sizeMeters: [8, 0.370044, 8], expectedSourceXExtent: 8 },
  ),
]);

/* ------------------------------------------------------------------ *
 * Rule-parity against the embedded TASK-019 declarations.
 * ------------------------------------------------------------------ */

function embeddedConstants(filePath) {
  const source = readFileSync(filePath, 'utf8');
  const read = (pattern) => {
    const match = source.match(pattern);
    assert(match, `missing constant ${pattern} in ${path.basename(filePath)}`);
    return match[1];
  };
  return {
    maxDownloadBytes: read(/const MAX_DOWNLOAD_BYTES = ([0-9_* ]+);/).replace(/\s/g, ''),
    maxTextureAxis: Number(read(/const MAX_TEXTURE_AXIS = ([0-9_]+);/)),
    requestTimeoutMs: Number(read(/const REQUEST_TIMEOUT_MS = ([0-9_]+);/).replace(/_/g, '')),
    cdnHost: read(/const CDN_HOST = '([^']+)';/),
    allowedExtensions: [
      ...read(/const ALLOWED_EXTENSIONS = new Set\(\[([^\]]+)\]\);/).matchAll(/'([^']+)'/g),
    ].map((match) => match[1]),
  };
}

test('declares exactly the TASK-019 download/cap/extension constants', () => {
  const task019 = embeddedConstants(
    path.join(REPO_ROOT, 'scripts', 'prepare-glb-foliage-props.mjs'),
  );
  const task021 = embeddedConstants(
    path.join(REPO_ROOT, 'scripts', 'prepare-glb-ground-modules.mjs'),
  );
  assert.equal(task021.maxDownloadBytes, task019.maxDownloadBytes);
  assert.equal(task021.maxDownloadBytes, '5*1024*1024');
  assert.equal(task021.maxTextureAxis, task019.maxTextureAxis);
  assert.equal(task021.maxTextureAxis, 1024);
  assert.equal(task021.requestTimeoutMs, task019.requestTimeoutMs);
  assert.equal(task021.requestTimeoutMs, 30_000);
  assert.equal(task021.cdnHost, task019.cdnHost);
  assert.equal(task021.cdnHost, 'cdn.3dassets.dev');
  assert.deepEqual(task021.allowedExtensions, task019.allowedExtensions);
  assert.deepEqual(task021.allowedExtensions, ['KHR_mesh_quantization', 'EXT_texture_webp']);
  // The load-bearing parity export must agree with both embedded declarations.
  assert.equal(TASK_021_RULE_PARITY.maxDownloadBytes, 5 * 1024 * 1024);
  assert.equal(TASK_021_RULE_PARITY.maxTextureAxis, 1024);
  assert.equal(TASK_021_RULE_PARITY.requestTimeoutMs, 30_000);
  assert.equal(TASK_021_RULE_PARITY.cdnHost, 'cdn.3dassets.dev');
  assert.equal(TASK_021_RULE_PARITY.cc0Url, 'https://creativecommons.org/publicdomain/zero/1.0/');
  assert.deepEqual(TASK_021_RULE_PARITY.allowedExtensions, [
    'KHR_mesh_quantization',
    'EXT_texture_webp',
  ]);
});

/* ------------------------------------------------------------------ *
 * Closed allowlist.
 * ------------------------------------------------------------------ */

test('allowlist holds exactly the two section 4.1 records in table order', () => {
  assert.equal(TASK_021_ASSETS.length, 2);
  const [hero, gully] = TASK_021_ASSETS;
  assert.equal(hero.key, 'streetRoadSection');
  assert.equal(hero.modelClass, 'hero');
  assert.equal(hero.assetId, '30065');
  assert.equal(hero.cdnUrl, 'https://cdn.3dassets.dev/assets/30065/v1/model.glb');
  assert.equal(
    hero.pageUrl,
    'https://3dassets.dev/assets/japanese-school-and-city-street-street-road-section-d126bf32',
  );
  assert.equal(hero.outputPath, '/assets/models/ground/street-road-section.glb');
  assert.equal(hero.capBytes, 120_200);
  assert.deepEqual(hero.stats.sizeMeters, [4.001, 0.37, 8]);
  assert.equal(gully.key, 'streetRoadGully');
  assert.equal(gully.modelClass, 'conditional');
  assert.equal(gully.assetId, '30064');
  assert.equal(gully.cdnUrl, 'https://cdn.3dassets.dev/assets/30064/v1/model.glb');
  assert.equal(gully.outputPath, '/assets/models/ground/street-road-gully.glb');
  assert.equal(gully.capBytes, 132_796);
  assert.equal(gully.stats.triangles, 768);
  for (const asset of TASK_021_ASSETS) {
    assert.equal(isAllowlistedUrl(asset.cdnUrl, TASK_021_ASSETS), true);
    assert.equal(asset.stats.extensionsUsed.includes('KHR_mesh_quantization'), true);
    assert.equal(asset.stats.extensionsUsed.includes('EXT_texture_webp'), true);
  }
  assert.equal(
    isAllowlistedUrl('https://cdn.3dassets.dev/assets/30065/v1/model.glb?x=1', TASK_021_ASSETS),
    false,
  );
  assert.equal(
    isAllowlistedUrl('https://cdn.3dassets.dev/assets/99999/v1/model.glb', TASK_021_ASSETS),
    false,
  );
  assert.equal(
    isAllowlistedUrl('http://cdn.3dassets.dev/assets/30065/v1/model.glb', TASK_021_ASSETS),
    false,
  );
});

test('parses the closed CLI and rejects arbitrary arguments', () => {
  const args = parseArgs([
    '--cache',
    '/tmp/opencode/task021-glb-cache',
    '--confirm-cc0-review',
    '2026-12-10',
    '--offline',
  ]);
  assert.equal(args.cache, '/tmp/opencode/task021-glb-cache');
  assert.equal(args.reviewDate, '2026-12-10');
  assert.equal(args.offline, true);
  assert.equal(args.output, 'apps/web/public/assets/models');
  assert.equal(args.provenance, 'docs/reviews/TASK-021/asset-provenance.json');
  assert.equal(args.selection, 'docs/reviews/TASK-021/source-selection.json');
  assert.throws(() => parseArgs(['--url', 'https://evil.example/model.glb']), /Unknown argument/);
  assert.throws(() => parseArgs(['--set', 'task019']), /Unknown argument/);
});

test('protects evidence paths and rejects foreign task directories', () => {
  assert.throws(
    () => assertTask021EvidencePath('docs/reviews/TASK-019/source-selection.json', '--selection'),
    /TASK-019/,
  );
  assert.throws(
    () => assertTask021EvidencePath('docs/reviews/TASK-024/asset-provenance.json', '--provenance'),
    /TASK-024/,
  );
  const inside = assertTask021EvidencePath(
    'docs/reviews/TASK-021/source-selection.json',
    '--selection',
  );
  assert.ok(inside.endsWith(path.join('docs', 'reviews', 'TASK-021', 'source-selection.json')));
});

test('requires an external cache outside the repository', () => {
  assert.throws(() => assertExternalCachePath(null), /required/);
  assert.throws(
    () => assertExternalCachePath(path.join(REPO_ROOT, 'apps', 'web', 'public')),
    /outside the repository/,
  );
  const external = assertExternalCachePath(path.join(tmpdir(), 'task021-test-cache'));
  assert.ok(!external.startsWith(REPO_ROOT));
  rmSync(external, { recursive: true, force: true });
});

/* ------------------------------------------------------------------ *
 * Shared fetch behavior against the TASK-021 allowlist.
 * ------------------------------------------------------------------ */

function fakeFetch(body, { status = 200, headers = {} } = {}) {
  const calls = [];
  const impl = async (url) => {
    calls.push(url);
    const responseHeaders = new Map(Object.entries(headers));
    const response = {
      status,
      headers: { get: (name) => responseHeaders.get(name) ?? null },
      body:
        status >= 300
          ? null
          : {
              getReader: () => {
                let done = false;
                return {
                  read: async () => {
                    if (done) return { done: true, value: undefined };
                    done = true;
                    return { done: false, value: Buffer.from(body) };
                  },
                };
              },
            },
    };
    return response;
  };
  return { impl, calls };
}

test('shared fetch rejects non-allowlisted URLs and propagates 429 without retry', async () => {
  await assert.rejects(
    fetchExact(
      'https://cdn.3dassets.dev/assets/99999/v1/model.glb',
      async () => ({}),
      TASK_021_ASSETS,
    ),
    /Refusing non-allowlisted URL/,
  );
  const { impl, calls } = fakeFetch(Buffer.alloc(4), {
    status: 429,
    headers: { 'retry-after': '60' },
  });
  await assert.rejects(fetchExact(TASK_021_ASSETS[0].cdnUrl, impl, TASK_021_ASSETS), (error) => {
    assert.equal(error.status, 429);
    assert.equal(error.rateLimit.retryAfter, '60');
    return true;
  });
  assert.equal(calls.length, 1);
  await assert.rejects(
    fetchExact('https://evil.example/model.glb', async () => ({}), TASK_021_ASSETS),
    /Refusing non-allowlisted URL/,
  );
});

/* ------------------------------------------------------------------ *
 * Structural validator parity on synthetic ground shapes.
 * ------------------------------------------------------------------ */

test('accepts a structurally valid synthetic ground module', () => {
  const buffer = buildGroundGlb(roadMeshes(), {
    materials: ['asphalt', 'kerb', 'pavement'],
    textures: 2,
    extensionsUsed: ['KHR_mesh_quantization', 'EXT_texture_webp'],
    imageMime: 'image/webp',
  });
  const asset = syntheticGroundAsset('streetRoadSection', buffer, {
    materials: 3,
    textures: 2,
    extensionsUsed: ['KHR_mesh_quantization', 'EXT_texture_webp'],
    sizeMeters: [8, 0.370044, 8],
  });
  const stats = validateGlb(buffer, asset, {});
  assert.equal(stats.meshes, 3);
  assert.equal(stats.materials, 3);
  assert.equal(stats.textures, 2);
  assert.equal(stats.triangles, 6);
});

test('fail-closed mutations reject every forbidden shape', () => {
  const valid = buildGroundGlb(roadMeshes(), {
    materials: ['asphalt', 'kerb', 'pavement'],
    textures: 2,
    extensionsUsed: ['KHR_mesh_quantization', 'EXT_texture_webp'],
    imageMime: 'image/webp',
  });
  const asset = syntheticGroundAsset('streetRoadSection', valid, {
    materials: 3,
    textures: 2,
    extensionsUsed: ['KHR_mesh_quantization', 'EXT_texture_webp'],
    sizeMeters: [8, 0.370044, 8],
  });
  validateGlb(valid, asset, {});

  // Byte-cap / received-byte drift.
  const asset2 = { ...asset, capBytes: asset.capBytes + 1 };
  assert.throws(() => validateGlb(valid, asset2), /does not match the catalogue/);

  // Bad magic.
  const corrupt = Buffer.from(valid);
  corrupt.writeUInt32LE(0, 0);
  assert.throws(() => validateGlb(corrupt, asset), /bad GLB magic/);

  // Unsupported extension.
  const badExtension = buildGroundGlb(roadMeshes(), {
    materials: ['asphalt', 'kerb', 'pavement'],
    extensionsUsed: ['KHR_draco_mesh_compression'],
  });
  assert.throws(
    () =>
      validateGlb(
        badExtension,
        syntheticGroundAsset('x', badExtension, { extensionsUsed: ['KHR_draco_mesh_compression'] }),
      ),
    /unsupported extension/,
  );

  // Oversized image.
  const bigImage = buildGroundGlb(roadMeshes(), {
    materials: ['asphalt', 'kerb', 'pavement'],
    textures: 2,
    extensionsUsed: ['KHR_mesh_quantization', 'EXT_texture_webp'],
    imageMime: 'image/webp',
    imageWidth: 1025,
  });
  assert.throws(
    () =>
      validateGlb(
        bigImage,
        syntheticGroundAsset('x', bigImage, {
          materials: 3,
          textures: 2,
          extensionsUsed: ['KHR_mesh_quantization', 'EXT_texture_webp'],
        }),
      ),
    /above 1024/,
  );

  // BLEND material.
  const blend = buildGroundGlb(roadMeshes(), {
    materials: ['asphalt', 'kerb', 'pavement'],
    alphaMode: 'BLEND',
  });
  assert.throws(
    () => validateGlb(blend, syntheticGroundAsset('x', blend, { materials: 3 })),
    /uses BLEND/,
  );

  // Multi-primitive mesh.
  const multi = buildGroundGlb(roadMeshes(), {
    materials: ['asphalt', 'kerb', 'pavement'],
    multiPrimitive: true,
  });
  assert.throws(
    () => validateGlb(multi, syntheticGroundAsset('x', multi, { materials: 3 })),
    /exactly one primitive/,
  );

  // Missing normals.
  const noNormals = buildGroundGlb(roadMeshes(), {
    materials: ['asphalt', 'kerb', 'pavement'],
    noNormals: true,
  });
  assert.throws(
    () => validateGlb(noNormals, syntheticGroundAsset('x', noNormals, { materials: 3 })),
    /no NORMAL/,
  );

  // Missing UVs on a textured primitive.
  const noUvs = buildGroundGlb(roadMeshes(), {
    materials: ['asphalt', 'kerb', 'pavement'],
    textures: 2,
    extensionsUsed: ['KHR_mesh_quantization', 'EXT_texture_webp'],
    imageMime: 'image/webp',
    noUvs: true,
  });
  assert.throws(
    () =>
      validateGlb(
        noUvs,
        syntheticGroundAsset('x', noUvs, {
          materials: 3,
          textures: 2,
          extensionsUsed: ['KHR_mesh_quantization', 'EXT_texture_webp'],
        }),
      ),
    /no UVs/,
  );

  // External image URI.
  const externalUri = buildGroundGlb(roadMeshes(), {
    materials: ['asphalt', 'kerb', 'pavement'],
    textures: 2,
    extensionsUsed: ['KHR_mesh_quantization', 'EXT_texture_webp'],
    imageMime: 'image/webp',
    externalImageUri: true,
  });
  assert.throws(
    () =>
      validateGlb(
        externalUri,
        syntheticGroundAsset('x', externalUri, {
          materials: 3,
          textures: 2,
          extensionsUsed: ['KHR_mesh_quantization', 'EXT_texture_webp'],
        }),
      ),
    /external URI/,
  );
});

/* ------------------------------------------------------------------ *
 * Gate measurement and evaluation.
 * ------------------------------------------------------------------ */

test('measures per-mesh world bounds from node transforms', () => {
  const buffer = buildGroundGlb(roadMeshes({ carriagewayHalfWidth: 2.5002, kerbOuter: 4.0002 }), {
    materials: ['asphalt', 'kerb', 'pavement'],
    nodeTransform: { translation: [0, 0, 0], scale: [1, 1, 1] },
  });
  const measurement = measureMeshBounds(buffer);
  assert.equal(measurement.meshes.length, 3);
  const carriageway = measurement.meshes.find((mesh) => mesh.meshName === 'carriageway');
  assert.equal(carriageway.min[0].toFixed(4), (-2.5002).toFixed(4));
  assert.equal(carriageway.max[0].toFixed(4), (2.5002).toFixed(4));
  assert.equal(carriageway.max[1].toFixed(4), (0).toFixed(4));
});

test('gates pass at scale 0.92 for the approved cross-section', () => {
  const buffer = buildGroundGlb(roadMeshes(), { materials: ['asphalt', 'kerb', 'pavement'] });
  const gates = evaluateGates(measureMeshBounds(buffer));
  assert.equal(gates.passed, true);
  assert.equal(gates.scale, 0.92);
  assert.equal(gates.carriagewayHalfWidth, 2.5);
  assert.equal(gates.gates.gate1, true);
  assert.equal(gates.gates.gate2, true);
  assert.equal(gates.gates.gate3, true);
  assert.equal(gates.gates.gate4, true);
  assert.deepEqual(gates.roles, {
    asphalt: 'receive-only',
    kerb: 'cast',
    pavement: 'cast',
  });
});

test('gate 1 raises the scale inside the locked window when required', () => {
  const buffer = buildGroundGlb(roadMeshes({ carriagewayHalfWidth: 2.47 }), {
    materials: ['asphalt', 'kerb', 'pavement'],
  });
  const gates = evaluateGates(measureMeshBounds(buffer));
  assert.equal(gates.gates.gate4, true);
  assert.ok(gates.scale > 0.92 && gates.scale <= 0.9325);
  assert.equal(gates.gates.gate1, true);
  assert.equal(gates.gates.gate2, true);
});

test('a cross-section outside the scale window fails gate 1', () => {
  const buffer = buildGroundGlb(roadMeshes({ carriagewayHalfWidth: 2.45 }), {
    materials: ['asphalt', 'kerb', 'pavement'],
  });
  const gates = evaluateGates(measureMeshBounds(buffer));
  assert.equal(gates.gates.gate1, false);
  assert.equal(gates.passed, false);
});

test('no flat carriageway mesh fails gate 4 (material-role)', () => {
  // Every mesh is one flat slab at the same level: nothing is raised above
  // the widest surface, so the kerb/pavement split is unknown.
  const raised = roadMeshes().map((mesh) => ({
    ...mesh,
    min: [mesh.min[0], 0.37, mesh.min[2]],
    max: [mesh.max[0], 0.37, mesh.max[2]],
  }));
  const buffer = buildGroundGlb(raised, { materials: ['asphalt', 'kerb', 'pavement'] });
  const gates = evaluateGates(measureMeshBounds(buffer));
  assert.equal(gates.gates.gate4, false);
  assert.equal(gates.passed, false);
});

/* ------------------------------------------------------------------ *
 * Full intake flow with a fake fetch.
 * ------------------------------------------------------------------ */

function makeTempRoot() {
  const external = mkdtempSync(path.join(tmpdir(), 'task021-cache-'));
  const repo = mkdtempSync(path.join(tmpdir(), 'task021-repo-'));
  return { external, repo };
}

function streamingFetch(buffersByUrl) {
  const calls = [];
  const impl = async (url) => {
    calls.push(url);
    const body = buffersByUrl[url];
    if (!body) return { status: 404, headers: { get: () => null }, body: null };
    return {
      status: 200,
      headers: {
        get: (name) => ({ 'ratelimit-remaining': '2499' })[name] ?? null,
      },
      body: {
        getReader: () => {
          let done = false;
          return {
            read: async () => {
              if (done) return { done: true, value: undefined };
              done = true;
              return { done: false, value: body };
            },
          };
        },
      },
    };
  };
  return { impl, calls };
}

test('intake accepts both synthetic sources, writes derivatives and evidence', async () => {
  const { external, repo } = makeTempRoot();
  const buffersByUrl = Object.fromEntries(TEST_ASSETS.map((asset) => [asset.cdnUrl, asset.buffer]));
  const { impl, calls } = streamingFetch(buffersByUrl);
  const result = await runGroundIntake({
    cache: external,
    output: path.join(repo, 'apps/web/public/assets/models'),
    provenance: path.join(repo, 'docs/reviews/TASK-021/asset-provenance.json'),
    selection: path.join(repo, 'docs/reviews/TASK-021/source-selection.json'),
    reviewDate: '2026-12-10',
    fetchImpl: impl,
    root: repo,
    assets: TEST_ASSETS,
  });
  const rejected = result.records.filter((record) => record.outcome !== 'accepted');
  assert.deepEqual(
    rejected.map(
      (record) => `${record.key}: ${record.rejectionReason} — ${record.rejectionDetail}`,
    ),
    [],
  );
  assert.equal(result.accepted, 2);
  assert.equal(result.blocked, false);
  assert.equal(calls.length, 2);

  const selection = JSON.parse(
    readFileSync(path.join(repo, 'docs/reviews/TASK-021/source-selection.json'), 'utf8'),
  );
  assert.equal(selection.task, 'TASK-021');
  assert.equal(selection.candidates.length, 2);
  for (const candidate of selection.candidates) {
    assert.equal(candidate.outcome, 'accepted');
    assert.ok(candidate.gateEvidence);
    assert.equal(candidate.gateEvidence.passed, true);
    assert.equal(candidate.received.basename, 'model.glb');
    assert.equal(candidate.derivative.sha256, candidate.received.sha256);
    assert.equal(candidate.derivative.bytes, candidate.received.bytes);
  }
  const provenance = JSON.parse(
    readFileSync(path.join(repo, 'docs/reviews/TASK-021/asset-provenance.json'), 'utf8'),
  );
  assert.equal(provenance.assets.length, 2);
  assert.equal(provenance.assets[0].provider, '3DAssets.dev');
  assert.equal(provenance.assets[0].intakeMethod, 'agent-api');
  assert.ok(provenance.assets[0].visualFit);

  for (const asset of TEST_ASSETS) {
    const derivative = readFileSync(
      path.join(repo, 'apps/web/public/assets/models/ground', `${asset.key}.glb`),
    );
    assert.ok(derivative.equals(asset.buffer));
  }
  rmSync(external, { recursive: true, force: true });
  rmSync(repo, { recursive: true, force: true });
});

test('a populated cache makes no network request and preserves decisions', async () => {
  const { external, repo } = makeTempRoot();
  const buffersByUrl = Object.fromEntries(TEST_ASSETS.map((asset) => [asset.cdnUrl, asset.buffer]));
  const first = await runGroundIntake({
    cache: external,
    output: path.join(repo, 'out'),
    provenance: path.join(repo, 'docs/reviews/TASK-021/asset-provenance.json'),
    selection: path.join(repo, 'docs/reviews/TASK-021/source-selection.json'),
    reviewDate: '2026-12-10',
    fetchImpl: streamingFetch(buffersByUrl).impl,
    root: repo,
    assets: TEST_ASSETS,
  });
  assert.equal(first.accepted, 2);

  // Record a visual-fit decision, then regenerate offline.
  const selectionPath = path.join(repo, 'docs/reviews/TASK-021/source-selection.json');
  const selection = JSON.parse(readFileSync(selectionPath, 'utf8'));
  selection.candidates[0].visualFit = {
    status: 'accepted',
    evidence: 'docs/reviews/TASK-021/evidence.md#visual-fit',
    reason: null,
  };
  const { writeFileSync } = await import('node:fs');
  writeFileSync(selectionPath, `${JSON.stringify(selection, null, 2)}\n`);

  const second = await runGroundIntake({
    cache: external,
    output: path.join(repo, 'out'),
    provenance: path.join(repo, 'docs/reviews/TASK-021/asset-provenance.json'),
    selection: path.join(repo, 'docs/reviews/TASK-021/source-selection.json'),
    offline: true,
    reviewDate: null,
    fetchImpl: async () => {
      throw new Error('network must not be touched');
    },
    root: repo,
    assets: TEST_ASSETS,
  });
  assert.equal(second.accepted, 2);
  const reread = JSON.parse(readFileSync(selectionPath, 'utf8'));
  assert.equal(reread.candidates[0].visualFit.status, 'accepted');
  const provenance = JSON.parse(
    readFileSync(path.join(repo, 'docs/reviews/TASK-021/asset-provenance.json'), 'utf8'),
  );
  assert.equal(provenance.assets[0].visualFit.status, 'accepted');
  rmSync(external, { recursive: true, force: true });
  rmSync(repo, { recursive: true, force: true });
});

test('offline mode with a cold cache records a transport rejection', async () => {
  const { external, repo } = makeTempRoot();
  const result = await runGroundIntake({
    cache: external,
    output: path.join(repo, 'out'),
    provenance: path.join(repo, 'docs/reviews/TASK-021/asset-provenance.json'),
    selection: path.join(repo, 'docs/reviews/TASK-021/source-selection.json'),
    offline: true,
    reviewDate: '2026-12-10',
    fetchImpl: async () => {
      throw new Error('must not fetch');
    },
    root: repo,
    assets: TEST_ASSETS,
  });
  assert.equal(result.accepted, 0);
  assert.equal(result.records[0].rejectionReason, 'transport');
  assert.match(result.records[0].rejectionDetail, /cache miss in offline mode/);
  rmSync(external, { recursive: true, force: true });
  rmSync(repo, { recursive: true, force: true });
});

test('a 429 response rejects that asset as transport and blocks the hero', async () => {
  const { external, repo } = makeTempRoot();
  const buffersByUrl = Object.fromEntries(TEST_ASSETS.map((asset) => [asset.cdnUrl, asset.buffer]));
  const impl = async (url) => {
    if (url === TEST_ASSETS[0].cdnUrl) {
      return { status: 429, headers: { get: () => null }, body: null };
    }
    return streamingFetch(buffersByUrl).impl(url);
  };
  const result = await runGroundIntake({
    cache: external,
    output: path.join(repo, 'out'),
    provenance: path.join(repo, 'docs/reviews/TASK-021/asset-provenance.json'),
    selection: path.join(repo, 'docs/reviews/TASK-021/source-selection.json'),
    reviewDate: '2026-12-10',
    fetchImpl: impl,
    root: repo,
    assets: TEST_ASSETS,
  });
  assert.equal(result.accepted, 1);
  assert.equal(result.blocked, true);
  const hero = result.records[0];
  assert.equal(hero.outcome, 'rejected');
  assert.equal(hero.rejectionReason, 'transport');
  rmSync(external, { recursive: true, force: true });
  rmSync(repo, { recursive: true, force: true });
});

test('a gate-1 failure beyond the window rejects with fit/transform', async () => {
  const { external, repo } = makeTempRoot();
  const narrowBuffer = buildGroundGlb(roadMeshes({ carriagewayHalfWidth: 2.45 }), {
    materials: ['asphalt', 'kerb', 'pavement'],
  });
  const assets = [syntheticGroundAsset('streetRoadSection', narrowBuffer, { materials: 3 })];
  const result = await runGroundIntake({
    cache: external,
    output: path.join(repo, 'out'),
    provenance: path.join(repo, 'docs/reviews/TASK-021/asset-provenance.json'),
    selection: path.join(repo, 'docs/reviews/TASK-021/source-selection.json'),
    reviewDate: '2026-12-10',
    fetchImpl: streamingFetch(
      Object.fromEntries(assets.map((asset) => [asset.cdnUrl, asset.buffer])),
    ).impl,
    root: repo,
    assets,
  });
  assert.equal(result.accepted, 0);
  assert.equal(result.blocked, true);
  assert.equal(result.records[0].rejectionReason, 'fit/transform');
  assert.match(result.records[0].rejectionDetail, /2\.30 gate/);
  rmSync(external, { recursive: true, force: true });
  rmSync(repo, { recursive: true, force: true });
});

test('a carriageway-less shape rejects with material-role', async () => {
  const { external, repo } = makeTempRoot();
  const raised = roadMeshes().map((mesh) => ({
    ...mesh,
    min: [mesh.min[0], 0.37, mesh.min[2]],
    max: [mesh.max[0], 0.37, mesh.max[2]],
  }));
  const buffer = buildGroundGlb(raised, { materials: ['asphalt', 'kerb', 'pavement'] });
  const assets = [
    syntheticGroundAsset('streetRoadSection', buffer, { materials: 3, sizeMeters: [8, 0.0001, 8] }),
  ];
  const result = await runGroundIntake({
    cache: external,
    output: path.join(repo, 'out'),
    provenance: path.join(repo, 'docs/reviews/TASK-021/asset-provenance.json'),
    selection: path.join(repo, 'docs/reviews/TASK-021/source-selection.json'),
    reviewDate: '2026-12-10',
    fetchImpl: streamingFetch(
      Object.fromEntries(assets.map((asset) => [asset.cdnUrl, asset.buffer])),
    ).impl,
    root: repo,
    assets,
  });
  assert.equal(result.accepted, 0);
  assert.equal(result.blocked, true);
  assert.equal(result.records[0].rejectionReason, 'material-role');
  rmSync(external, { recursive: true, force: true });
  rmSync(repo, { recursive: true, force: true });
});
