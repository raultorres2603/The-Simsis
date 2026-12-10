#!/usr/bin/env node
/**
 * Offline tests for the TASK-019 closed GLB intake utility.
 *
 * Every test uses synthetic buffers and a fake fetch. Real network creation is
 * never attempted; redirects, arbitrary URLs, oversized bodies, and rate-limit
 * responses are exercised through the injected implementation only.
 */

import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { deflateSync } from 'node:zlib';
import {
  ASSETS,
  ASSETS_BY_SET,
  TASK_023_ASSETS,
  TASK_024_ASSETS,
  assertEvidencePathForSet,
  assertExternalCachePath,
  imageHasAlpha,
  isAllowlistedUrl,
  parseArgs,
  runIntake,
  sha256,
  validateGlb,
} from './prepare-glb-foliage-props.mjs';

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
function webpBytes({ width = 1, height = 1, alpha = false, alphaChunk = false } = {}) {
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
  const body = Buffer.concat([
    chunk('VP8X', vp8x),
    ...(alphaChunk ? [chunk('ALPH', Buffer.from([0x00, 0x00]))] : []),
  ]);
  const riff = Buffer.alloc(12);
  riff.write('RIFF', 0, 'ascii');
  riff.writeUInt32LE(4 + body.length, 4);
  riff.write('WEBP', 8, 'ascii');
  return Buffer.concat([riff, body]);
}

/** Minimal baseline JPEG header; the alpha contract never accepts one. */
function jpegBytes() {
  return Buffer.from([
    0xff, 0xd8, 0xff, 0xc0, 0x00, 0x0b, 0x08, 0x00, 0x01, 0x00, 0x01, 0x01, 0x11, 0x00, 0xff, 0xd9,
  ]);
}

function buildGlb(options = {}) {
  const {
    triangles = 12,
    meshes = 1,
    materials = 1,
    textures = 0,
    animations = [],
    extensionsUsed = [],
    sizeMeters = [1, 1, 1],
    requiredNodes = [],
    multiPrimitive = false,
    noNormals = false,
    noUvs = false,
    blend = false,
    mask = false,
    camera = false,
    skin = false,
    imageWidth = 1,
    imageMime = 'image/png',
    imageBytesOverride = null,
    extraJson = {},
    positionScale = 1,
    indexOutOfRange = false,
    externalImageUri = false,
  } = options;

  const vertexCount = Math.min(8, Math.max(3, triangles * 3));
  const positions = [];
  const normals = [];
  const uvs = [];
  for (let index = 0; index < vertexCount; index += 1) {
    positions.push(
      (index % 2 === 0 ? -0.5 : 0.5) * sizeMeters[0] * positionScale,
      (index % 4 < 2 ? -0.5 : 0.5) * sizeMeters[1] * positionScale,
      (index % 8 < 4 ? -0.5 : 0.5) * sizeMeters[2] * positionScale,
    );
    normals.push(0, 1, 0);
    uvs.push(index % 2, index % 3 === 0 ? 1 : 0);
  }

  const chunks = [];
  const views = [];
  const accessors = [];
  let offset = 0;
  const addView = (buffer, target) => {
    const padded = pad4(buffer);
    views.push({
      buffer: 0,
      byteOffset: offset,
      byteLength: buffer.length,
      ...(target ? { target } : {}),
    });
    offset += padded.length;
    chunks.push(padded);
    return views.length - 1;
  };

  const positionView = addView(float32(positions), 34962);
  const positionAccessor =
    accessors.push({
      bufferView: positionView,
      componentType: 5126,
      count: vertexCount,
      type: 'VEC3',
      min: [
        -0.5 * sizeMeters[0] * positionScale,
        -0.5 * sizeMeters[1] * positionScale,
        -0.5 * sizeMeters[2] * positionScale,
      ],
      max: [
        0.5 * sizeMeters[0] * positionScale,
        0.5 * sizeMeters[1] * positionScale,
        0.5 * sizeMeters[2] * positionScale,
      ],
    }) - 1;
  let normalAccessor = null;
  if (!noNormals) {
    const normalView = addView(float32(normals), 34962);
    normalAccessor =
      accessors.push({
        bufferView: normalView,
        componentType: 5126,
        count: vertexCount,
        type: 'VEC3',
      }) - 1;
  }
  let uvAccessor = null;
  if (!noUvs) {
    const uvView = addView(float32(uvs), 34962);
    uvAccessor =
      accessors.push({
        bufferView: uvView,
        componentType: 5126,
        count: vertexCount,
        type: 'VEC2',
      }) - 1;
  }
  const images = [];
  const textureDefs = [];
  const imageBytes =
    imageBytesOverride ??
    (imageMime === 'image/gif' ? Buffer.from('GIF89a', 'ascii') : pngBytes(imageWidth, imageWidth));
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

  const materialDefs = [];
  for (let index = 0; index < materials; index += 1) {
    materialDefs.push({
      name: `material-${index}`,
      alphaMode: blend && index === 0 ? 'BLEND' : mask && index === 0 ? 'MASK' : 'OPAQUE',
      pbrMetallicRoughness: {
        baseColorFactor: [1, 1, 1, 1],
        metallicFactor: 0,
        roughnessFactor: 0.9,
        ...(textures > 0 && index === 0 ? { baseColorTexture: { index: 0 } } : {}),
      },
    });
  }

  const primitives = [];
  let remainingTriangles = triangles;
  for (let meshIndex = 0; meshIndex < meshes; meshIndex += 1) {
    const meshTriangles = Math.floor(remainingTriangles / (meshes - meshIndex));
    remainingTriangles -= meshTriangles;
    const meshIndices = [];
    for (let index = 0; index < meshTriangles * 3; index += 1) {
      meshIndices.push(
        indexOutOfRange && index === 0 && meshIndex === 0 ? vertexCount + 5 : index % vertexCount,
      );
    }
    const meshIndexView = addView(uint16(meshIndices), 34963);
    const meshIndexAccessor =
      accessors.push({
        bufferView: meshIndexView,
        componentType: 5123,
        count: meshIndices.length,
        type: 'SCALAR',
      }) - 1;
    const attributes = { POSITION: positionAccessor };
    if (normalAccessor !== null) attributes.NORMAL = normalAccessor;
    if (uvAccessor !== null) attributes.TEXCOORD_0 = uvAccessor;
    const primitive = {
      attributes,
      material: meshIndex % Math.max(1, materials),
      indices: meshIndexAccessor,
      mode: 4,
    };
    if (multiPrimitive && meshIndex === 0) {
      primitives.push([primitive, { ...primitive }]);
    } else {
      primitives.push([primitive]);
    }
  }

  const nodes = [{ name: 'root', children: [1] }];
  nodes.push({ name: 'mesh-node', mesh: 0, scale: [1, 1, 1] });
  for (const name of requiredNodes) nodes.push({ name });

  const json = {
    asset: { version: '2.0', generator: 'task019-test' },
    scene: 0,
    scenes: [{ nodes: [0] }],
    nodes,
    meshes: primitives.map((entries, index) => ({
      name: `mesh-${index}`,
      primitives: entries,
    })),
    materials: materialDefs,
    accessors,
    bufferViews: views,
    buffers: [{ byteLength: Math.max(1, offset) }],
    ...(textures > 0 ? { textures: textureDefs, images } : {}),
    ...(animations.length > 0 ? { animations: animations.map((name) => ({ name })) } : {}),
    ...(extensionsUsed.length > 0 ? { extensionsUsed } : {}),
    ...(camera
      ? { cameras: [{ type: 'perspective', perspective: { yfov: 0.8, znear: 0.1 } }] }
      : {}),
    ...(skin ? { skins: [{ joints: [0] }] } : {}),
    ...(multiPrimitive ? {} : {}),
    ...extraJson,
  };
  if (multiPrimitive) json.meshes[0].primitives = primitives[0];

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

function syntheticAsset(overrides = {}) {
  const buffer = buildGlb({
    requiredNodes: overrides.requiredNodes ?? [],
    extensionsUsed: overrides.extensionsUsed ?? [],
    ...(overrides.build ?? {}),
  });
  const base = {
    key: 'synthetic',
    modelClass: 'conditional',
    slug: 'synthetic-slug',
    assetId: '1',
    title: 'Synthetic',
    pageUrl: 'https://3dassets.dev/assets/synthetic-slug',
    cdnUrl: 'https://cdn.3dassets.dev/assets/1/v1/model.glb',
    outputPath: '/assets/models/foliage/synthetic.glb',
    capBytes: buffer.length,
    stats: {
      fileSize: buffer.length,
      triangles: overrides.triangles ?? 12,
      meshes: overrides.meshes ?? 1,
      materials: overrides.materials ?? 1,
      textures: overrides.textures ?? 0,
      animations: overrides.animations ?? [],
      sizeMeters: overrides.sizeMeters ?? [1, 1, 1],
      extensionsUsed: overrides.extensionsUsed ?? [],
    },
    requiredNodes: overrides.requiredNodes ?? [],
  };
  return { asset: base, buffer };
}

function expectFailure(buffer, asset, pattern) {
  assert.throws(() => validateGlb(buffer, asset), pattern);
}

test('parses the closed CLI and rejects arbitrary arguments', () => {
  const args = parseArgs([
    '--cache',
    '/tmp/opencode/cache',
    '--confirm-cc0-review',
    '2026-12-09',
    '--offline',
  ]);
  assert.equal(args.cache, '/tmp/opencode/cache');
  assert.equal(args.reviewDate, '2026-12-09');
  assert.equal(args.offline, true);
  assert.throws(() => parseArgs(['--url', 'https://evil.example/model.glb']), /Unknown argument/);
  assert.throws(
    () => parseArgs(['--fetch', 'https://cdn.3dassets.dev/assets/30082/v1/model.glb']),
    /Unknown argument/,
  );
});

test('allows only the seven literal HTTPS CDN URLs', () => {
  for (const asset of ASSETS) assert.equal(isAllowlistedUrl(asset.cdnUrl), true);
  assert.equal(isAllowlistedUrl('https://cdn.3dassets.dev/assets/30082/v1/model.glb?x=1'), false);
  assert.equal(isAllowlistedUrl('https://cdn.3dassets.dev/assets/99999/v1/model.glb'), false);
  assert.equal(isAllowlistedUrl('https://evil.example/assets/30082/v1/model.glb'), false);
  assert.equal(isAllowlistedUrl('http://cdn.3dassets.dev/assets/30082/v1/model.glb'), false);
  assert.equal(isAllowlistedUrl('https://cdn.3dassets.dev/assets/30082/v1/model.glb#frag'), false);
});

test('requires the external cache to stay outside the repository', () => {
  assert.throws(
    () => assertExternalCachePath(path.join(process.cwd(), 'tmp-cache')),
    /outside the repository/,
  );
  const external = mkdtempSync(path.join(tmpdir(), 'task019-cache-'));
  try {
    assert.equal(assertExternalCachePath(external), external);
  } finally {
    rmSync(external, { recursive: true, force: true });
  }
});

test('accepts a valid synthetic GLB and records structural facts', () => {
  const { asset, buffer } = syntheticAsset();
  const result = validateGlb(buffer, asset);
  assert.equal(result.triangles, 12);
  assert.equal(result.meshes, 1);
  assert.equal(result.materials, 1);
  assert.equal(result.textures, 0);
  assert.equal(result.sha256, sha256(buffer));
  assert.equal(result.sizeMeters[0], 1);
  assert.equal(result.meshesDetail[0].hasUv, true);
  assert.equal(result.meshesDetail[0].alphaMode, 'OPAQUE');
  assert.ok(Array.isArray(result.nodes));
});

test('accepts every catalogue extension name convention and rejects unknown ones', () => {
  const { asset, buffer } = syntheticAsset({
    extensionsUsed: ['KHR_mesh_quantization', 'EXT_texture_webp'],
  });
  validateGlb(buffer, asset);

  const required = syntheticAsset({ build: { triangles: 12 }, extensionsUsed: [] });
  const parsed = JSON.parse(
    required.buffer.subarray(20, 20 + required.buffer.readUInt32LE(12)).toString('utf8'),
  );
  parsed.extensionsUsed = ['KHR_draco_mesh_compression'];
  const mutated = rebuildJson(required.buffer, parsed);
  expectFailure(mutated, { ...required.asset, capBytes: mutated.length }, /unsupported extension/);

  const unknownRequired = { ...required.asset, capBytes: mutated.length };
  expectFailure(mutated, unknownRequired, /unsupported extension/);
});

function rebuildJson(buffer, json) {
  const jsonLength = buffer.readUInt32LE(12);
  const binStart = 20 + jsonLength;
  const bin = buffer.subarray(binStart);
  const jsonBuffer = padJson(Buffer.from(JSON.stringify(json), 'utf8'));
  const header = Buffer.alloc(12);
  header.write('glTF', 0, 'ascii');
  header.writeUInt32LE(2, 4);
  header.writeUInt32LE(12 + 8 + jsonBuffer.length + bin.length, 8);
  const jsonHeader = Buffer.alloc(8);
  jsonHeader.writeUInt32LE(jsonBuffer.length, 0);
  jsonHeader.write('JSON', 4, 'ascii');
  return Buffer.concat([header, jsonHeader, jsonBuffer, bin]);
}

/**
 * Grows the JSON payload until the GLB is exactly the catalogue byte size, so
 * synthetic fixtures can exercise the real per-file byte contract.
 */
function padGlbToSize(buffer, targetBytes) {
  const jsonLength = buffer.readUInt32LE(12);
  const json = JSON.parse(buffer.subarray(20, 20 + jsonLength).toString('utf8'));
  let padLength = Math.max(0, targetBytes - buffer.length);
  for (let attempt = 0; attempt < 24; attempt += 1) {
    json.extras = { ...(json.extras ?? {}), fixturePadding: 'x'.repeat(padLength) };
    const next = rebuildJson(buffer, json);
    const difference = targetBytes - next.length;
    if (difference === 0) return next;
    padLength += difference;
    if (padLength < 0) throw new Error('synthetic GLB is larger than the catalogue cap');
  }
  throw new Error('could not pad the synthetic GLB to the catalogue size');
}

test('rejects malformed headers, chunks, JSON, and buffers', () => {
  const { asset, buffer } = syntheticAsset();
  const badMagic = Buffer.from(buffer);
  badMagic.write('nope', 0, 'ascii');
  expectFailure(badMagic, { ...asset, capBytes: badMagic.length }, /bad GLB magic/);

  const truncated = buffer.subarray(0, buffer.length - 6);
  expectFailure(truncated, { ...asset, capBytes: truncated.length }, /declared length/);

  const badVersion = Buffer.from(buffer);
  badVersion.writeUInt32LE(1, 4);
  expectFailure(badVersion, asset, /version 2/);

  const badJson = Buffer.from(buffer);
  badJson[20] = 'x'.charCodeAt(0);
  expectFailure(badJson, asset, /JSON chunk is invalid/);

  const parsed = JSON.parse(buffer.subarray(20, 20 + buffer.readUInt32LE(12)).toString('utf8'));
  parsed.buffers[0].byteLength = 1_000_000;
  const overrun = rebuildJson(buffer, parsed);
  expectFailure(overrun, { ...asset, capBytes: overrun.length }, /buffer/);
});

test('rejects every external or recursive URI', () => {
  const { asset, buffer } = syntheticAsset();
  const parsed = JSON.parse(buffer.subarray(20, 20 + buffer.readUInt32LE(12)).toString('utf8'));
  parsed.buffers[0].uri = 'https://evil.example/model.bin';
  let mutated = rebuildJson(buffer, parsed);
  expectFailure(mutated, { ...asset, capBytes: mutated.length }, /external URI/);

  const parsed2 = JSON.parse(buffer.subarray(20, 20 + buffer.readUInt32LE(12)).toString('utf8'));
  parsed2.extras = { nested: { uri: 'file:///etc/passwd' } };
  mutated = rebuildJson(buffer, parsed2);
  expectFailure(mutated, { ...asset, capBytes: mutated.length }, /external URI/);
});

test('rejects cameras, lights, skins, and multi-primitive meshes', () => {
  const camera = syntheticAsset({ build: { camera: true } });
  expectFailure(camera.buffer, camera.asset, /cameras/);
  const skin = syntheticAsset({ build: { skin: true } });
  expectFailure(skin.buffer, skin.asset, /skins/);
  const multi = syntheticAsset({ build: { multiPrimitive: true } });
  expectFailure(multi.buffer, multi.asset, /exactly one primitive/);

  const light = syntheticAsset();
  const parsed = JSON.parse(
    light.buffer.subarray(20, 20 + light.buffer.readUInt32LE(12)).toString('utf8'),
  );
  parsed.extensionsUsed = ['KHR_lights_punctual'];
  parsed.extensions = { KHR_lights_punctual: { lights: [] } };
  const mutated = rebuildJson(light.buffer, parsed);
  expectFailure(mutated, { ...light.asset, capBytes: mutated.length }, /unsupported extension/);
});

test('rejects missing normals, missing UVs, BLEND, and invalid indices', () => {
  const noNormals = syntheticAsset({ build: { noNormals: true } });
  expectFailure(noNormals.buffer, noNormals.asset, /NORMAL/);

  const noUvs = syntheticAsset({ build: { noUvs: true, textures: 1 }, textures: 1 });
  expectFailure(noUvs.buffer, noUvs.asset, /no UVs/);

  const blend = syntheticAsset({ build: { blend: true } });
  expectFailure(blend.buffer, blend.asset, /BLEND/);

  const index = syntheticAsset({ build: { indexOutOfRange: true } });
  expectFailure(index.buffer, index.asset, /out-of-range index/);

  const view = syntheticAsset();
  const parsed = JSON.parse(
    view.buffer.subarray(20, 20 + view.buffer.readUInt32LE(12)).toString('utf8'),
  );
  parsed.bufferViews[0].byteLength = parsed.buffers[0].byteLength + 64;
  const mutated = rebuildJson(view.buffer, parsed);
  expectFailure(mutated, { ...view.asset, capBytes: mutated.length }, /exceeds/);
});

test('validates embedded image MIME signatures and the 1024 axis ceiling', () => {
  const mismatch = syntheticAsset({ build: { textures: 1, imageMime: 'image/webp' }, textures: 1 });
  expectFailure(mismatch.buffer, mismatch.asset, /mimeType/);

  const gif = syntheticAsset({ build: { textures: 1, imageMime: 'image/gif' }, textures: 1 });
  expectFailure(gif.buffer, gif.asset, /unsupported codec/);

  const oversized = syntheticAsset({ build: { textures: 1, imageWidth: 1025 }, textures: 1 });
  expectFailure(oversized.buffer, oversized.asset, /above 1024/);

  const external = syntheticAsset({ build: { textures: 1, externalImageUri: true }, textures: 1 });
  expectFailure(external.buffer, external.asset, /external URI/);
});

test('rejects catalogue stat drift and per-file cap violations', () => {
  const { asset, buffer } = syntheticAsset();
  expectFailure(buffer, { ...asset, stats: { ...asset.stats, triangles: 13 } }, /triangles/);
  expectFailure(buffer, { ...asset, stats: { ...asset.stats, meshes: 2 } }, /meshes/);
  expectFailure(buffer, { ...asset, stats: { ...asset.stats, materials: 2 } }, /materials/);
  expectFailure(buffer, { ...asset, capBytes: buffer.length + 1 }, /does not match/);
  expectFailure(
    buffer,
    { ...asset, stats: { ...asset.stats, sizeMeters: [2, 1, 1] } },
    /axis 0 size/,
  );
  expectFailure(
    buffer,
    { ...asset, stats: { ...asset.stats, extensionsUsed: ['KHR_mesh_quantization'] } },
    /extensions/,
  );
});

test('rejects missing required named pivots and animation drift', () => {
  const withNodes = syntheticAsset({ requiredNodes: ['seat-left', 'seat-right'] });
  validateGlb(withNodes.buffer, withNodes.asset);
  expectFailure(
    withNodes.buffer,
    { ...withNodes.asset, requiredNodes: ['beam'] },
    /required named node "beam"/,
  );
  expectFailure(
    withNodes.buffer,
    { ...withNodes.asset, stats: { ...withNodes.asset.stats, animations: ['swing'] } },
    /animation names/,
  );
});

function fakeResponse(buffer, status = 200, headers = {}) {
  return new Response(buffer, { status, headers });
}

function recordingFetch(buffers, { status, headers, mutate } = {}) {
  const calls = [];
  const fetchImpl = async (url) => {
    calls.push(url);
    if (mutate) return mutate(url);
    const buffer = buffers.get(url);
    if (!buffer) throw new Error(`unexpected URL ${url}`);
    return fakeResponse(buffer, status, headers);
  };
  return { fetchImpl, calls };
}

function buildRealisticBuffers() {
  const buffers = new Map();
  for (const asset of ASSETS) {
    const raw = buildGlb({
      triangles: asset.stats.triangles,
      meshes: asset.stats.meshes,
      materials: asset.stats.materials,
      textures: asset.stats.textures,
      animations: asset.stats.animations,
      extensionsUsed: asset.stats.extensionsUsed,
      sizeMeters: asset.stats.sizeMeters,
      requiredNodes: asset.requiredNodes,
    });
    buffers.set(asset.cdnUrl, padGlbToSize(raw, asset.capBytes));
  }
  return buffers;
}

function makeTempRoot() {
  return mkdtempSync(path.join(tmpdir(), 'task019-root-'));
}

test('live intake accepts the seven realistic fixtures, writes stable artifacts, and cache reruns make no request', async () => {
  const root = makeTempRoot();
  const cache = mkdtempSync(path.join(tmpdir(), 'task019-cache-'));
  try {
    const buffers = buildRealisticBuffers();
    const { fetchImpl, calls } = recordingFetch(buffers, {
      headers: { 'ratelimit-limit': '10000', 'ratelimit-remaining': '9998' },
    });
    const result = await runIntake({
      cache,
      output: 'out',
      provenance: 'out/provenance.json',
      selection: 'out/selection.json',
      reviewDate: '2026-12-09',
      fetchImpl,
      root,
    });
    assert.equal(result.accepted, 7);
    assert.equal(result.rejected, 0);
    assert.equal(calls.length, 7);
    assert.equal(readdirSync(cache).filter((name) => name.endsWith('-model.glb')).length, 7);
    const selection = JSON.parse(readFileSync(path.join(root, 'out/selection.json'), 'utf8'));
    assert.equal(selection.candidates.length, 7);
    assert.deepEqual(
      selection.candidates.map((candidate) => candidate.key),
      ASSETS.map((asset) => asset.key),
    );
    assert.ok(selection.candidates.every((candidate) => candidate.outcome === 'accepted'));
    const provenance = JSON.parse(readFileSync(path.join(root, 'out/provenance.json'), 'utf8'));
    assert.equal(provenance.assets.length, 7);
    for (const asset of ASSETS) {
      const record = selection.candidates.find((candidate) => candidate.key === asset.key);
      assert.equal(record.received.sha256, sha256(buffers.get(asset.cdnUrl)));
      assert.equal(record.derivative.bytes, buffers.get(asset.cdnUrl).length);
      const derivative = readFileSync(
        path.join(root, 'out', record.derivative.path.replace(/^\/assets\/models\//, '')),
      );
      assert.equal(sha256(derivative), record.derivative.sha256);
    }
    assert.equal(
      readdirSync(path.join(root, 'out'), { recursive: true }).filter((name) =>
        String(name).includes('.tmp'),
      ).length,
      0,
    );

    const beforeCalls = calls.length;
    const offline = await runIntake({
      cache,
      output: 'out',
      provenance: 'out/offline-provenance.json',
      selection: 'out/offline-selection.json',
      offline: true,
      fetchImpl: () => {
        throw new Error('network must not be used in offline mode');
      },
      root,
    });
    assert.equal(offline.accepted, 7);
    assert.equal(calls.length, beforeCalls);
    const rerun = JSON.parse(readFileSync(path.join(root, 'out/offline-selection.json'), 'utf8'));
    assert.deepEqual(
      rerun.candidates.map((candidate) => candidate.retrievedAt),
      selection.candidates.map((candidate) => candidate.retrievedAt),
    );
    assert.deepEqual(
      rerun.candidates.map((candidate) => candidate.derivative.sha256),
      selection.candidates.map((candidate) => candidate.derivative.sha256),
    );

    // A later visual-fit decision must survive a deterministic rerun.
    for (const candidate of selection.candidates) {
      candidate.visualFit = {
        status: 'accepted',
        evidence: 'offline-fixture',
        reason: 'offline-fixture',
      };
    }
    writeFileSync(path.join(root, 'out/selection.json'), `${JSON.stringify(selection, null, 2)}\n`);
    const preserved = await runIntake({
      cache,
      output: 'out',
      provenance: 'out/preserved-provenance.json',
      selection: 'out/selection.json',
      offline: true,
      fetchImpl: () => {
        throw new Error('network must not be used in offline mode');
      },
      root,
    });
    assert.equal(preserved.accepted, 7);
    const preservedSelection = JSON.parse(
      readFileSync(path.join(root, 'out/selection.json'), 'utf8'),
    );
    assert.ok(
      preservedSelection.candidates.every(
        (candidate) =>
          candidate.visualFit.status === 'accepted' &&
          candidate.visualFit.evidence === 'offline-fixture',
      ),
    );
  } finally {
    rmSync(root, { recursive: true, force: true });
    rmSync(cache, { recursive: true, force: true });
  }
});

test('fetch rejects redirects, rate limits, and oversized bodies before output', async () => {
  const root = makeTempRoot();
  const cache = mkdtempSync(path.join(tmpdir(), 'task019-cache-'));
  try {
    const redirect = await runIntake({
      cache,
      output: 'out',
      provenance: 'out/provenance.json',
      selection: 'out/selection.json',
      reviewDate: '2026-12-09',
      fetchImpl: async () =>
        fakeResponse(Buffer.alloc(0), 302, { location: 'https://evil.example/x' }),
      root,
    });
    assert.equal(redirect.rejected, 7);
    assert.ok(
      redirect.records.every((record) => record.rejectionReason === 'transport'),
      'redirects must be transport failures',
    );

    const rate = await runIntake({
      cache,
      output: 'out-rate',
      provenance: 'out-rate/provenance.json',
      selection: 'out-rate/selection.json',
      reviewDate: '2026-12-09',
      fetchImpl: async () =>
        fakeResponse(Buffer.alloc(0), 429, { 'ratelimit-limit': '2500', 'retry-after': '60' }),
      root,
    });
    assert.equal(rate.rejected, 7);
    assert.match(rate.records[0].rejectionDetail, /HTTP 429/);
    assert.match(rate.records[0].rejectionDetail, /Retry-After 60/);

    const oversized = await runIntake({
      cache,
      output: 'out-over',
      provenance: 'out-over/provenance.json',
      selection: 'out-over/selection.json',
      reviewDate: '2026-12-09',
      fetchImpl: async () => fakeResponse(Buffer.alloc(5 * 1024 * 1024 + 1)),
      root,
    });
    assert.equal(oversized.rejected, 7);
    assert.match(oversized.records[0].rejectionDetail, /5 MiB/);
  } finally {
    rmSync(root, { recursive: true, force: true });
    rmSync(cache, { recursive: true, force: true });
  }
});

test('a valid cached file preserves retrievedAt and is never re-requested', async () => {
  const root = makeTempRoot();
  const cache = mkdtempSync(path.join(tmpdir(), 'task019-cache-'));
  try {
    const asset = ASSETS[0];
    const buffers = buildRealisticBuffers();
    const body = buffers.get(asset.cdnUrl);
    const retrievedAt = '2026-12-09T10:00:00.000Z';
    writeFileSync(path.join(cache, `${asset.assetId}-model.glb`), body);
    writeFileSync(
      path.join(cache, `${asset.assetId}-meta.json`),
      JSON.stringify({
        sourceUrl: asset.cdnUrl,
        sha256: sha256(body),
        bytes: body.length,
        retrievedAt,
        reviewedAt: '2026-12-09',
        rateLimit: null,
      }),
    );
    const otherBuffers = new Map(buffers);
    otherBuffers.delete(asset.cdnUrl);
    const { fetchImpl, calls } = recordingFetch(otherBuffers);
    const result = await runIntake({
      cache,
      output: 'out',
      provenance: 'out/provenance.json',
      selection: 'out/selection.json',
      reviewDate: '2026-12-09',
      fetchImpl,
      root,
    });
    assert.equal(calls.length, 6, 'only the six uncached sources are requested');
    assert.equal(result.records[0].retrievedAt, retrievedAt);
    assert.equal(result.records[0].received.sha256, sha256(body));
  } finally {
    rmSync(root, { recursive: true, force: true });
    rmSync(cache, { recursive: true, force: true });
  }
});

/* ------------------------------------------------------------------ *
 * TASK-023 set gating, rule parity, and additive alpha recording.
 * ------------------------------------------------------------------ */

test('declares exactly the two TASK-023 hero records in table order', () => {
  assert.equal(TASK_023_ASSETS.length, 2);
  assert.deepEqual(
    TASK_023_ASSETS.map((asset) => asset.key),
    ['oliveTree', 'figTree'],
  );
  assert.deepEqual(
    TASK_023_ASSETS.map((asset) => asset.slug),
    [
      'greek-island-village-and-harbour-olive-tree-b7baf3c7',
      'greek-island-village-and-harbour-fig-tree-15e48fe1',
    ],
  );
  assert.deepEqual(
    TASK_023_ASSETS.map((asset) => asset.assetId),
    ['37095', '37096'],
  );
  assert.deepEqual(
    TASK_023_ASSETS.map((asset) => asset.capBytes),
    [166_084, 79_580],
  );
  assert.deepEqual(
    TASK_023_ASSETS.map((asset) => asset.outputPath),
    ['/assets/models/foliage/olive-tree.glb', '/assets/models/foliage/fig-tree.glb'],
  );
  for (const asset of TASK_023_ASSETS) {
    assert.equal(asset.modelClass, 'hero');
    assert.equal(asset.aiModel, 'Claude Opus 5');
    assert.deepEqual(asset.requiredNodes, []);
    assert.equal(asset.cdnUrl, `https://cdn.3dassets.dev/assets/${asset.assetId}/v1/model.glb`);
    assert.deepEqual(asset.stats.animations, []);
    assert.deepEqual(asset.stats.extensionsUsed, ['KHR_mesh_quantization', 'EXT_texture_webp']);
  }
  assert.equal(ASSETS_BY_SET.task019, ASSETS);
  assert.equal(ASSETS_BY_SET.task023, TASK_023_ASSETS);
  assert.equal(ASSETS.length, 7, 'the TASK-019 record set stays byte-for-byte intact');
});

test('refuses cross-set URLs in both directions', () => {
  for (const asset of TASK_023_ASSETS) {
    assert.equal(isAllowlistedUrl(asset.cdnUrl, TASK_023_ASSETS), true);
    assert.equal(isAllowlistedUrl(asset.cdnUrl, ASSETS), false);
  }
  const paddock = ASSETS.find((asset) => asset.key === 'paddockTree');
  assert.equal(isAllowlistedUrl(paddock.cdnUrl, ASSETS), true);
  assert.equal(isAllowlistedUrl(paddock.cdnUrl, TASK_023_ASSETS), false);
  assert.equal(isAllowlistedUrl('https://cdn.3dassets.dev/assets/99999/v1/model.glb'), false);
  assert.equal(isAllowlistedUrl('https://evil.example/assets/37095/v1/model.glb'), false);
});

test('parseArgs gates --set and rejects an unknown set name', () => {
  assert.equal(parseArgs(['--cache', '/tmp/opencode/x']).set, 'task019');
  assert.equal(parseArgs(['--set', 'task023', '--cache', '/tmp/opencode/x']).set, 'task023');
  assert.equal(parseArgs(['--set', 'task024', '--cache', '/tmp/opencode/x']).set, 'task024');
  assert.equal(parseArgs(['--set=task024', '--cache', '/tmp/opencode/x']).set, 'task024');
  assert.throws(
    () => parseArgs(['--set', 'task099', '--cache', '/x']),
    /Only task019, task023 and task024 exist/,
  );
});

test('a task023 run refuses TASK-019 evidence paths and vice versa', async () => {
  const root = makeTempRoot();
  const cache = mkdtempSync(path.join(tmpdir(), 'task023-cache-'));
  try {
    assert.throws(
      () =>
        assertEvidencePathForSet(
          'task023',
          'docs/reviews/TASK-019/asset-provenance.json',
          '--provenance',
          root,
        ),
      /must not target TASK-019 evidence/,
    );
    assert.throws(
      () =>
        assertEvidencePathForSet(
          'task019',
          'docs/reviews/TASK-023/source-selection.json',
          '--selection',
          root,
        ),
      /must not target TASK-023 evidence/,
    );
    await assert.rejects(
      () =>
        runIntake({
          set: 'task023',
          cache,
          output: 'out',
          provenance: 'docs/reviews/TASK-019/asset-provenance.json',
          selection: 'docs/reviews/TASK-023/source-selection.json',
          reviewDate: '2026-12-10',
          root,
        }),
      /must not target TASK-019 evidence/,
    );
  } finally {
    rmSync(root, { recursive: true, force: true });
    rmSync(cache, { recursive: true, force: true });
  }
});

test('records hasAlpha from the actual image bytes for PNG, WebP, and JPEG', () => {
  assert.equal(imageHasAlpha(pngBytes(1, 1, 2)), false);
  assert.equal(imageHasAlpha(pngBytes(1, 1, 6)), true);
  assert.equal(imageHasAlpha(pngBytes(1, 1, 4)), true);
  assert.equal(imageHasAlpha(webpBytes({ alpha: false })), false);
  assert.equal(imageHasAlpha(webpBytes({ alpha: true })), true);
  assert.equal(imageHasAlpha(webpBytes({ alpha: false, alphaChunk: true })), true);
  assert.equal(imageHasAlpha(jpegBytes()), false);
});

test('validateGlb records hasAlpha and keeps TASK-019 rule parity', () => {
  const opaque = syntheticAsset({
    build: { textures: 1, imageBytesOverride: pngBytes(1, 1, 2) },
    textures: 1,
  });
  const opaqueResult = validateGlb(opaque.buffer, opaque.asset);
  assert.equal(opaqueResult.images[0].hasAlpha, false);

  const alpha = syntheticAsset({
    build: { textures: 1, imageBytesOverride: pngBytes(1, 1, 6) },
    textures: 1,
  });
  const alphaResult = validateGlb(alpha.buffer, alpha.asset);
  assert.equal(alphaResult.images[0].hasAlpha, true);

  // The TASK-023 MASK gate must not change any TASK-019 validation outcome.
  const legacy = syntheticAsset({ build: { textures: 1, mask: true }, textures: 1 });
  assert.doesNotThrow(() => validateGlb(legacy.buffer, legacy.asset));
});

test('accepts MASK with an alpha image and rejects MASK without one', () => {
  const accepted = syntheticAsset({
    build: { textures: 1, mask: true, imageBytesOverride: pngBytes(1, 1, 6) },
    textures: 1,
  });
  const result = validateGlb(accepted.buffer, accepted.asset, { set: 'task023' });
  assert.equal(result.meshesDetail[0].alphaMode, 'MASK');
  assert.equal(result.images[0].hasAlpha, true);

  const rejected = syntheticAsset({ build: { textures: 1, mask: true }, textures: 1 });
  assert.throws(
    () => validateGlb(rejected.buffer, rejected.asset, { set: 'task023' }),
    /material 0 is MASK but its base-colour image carries no alpha/,
  );

  const blend = syntheticAsset({ build: { textures: 1, blend: true }, textures: 1 });
  assert.throws(() => validateGlb(blend.buffer, blend.asset, { set: 'task023' }), /BLEND/);
});

function buildRealisticTask023Buffers({ maskWithoutAlpha = false } = {}) {
  const buffers = new Map();
  for (const asset of TASK_023_ASSETS) {
    const raw = buildGlb({
      triangles: asset.stats.triangles,
      meshes: asset.stats.meshes,
      materials: asset.stats.materials,
      textures: asset.stats.textures,
      animations: asset.stats.animations,
      extensionsUsed: asset.stats.extensionsUsed,
      sizeMeters: asset.stats.sizeMeters,
      requiredNodes: asset.requiredNodes,
      ...(maskWithoutAlpha && asset.key === 'oliveTree' ? { mask: true } : {}),
    });
    buffers.set(asset.cdnUrl, padGlbToSize(raw, asset.capBytes));
  }
  return buffers;
}

test('a task023 run downloads only the two new sources and never the paddock model', async () => {
  const root = makeTempRoot();
  const cache = mkdtempSync(path.join(tmpdir(), 'task023-cache-'));
  try {
    const buffers = buildRealisticTask023Buffers();
    const calls = [];
    const fetchImpl = async (url) => {
      calls.push(url);
      if (!buffers.has(url)) throw new Error(`unexpected URL ${url}`);
      return fakeResponse(buffers.get(url), 200, {
        'ratelimit-limit': '2500',
        'ratelimit-remaining': '2498',
      });
    };
    const result = await runIntake({
      set: 'task023',
      cache,
      output: 'out',
      provenance: 'out/provenance.json',
      selection: 'out/selection.json',
      reviewDate: '2026-12-10',
      fetchImpl,
      root,
    });
    assert.equal(result.accepted, 2);
    assert.equal(result.rejected, 0);
    assert.deepEqual(
      calls,
      TASK_023_ASSETS.map((asset) => asset.cdnUrl),
    );
    assert.ok(!calls.some((url) => url.includes('/38655/')));
    assert.equal(
      readdirSync(cache).filter((name) => name.endsWith('-model.glb')).length,
      2,
      'the cache holds only the two TASK-023 sources',
    );
    const selection = JSON.parse(readFileSync(path.join(root, 'out/selection.json'), 'utf8'));
    assert.equal(selection.task, 'TASK-023');
    assert.match(selection.note, /Closed 2-candidate TASK-023/);
    assert.deepEqual(
      selection.candidates.map((candidate) => candidate.key),
      ['oliveTree', 'figTree'],
    );
    // A retirement record is written only when a retirement actually happens.
    assert.equal(selection.retirements, undefined);
    const provenance = JSON.parse(readFileSync(path.join(root, 'out/provenance.json'), 'utf8'));
    assert.equal(provenance.task, 'TASK-023');
    assert.equal(provenance.retirements, undefined);
    assert.equal(provenance.assets.length, 2);
  } finally {
    rmSync(root, { recursive: true, force: true });
    rmSync(cache, { recursive: true, force: true });
  }
});

test('a task023 MASK material without alpha is rejected as material-role', async () => {
  const root = makeTempRoot();
  const cache = mkdtempSync(path.join(tmpdir(), 'task023-cache-'));
  try {
    const buffers = buildRealisticTask023Buffers({ maskWithoutAlpha: true });
    const result = await runIntake({
      set: 'task023',
      cache,
      output: 'out',
      provenance: 'out/provenance.json',
      selection: 'out/selection.json',
      reviewDate: '2026-12-10',
      fetchImpl: async (url) => fakeResponse(buffers.get(url)),
      root,
    });
    assert.equal(result.accepted, 1);
    assert.equal(result.rejected, 1);
    const olive = result.records.find((record) => record.key === 'oliveTree');
    assert.equal(olive.outcome, 'rejected');
    assert.equal(olive.rejectionReason, 'material-role');
    assert.match(olive.rejectionDetail, /Hero intake failure/);
  } finally {
    rmSync(root, { recursive: true, force: true });
    rmSync(cache, { recursive: true, force: true });
  }
});

/* ------------------------------------------------------------------ *
 * TASK-024 trunk-composite set: allowlist, parity, evidence paths.
 * ------------------------------------------------------------------ */

test('declares exactly the two TASK-024 trunk-composite records in table order', () => {
  assert.equal(TASK_024_ASSETS.length, 2);
  assert.deepEqual(
    TASK_024_ASSETS.map((asset) => asset.key),
    ['oliveTree', 'figTree'],
  );
  assert.deepEqual(
    TASK_024_ASSETS.map((asset) => asset.modelClass),
    ['trunk-composite', 'trunk-composite'],
  );
  assert.deepEqual(
    TASK_024_ASSETS.map((asset) => asset.outputPath),
    ['/assets/models/foliage/olive-tree.glb', '/assets/models/foliage/fig-tree.glb'],
  );
  assert.equal(ASSETS_BY_SET.task024, TASK_024_ASSETS);
  assert.equal(ASSETS_BY_SET.task019, ASSETS);
  assert.equal(ASSETS_BY_SET.task023, TASK_023_ASSETS);
});

test('TASK_023_ASSETS and TASK_024_ASSETS agree field by field except modelClass', () => {
  assert.equal(TASK_023_ASSETS.length, TASK_024_ASSETS.length);
  TASK_024_ASSETS.forEach((task024, index) => {
    const task023 = TASK_023_ASSETS[index];
    assert.equal(task024.key, task023.key);
    assert.equal(task024.slug, task023.slug);
    assert.equal(task024.assetId, task023.assetId);
    assert.equal(task024.title, task023.title);
    assert.equal(task024.aiModel, task023.aiModel);
    assert.equal(task024.pageUrl, task023.pageUrl);
    assert.equal(task024.cdnUrl, task023.cdnUrl);
    assert.equal(task024.outputPath, task023.outputPath);
    assert.equal(task024.capBytes, task023.capBytes);
    assert.deepEqual(task024.stats, task023.stats);
    assert.deepEqual(task024.requiredNodes, task023.requiredNodes);
    assert.notEqual(task024.modelClass, task023.modelClass);
  });
});

test('refuses cross-set URLs in all three directions for the task024 set', () => {
  // The task023 and task024 sets deliberately reference the same two immutable
  // CDN URLs (they are field-identical apart from modelClass), so URL refusal
  // is asserted against the TASK-019 set; the task023/task024 boundary is
  // enforced on evidence paths instead.
  for (const asset of TASK_024_ASSETS) {
    assert.equal(isAllowlistedUrl(asset.cdnUrl, TASK_024_ASSETS), true);
    assert.equal(isAllowlistedUrl(asset.cdnUrl, ASSETS), false);
    assert.equal(isAllowlistedUrl(asset.cdnUrl, TASK_023_ASSETS), true);
  }
  for (const asset of ASSETS) {
    assert.equal(isAllowlistedUrl(asset.cdnUrl, TASK_024_ASSETS), false);
  }
  const paddock = ASSETS.find((asset) => asset.key === 'paddockTree');
  assert.equal(isAllowlistedUrl(paddock.cdnUrl, TASK_024_ASSETS), false);
  assert.equal(isAllowlistedUrl('https://cdn.3dassets.dev/assets/99999/v1/model.glb'), false);
});

test('a task024 run refuses TASK-019 and TASK-023 evidence paths and vice versa', () => {
  const root = makeTempRoot();
  try {
    assert.doesNotThrow(() =>
      assertEvidencePathForSet('task024', 'docs/reviews/TASK-024/x.json', '--selection', root),
    );
    for (const [setName, target] of [
      ['task024', 'docs/reviews/TASK-019/asset-provenance.json'],
      ['task024', 'docs/reviews/TASK-023/asset-provenance.json'],
      ['task023', 'docs/reviews/TASK-024/source-selection.json'],
      ['task019', 'docs/reviews/TASK-024/source-selection.json'],
      ['task019', 'docs/reviews/TASK-023/source-selection.json'],
      ['task023', 'docs/reviews/TASK-019/source-selection.json'],
    ]) {
      assert.throws(
        () => assertEvidencePathForSet(setName, target, '--selection', root),
        /must not target/,
        `${setName} must refuse ${target}`,
      );
    }
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

function buildRealisticTask024Buffers() {
  const buffers = new Map();
  for (const asset of TASK_024_ASSETS) {
    const raw = buildGlb({
      triangles: asset.stats.triangles,
      meshes: asset.stats.meshes,
      materials: asset.stats.materials,
      textures: asset.stats.textures,
      animations: asset.stats.animations,
      extensionsUsed: asset.stats.extensionsUsed,
      sizeMeters: asset.stats.sizeMeters,
      requiredNodes: asset.requiredNodes,
    });
    buffers.set(asset.cdnUrl, padGlbToSize(raw, asset.capBytes));
  }
  return buffers;
}

test('a task024 run downloads only the two trunks, never the paddock, and records the hidden set', async () => {
  const root = makeTempRoot();
  const cache = mkdtempSync(path.join(tmpdir(), 'task024-cache-'));
  try {
    const buffers = buildRealisticTask024Buffers();
    const calls = [];
    const fetchImpl = async (url) => {
      calls.push(url);
      if (!buffers.has(url)) throw new Error(`unexpected URL ${url}`);
      return fakeResponse(buffers.get(url), 200, {
        'ratelimit-limit': '2500',
        'ratelimit-remaining': '2498',
      });
    };
    const result = await runIntake({
      set: 'task024',
      cache,
      output: 'out',
      provenance: 'out/provenance.json',
      selection: 'out/selection.json',
      reviewDate: '2026-12-10',
      fetchImpl,
      root,
    });
    assert.equal(result.accepted, 2);
    assert.equal(result.rejected, 0);
    assert.deepEqual(
      calls,
      TASK_024_ASSETS.map((asset) => asset.cdnUrl),
    );
    assert.ok(!calls.some((url) => url.includes('/38655/')), 'the paddock is never fetched');
    assert.equal(
      readdirSync(cache).filter((name) => name.endsWith('-model.glb')).length,
      2,
      'the cache holds only the two TASK-024 sources',
    );

    const selection = JSON.parse(readFileSync(path.join(root, 'out/selection.json'), 'utf8'));
    assert.equal(selection.task, 'TASK-024');
    assert.match(selection.note, /Closed 2-candidate TASK-024/);
    assert.deepEqual(
      selection.candidates.map((candidate) => candidate.modelClass),
      ['trunk-composite', 'trunk-composite'],
    );

    const provenance = JSON.parse(readFileSync(path.join(root, 'out/provenance.json'), 'utf8'));
    assert.equal(provenance.task, 'TASK-024');
    for (const asset of provenance.assets) {
      // The olive kerb ring joined the hidden set under the section 13 item 6
      // remedy; the fig keeps its canopy-only hidden set.
      assert.deepEqual(
        asset.hiddenMaterials,
        asset.key === 'oliveTree' ? ['leaf', 'stone'] : ['leaf'],
      );
      assert.equal(asset.compositeCanopyBounds.min.length, 3);
      assert.equal(asset.compositeCanopyBounds.max.length, 3);
      assert.ok(asset.compositeCanopyBounds.max[1] > asset.compositeCanopyBounds.min[1]);
      // The derivative is byte-identical to the received source: the canopy
      // mesh is hidden at render, never stripped from the file.
      assert.equal(asset.derivative.sha256, asset.receivedFiles[0].sha256);
      assert.equal(asset.derivative.bytes, asset.receivedFiles[0].bytes);
    }
  } finally {
    rmSync(root, { recursive: true, force: true });
    rmSync(cache, { recursive: true, force: true });
  }
});
