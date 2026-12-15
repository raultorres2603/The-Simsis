import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/**
 * Shared merged detail for every distant cottage (TASK-043). Trim, glass, door
 * and chimney parts are merged per material so each house adds a handful of
 * draw calls instead of one per moulding.
 */
export interface DistantHouseDetail {
  readonly trim: THREE.BufferGeometry;
  readonly glass: THREE.BufferGeometry;
  readonly door: THREE.BufferGeometry;
  readonly masonry: THREE.BufferGeometry;
}

function box(
  width: number,
  height: number,
  depth: number,
  x: number,
  y: number,
  z: number,
): THREE.BufferGeometry {
  const geometry = new THREE.BoxGeometry(width, height, depth);
  geometry.translate(x, y, z);
  return geometry;
}

function merge(parts: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const merged = mergeGeometries(parts, false);
  for (const part of parts) part.dispose();
  if (!merged) throw new Error('Could not merge distant house detail');
  return merged;
}

let cached: DistantHouseDetail | null = null;

/** Built once and shared by every house; never disposed because it lives for the session. */
export function getDistantHouseDetail(): DistantHouseDetail {
  if (cached) return cached;
  cached = {
    trim: merge([
      box(3.4, 0.12, 3.6, 0, 3.04, 0),
      box(3.28, 0.16, 3.48, 0, 0.08, 0),
      box(0.48, 0.08, 0.48, 0.85, 4.66, -0.5),
      box(0.86, 1.82, 0.04, 0.6, 1.0, 1.7),
      box(0.86, 1.06, 0.04, -0.75, 1.75, 1.7),
      box(0.98, 0.07, 0.18, -0.75, 1.2, 1.78),
      box(0.04, 1.06, 0.96, -1.62, 1.75, 0.2),
      box(0.04, 1.06, 0.96, 1.62, 1.75, 0.2),
    ]),
    glass: merge([
      box(0.7, 0.9, 0.04, -0.75, 1.75, 1.72),
      box(0.04, 0.9, 0.8, -1.64, 1.75, 0.2),
      box(0.04, 0.9, 0.8, 1.64, 1.75, 0.2),
    ]),
    door: merge([box(0.72, 1.7, 0.05, 0.6, 1.0, 1.715)]),
    masonry: merge([box(0.38, 0.95, 0.38, 0.85, 4.15, -0.5), box(1.1, 0.24, 0.6, 0.6, 0.12, 2.0)]),
  };
  return cached;
}
