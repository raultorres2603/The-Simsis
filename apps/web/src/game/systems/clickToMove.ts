import * as THREE from 'three';

/**
 * The CSS-pixel geometry of the canvas. `getBoundingClientRect()` returns the
 * on-screen size in CSS pixels; using it (rather than the canvas drawing
 * buffer, which is multiplied by devicePixelRatio) is what keeps clicks under
 * the cursor on high-DPR displays.
 */
export interface ClickCanvas {
  getBoundingClientRect(): { left: number; top: number; width: number; height: number };
}

/**
 * Pure screen-to-world conversion for the orthographic camera. Takes client
 * (CSS pixel) coordinates, as delivered by a DOM mouse event, and returns the
 * world `{ x, z }` where the ray from the camera through that pixel intersects
 * the horizontal plane at `height`, the ground by default.
 *
 * The canvas is measured through `getBoundingClientRect()` so the conversion
 * always uses CSS pixels. The drawing buffer size must never be used here:
 * it is scaled by devicePixelRatio, which would misplace every click on
 * high-DPR displays.
 *
 * The function depends only on Three.js types and the rect method; it has no
 * React, R3F, or DOM-event imports, so it is unit-testable with a synthetic
 * camera and a stub canvas.
 */
export function screenToWorld(
  clientX: number,
  clientY: number,
  camera: THREE.OrthographicCamera,
  canvas: ClickCanvas,
  height = 0,
): { x: number; z: number } | null {
  const ray = screenRay(clientX, clientY, camera, canvas);
  // A ray parallel to the plane should not happen with our downward tilt.
  if (!ray || Math.abs(ray.direction.y) < 1e-6) return null;

  const t = (height - ray.origin.y) / ray.direction.y;
  const x = ray.origin.x + ray.direction.x * t;
  const z = ray.origin.z + ray.direction.z * t;
  return Number.isFinite(x) && Number.isFinite(z) ? { x, z } : null;
}

/** The ray from the camera through a pixel, for the same coordinates as `screenToWorld`. */
export function screenRay(
  clientX: number,
  clientY: number,
  camera: THREE.OrthographicCamera,
  canvas: ClickCanvas,
): THREE.Ray | null {
  const rect = canvas.getBoundingClientRect();
  if (rect.width <= 0 || rect.height <= 0) return null;

  // Normalized device coordinates: x in [-1, 1], y in [-1, 1] (y up).
  const ndcX = ((clientX - rect.left) / rect.width) * 2 - 1;
  const ndcY = -((clientY - rect.top) / rect.height) * 2 + 1;

  if (!Number.isFinite(ndcX) || !Number.isFinite(ndcY)) return null;

  // Build the world-space ray for this pixel from its near and far plane
  // points. This is correct for orthographic cameras: every pixel's ray is
  // parallel to the view direction, so the ray must start at the near-plane
  // point. Tracing from `camera.position` instead (a perspective-style ray)
  // would compress off-center clicks toward the screen center.
  const nearPoint = new THREE.Vector3(ndcX, ndcY, -1).unproject(camera);
  const farPoint = new THREE.Vector3(ndcX, ndcY, 1).unproject(camera);
  return new THREE.Ray(nearPoint, farPoint.sub(nearPoint).normalize());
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
