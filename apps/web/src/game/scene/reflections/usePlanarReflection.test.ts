import * as THREE from 'three';
import { expect, it, vi } from 'vitest';
import type * as PlanarReflection from './planarReflection';
import { createPlanarReflectionUniforms } from './planarReflection';
import { usePlanarReflection } from './usePlanarReflection';

const mocked = vi.hoisted(() => ({
  update: vi.fn(),
  frame: vi.fn(),
}));

vi.mock('@react-three/fiber', () => ({ useFrame: mocked.frame }));
vi.mock('react', () => ({
  useEffect: (effect: () => void) => effect(),
  useRef: <T>(current: T) => ({ current }),
}));
vi.mock('./planarReflection', async (importOriginal) => ({
  ...(await importOriginal<typeof PlanarReflection>()),
  PlanarReflector: class {
    update = mocked.update;
  },
}));

it('skips alternate stationary frames and refreshes on camera movement or zoom', () => {
  usePlanarReflection({
    uniforms: createPlanarReflectionUniforms(),
    height: 0,
    bounds: new THREE.Box3(),
    size: 512,
    interval: 2,
    hidden: [],
    updateOnCameraChange: true,
  });
  const [frame, priority] = mocked.frame.mock.calls[0]!;
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1);
  const state = { camera };
  expect(priority).toBeGreaterThan(0);
  expect(priority).toBeLessThan(1);

  frame(state);
  frame(state);
  expect(mocked.update).toHaveBeenCalledTimes(1);

  frame(state);
  camera.position.x = 2;
  frame(state);
  expect(mocked.update).toHaveBeenCalledTimes(3);
  expect(camera.matrixWorld.elements[12]).toBe(2);

  frame(state);
  camera.zoom = 2;
  camera.updateProjectionMatrix();
  frame(state);
  expect(mocked.update).toHaveBeenCalledTimes(5);
  expect(mocked.update.mock.lastCall?.[2]).toBe(camera);
});

it('keeps the fountain interval and early pass order when camera tracking is disabled', () => {
  mocked.frame.mockClear();
  mocked.update.mockClear();
  usePlanarReflection({
    uniforms: createPlanarReflectionUniforms(),
    height: 0,
    bounds: new THREE.Box3(),
    size: 256,
    interval: 2,
    hidden: [],
  });
  const [frame, priority] = mocked.frame.mock.calls[0]!;
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1);

  frame({ camera });
  camera.position.x = 2;
  frame({ camera });

  expect(priority).toBe(-1);
  expect(mocked.update).toHaveBeenCalledTimes(1);
  frame({ camera });
  expect(mocked.update).toHaveBeenCalledTimes(2);
});
