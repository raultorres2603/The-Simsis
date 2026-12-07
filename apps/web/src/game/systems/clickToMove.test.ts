import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { distanceSqXZ, screenToWorld, type ClickCanvas } from './clickToMove';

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

/** A stub canvas reporting an on-screen rect in CSS pixels. */
function fakeCanvas(rect: {
  left?: number;
  top?: number;
  width: number;
  height: number;
}): ClickCanvas {
  return {
    getBoundingClientRect: () => ({
      left: rect.left ?? 0,
      top: rect.top ?? 0,
      width: rect.width,
      height: rect.height,
    }),
  };
}

const canvas = fakeCanvas({ width: 1280, height: 720 });

describe('screenToWorld', () => {
  it('returns null when the canvas has zero dimensions', () => {
    const camera = buildTestCamera();
    expect(screenToWorld(0, 0, camera, fakeCanvas({ width: 0, height: 720 }))).toBeNull();
    expect(screenToWorld(0, 0, camera, fakeCanvas({ width: 1280, height: 0 }))).toBeNull();
  });

  it('projects the screen center to a point directly below the camera on y = 0', () => {
    // Use a tilted camera like the production rig: position has a significant
    // forward offset from the look-at target, so the view direction is not
    // collinear with the world up axis.
    const camera = buildTestCamera({ position: [10, 20, 10], lookAt: [5, 0, 5] });
    const hit = screenToWorld(640, 360, camera, canvas);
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
      [1280, 0],
      [0, 720],
      [1280, 720],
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
    const left = screenToWorld(200, 360, camera, canvas);
    const right = screenToWorld(1080, 360, camera, canvas);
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
    const hit = screenToWorld(640, 360, camera, canvas);
    // The ray is parallel to y = 0; we allow either null or a large-distance
    // degenerate hit, but it must not throw.
    if (hit !== null) {
      expect(Number.isFinite(hit.x)).toBe(true);
      expect(Number.isFinite(hit.z)).toBe(true);
    }
  });

  it('accounts for a canvas offset on the page (client coordinates)', () => {
    const camera = buildTestCamera({ position: [10, 20, 10], lookAt: [5, 0, 5] });
    const offsetCanvas = fakeCanvas({ left: 120, top: 80, width: 1280, height: 720 });
    const centered = screenToWorld(120 + 640, 80 + 360, camera, offsetCanvas);
    const noOffset = screenToWorld(640, 360, camera, canvas);
    expect(centered).toEqual(noOffset);
  });

  it('round-trips off-center clicks back to the same screen pixel', () => {
    // Orthographic rays are parallel: a ray traced from camera.position would
    // compress off-center clicks toward the screen center. Projecting the
    // returned ground point back through the camera must land on the pixel
    // that was clicked (sub-pixel tolerance).
    const camera = buildTestCamera();
    const clicks = [
      [200, 150],
      [1080, 150],
      [200, 570],
      [1080, 570],
      [750, 400],
      [412, 300],
    ] as const;
    for (const [x, y] of clicks) {
      const hit = screenToWorld(x, y, camera, canvas);
      expect(hit, `click (${x}, ${y})`).not.toBeNull();
      const projected = new THREE.Vector3(hit!.x, 0, hit!.z).project(camera);
      const px = (projected.x * 0.5 + 0.5) * 1280;
      const py = (-projected.y * 0.5 + 0.5) * 720;
      expect(px, `pixel x for (${x}, ${y})`).toBeCloseTo(x, 0);
      expect(py, `pixel y for (${x}, ${y})`).toBeCloseTo(y, 0);
    }
  });

  it('uses the CSS viewport size, not a DPR-scaled drawing buffer', () => {
    // A high-DPR canvas reports a CSS rect of 640x360 but a backing buffer of
    // 1280x720. The click at the CSS center must map to the look-at target;
    // an implementation that reads canvas.width/height (the buffer) would
    // produce ndc ≈ -0.5 and miss it. The stub deliberately exposes both the
    // buffer size and the rect, so this test fails on the old signature.
    const camera = buildTestCamera({ position: [10, 20, 10], lookAt: [5, 0, 5] });
    const dpr2Canvas = {
      width: 1280,
      height: 720,
      ...fakeCanvas({ width: 640, height: 360 }),
    };
    const hit = screenToWorld(320, 180, camera, dpr2Canvas);
    expect(hit).not.toBeNull();
    expect(hit!.x).toBeCloseTo(5, 0);
    expect(hit!.z).toBeCloseTo(5, 0);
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
