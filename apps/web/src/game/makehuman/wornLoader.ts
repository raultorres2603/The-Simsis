import { useEffect, useSyncExternalStore } from 'react';
import * as THREE from 'three';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { decodeClothFile, type ClothFile } from '../cloth/clothFile';
import { decodeVertexBits } from './bodyCoverage';
import { readShape, type WornShape } from './wornShape';
import { clothPath, getWornAsset, texturePath, wornModelPath, type BodySex } from './wornCatalog';

/**
 * TASK-062 lazy files of the character: worn meshes and every body texture.
 *
 * Files load off the render path, once, and are shared by every character. A
 * character shows its default outfit until an item is here, so a slow or failed
 * download never leaves a hole. Files nobody wears are dropped from memory,
 * oldest first, once more than `IDLE_LIMIT` of them are idle (a shopper can try
 * on hundreds of items).
 */

export interface WornGeometry {
  /** Bind-space geometry with joint indices into the body's skeleton. */
  readonly geometry: THREE.BufferGeometry;
  /** Body vertices this item covers. */
  readonly hidden: Uint8Array;
  readonly shape: WornShape;
}

type Resource = WornGeometry | THREE.Texture | ClothFile;

interface Entry {
  value: Resource | null;
  failedAt: number;
  users: number;
  task: Promise<void> | null;
}

const IDLE_LIMIT = 60;
/** A failed file is asked for again by the next character that needs it after this long. */
const RETRY_MS = 30_000;

const entries = new Map<string, Entry>();
const listeners = new Set<() => void>();
let gltfLoader: GLTFLoader | null = null;
let textureLoader: THREE.TextureLoader | null = null;

/**
 * Worn files store 14-bit positions and the node transform that expands them.
 * Skinning ignores that node, so the transform is baked into float positions.
 */
export function bakeWornGeometry(mesh: THREE.Mesh): THREE.BufferGeometry {
  mesh.updateWorldMatrix(true, false);
  const geometry = mesh.geometry;
  const source = geometry.getAttribute('position');
  const baked = new THREE.BufferAttribute(new Float32Array(source.count * 3), 3);
  const point = new THREE.Vector3();
  for (let i = 0; i < source.count; i += 1) {
    point.fromBufferAttribute(source, i).applyMatrix4(mesh.matrixWorld);
    baked.setXYZ(i, point.x, point.y, point.z);
  }
  geometry.setAttribute('position', baked);
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();
  return geometry;
}

async function loadModel(path: string): Promise<WornGeometry> {
  if (!gltfLoader) {
    gltfLoader = new GLTFLoader();
    gltfLoader.setMeshoptDecoder(MeshoptDecoder);
  }
  const gltf = await gltfLoader.loadAsync(path);
  let mesh: THREE.Mesh | null = null;
  gltf.scene.traverse((object) => {
    if (!mesh && object instanceof THREE.Mesh) mesh = object;
  });
  if (!mesh) throw new Error(`no mesh in ${path}`);
  return {
    geometry: bakeWornGeometry(mesh),
    hidden: decodeVertexBits(gltf.scene.userData.hidden),
    shape: readShape(gltf.scene.userData),
  };
}

async function loadCloth(path: string): Promise<ClothFile> {
  const response = await fetch(path);
  if (!response.ok) throw new Error(`${path} answered ${response.status}`);
  return decodeClothFile(await response.arrayBuffer());
}

function load(path: string): Promise<Resource> {
  if (path.endsWith('.glb')) return loadModel(path);
  return path.endsWith('.cloth') ? loadCloth(path) : loadTexture(path);
}

async function loadTexture(path: string): Promise<THREE.Texture> {
  textureLoader ??= new THREE.TextureLoader();
  const texture = await textureLoader.loadAsync(path);
  texture.flipY = false;
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.anisotropy = 4;
  texture.colorSpace = path.endsWith('.normal.webp') ? THREE.NoColorSpace : THREE.SRGBColorSpace;
  texture.needsUpdate = true;
  return texture;
}

function disposeResource(resource: Resource): void {
  if (resource instanceof THREE.Texture) resource.dispose();
  else if ('geometry' in resource) resource.geometry.dispose();
}

function evictIdle(): void {
  let idle = 0;
  for (const entry of entries.values()) if (entry.users === 0 && entry.value) idle += 1;
  // A Map iterates in insertion order and `retain` re-inserts, so the oldest come first.
  for (const [path, entry] of entries) {
    if (idle <= IDLE_LIMIT) return;
    if (entry.users > 0 || !entry.value) continue;
    disposeResource(entry.value);
    entries.delete(path);
    idle -= 1;
  }
}

/** Starts loading a file (idempotent). Resolves when it loaded or failed. */
function loadResource(path: string): Promise<void> {
  let entry = entries.get(path);
  if (entry?.value) return Promise.resolve();
  if (entry?.task) return entry.task;
  if (entry?.failedAt && Date.now() - entry.failedAt < RETRY_MS) return Promise.resolve();
  entry ??= { value: null, failedAt: 0, users: 0, task: null };
  entries.set(path, entry);
  const current = entry;
  current.task = load(path)
    .then((value) => {
      current.value = value;
      current.failedAt = 0;
    })
    .catch(() => {
      current.failedAt = Date.now();
    })
    .finally(() => {
      current.task = null;
      for (const listener of listeners) listener();
    });
  return current.task;
}

export function getTexture(name: string): THREE.Texture | null {
  const value = entries.get(texturePath(name))?.value;
  return value instanceof THREE.Texture ? value : null;
}

/** The fitted mesh, only once its textures are here too. */
export function getWorn(id: string, sex: BodySex): WornGeometry | null {
  if (!wornFiles([id], sex).every((path) => entries.get(path)?.value)) return null;
  const value = entries.get(wornModelPath(id, sex))?.value;
  return value && 'geometry' in value ? value : null;
}

/**
 * How a garment moves as cloth; null when it does not, or its file is not here or was made for
 * another mesh, as after a deployment: then it stays on its bones.
 */
export function getCloth(id: string, sex: BodySex): ClothFile | null {
  const path = clothPath(id, sex);
  const value = path ? entries.get(path)?.value : null;
  if (!value || !('partOf' in value)) return null;
  const vertices = getWorn(id, sex)?.geometry.getAttribute('position').count;
  return value.vertexCount === vertices ? value : null;
}

/** The files a set of worn assets needs on one body. Unknown and unfitted ids need none. */
export function wornFiles(ids: readonly string[], sex: BodySex): string[] {
  const paths: string[] = [];
  for (const id of ids) {
    const asset = getWornAsset(id);
    if (!asset?.bodies.includes(sex)) continue;
    paths.push(wornModelPath(id, sex));
    if (asset.texture.map) paths.push(texturePath(id));
    if (asset.texture.normal) paths.push(texturePath(`${id}.normal`));
  }
  return paths;
}

export function clothFiles(ids: readonly string[], sex: BodySex): string[] {
  return ids.flatMap((id) => clothPath(id, sex) ?? []);
}

/** Loaded, or given up on: waiting longer changes nothing. */
function isSettled(path: string): boolean {
  const entry = entries.get(path);
  return Boolean(entry && (entry.value || entry.failedAt));
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/**
 * Loads `paths` and keeps them in memory while mounted. True once every file
 * has loaded or failed.
 */
export function useResources(paths: readonly string[]): boolean {
  const key = paths.join('|');
  useEffect(() => {
    if (key === '') return;
    const list = key.split('|');
    for (const path of list) {
      void loadResource(path);
      const entry = entries.get(path)!;
      entry.users += 1;
      entries.delete(path);
      entries.set(path, entry);
    }
    return () => {
      for (const path of list) {
        const entry = entries.get(path);
        if (entry) entry.users -= 1;
      }
      evictIdle();
    };
  }, [key]);
  return useSyncExternalStore(subscribe, () => paths.every(isSettled));
}

/** Puts an already built resource in the cache (tests). */
export function registerResource(path: string, value: Resource): void {
  entries.set(path, { value, failedAt: 0, users: 0, task: null });
}

export function resetResourcesForTests(): void {
  entries.clear();
  listeners.clear();
  gltfLoader = null;
  textureLoader = null;
}
