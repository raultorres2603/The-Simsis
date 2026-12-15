import { useGLTF } from '@react-three/drei';
import { useEffect, useLayoutEffect, useMemo } from 'react';
import * as THREE from 'three';
import { clone as cloneSkeleton } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { runtimeModelUrl } from './compressedAssets';

type LoadedGLTF = Exclude<ReturnType<typeof useGLTF>, readonly unknown[]>;

const loadedAssets = new Map<string, LoadedGLTF>();

/**
 * Suspense-friendly GLB loader.
 *
 * `useGLTF` keeps one parsed GLTF per URL; this hook additionally records the
 * parsed source so `disposeAssetCache` can release geometries, materials, and
 * textures when the asset is retired. Draco stays disabled: drei would fetch
 * its decoder from another origin. Meshopt is enabled because its decoder is
 * bundled inline in `three-stdlib`; it only runs for files that use
 * `EXT_meshopt_compression` (the TASK-047 pilot props; on by default, `?ktx2=0` turns them off).
 */
export function useAssetGLTF(path: string): LoadedGLTF {
  const loaded = useGLTF(runtimeModelUrl(path), false, true);
  if (Array.isArray(loaded)) {
    throw new Error('useAssetGLTF expects a single GLB path');
  }
  const gltf = loaded;

  useLayoutEffect(() => {
    loadedAssets.set(path, gltf);
  }, [gltf, path]);

  return gltf;
}

export interface GLTFInstance {
  readonly scene: THREE.Object3D;
  readonly animations: THREE.AnimationClip[];
}

/**
 * Clones a cached GLB into a renderable instance. Skinned meshes are cloned
 * with SkeletonUtils so their bone hierarchy is remapped correctly.
 *
 * The clone shares geometry and materials with the cached source. Do not
 * dispose shared resources per instance; call `disposeAssetCache` once the
 * source is no longer needed.
 */
export function cloneAssetScene(scene: THREE.Object3D): THREE.Object3D {
  return cloneSkeleton(scene);
}

/**
 * Frees the bone textures of every skeleton under a cloned scene. Each
 * SkeletonUtils clone owns new Skeleton objects, and each skinned skeleton
 * allocates a float bone texture on first draw that nothing else releases
 * (about 26 per map change before TASK-048). three.js recreates the texture if
 * the clone is drawn again, so this is safe to call more than once.
 */
export function disposeClonedSkeletons(root: THREE.Object3D): void {
  const seen = new Set<THREE.Skeleton>();
  root.traverse((object) => {
    if (object instanceof THREE.SkinnedMesh && object.skeleton && !seen.has(object.skeleton)) {
      seen.add(object.skeleton);
      object.skeleton.dispose();
    }
  });
}

/** Memoized `cloneAssetScene` whose skeletons are disposed on unmount or source change. */
export function useClonedAssetScene(scene: THREE.Object3D): THREE.Object3D {
  const clone = useMemo(() => cloneSkeleton(scene), [scene]);
  useEffect(() => () => disposeClonedSkeletons(clone), [clone]);
  return clone;
}

export function useGLTFInstance(path: string): GLTFInstance {
  const gltf = useAssetGLTF(path);
  const scene = useClonedAssetScene(gltf.scene);

  return useMemo(() => ({ scene, animations: gltf.animations }), [scene, gltf.animations]);
}

export interface ModelFit {
  /** Uniform scale that makes the model the requested height. */
  readonly scale: number;
  /** Offset applied to the wrapper group so the lowest point sits at y = 0. */
  readonly offsetY: number;
  /** Height of the source model in its native units. */
  readonly sourceHeight: number;
  /** Source (bind-pose) bounds before the uniform fit. */
  readonly bounds: THREE.Box3;
}

/**
 * Computes static (bind-pose) bounds without asking Box3 to evaluate a
 * SkinnedMesh. Three's skinned bounding box can already include the skeleton's
 * world scale; applying the mesh's world matrix again double-counts it.
 */
export function computeStaticBounds(scene: THREE.Object3D): THREE.Box3 {
  scene.updateMatrixWorld(true);
  const bounds = new THREE.Box3();
  const meshBox = new THREE.Box3();
  const vertex = new THREE.Vector3();

  scene.traverse((object) => {
    if (!(object instanceof THREE.Mesh)) {
      return;
    }

    if (!(object instanceof THREE.SkinnedMesh)) {
      if (!object.geometry.boundingBox) {
        object.geometry.computeBoundingBox();
      }
      if (object.geometry.boundingBox) {
        meshBox.copy(object.geometry.boundingBox).applyMatrix4(object.matrixWorld);
        bounds.union(meshBox);
      }
      return;
    }

    // SkinnedMesh bounding boxes are computed from deformed vertices. Read the
    // bind-pose positions directly so the fit does not depend on mixer state.
    const position = object.geometry.getAttribute('position');
    if (!position) {
      return;
    }
    meshBox.makeEmpty();
    for (let index = 0; index < position.count; index += 1) {
      vertex.fromBufferAttribute(position, index);
      meshBox.expandByPoint(vertex);
    }
    meshBox.applyMatrix4(object.matrixWorld);
    bounds.union(meshBox);
  });

  return bounds;
}

/**
 * Computes a uniform scale and ground offset for a loaded model. The clone is
 * not mutated, so the cached source and other instances keep their transforms.
 * Call this on a fresh clone before parenting it to a scaled group.
 */
export function computeModelFit(scene: THREE.Object3D, targetHeight: number): ModelFit {
  const bounds = computeStaticBounds(scene);
  const size = new THREE.Vector3();
  bounds.getSize(size);

  if (!Number.isFinite(size.y) || size.y <= 0.0001 || targetHeight <= 0) {
    return { scale: 1, offsetY: 0, sourceHeight: 0, bounds };
  }

  const scale = targetHeight / size.y;
  return { scale, offsetY: -bounds.min.y * scale, sourceHeight: size.y, bounds };
}

export function findAnimationClip(
  clips: readonly THREE.AnimationClip[],
  name: string,
): THREE.AnimationClip | undefined {
  const normalized = name.toLowerCase();
  return clips.find((clip) => clip.name.toLowerCase().includes(normalized));
}

/**
 * Disposes a loaded object graph. Materials and textures are de-duplicated so
 * shared resources are released once. Only call this for an object graph that
 * owns its resources.
 */
export function disposeObject3D(root: THREE.Object3D): void {
  const geometries = new Set<THREE.BufferGeometry>();
  const materials = new Set<THREE.Material>();

  root.traverse((object) => {
    if (!(object instanceof THREE.Mesh)) {
      return;
    }

    geometries.add(object.geometry);
    if (Array.isArray(object.material)) {
      for (const material of object.material) {
        materials.add(material);
      }
    } else {
      materials.add(object.material);
    }
  });

  for (const geometry of geometries) {
    geometry.dispose();
  }

  for (const material of materials) {
    for (const value of Object.values(material)) {
      if (value instanceof THREE.Texture) {
        value.dispose();
      }
    }
    material.dispose();
  }
}

/**
 * Clears one suspense-cache entry per path. The cache is keyed by a single
 * string, so passing an array as one key would leave every entry in place.
 */
export function clearAssetCachePaths(
  paths: readonly string[],
  clear: (path: string) => void,
): void {
  for (const path of paths) {
    clear(path);
  }
}

/**
 * Forgets one failed load so the next explicit remount stages the file again.
 * `useGLTF` caches a rejected load, so without this a blocked or corrupt model
 * would stay on its procedural fallback until a full page reload. Nothing
 * retries here: the staging boundary stays failed until the caller remounts it.
 */
export function forgetFailedAsset(path: string): void {
  clearAssetCachePaths([path], (target) => useGLTF.clear(runtimeModelUrl(target)));
}

/**
 * Releases cached GLBs and clears the suspense cache. Call only after every
 * rendered instance has unmounted; otherwise the next render will reload the
 * file and allocate new GPU resources.
 */
export function disposeAssetCache(paths?: readonly string[]): void {
  const targets = paths ? [...paths] : [...loadedAssets.keys()];
  if (targets.length === 0) {
    return;
  }

  for (const path of targets) {
    const asset = loadedAssets.get(path);
    if (asset) {
      disposeObject3D(asset.scene);
      loadedAssets.delete(path);
    }
  }

  clearAssetCachePaths(targets, (path) => useGLTF.clear(runtimeModelUrl(path)));
}
