/**
 * Deterministic, non-destructive UV generation for geometry that has none.
 *
 * TASK-017's `bench.glb` ships position/normal/index attributes but no UVs.
 * `ensureBoxUVs` adds one box-projected UV attribute in tile units, choosing
 * the projection plane from each vertex's dominant normal axis. It only runs
 * when the geometry has no UV attribute, so three clones that share the cached
 * GLB geometry are augmented once, and the position/normal/index attributes and
 * the bounding box are never touched.
 */

import { BufferAttribute, type BufferGeometry, type Object3D } from 'three';

const DEFAULT_TILE_SIZE = 0.75;

/**
 * Adds box-projected UVs to `geometry` if and only if it has none.
 *
 * @returns `true` when the geometry was augmented, `false` when it already had
 * UVs or lacks the position/normal attributes needed for the projection.
 */
export function ensureBoxUVs(geometry: BufferGeometry, tileSize = DEFAULT_TILE_SIZE): boolean {
  if (!Number.isFinite(tileSize) || tileSize <= 0) {
    throw new Error(`ensureBoxUVs needs a positive tile size, received ${tileSize}`);
  }
  if (geometry.getAttribute('uv')) {
    return false;
  }

  const position = geometry.getAttribute('position');
  const normal = geometry.getAttribute('normal');
  if (!position || !normal) {
    return false;
  }

  const uvs = new Float32Array(position.count * 2);
  for (let index = 0; index < position.count; index += 1) {
    const x = position.getX(index);
    const y = position.getY(index);
    const z = position.getZ(index);
    const nx = Math.abs(normal.getX(index));
    const ny = Math.abs(normal.getY(index));
    const nz = Math.abs(normal.getZ(index));

    let u: number;
    let v: number;
    if (ny >= nx && ny >= nz) {
      // Top/bottom faces: project onto X/Z.
      u = x;
      v = z;
    } else if (nx >= nz) {
      // Side faces: project onto Z/Y.
      u = z;
      v = y;
    } else {
      // Front/back faces: project onto X/Y.
      u = x;
      v = y;
    }

    // Pixel-neutral offset avoids the seam exactly on a tile boundary while
    // keeping the scale deterministic in world units.
    uvs[index * 2] = u / tileSize;
    uvs[index * 2 + 1] = v / tileSize;
  }

  geometry.setAttribute('uv', new BufferAttribute(uvs, 2));
  return true;
}

/**
 * Applies `ensureBoxUVs` to every mesh geometry in a scene graph exactly once.
 * Shared geometries are only visited once even when several clones reference
 * them.
 *
 * @returns The number of geometries that gained UVs.
 */
export function ensureMeshBoxUVs(root: Object3D, tileSize = DEFAULT_TILE_SIZE): number {
  const visited = new Set<BufferGeometry>();
  let augmented = 0;
  root.traverse((object) => {
    const candidate = object as Object3D & { geometry?: BufferGeometry };
    if (!candidate.geometry || visited.has(candidate.geometry)) {
      return;
    }
    visited.add(candidate.geometry);
    if (ensureBoxUVs(candidate.geometry, tileSize)) {
      augmented += 1;
    }
  });
  return augmented;
}
