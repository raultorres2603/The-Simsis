import * as THREE from 'three';

/**
 * Pure screen-to-world conversion for the orthographic camera. Takes client
 * (CSS pixel) coordinates and returns the world `{ x, z }` where the ray from
 * the camera through that pixel intersects the ground plane at `y = 0`.
 *
 * The function depends only on Three.js types (camera matrix and canvas size);
 * it has no React, R3F, or DOM-event imports, so it is unit-testable with a
 * synthetic camera.
 */
export function screenToWorld(
  screenX: number,
  screenY: number,
  camera: THREE.OrthographicCamera,
  canvas: HTMLCanvasElement | { width: number; height: number },
): { x: number; z: number } | null {
  const width = canvas.width;
  const height = canvas.height;
  if (width <= 0 || height <= 0) return null;

  // Normalized device coordinates: x in [-1, 1], y in [-1, 1] (y up).
  const ndcX = (screenX / width) * 2 - 1;
  const ndcY = -(screenY / height) * 2 + 1;

  if (!Number.isFinite(ndcX) || !Number.isFinite(ndcY)) return null;

  const clipPoint = new THREE.Vector3(ndcX, ndcY, 0);
  // unproject uses the camera's projectionMatrixInverse and matrixWorld, which
  // include the follow offset and zoom, so the result is the world-space point
  // on the near plane that the pixel corresponds to.
  const unprojected = clipPoint.unproject(camera);

  const origin = camera.position;
  const direction = new THREE.Vector3().subVectors(unprojected, origin);

  // Intersect the ray (origin + t * direction) with y = 0.
  if (Math.abs(direction.y) < 1e-6) {
    // Ray is parallel to the ground plane (shouldn't happen with our downward tilt).
    return null;
  }

  const t = -origin.y / direction.y;
  if (!Number.isFinite(t)) return null;

  const x = origin.x + direction.x * t;
  const z = origin.z + direction.z * t;

  if (!Number.isFinite(x) || !Number.isFinite(z)) return null;
  return { x, z };
}

/**
 * Squared distance between two `{ x, z }` points. Avoids a sqrt when only
 * comparing to a threshold.
 */
export function distanceSqXZ(a: { x: number; z: number }, b: { x: number; z: number }): number {
  const dx = a.x - b.x;
  const dz = a.z - b.z;
  return dx * dx + dz * dz;
}
