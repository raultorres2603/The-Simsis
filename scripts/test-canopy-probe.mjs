#!/usr/bin/env node
/**
 * Offline tests for the TASK-023 Amendment 1 canopy probe (spec section 15.3).
 *
 * Synthetic GLBs only: no network, no fixture files, no filesystem writes.
 * The last case reads the shipped cherry control to lock in the recorded
 * finding that its canopy carries no base-colour texture.
 */

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { deflateSync } from 'node:zlib';
import { ROOT } from './prepare-glb-foliage-props.mjs';
import { CANOPY_PASS_COVERAGE, CANOPY_RULE, probeCanopy } from './canopy-probe.mjs';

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

function pngBytes(colourType = 2) {
  const signature = Buffer.from('89504e470d0a1a0a', 'hex');
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(1, 0);
  ihdr.writeUInt32BE(1, 4);
  ihdr[8] = 8;
  ihdr[9] = colourType;
  const chunk = (type, data) => {
    const length = Buffer.alloc(4);
    length.writeUInt32BE(data.length, 0);
    return Buffer.concat([length, Buffer.from(type, 'ascii'), data, Buffer.alloc(4)]);
  };
  return Buffer.concat([
    signature,
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(Buffer.from([0, 255, 0, 0]))),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

/** Deterministic pseudo-random in [0, 1). */
function pseudo(index) {
  const value = Math.sin(index * 12.9898) * 43758.5453;
  return value - Math.floor(value);
}

/**
 * Builds a synthetic GLB with explicit control over the facts the probe reads.
 *
 * @param {object} options
 * @param {Array} options.materials `{ name, baseColorTexture, alphaMode, alphaCutoff, doubleSided }`
 * @param {Array} options.images image byte buffers, referenced by texture index
 * @param {Array} options.meshes `{ name, material, triangles, hasUv, hasColor0, shading, yMin, yMax, half }`
 */
function buildProbeGlb({ materials, images = [], meshes }) {
  const views = [];
  const accessors = [];
  const chunks = [];
  let offset = 0;
  const addView = (buffer) => {
    const padded = pad4(buffer);
    views.push({ buffer: 0, byteOffset: offset, byteLength: buffer.length });
    offset += padded.length;
    chunks.push(padded);
    return views.length - 1;
  };
  const addAccessor = (values, type, componentCount, componentType = 5126) => {
    const view = addView(float32(values));
    return (
      accessors.push({
        bufferView: view,
        componentType,
        count: values.length / componentCount,
        type,
      }) - 1
    );
  };

  const imageViews = images.map((bytes) => addView(bytes));
  const textureDefs = imageViews.map((view, index) => ({
    sampler: 0,
    extensions: { EXT_texture_webp: { source: index } },
  }));
  // The probe resolves textures through EXT_texture_webp first; a PNG payload
  // still exercises the same code path because only dimensions/alpha matter.
  const materialDefs = materials.map((material) => ({
    name: material.name,
    ...(material.alphaMode ? { alphaMode: material.alphaMode } : {}),
    ...(material.alphaCutoff !== undefined ? { alphaCutoff: material.alphaCutoff } : {}),
    ...(material.doubleSided ? { doubleSided: true } : {}),
    pbrMetallicRoughness: {
      baseColorFactor: material.baseColorFactor ?? [1, 1, 1, 1],
      metallicFactor: 0,
      roughnessFactor: 0.9,
      ...(material.baseColorTexture
        ? { baseColorTexture: { index: material.baseColorTextureIndex ?? 0 } }
        : {}),
    },
  }));

  const meshDefs = [];
  const nodeDefs = [{ name: 'root', children: [] }];
  meshes.forEach((mesh, meshIndex) => {
    const positions = [];
    const normals = [];
    const uvs = [];
    const colours = [];
    const indices = [];
    const half = mesh.half ?? 1;
    const centreY = (mesh.yMin + mesh.yMax) / 2;
    for (let triangle = 0; triangle < mesh.triangles; triangle += 1) {
      const base = triangle * 3;
      const points = [];
      for (let corner = 0; corner < 3; corner += 1) {
        const seed = triangle * 3 + corner + meshIndex * 1000;
        points.push([
          (pseudo(seed) * 2 - 1) * half,
          mesh.yMin + pseudo(seed + 0.5) * (mesh.yMax - mesh.yMin),
          (pseudo(seed + 0.25) * 2 - 1) * half,
        ]);
      }
      const [a, b, c] = points;
      const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
      const v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
      const cross = [
        u[1] * v[2] - u[2] * v[1],
        u[2] * v[0] - u[0] * v[2],
        u[0] * v[1] - u[1] * v[0],
      ];
      const length = Math.hypot(...cross) || 1;
      const face = cross.map((value) => value / length);
      for (const point of points) {
        positions.push(point[0], point[1], point[2]);
        if (mesh.shading === 'flat') {
          normals.push(face[0], face[1], face[2]);
        } else {
          const radial = [point[0], point[1] - centreY, point[2]];
          const radialLength = Math.hypot(...radial) || 1;
          normals.push(
            radial[0] / radialLength,
            radial[1] / radialLength,
            radial[2] / radialLength,
          );
        }
        uvs.push(pseudo(triangle), pseudo(triangle + 1));
        colours.push(1, 1, 1);
        indices.push(base + points.indexOf(point));
      }
    }
    const attributes = {
      POSITION: addAccessor(positions, 'VEC3', 3),
      NORMAL: addAccessor(normals, 'VEC3', 3),
    };
    if (mesh.hasUv) attributes.TEXCOORD_0 = addAccessor(uvs, 'VEC2', 2);
    if (mesh.hasColor0) attributes.COLOR_0 = addAccessor(colours, 'VEC3', 3);
    const indexAccessor = addAccessor(indices, 'SCALAR', 1);
    meshDefs.push({
      name: mesh.name,
      primitives: [{ attributes, indices: indexAccessor, material: mesh.material, mode: 4 }],
    });
    nodeDefs.push({ name: mesh.name, mesh: meshIndex });
    nodeDefs[0].children.push(meshIndex + 1);
  });

  const json = {
    asset: { version: '2.0', generator: 'canopy-probe-test' },
    scene: 0,
    scenes: [{ nodes: [0] }],
    nodes: nodeDefs,
    meshes: meshDefs,
    materials: materialDefs,
    accessors,
    bufferViews: views,
    buffers: [{ byteLength: Math.max(1, offset) }],
    ...(textureDefs.length > 0
      ? {
          textures: textureDefs,
          images: imageViews.map((view) => ({ bufferView: view, mimeType: 'image/png' })),
        }
      : {}),
  };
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

test('classifies a textured canopy and passes the section 15.3 threshold', () => {
  const buffer = buildProbeGlb({
    images: [pngBytes(2)],
    materials: [
      { name: 'oak', baseColorTexture: true },
      { name: 'leaf', baseColorTexture: true },
    ],
    meshes: [
      { name: 'trunk', material: 0, triangles: 20, hasUv: true, shading: 'flat', yMin: 0, yMax: 1 },
      {
        name: 'crown',
        material: 1,
        triangles: 60,
        hasUv: true,
        shading: 'smooth',
        yMin: 2,
        yMax: 3.5,
      },
    ],
  });
  const report = probeCanopy(buffer);
  assert.equal(report.canopyRule, CANOPY_RULE);
  assert.deepEqual(report.canopy.meshNames, ['crown']);
  assert.equal(report.canopy.triangles, 60);
  assert.equal(report.canopy.texturedTriangles, 60);
  assert.equal(report.canopy.coverage, 1);
  assert.equal(report.canopy.pass, true);
  assert.equal(report.canopy.threshold, CANOPY_PASS_COVERAGE);
});

test('fails when the canopy mesh carries no base-colour texture', () => {
  const buffer = buildProbeGlb({
    images: [pngBytes(2)],
    materials: [
      { name: 'oak', baseColorTexture: true },
      { name: 'leaf', baseColorTexture: false },
    ],
    meshes: [
      { name: 'trunk', material: 0, triangles: 20, hasUv: true, shading: 'flat', yMin: 0, yMax: 1 },
      { name: 'crown', material: 1, triangles: 60, shading: 'flat', yMin: 2, yMax: 3.5 },
    ],
  });
  const report = probeCanopy(buffer);
  assert.deepEqual(report.canopy.meshNames, ['crown']);
  assert.equal(report.canopy.texturedTriangles, 0);
  assert.equal(report.canopy.coverage, 0);
  assert.equal(report.canopy.pass, false);
  const crown = report.meshes.find((mesh) => mesh.meshName === 'crown');
  assert.equal(crown.hasBaseColorTexture, false);
  assert.equal(crown.hasUv, false);
  assert.equal(crown.hasColor0, false);
});

test('records MASK alpha separately from plain base-colour coverage', () => {
  const withAlpha = buildProbeGlb({
    images: [pngBytes(6)],
    materials: [{ name: 'leaf', baseColorTexture: true, alphaMode: 'MASK', alphaCutoff: 0.5 }],
    meshes: [
      { name: 'crown', material: 0, triangles: 30, hasUv: true, shading: 'flat', yMin: 1, yMax: 3 },
    ],
  });
  const alphaReport = probeCanopy(withAlpha);
  assert.equal(alphaReport.canopy.maskAlphaTriangles, 30);
  assert.equal(alphaReport.canopy.pass, true);
  assert.equal(alphaReport.meshes[0].alphaMode, 'MASK');
  assert.equal(alphaReport.meshes[0].baseColorImage.hasAlpha, true);

  const withoutAlpha = buildProbeGlb({
    images: [pngBytes(2)],
    materials: [{ name: 'leaf', baseColorTexture: true, alphaMode: 'MASK', alphaCutoff: 0.5 }],
    meshes: [
      { name: 'crown', material: 0, triangles: 30, hasUv: true, shading: 'flat', yMin: 1, yMax: 3 },
    ],
  });
  const plainReport = probeCanopy(withoutAlpha);
  assert.equal(plainReport.canopy.maskAlphaTriangles, 0);
  assert.equal(plainReport.canopy.texturedTriangles, 30);
  assert.equal(plainReport.canopy.pass, true);
  assert.equal(plainReport.meshes[0].baseColorImage.hasAlpha, false);
});

test('detects flat and smooth shading fractions', () => {
  const buffer = buildProbeGlb({
    materials: [{ name: 'leaf' }, { name: 'oak' }],
    meshes: [
      { name: 'flat-crown', material: 0, triangles: 40, shading: 'flat', yMin: 2, yMax: 4 },
      { name: 'smooth-crown', material: 1, triangles: 40, shading: 'smooth', yMin: 2, yMax: 4 },
    ],
  });
  const report = probeCanopy(buffer);
  const flat = report.meshes.find((mesh) => mesh.meshName === 'flat-crown');
  const smooth = report.meshes.find((mesh) => mesh.meshName === 'smooth-crown');
  assert.equal(flat.flatShadedFraction, 1);
  assert.equal(smooth.flatShadedFraction, 0);
});

test('classifies the canopy geometrically, never from material names', () => {
  // The crown is deliberately named "grass" and the trunk "leaf".
  const buffer = buildProbeGlb({
    images: [pngBytes(2)],
    materials: [
      { name: 'leaf', baseColorTexture: true },
      { name: 'grass', baseColorTexture: false },
    ],
    meshes: [
      {
        name: 'low-part',
        material: 0,
        triangles: 30,
        hasUv: true,
        shading: 'flat',
        yMin: 0,
        yMax: 1,
      },
      { name: 'high-part', material: 1, triangles: 30, shading: 'flat', yMin: 3, yMax: 4 },
    ],
  });
  const report = probeCanopy(buffer);
  assert.deepEqual(report.canopy.materialNames, ['grass']);
  assert.equal(report.canopy.pass, false);
});

test('records COLOR_0, UVs, doubleSided, image dimensions and model bounds', () => {
  const buffer = buildProbeGlb({
    images: [pngBytes(6)],
    materials: [{ name: 'leaf', baseColorTexture: true, doubleSided: true }],
    meshes: [
      {
        name: 'crown',
        material: 0,
        triangles: 24,
        hasUv: true,
        hasColor0: true,
        shading: 'flat',
        yMin: 0,
        yMax: 2,
        half: 0.5,
      },
    ],
  });
  const report = probeCanopy(buffer);
  const crown = report.meshes[0];
  assert.equal(crown.hasUv, true);
  assert.equal(crown.hasColor0, true);
  assert.equal(crown.doubleSided, true);
  assert.equal(crown.baseColorImage.width, 1);
  assert.equal(crown.baseColorImage.height, 1);
  assert.equal(crown.baseColorImage.hasAlpha, true);
  assert.ok(report.bounds.max[0] <= 0.5 + 1e-6);
  assert.ok(report.bounds.min[0] >= -0.5 - 1e-6);
  assert.ok(report.bounds.max[1] <= 2 + 1e-6);
});

test('falls back to the highest-reaching mesh when no mesh is above the mean', () => {
  const buffer = buildProbeGlb({
    materials: [{ name: 'leaf' }],
    meshes: [{ name: 'only', material: 0, triangles: 12, shading: 'flat', yMin: 0, yMax: 1 }],
  });
  const report = probeCanopy(buffer);
  assert.equal(report.canopy.pass, false);
  assert.match(report.canopyRule, /fallback/);
  assert.deepEqual(report.canopy.meshNames, ['only']);
});

test('locks the recorded cherry control finding: its canopy is untextured', () => {
  const control = probeCanopy(
    readFileSync(path.join(ROOT, 'apps/web/public/assets/models/foliage/cherry-tree-blossom.glb')),
  );
  assert.deepEqual(control.canopy.materialNames, ['blossom']);
  const blossom = control.meshes.find((mesh) => mesh.materialName === 'blossom');
  assert.equal(blossom.hasBaseColorTexture, false);
  assert.equal(blossom.hasUv, false);
  assert.equal(blossom.hasColor0, false);
  assert.equal(blossom.flatShadedFraction, 0);
  // Section 15.2 expects this control to be textured; the bytes say otherwise.
  assert.equal(control.canopy.pass, false);
});

/**
 * TASK-024 section 4.5 item 2: the hidden set is probe-derived, so the probe's
 * canopy material names for the four shipped foliage GLBs are the contract.
 */
test('shipped foliage GLBs classify exactly the TASK-024 hidden canopy material names', () => {
  const expected = {
    'olive-tree.glb': ['leaf'],
    'fig-tree.glb': ['leaf'],
    'shrub-clump.glb': ['grass'],
    'cherry-tree-blossom.glb': ['blossom'],
  };
  for (const [fileName, materialNames] of Object.entries(expected)) {
    const report = probeCanopy(
      readFileSync(path.join(ROOT, 'apps/web/public/assets/models/foliage', fileName)),
    );
    assert.deepEqual(
      report.canopy.materialNames,
      materialNames,
      `${fileName} canopy material names`,
    );
  }
});

test('the TASK-024 composite envelopes equal the probe canopy bounds', () => {
  const expected = {
    'olive-tree.glb': {
      min: [-1.7565334187158024, 1.6563794440220778, -1.8971693515777588],
      max: [1.6974182472833073, 3.6004204922724776, 1.9884225130081177],
    },
    'fig-tree.glb': {
      min: [-1.7643359641543923, 1.1989427161659854, -1.7270232439041138],
      max: [1.2660234908572732, 2.90365332837442, 1.6038206815719604],
    },
    'shrub-clump.glb': {
      min: [-0.7470517158508301, 0.013326937112502768, -0.7449014465191193],
      max: [0.8960000276565552, 0.9729730526325181, 0.5860572139599152],
    },
  };
  for (const [fileName, bounds] of Object.entries(expected)) {
    const report = probeCanopy(
      readFileSync(path.join(ROOT, 'apps/web/public/assets/models/foliage', fileName)),
    );
    const canopyMeshes = report.meshes.filter((mesh) =>
      report.canopy.meshNames.includes(mesh.meshName),
    );
    const min = [Infinity, Infinity, Infinity];
    const max = [-Infinity, -Infinity, -Infinity];
    for (const mesh of canopyMeshes) {
      for (let axis = 0; axis < 3; axis += 1) {
        min[axis] = Math.min(min[axis], mesh.bounds.min[axis]);
        max[axis] = Math.max(max[axis], mesh.bounds.max[axis]);
      }
    }
    for (let axis = 0; axis < 3; axis += 1) {
      assert.ok(Math.abs(min[axis] - bounds.min[axis]) < 1e-9, `${fileName} canopy min[${axis}]`);
      assert.ok(Math.abs(max[axis] - bounds.max[axis]) < 1e-9, `${fileName} canopy max[${axis}]`);
    }
  }
});
