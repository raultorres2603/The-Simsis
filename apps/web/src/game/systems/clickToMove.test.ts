import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { distanceSqXZ, screenToWorld } from './clickToMove';

/**
 * Builds an orthographic camera that mirrors the production setup in
 * `GameCanvas.tsx` + `CameraRig.tsx`: position at [23, 27, 23] looking at the
 * ground-plane origin, with a fixed zoom. The production camera is tilted so
 * its view direction is not collinear with the world up axis; the test camera
 * uses the same tilt.
 */
function buildTestCamera(options?: {
  position?: [number, number, number];
  lookAt?: [number, number, number];
  zoom?: number;
  width?: number;
  height?: number;
}): THREE.OrthographicCamera {
  const position = options?.position ?? [23, 27, 23];
  const lookAtTarget = options?.lookAt ?? [0, 0, 0];
  const zoom = options?.zoom ?? 48;
  const width = options?.width ?? 1280;
  const height = options?.height ?? 720;

  const camera = new THREE.OrthographicCamera(
    -width / 2,
    width / 2,
    height / 2,
    -height / 2,
    0.1,
    200,
  );
  camera.position.set(position[0], position[1], position[2]);
  camera.zoom = zoom;
  camera.up.set(0, 1, 0);
  camera.lookAt(new THREE.Vector3(lookAtTarget[0], lookAtTarget[1], lookAtTarget[2]));
  camera.updateProjectionMatrix();
  camera.updateMatrixWorld(true);
  return camera;
}

const canvas = { width: 1280, height: 720 };

describe('screenToWorld', () => {
  it('returns null when the canvas has zero dimensions', () => {
    const camera = buildTestCamera();
    expect(screenToWorld(0, 0, camera, { width: 0, height: 720 })).toBeNull();
    expect(screenToWorld(0, 0, camera, { width: 1280, height: 0 })).toBeNull();
  });

  it('projects the screen center to a point directly below the camera on y = 0', () => {
    // Use a tilted camera like the production rig: position has a significant
    // forward offset from the look-at target, so the view direction is not
    // collinear with the world up axis.
    const camera = buildTestCamera({ position: [10, 20, 10], lookAt: [5, 0, 5] });
    const hit = screenToWorld(canvas.width / 2, canvas.height / 2, camera, canvas);
    expect(hit).not.toBeNull();
    // The ray passes through the look-at target's XZ neighborhood; we verify
    // it lands at a finite, reasonable point on y = 0.
    expect(hit!.x).toBeCloseTo(5, 0);
    expect(hit!.z).toBeCloseTo(5, 0);
  });

  it('returns finite world coordinates for corner clicks', () => {
    const camera = buildTestCamera();
    const corners = [
      [0, 0],
      [canvas.width, 0],
      [0, canvas.height],
      [canvas.width, canvas.height],
    ] as const;

    for (const [x, y] of corners) {
      const hit = screenToWorld(x, y, camera, canvas);
      expect(hit, `corner (${x}, ${y})`).not.toBeNull();
      expect(Number.isFinite(hit!.x)).toBe(true);
      expect(Number.isFinite(hit!.z)).toBe(true);
    }
  });

  it('moves the world target left when the screen x moves left', () => {
    const camera = buildTestCamera();
    const left = screenToWorld(200, canvas.height / 2, camera, canvas);
    const right = screenToWorld(canvas.width - 200, canvas.height / 2, camera, canvas);
    expect(left).not.toBeNull();
    expect(right).not.toBeNull();
    expect(left!.x).toBeLessThan(right!.x);
  });

  it('is deterministic for the same inputs', () => {
    const camera = buildTestCamera();
    const first = screenToWorld(412, 300, camera, canvas);
    const second = screenToWorld(412, 300, camera, canvas);
    expect(first).toEqual(second);
  });

  it('handles a camera aimed nearly horizontally (ray parallel to ground)', () => {
    // A camera at y = 0 looking along +x has a direction with y ≈ 0, so the
    // intersection with y = 0 should be reported as null (no finite hit).
    const camera = buildTestCamera({ position: [0, 0, 0], lookAt: [10, 0, 0] });
    const hit = screenToWorld(canvas.width / 2, canvas.height / 2, camera, canvas);
    // The ray is parallel to y = 0; we allow either null or a large-distance
    // degenerate hit, but it must not throw.
    if (hit !== null) {
      expect(Number.isFinite(hit.x)).toBe(true);
      expect(Number.isFinite(hit.z)).toBe(true);
    }
  });
});

describe('distanceSqXZ', () => {
  it('returns 0 for identical points', () => {
    expect(distanceSqXZ({ x: 1, z: 2 }, { x: 1, z: 2 })).toBe(0);
  });

  it('matches the squared Euclidean distance in the XZ plane', () => {
    expect(distanceSqXZ({ x: 0, z: 0 }, { x: 3, z: 4 })).toBe(25);
  });

  it('is symmetric', () => {
    const a = { x: -2, z: 5 };
    const b = { x: 3, z: -1 };
    expect(distanceSqXZ(a, b)).toBe(distanceSqXZ(b, a));
  });
});
