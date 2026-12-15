/**
 * Static draw-call batching for hand-built JSX props (TASK-049).
 *
 * Plaza buildings and street furniture are written as many small `<mesh>`
 * elements that share a handful of material objects. Each one is a separate
 * draw in the main, shadow, and SSAO normal passes. `mergeStaticMeshes` bakes
 * every group of meshes that share a material object, shadow flags and a ground
 * cell (`MERGE_CELL_METRES`) into one
 * geometry in the root's space, adds that mesh under the root, and hides the
 * sources. React still owns the sources; `restoreStaticMerge` undoes the bake.
 *
 * Only plain, opaque, single-material meshes with standard attributes are
 * merged. Anything with per-object render state (custom depth material,
 * `onBeforeRender`, render order, layers, morph targets, skinning, instancing,
 * vertex colours, transparency, mirrored transforms) stays a separate draw.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

export const STATIC_MERGE_FLAG = 'staticMerge';
/** Set on an object's `userData` to keep it (and its subtree) out of merges. */
export const NO_MERGE_FLAG = 'noStaticMerge';

const MERGED_ATTRIBUTES = ['position', 'normal', 'uv'] as const;

/**
 * Side of the square ground cells a batch may span, in root-space metres.
 * One batch per material across the whole plaza would never be frustum
 * culled, so a zoomed-in view (and each shadow cascade) would still draw every
 * triangle of it. Cells keep culling useful while still folding the dozens of
 * small parts of one building or bench row into a single draw.
 */
export const MERGE_CELL_METRES = 20;

export interface StaticMergeSource {
  mesh: THREE.Mesh;
  material: THREE.Material;
  geometry: THREE.BufferGeometry;
  /** Mesh transform relative to the merge root when it was baked. */
  relative: THREE.Matrix4;
}

export interface StaticMergeResult {
  merged: THREE.Mesh[];
  sources: StaticMergeSource[];
  /** Draws saved in one main pass: sources minus merged meshes. */
  drawsSaved: number;
  /** Mergeable meshes seen at bake time, merged or not. */
  candidates: number;
}

function hasDefaultRenderHooks(mesh: THREE.Mesh): boolean {
  return mesh.onBeforeRender === THREE.Object3D.prototype.onBeforeRender;
}

function isMergeableMaterial(material: THREE.Material): boolean {
  if (material.transparent || material.alphaHash) return false;
  if ((material as THREE.MeshStandardMaterial).vertexColors) return false;
  return true;
}

function isPlainFloatAttribute(
  attribute: THREE.BufferAttribute | THREE.InterleavedBufferAttribute | undefined,
  itemSize: number,
): boolean {
  if (!attribute || (attribute as THREE.InterleavedBufferAttribute).isInterleavedBufferAttribute) {
    return false;
  }
  return (
    attribute.itemSize === itemSize &&
    !attribute.normalized &&
    attribute.array instanceof Float32Array
  );
}

function attributeSignature(geometry: THREE.BufferGeometry): string | null {
  if (!isPlainFloatAttribute(geometry.getAttribute('position'), 3)) return null;
  if (!isPlainFloatAttribute(geometry.getAttribute('normal'), 3)) return null;
  if (geometry.morphAttributes.position?.length) return null;
  // Groups only matter for multi-material meshes, which are rejected above;
  // a single material draws the whole range (BoxGeometry carries six groups).
  if (geometry.drawRange.start !== 0 || Number.isFinite(geometry.drawRange.count)) return null;
  const uv = geometry.getAttribute('uv');
  if (uv && !isPlainFloatAttribute(uv, 2)) return null;
  return uv ? 'pnu' : 'pn';
}

/** True when the mesh may be folded into a static batch. */
export function isMergeCandidate(mesh: THREE.Mesh): boolean {
  if (!mesh.isMesh) return false;
  const special = mesh as Partial<THREE.SkinnedMesh & THREE.InstancedMesh & THREE.BatchedMesh>;
  if (special.isSkinnedMesh || special.isInstancedMesh || special.isBatchedMesh) return false;
  if (Array.isArray(mesh.material)) return false;
  if (mesh.userData[STATIC_MERGE_FLAG] || mesh.userData[NO_MERGE_FLAG]) return false;
  if (mesh.customDepthMaterial || mesh.customDistanceMaterial) return false;
  if (mesh.renderOrder !== 0 || mesh.layers.mask !== 1) return false;
  if (mesh.morphTargetInfluences?.length) return false;
  if (!hasDefaultRenderHooks(mesh)) return false;
  if (!isMergeableMaterial(mesh.material)) return false;
  return attributeSignature(mesh.geometry) !== null;
}

const inverseRoot = new THREE.Matrix4();

/** Mesh transform in the root's space. Requires current world matrices. */
export function relativeMatrix(
  root: THREE.Object3D,
  mesh: THREE.Object3D,
  target = new THREE.Matrix4(),
): THREE.Matrix4 {
  inverseRoot.copy(root.matrixWorld).invert();
  return target.multiplyMatrices(inverseRoot, mesh.matrixWorld);
}

/**
 * Lists the meshes under `root` that a merge would take. `hidden` holds the
 * sources this module hid itself, so they still count as visible; `exclude`
 * holds meshes found to move and kept out for good.
 */
export function collectMergeCandidates(
  root: THREE.Object3D,
  hidden: ReadonlySet<THREE.Object3D> = new Set(),
  exclude: WeakSet<THREE.Object3D> = new WeakSet(),
): THREE.Mesh[] {
  const found: THREE.Mesh[] = [];
  const visit = (object: THREE.Object3D): void => {
    if (object !== root) {
      if (!object.visible && !hidden.has(object)) return;
      if (object.userData[NO_MERGE_FLAG] || object.userData[STATIC_MERGE_FLAG]) return;
    }
    const mesh = object as THREE.Mesh;
    if (mesh.isMesh && !exclude.has(mesh) && isMergeCandidate(mesh)) found.push(mesh);
    for (const child of object.children) visit(child);
  };
  visit(root);
  return found;
}

function bakedGeometry(source: StaticMergeSource, keepUv: boolean): THREE.BufferGeometry {
  const baked = new THREE.BufferGeometry();
  for (const name of MERGED_ATTRIBUTES) {
    if (name === 'uv' && !keepUv) continue;
    const attribute = source.geometry.getAttribute(name);
    if (attribute) baked.setAttribute(name, attribute.clone());
  }
  if (source.geometry.index) baked.setIndex(source.geometry.index.clone());
  baked.applyMatrix4(source.relative);
  return baked;
}

/**
 * Bakes the mergeable meshes under `root`. Call after the subtree's world
 * matrices are current (the helper updates them). Groups with one member are
 * left alone.
 */
export function mergeStaticMeshes(
  root: THREE.Object3D,
  exclude: WeakSet<THREE.Object3D> = new WeakSet(),
): StaticMergeResult {
  root.updateWorldMatrix(true, true);
  const groups = new Map<string, StaticMergeSource[]>();
  const materialIds = new Map<THREE.Material, number>();

  const candidates = collectMergeCandidates(root, new Set(), exclude);
  for (const mesh of candidates) {
    const relative = relativeMatrix(root, mesh);
    if (relative.determinant() <= 0) continue;
    const material = mesh.material as THREE.Material;
    let materialId = materialIds.get(material);
    if (materialId === undefined) {
      materialId = materialIds.size;
      materialIds.set(material, materialId);
    }
    const cellX = Math.floor(relative.elements[12]! / MERGE_CELL_METRES);
    const cellZ = Math.floor(relative.elements[14]! / MERGE_CELL_METRES);
    const key = `${materialId}|${mesh.castShadow ? 1 : 0}${mesh.receiveShadow ? 1 : 0}|${mesh.frustumCulled ? 1 : 0}|${cellX},${cellZ}`;
    const list = groups.get(key) ?? [];
    list.push({ mesh, material, geometry: mesh.geometry, relative });
    groups.set(key, list);
  }

  const merged: THREE.Mesh[] = [];
  const sources: StaticMergeSource[] = [];
  for (const list of groups.values()) {
    if (list.length < 2) continue;
    const first = list[0]!;
    // A material that samples a map needs UVs on every member; otherwise UVs
    // are dropped so members with and without them can share one buffer.
    const everyUv = list.every((source) => source.geometry.getAttribute('uv') !== undefined);
    const material = first.material as THREE.MeshStandardMaterial;
    if (!everyUv && (material.map || material.normalMap || material.roughnessMap)) continue;
    const baked = list.map((source) => bakedGeometry(source, everyUv));
    const indexed = baked.every((geometry) => geometry.index !== null);
    const uniform = indexed
      ? baked
      : baked.map((geometry) => (geometry.index ? geometry.toNonIndexed() : geometry));
    const geometry = mergeGeometries(uniform, false);
    for (const part of baked) part.dispose();
    if (uniform !== baked) for (const part of uniform) part.dispose();
    if (!geometry) continue;
    geometry.computeBoundingBox();
    geometry.computeBoundingSphere();

    const mesh = new THREE.Mesh(geometry, first.material);
    mesh.name = 'static-merge';
    mesh.userData[STATIC_MERGE_FLAG] = true;
    mesh.castShadow = first.mesh.castShadow;
    mesh.receiveShadow = first.mesh.receiveShadow;
    mesh.frustumCulled = first.mesh.frustumCulled;
    mesh.matrixAutoUpdate = false;
    mesh.updateMatrix();
    root.add(mesh);
    merged.push(mesh);
    for (const source of list) {
      source.mesh.visible = false;
      sources.push(source);
    }
  }

  return {
    merged,
    sources,
    drawsSaved: sources.length - merged.length,
    candidates: candidates.length,
  };
}

/** Removes the baked meshes and shows the sources React still owns. */
export function restoreStaticMerge(result: StaticMergeResult): void {
  for (const mesh of result.merged) {
    mesh.removeFromParent();
    mesh.geometry.dispose();
  }
  for (const source of result.sources) source.mesh.visible = true;
  result.merged.length = 0;
  result.sources.length = 0;
  result.drawsSaved = 0;
  result.candidates = 0;
}

const scratch = new THREE.Matrix4();
const MATRIX_EPSILON = 1e-6;

function sameMatrix(a: THREE.Matrix4, b: THREE.Matrix4): boolean {
  for (let index = 0; index < 16; index += 1) {
    if (Math.abs(a.elements[index]! - b.elements[index]!) > MATRIX_EPSILON) return false;
  }
  return true;
}

export interface StaticMergeCheck {
  stale: boolean;
  /** Sources whose transform changed since the bake: they animate. */
  moved: THREE.Mesh[];
}

/**
 * Detects whether React changed anything a bake depends on: a source was
 * unmounted, shown, re-materialled, re-shaped, or moved, or a new mergeable
 * mesh appeared. Cheap enough for a few-hertz check.
 */
export function checkStaticMerge(
  root: THREE.Object3D,
  result: StaticMergeResult,
  exclude: WeakSet<THREE.Object3D>,
): StaticMergeCheck {
  const moved: THREE.Mesh[] = [];
  let stale = false;
  for (const source of result.sources) {
    const mesh = source.mesh;
    if (!mesh.parent || mesh.visible || mesh.material !== source.material) stale = true;
    else if (mesh.geometry !== source.geometry) stale = true;
    else if (!sameMatrix(relativeMatrix(root, mesh, scratch), source.relative)) {
      moved.push(mesh);
      stale = true;
    }
  }
  if (!stale) stale = countMergeCandidates(root, result, exclude) !== result.candidates;
  return { stale, moved };
}

/** Number of mergeable meshes under the root, counting hidden sources. */
export function countMergeCandidates(
  root: THREE.Object3D,
  result: StaticMergeResult,
  exclude: WeakSet<THREE.Object3D>,
): number {
  const hidden = new Set<THREE.Object3D>(result.sources.map((source) => source.mesh));
  return collectMergeCandidates(root, hidden, exclude).length;
}
