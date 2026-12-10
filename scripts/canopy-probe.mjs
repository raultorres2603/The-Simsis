#!/usr/bin/env node
/**
 * TASK-023 Amendment 1 canopy probe (section 15.3).
 *
 * Pure structural analysis of a received GLB: it emits the per-material canopy
 * report that the aggregate catalogue `stats.textures` count cannot provide.
 * No network, no filesystem, no runtime import.
 *
 * The probe answers one question: do the triangles that form the leafy crown
 * carry a base-colour texture (or MASK alpha leaf cards)? A model whose
 * textures belong only to its trunk and kerb stones fails, which is exactly
 * the defect that blocked the original two hero candidates.
 */

import {
  imageDimensions,
  imageHasAlpha,
  multiply,
  nodeMatrix,
  transformPoint,
} from './prepare-glb-foliage-props.mjs';

/** A triangle counts as flat-shaded when every vertex normal equals its face normal. */
const FLAT_NORMAL_DOT = 0.999;

/**
 * Canopy classification rule (deterministic, geometric, evidence-bearing).
 *
 * A mesh is canopy-classified when the mean height of its triangle centroids
 * is above the mean height of every triangle centroid in the model. For a tree
 * this separates the crown from the trunk and any ground collar without
 * reading material names, which are untrusted heuristics.
 */
export const CANOPY_RULE = 'mesh mean triangle-centroid height above the model mean';

/** Minimum share of canopy triangles that must be textured or MASK-alpha. */
export const CANOPY_PASS_COVERAGE = 0.5;

function readU32(buffer, offset) {
  return buffer.readUInt32LE(offset);
}

function componentCount(type) {
  return { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT2: 4, MAT3: 9, MAT4: 16 }[type] ?? 0;
}

function componentBytes(componentType) {
  return { 5120: 1, 5121: 1, 5122: 2, 5123: 2, 5125: 4, 5126: 4 }[componentType] ?? 0;
}

function identityMatrix() {
  return [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
}

function readComponent(bin, offset, componentType) {
  if (componentType === 5126) return bin.readFloatLE(offset);
  if (componentType === 5122) return bin.readInt16LE(offset);
  if (componentType === 5123) return bin.readUInt16LE(offset);
  if (componentType === 5121) return bin.readUInt8(offset);
  if (componentType === 5120) return bin.readInt8(offset);
  if (componentType === 5125) return bin.readUInt32LE(offset);
  throw new Error(`unsupported componentType ${componentType}`);
}

/** Decodes one accessor, honouring byteStride and normalized integer storage. */
function decodeAccessor(json, bin, accessorIndex) {
  const accessor = json.accessors[accessorIndex];
  if (!accessor) throw new Error(`missing accessor ${accessorIndex}`);
  if (accessor.bufferView === undefined) return [];
  const view = json.bufferViews[accessor.bufferView];
  const count = componentCount(accessor.type);
  const bytes = componentBytes(accessor.componentType);
  const stride = view.byteStride ?? bytes * count;
  const base = (view.byteOffset ?? 0) + (accessor.byteOffset ?? 0);
  const divisor = { 5120: 127, 5121: 255, 5122: 32767, 5123: 65535, 5125: 4294967295 }[
    accessor.componentType
  ];
  const rows = [];
  for (let index = 0; index < accessor.count; index += 1) {
    const row = [];
    for (let component = 0; component < count; component += 1) {
      let value = readComponent(
        bin,
        base + index * stride + component * bytes,
        accessor.componentType,
      );
      if (accessor.normalized && divisor !== undefined) value /= divisor;
      row.push(value);
    }
    rows.push(row);
  }
  return rows;
}

function parseGlb(buffer) {
  if (!Buffer.isBuffer(buffer) || buffer.length < 20) throw new Error('too small for a GLB header');
  if (buffer.toString('ascii', 0, 4) !== 'glTF') throw new Error('bad GLB magic');
  if (readU32(buffer, 4) !== 2) throw new Error('expected glTF version 2');
  let offset = 12;
  let json = null;
  let bin = null;
  while (offset + 8 <= buffer.length) {
    const length = readU32(buffer, offset);
    const type = readU32(buffer, offset + 4);
    if (type === 0x4e4f534a) {
      json = JSON.parse(buffer.subarray(offset + 8, offset + 8 + length).toString('utf8'));
    } else if (type === 0x004e4942) {
      bin = buffer.subarray(offset + 8, offset + 8 + length);
    }
    offset += 8 + length;
  }
  if (!json) throw new Error('missing JSON chunk');
  if (!bin) throw new Error('missing BIN chunk');
  return { json, bin };
}

function rotateDirection(matrix, direction) {
  const [x, y, z] = direction;
  const rotated = [
    matrix[0] * x + matrix[4] * y + matrix[8] * z,
    matrix[1] * x + matrix[5] * y + matrix[9] * z,
    matrix[2] * x + matrix[6] * y + matrix[10] * z,
  ];
  const length = Math.hypot(...rotated);
  return length > 1e-9 ? rotated.map((value) => value / length) : rotated;
}

/**
 * Emits the section 15.3 canopy report for one received GLB.
 *
 * @param {Buffer} buffer received GLB bytes
 * @returns {object} per-mesh facts, canopy classification, and pass/fail
 */
export function probeCanopy(buffer) {
  const { json, bin } = parseGlb(buffer);
  const views = json.bufferViews ?? [];
  const materials = json.materials ?? [];
  const textures = json.textures ?? [];

  const images = (json.images ?? []).map((image, index) => {
    const view = views[image.bufferView];
    const bytes = view
      ? bin.subarray(view.byteOffset ?? 0, (view.byteOffset ?? 0) + view.byteLength)
      : Buffer.alloc(0);
    // An undecodable image is reported as null dimensions, never invented.
    const dimensions = (() => {
      try {
        return imageDimensions(bytes);
      } catch {
        return null;
      }
    })();
    return {
      index,
      name: image.name ?? null,
      mimeType: image.mimeType ?? null,
      width: dimensions?.width ?? null,
      height: dimensions?.height ?? null,
      hasAlpha: imageHasAlpha(bytes),
    };
  });

  const imageOfTexture = (textureIndex) => {
    if (!Number.isInteger(textureIndex)) return null;
    const texture = textures[textureIndex];
    if (!texture) return null;
    const source = texture.extensions?.EXT_texture_webp?.source ?? texture.source;
    return Number.isInteger(source) ? (images[source] ?? null) : null;
  };

  const sceneRoots = json.scenes?.[json.scene ?? 0]?.nodes ?? (json.nodes ?? []).map((_, i) => i);
  const meshReports = [];
  const modelBounds = {
    min: [Infinity, Infinity, Infinity],
    max: [-Infinity, -Infinity, -Infinity],
  };
  let modelTriangles = 0;
  let modelCentroidHeightSum = 0;

  const visit = (nodeIndex, parentMatrix) => {
    const node = json.nodes[nodeIndex];
    const world = multiply(parentMatrix, nodeMatrix(node));
    if (node.mesh !== undefined) {
      const mesh = json.meshes[node.mesh];
      const primitive = mesh.primitives[0];
      const attributes = primitive.attributes ?? {};
      const positions = decodeAccessor(json, bin, attributes.POSITION).map((row) =>
        transformPoint(world, row),
      );
      const normals =
        attributes.NORMAL !== undefined
          ? decodeAccessor(json, bin, attributes.NORMAL).map((row) => rotateDirection(world, row))
          : null;
      const indices =
        primitive.indices !== undefined
          ? decodeAccessor(json, bin, primitive.indices).map((row) => row[0])
          : positions.map((_, index) => index);

      const materialIndex = primitive.material;
      const material = materials[materialIndex] ?? {};
      const baseColorTextureIndex = material.pbrMetallicRoughness?.baseColorTexture?.index;
      const baseColorImage = imageOfTexture(baseColorTextureIndex);
      const alphaMode = material.alphaMode ?? 'OPAQUE';

      let triangles = 0;
      let flatTriangles = 0;
      let centroidHeightSum = 0;
      const meshBounds = {
        min: [Infinity, Infinity, Infinity],
        max: [-Infinity, -Infinity, -Infinity],
      };
      for (const position of positions) {
        for (let axis = 0; axis < 3; axis += 1) {
          meshBounds.min[axis] = Math.min(meshBounds.min[axis], position[axis]);
          meshBounds.max[axis] = Math.max(meshBounds.max[axis], position[axis]);
          modelBounds.min[axis] = Math.min(modelBounds.min[axis], position[axis]);
          modelBounds.max[axis] = Math.max(modelBounds.max[axis], position[axis]);
        }
      }
      for (let index = 0; index + 2 < indices.length; index += 3) {
        const a = positions[indices[index]];
        const b = positions[indices[index + 1]];
        const c = positions[indices[index + 2]];
        if (!a || !b || !c) continue;
        triangles += 1;
        centroidHeightSum += (a[1] + b[1] + c[1]) / 3;
        if (normals) {
          const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
          const v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
          const cross = [
            u[1] * v[2] - u[2] * v[1],
            u[2] * v[0] - u[0] * v[2],
            u[0] * v[1] - u[1] * v[0],
          ];
          const length = Math.hypot(...cross);
          if (length > 1e-9) {
            const face = cross.map((value) => value / length);
            const dots = [0, 1, 2].map((offset) => {
              const normal = normals[indices[index + offset]];
              return normal ? face[0] * normal[0] + face[1] * normal[1] + face[2] * normal[2] : 0;
            });
            if (Math.min(...dots) > FLAT_NORMAL_DOT) flatTriangles += 1;
          }
        }
      }
      if (triangles > 0) {
        modelTriangles += triangles;
        modelCentroidHeightSum += centroidHeightSum;
      }
      meshReports.push({
        meshIndex: node.mesh,
        meshName: mesh.name ?? null,
        nodeName: node.name ?? null,
        materialName: material.name ?? null,
        triangles,
        hasUv: attributes.TEXCOORD_0 !== undefined,
        hasColor0: attributes.COLOR_0 !== undefined,
        alphaMode,
        alphaCutoff: material.alphaCutoff ?? null,
        doubleSided: Boolean(material.doubleSided),
        hasBaseColorTexture: baseColorImage !== null,
        baseColorImage: baseColorImage
          ? {
              index: baseColorImage.index,
              name: baseColorImage.name,
              mimeType: baseColorImage.mimeType,
              width: baseColorImage.width,
              height: baseColorImage.height,
              hasAlpha: baseColorImage.hasAlpha,
            }
          : null,
        hasNormalTexture: Boolean(material.normalTexture),
        hasRoughnessTexture: Boolean(material.pbrMetallicRoughness?.metallicRoughnessTexture),
        flatShadedFraction: triangles > 0 ? flatTriangles / triangles : 0,
        meanCentroidHeight: triangles > 0 ? centroidHeightSum / triangles : 0,
        bounds: meshBounds,
      });
    }
    for (const child of node.children ?? []) visit(child, world);
  };
  for (const root of sceneRoots) visit(root, identityMatrix());

  const modelMeanHeight = modelTriangles > 0 ? modelCentroidHeightSum / modelTriangles : 0;
  let canopyMeshes = meshReports.filter((mesh) => mesh.meanCentroidHeight > modelMeanHeight);
  let canopyRule = CANOPY_RULE;
  if (canopyMeshes.length === 0 && meshReports.length > 0) {
    // Degenerate model: fall back to the highest-reaching mesh and say so.
    const highest = [...meshReports].sort((a, b) => b.meanCentroidHeight - a.meanCentroidHeight)[0];
    canopyMeshes = [highest];
    canopyRule = `${CANOPY_RULE}; fallback to the highest-reaching mesh`;
  }

  const canopyTriangles = canopyMeshes.reduce((sum, mesh) => sum + mesh.triangles, 0);
  const texturedCanopyTriangles = canopyMeshes
    .filter((mesh) => mesh.hasBaseColorTexture)
    .reduce((sum, mesh) => sum + mesh.triangles, 0);
  const maskCanopyTriangles = canopyMeshes
    .filter((mesh) => mesh.alphaMode === 'MASK' && mesh.baseColorImage?.hasAlpha === true)
    .reduce((sum, mesh) => sum + mesh.triangles, 0);
  const coveredCanopyTriangles = canopyMeshes
    .filter(
      (mesh) =>
        mesh.hasBaseColorTexture || (mesh.alphaMode === 'MASK' && mesh.baseColorImage?.hasAlpha),
    )
    .reduce((sum, mesh) => sum + mesh.triangles, 0);
  const coverage = canopyTriangles > 0 ? coveredCanopyTriangles / canopyTriangles : 0;

  return {
    canopyRule,
    modelTriangles,
    modelMeanCentroidHeight: modelMeanHeight,
    bounds: modelBounds,
    images,
    meshes: meshReports,
    canopy: {
      meshNames: canopyMeshes.map((mesh) => mesh.meshName),
      materialNames: canopyMeshes.map((mesh) => mesh.materialName),
      triangles: canopyTriangles,
      texturedTriangles: texturedCanopyTriangles,
      maskAlphaTriangles: maskCanopyTriangles,
      coveredTriangles: coveredCanopyTriangles,
      coverage,
      threshold: CANOPY_PASS_COVERAGE,
      pass: coverage >= CANOPY_PASS_COVERAGE,
    },
  };
}
