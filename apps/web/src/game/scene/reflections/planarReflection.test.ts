import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import {
  applyPlanarReflection,
  createPlanarReflectionUniforms,
  createPlanarMaterialUniforms,
  PLANAR_CACHE_KEY,
  PlanarReflector,
  patchPlanarReflection,
  rendererCoordinateSystem,
  targetDimensions,
  type ShaderSourceLike,
} from './planarReflection';
import { getNodePatches } from '../nodePatches';

const HEIGHT = 0.5;

/** The game camera as GameCanvas sets it up on a 1280x720 canvas. */
function gameCamera(): THREE.OrthographicCamera {
  const camera = new THREE.OrthographicCamera(-640, 640, 360, -360, 0.1, 200);
  camera.zoom = 48;
  camera.position.set(23, 27, 23);
  camera.lookAt(0, 0, 0);
  camera.updateProjectionMatrix();
  camera.updateMatrixWorld();
  return camera;
}

function poolBounds(radius = 3): THREE.Box3 {
  return new THREE.Box3(
    new THREE.Vector3(-radius, HEIGHT, -radius),
    new THREE.Vector3(radius, HEIGHT, radius),
  );
}

function reflector(size = 256, bounds = poolBounds()) {
  return new PlanarReflector({
    height: HEIGHT,
    bounds,
    size,
    uniforms: createPlanarReflectionUniforms(),
  });
}

function ndc(camera: THREE.Camera, point: THREE.Vector3): THREE.Vector3 {
  return point
    .clone()
    .applyMatrix4(camera.matrixWorldInverse)
    .applyMatrix4(camera.projectionMatrix);
}

interface FakeRenderer {
  renderer: THREE.WebGLRenderer;
  calls: { target: unknown; visible: boolean[]; background: unknown; autoUpdate: boolean }[];
  state: { target: unknown; autoUpdate: boolean; alpha: number };
}

function fakeRenderer(watch: THREE.Material[], scene: THREE.Scene): FakeRenderer {
  const state = { target: 'screen' as unknown, autoUpdate: true, alpha: 1 };
  const calls: FakeRenderer['calls'] = [];
  const shadowMap = {
    get autoUpdate() {
      return state.autoUpdate;
    },
    set autoUpdate(value: boolean) {
      state.autoUpdate = value;
    },
  };
  const renderer = {
    shadowMap,
    getRenderTarget: () => state.target,
    setRenderTarget: (target: unknown) => {
      state.target = target;
    },
    getClearAlpha: () => state.alpha,
    getClearColor: (out: THREE.Color) => out.set(0x123456),
    setClearColor: (_color: unknown, alpha = 1) => {
      state.alpha = alpha;
    },
    clear: () => undefined,
    render: () => {
      calls.push({
        target: state.target,
        visible: watch.map((material) => material.visible),
        background: scene.background,
        autoUpdate: state.autoUpdate,
      });
    },
  } as unknown as THREE.WebGLRenderer;
  return { renderer, calls, state };
}

describe('planar reflection camera', () => {
  it('fits the mirrored camera around the on-screen surface', () => {
    const r = reflector();
    expect(r.fit(gameCamera())).toBe(true);
    const mirror = r.camera;
    for (const [x, z] of [
      [-3, -3],
      [3, 3],
      [-3, 3],
      [3, -3],
    ] as const) {
      const p = ndc(mirror, new THREE.Vector3(x, HEIGHT, z));
      expect(Math.abs(p.x)).toBeLessThanOrEqual(1);
      expect(Math.abs(p.y)).toBeLessThanOrEqual(1);
    }
    r.dispose();
  });

  it('keeps what is above the plane and clips what is below it', () => {
    const r = reflector();
    r.fit(gameCamera());
    const above = ndc(r.camera, new THREE.Vector3(0, HEIGHT + 1.5, 0));
    const below = ndc(r.camera, new THREE.Vector3(0, HEIGHT - 0.5, 0));
    expect(above.z).toBeGreaterThanOrEqual(-1);
    expect(above.z).toBeLessThanOrEqual(1);
    expect(below.z).toBeLessThan(-1);
    r.dispose();
  });

  it('clips at the plane on the WebGPU [0, 1] depth range as well', () => {
    const r = reflector();
    expect(r.fit(gameCamera(), THREE.WebGPUCoordinateSystem)).toBe(true);
    expect(r.camera.coordinateSystem).toBe(THREE.WebGPUCoordinateSystem);
    const above = ndc(r.camera, new THREE.Vector3(0, HEIGHT + 1.5, 0));
    const below = ndc(r.camera, new THREE.Vector3(0, HEIGHT - 0.5, 0));
    const onPlane = ndc(r.camera, new THREE.Vector3(1, HEIGHT - 0.003, -1));
    expect(above.z).toBeGreaterThanOrEqual(0);
    expect(above.z).toBeLessThanOrEqual(1);
    expect(below.z).toBeLessThan(0);
    expect(onPlane.z).toBeCloseTo(0, 3);
    // Back to WebGL: the same reflector uses the [-1, 1] range again.
    r.fit(gameCamera());
    expect(ndc(r.camera, new THREE.Vector3(0, HEIGHT - 0.5, 0)).z).toBeLessThan(-1);
    r.dispose();
  });

  it('reads the depth range from the renderer', () => {
    expect(rendererCoordinateSystem({ coordinateSystem: THREE.WebGPUCoordinateSystem })).toBe(
      THREE.WebGPUCoordinateSystem,
    );
    expect(rendererCoordinateSystem({})).toBe(THREE.WebGLCoordinateSystem);
  });

  it('maps a point above the plane to where its reflection appears on the surface', () => {
    const camera = gameCamera();
    const r = reflector();
    r.fit(camera);
    // Orthographic view: the reflection of Q lies along the view direction
    // from Q mirrored below the plane, back up to the plane.
    const q = new THREE.Vector3(0.6, 2.1, -0.4);
    const mirrored = new THREE.Vector3(q.x, 2 * HEIGHT - q.y, q.z);
    const view = new THREE.Vector3();
    camera.getWorldDirection(view);
    const t = (HEIGHT - mirrored.y) / -view.y;
    const onSurface = mirrored.clone().addScaledVector(view, -t);
    const a = ndc(r.camera, q);
    const b = ndc(r.camera, onSurface);
    expect(a.x).toBeCloseTo(b.x, 4);
    expect(a.y).toBeCloseTo(b.y, 4);
    r.dispose();
  });

  it('skips the render when the surface is off screen or the camera is below the plane', () => {
    const far = reflector(256, poolBounds().translate(new THREE.Vector3(500, 0, 500)));
    expect(far.fit(gameCamera())).toBe(false);
    far.dispose();
    const below = gameCamera();
    below.position.y = HEIGHT - 1;
    below.updateMatrixWorld();
    const r = reflector();
    expect(r.fit(below)).toBe(false);
    r.dispose();
  });

  it('quantises the target to the surface aspect with the size as its longest side', () => {
    expect(targetDimensions({ minX: 0, maxX: 4, minY: 0, maxY: 2 }, 256)).toEqual([256, 128]);
    expect(targetDimensions({ minX: 0, maxX: 1, minY: 0, maxY: 4 }, 512)).toEqual([128, 512]);
    expect(targetDimensions({ minX: 0, maxX: 100, minY: 0, maxY: 1 }, 256)).toEqual([256, 64]);
    expect(targetDimensions({ minX: 0, maxX: 0, minY: 0, maxY: 0 }, 256)).toEqual([256, 256]);
  });
});

describe('planar reflector lifecycle', () => {
  it('renders into its own target and restores every piece of renderer state', () => {
    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#9cc7e6');
    const water = new THREE.MeshStandardMaterial();
    const other = new THREE.MeshStandardMaterial();
    const { renderer, calls, state } = fakeRenderer([water, other], scene);
    const r = reflector();

    expect(r.update(renderer, scene, gameCamera(), [water])).toBe(true);
    expect(calls).toHaveLength(1);
    expect(calls[0]).toMatchObject({
      target: r.target,
      visible: [false, true],
      background: null,
      autoUpdate: false,
    });
    expect(state.target).toBe('screen');
    expect(state.autoUpdate).toBe(true);
    expect(state.alpha).toBe(1);
    expect(water.visible).toBe(true);
    expect(scene.background).toBeInstanceOf(THREE.Color);
    expect(Math.max(r.target.width, r.target.height)).toBe(256);
    expect(r.uniforms.uPrActive.value).toBe(1);
    expect(r.uniforms.uPrMap.value).toBe(r.target.texture);
    expect(r.uniforms.uPrMaxLod.value).toBe(8);
    r.dispose();
  });

  it('deactivates the uniforms and frees the target on dispose, once', () => {
    const scene = new THREE.Scene();
    const { renderer, calls } = fakeRenderer([], scene);
    const r = reflector();
    r.update(renderer, scene, gameCamera(), []);
    let disposed = 0;
    r.target.addEventListener('dispose', () => disposed++);
    r.dispose();
    r.dispose();
    expect(disposed).toBe(1);
    expect(r.isDisposed).toBe(true);
    expect(r.uniforms.uPrActive.value).toBe(0);
    expect(r.uniforms.uPrMap.value).toBeNull();
    expect(r.update(renderer, scene, gameCamera(), [])).toBe(false);
    expect(calls).toHaveLength(1);
  });
  it('resizes its one target in place on either renderer', () => {
    const scene = new THREE.Scene();
    const { renderer } = fakeRenderer([], scene);
    Object.assign(renderer, { coordinateSystem: THREE.WebGPUCoordinateSystem });
    const r = reflector();
    r.update(renderer, scene, gameCamera(), []);
    const first = r.target;
    // Zooming in shows only part of the pool, which changes the target aspect.
    const wide = gameCamera();
    wide.zoom = 200;
    wide.updateProjectionMatrix();
    r.update(renderer, scene, wide, []);
    expect(r.target).toBe(first);
    expect(first.height).toBe(128);
    r.dispose();
  });
});

describe('planar reflection shader patch', () => {
  it('registers a node descriptor for the WebGPU renderer', () => {
    const shared = createPlanarReflectionUniforms();
    const material = new THREE.MeshStandardMaterial();
    const own = applyPlanarReflection(material, shared, { strength: 0.5, distortion: 0.1 });
    expect(getNodePatches(material)?.planar).toEqual({ shared, own });
  });

  function source(): ShaderSourceLike {
    return {
      vertexShader: '#include <common>\nvoid main() {\n#include <project_vertex>\n}',
      fragmentShader:
        '#include <common>\nvoid main() {\n#include <lights_fragment_end>\n#include <opaque_fragment>\n}',
      uniforms: {},
    };
  }

  it('projects the world position and mixes the sample into the indirect specular', () => {
    const shared = createPlanarReflectionUniforms();
    const shader = source();
    patchPlanarReflection(shader, shared, {
      uPrStrength: { value: 0.7 },
      uPrDistortion: { value: 0.2 },
      uPrMirror: { value: 0.3 },
    });
    expect(shader.vertexShader).toContain('vPrUv = uPrMatrix * ( modelMatrix * prWorld );');
    expect(shader.fragmentShader).toContain('radiance = mix( radiance, prSample.rgb');
    expect(shader.fragmentShader).toContain('clearcoatRadiance = mix(');
    expect(shader.fragmentShader.indexOf('prSample')).toBeLessThan(
      shader.fragmentShader.indexOf('#include <lights_fragment_end>'),
    );
    expect(shader.uniforms.uPrMap).toBe(shared.uPrMap);
    expect(shader.uniforms.uPrActive).toBe(shared.uPrActive);
    expect(shader.uniforms.uPrStrength).toEqual({ value: 0.7 });
  });

  it('blends the mirror share into the final colour before alpha is applied', () => {
    const shader = source();
    patchPlanarReflection(shader, createPlanarReflectionUniforms(), {
      uPrStrength: { value: 1 },
      uPrDistortion: { value: 0 },
      uPrMirror: { value: 0.3 },
    });
    const mirror = shader.fragmentShader.indexOf(
      'outgoingLight = mix( outgoingLight, prMirror.rgb',
    );
    expect(mirror).toBeGreaterThan(shader.fragmentShader.indexOf('#include <lights_fragment_end>'));
    expect(mirror).toBeLessThan(shader.fragmentShader.indexOf('#include <opaque_fragment>'));
    expect(shader.uniforms.uPrMirror).toEqual({ value: 0.3 });
  });

  it('defaults the mirror share to zero (physical only)', () => {
    expect(createPlanarMaterialUniforms({ strength: 1, distortion: 0 }).uPrMirror.value).toBe(0);
  });

  it('chains an existing patch and extends its program cache key', () => {
    const material = new THREE.MeshStandardMaterial();
    material.onBeforeCompile = (shader) => {
      shader.fragmentShader = `// first\n${shader.fragmentShader}`;
    };
    material.customProgramCacheKey = () => 'water-surface:2';
    const shared = createPlanarReflectionUniforms();
    const own = applyPlanarReflection(material, shared, { strength: 0.5, distortion: 0.1 });
    const shader = source();
    material.onBeforeCompile(
      shader as unknown as THREE.WebGLProgramParametersWithUniforms,
      {} as THREE.WebGLRenderer,
    );
    expect(shader.fragmentShader.startsWith('// first')).toBe(true);
    expect(shader.fragmentShader).toContain('prSample');
    expect(material.customProgramCacheKey()).toBe(`water-surface:2|${PLANAR_CACHE_KEY}`);
    expect(shader.uniforms.uPrStrength).toBe(own.uPrStrength);
    // Strength changes never touch the program.
    own.uPrStrength.value = 0;
    expect(material.customProgramCacheKey()).toBe(`water-surface:2|${PLANAR_CACHE_KEY}`);
  });
});
