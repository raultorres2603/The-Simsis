/**
 * Selective planar reflection (TASK-058).
 *
 * One reflector renders the scene, mirrored across a horizontal plane, into a
 * small linear half-float target. Materials that lie on that plane sample it
 * through `patchPlanarReflection`, which mixes the sample into three.js's
 * indirect specular radiance, so the material's own Fresnel, roughness and
 * clearcoat response still apply.
 *
 * Cost controls:
 * - The reflection camera's frustum is fitted to the part of the reflecting
 *   surface that is on screen. A small pool renders only the objects around
 *   it; a surface that is off screen renders nothing.
 * - The shadow map is not re-rendered (this frame's main render updates it).
 * - Mipmaps give a roughness-dependent blur for the price of one downsample
 *   chain instead of a blur pass.
 * - The target is cleared to alpha 0, so where the reflection sees no geometry
 *   (open sky) the shader keeps the environment-map radiance.
 *
 * The game camera is orthographic. The mirrored camera is a proper rotation
 * (position, target and up reflected), so face winding is unchanged. A general
 * oblique near plane (Lengyel) clips everything below the plane for both
 * orthographic and perspective projections, without global clipping planes
 * and therefore without a second shader variant per material.
 */

import * as THREE from 'three';
import { setNodePatch } from '../nodePatches';

/** Shared uniforms: one set per reflector, read by every surface on its plane. */
export interface PlanarReflectionUniforms {
  readonly uPrMap: { value: THREE.Texture | null };
  readonly uPrMatrix: { value: THREE.Matrix4 };
  /** 1 while a target with valid content is bound, 0 otherwise. */
  readonly uPrActive: { value: number };
  /** Highest mip level of the current target. */
  readonly uPrMaxLod: { value: number };
}

export function createPlanarReflectionUniforms(): PlanarReflectionUniforms {
  return {
    uPrMap: { value: null },
    uPrMatrix: { value: new THREE.Matrix4() },
    uPrActive: { value: 0 },
    uPrMaxLod: { value: 0 },
  };
}

/** Per-material settings; the strength is a uniform so adaptive changes never recompile. */
export interface PlanarSurfaceOptions {
  /** 0..1 blend of the planar sample over the environment radiance. */
  readonly strength: number;
  /** UV offset per unit of normal-map perturbation (water ~0.2, floors ~0.03). */
  readonly distortion: number;
  /**
   * 0..1 share of the lit colour replaced by the reflection after lighting.
   * Water seen from the high game camera has a Fresnel term of only a few
   * percent, so a purely physical reflection is invisible over its bright
   * body colour; a small mirror share makes it read. Floors keep 0.
   */
  readonly mirror?: number;
}

export const PLANAR_CACHE_KEY = 'planar-reflection';

const VERTEX_HEADER = /* glsl */ `
uniform mat4 uPrMatrix;
varying vec4 vPrUv;
`;

const VERTEX_UV = /* glsl */ `
vec4 prWorld = vec4( transformed, 1.0 );
#ifdef USE_INSTANCING
	prWorld = instanceMatrix * prWorld;
#endif
vPrUv = uPrMatrix * ( modelMatrix * prWorld );
`;

const FRAGMENT_HEADER = /* glsl */ `
uniform sampler2D uPrMap;
uniform float uPrActive;
uniform float uPrMaxLod;
uniform float uPrStrength;
uniform float uPrDistortion;
uniform float uPrMirror;
varying vec4 vPrUv;
`;

/**
 * Runs before `lights_fragment_end`, where three.js hands `radiance` and
 * `clearcoatRadiance` to the indirect specular BRDF. Rough surfaces read a
 * blurrier mip; alpha 0 (nothing reflected) keeps the environment radiance.
 */
const FRAGMENT_MIX = /* glsl */ `
vec4 prMirror = vec4( 0.0 );
#if defined( RE_IndirectSpecular )
	if ( uPrActive > 0.5 && uPrStrength > 0.0 ) {
		vec2 prUv = vPrUv.xy / vPrUv.w + ( normal.xy - nonPerturbedNormal.xy ) * uPrDistortion;
		float prLod = clamp( material.roughness, 0.0, 1.0 ) * uPrMaxLod * 0.85;
		vec4 prSample = textureLod( uPrMap, prUv, prLod );
		radiance = mix( radiance, prSample.rgb, prSample.a * uPrStrength );
		prMirror = prSample;
		#ifdef USE_CLEARCOAT
			float prCoatLod = clamp( material.clearcoatRoughness, 0.0, 1.0 ) * uPrMaxLod * 0.85;
			vec4 prCoat = textureLod( uPrMap, prUv, prCoatLod );
			clearcoatRadiance = mix( clearcoatRadiance, prCoat.rgb, prCoat.a * uPrStrength );
		#endif
	}
#endif
#include <lights_fragment_end>
`;

/** Runs on the final linear colour, before alpha and tone mapping. */
const FRAGMENT_MIRROR = /* glsl */ `
outgoingLight = mix( outgoingLight, prMirror.rgb, prMirror.a * uPrMirror );
#include <opaque_fragment>
`;

export interface ShaderSourceLike {
  vertexShader: string;
  fragmentShader: string;
  uniforms: Record<string, { value: unknown }>;
}

export interface PlanarMaterialUniforms {
  readonly uPrStrength: { value: number };
  readonly uPrDistortion: { value: number };
  readonly uPrMirror: { value: number };
}

export function createPlanarMaterialUniforms(
  options: PlanarSurfaceOptions,
): PlanarMaterialUniforms {
  return {
    uPrStrength: { value: options.strength },
    uPrDistortion: { value: options.distortion },
    uPrMirror: { value: options.mirror ?? 0 },
  };
}

/**
 * Pure string transform (testable without a GL context). Only physically based
 * materials define `RE_IndirectSpecular`; on others the mix compiles away.
 */
export function patchPlanarReflection(
  shader: ShaderSourceLike,
  shared: PlanarReflectionUniforms,
  own: PlanarMaterialUniforms,
): void {
  Object.assign(shader.uniforms, shared, own);
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', `#include <common>\n${VERTEX_HEADER}`)
    .replace('#include <project_vertex>', `#include <project_vertex>\n${VERTEX_UV}`);
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <common>', `#include <common>\n${FRAGMENT_HEADER}`)
    .replace('#include <lights_fragment_end>', FRAGMENT_MIX)
    .replace('#include <opaque_fragment>', FRAGMENT_MIRROR);
}

/**
 * Adds the planar sample to a material, keeping any `onBeforeCompile` it
 * already has (the water patch runs first). Returns the material uniforms so
 * the owner can change the strength without a recompile.
 */
export function applyPlanarReflection(
  material: THREE.Material,
  shared: PlanarReflectionUniforms,
  options: PlanarSurfaceOptions,
): PlanarMaterialUniforms {
  const own = createPlanarMaterialUniforms(options);
  const previous = material.onBeforeCompile.bind(material);
  const previousKey = material.customProgramCacheKey.bind(material);
  material.onBeforeCompile = (shader, renderer) => {
    previous(shader, renderer);
    patchPlanarReflection(shader, shared, own);
  };
  material.customProgramCacheKey = () => `${previousKey()}|${PLANAR_CACHE_KEY}`;
  setNodePatch(material, 'planar', { shared, own });
  material.needsUpdate = true;
  return own;
}

/** Extents of the reflection camera in its own view space. */
export interface ViewRect {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
}

const NDC_CORNERS: readonly [number, number][] = [
  [-1, -1],
  [1, -1],
  [1, 1],
  [-1, 1],
];

/**
 * Intersects the main camera's view rays through the four screen corners with
 * the plane. Returns false when a ray is parallel or points away (the camera
 * looks above the horizon), in which case the caller uses the surface alone.
 */
export function visiblePlaneQuad(
  camera: THREE.Camera,
  height: number,
  out: THREE.Vector3[],
  scratch: { near: THREE.Vector3; far: THREE.Vector3 },
): boolean {
  const { near, far } = scratch;
  for (let i = 0; i < 4; i++) {
    const [x, y] = NDC_CORNERS[i]!;
    near.set(x, y, -1).unproject(camera);
    far.set(x, y, 1).unproject(camera);
    const dy = far.y - near.y;
    if (Math.abs(dy) < 1e-6) return false;
    const t = (height - near.y) / dy;
    if (t < 0 || t > 1) return false;
    out[i]!.copy(near).lerp(far, t);
  }
  return true;
}

/** Grows `rect` by the view-space projection of `point`. */
function includePoint(rect: ViewRect, point: THREE.Vector3, viewInverse: THREE.Matrix4): void {
  point.applyMatrix4(viewInverse);
  rect.minX = Math.min(rect.minX, point.x);
  rect.maxX = Math.max(rect.maxX, point.x);
  rect.minY = Math.min(rect.minY, point.y);
  rect.maxY = Math.max(rect.maxY, point.y);
}

export function emptyRect(rect: ViewRect): ViewRect {
  rect.minX = Infinity;
  rect.maxX = -Infinity;
  rect.minY = Infinity;
  rect.maxY = -Infinity;
  return rect;
}

/**
 * Mirrors `source` across the horizontal plane `y = height` into `target`:
 * position, look target and up are reflected and the camera keeps a proper
 * (right-handed) orientation. Projection parameters are copied.
 */
const sourcePosition = new THREE.Vector3();

export function mirrorCamera(
  source: THREE.Camera,
  target: THREE.OrthographicCamera,
  height: number,
  scratch: THREE.Vector3,
): void {
  source.updateMatrixWorld();
  target.position.setFromMatrixPosition(source.matrixWorld);
  target.position.y = 2 * height - target.position.y;
  // Look target one unit ahead of the source, reflected.
  scratch.set(0, 0, -1).transformDirection(source.matrixWorld);
  scratch.add(sourcePosition.setFromMatrixPosition(source.matrixWorld));
  scratch.y = 2 * height - scratch.y;
  target.up.set(0, 1, 0).transformDirection(source.matrixWorld);
  target.up.y = -target.up.y;
  target.lookAt(scratch);
  target.updateMatrixWorld();
  target.layers.mask = source.layers.mask;
}

const clipPlane = new THREE.Plane();
const UP = new THREE.Vector3(0, 1, 0);
const clipVector = new THREE.Vector4();
const cornerVector = new THREE.Vector4();
const inverseProjection = new THREE.Matrix4();

/**
 * Replaces the near plane of `projection` with `plane` (given in the camera's
 * view space) using Lengyel's oblique frustum. Works for any invertible
 * projection, orthographic included. Points on the positive side stay visible.
 *
 * WebGL clips depth to [-1, 1]; WebGPU clips to [0, 1]. The far corner keeps
 * its depth in both cases, so only the row-3 formula differs.
 */
export function applyObliqueClip(
  projection: THREE.Matrix4,
  plane: THREE.Plane,
  coordinateSystem: THREE.CoordinateSystem = THREE.WebGLCoordinateSystem,
): void {
  clipVector.set(plane.normal.x, plane.normal.y, plane.normal.z, plane.constant);
  inverseProjection.copy(projection).invert();
  cornerVector
    .set(Math.sign(clipVector.x), Math.sign(clipVector.y), 1, 1)
    .applyMatrix4(inverseProjection);
  const e = projection.elements;
  if (coordinateSystem === THREE.WebGPUCoordinateSystem) {
    clipVector.multiplyScalar(1 / clipVector.dot(cornerVector));
    e[2] = clipVector.x;
    e[6] = clipVector.y;
    e[10] = clipVector.z;
    e[14] = clipVector.w;
    return;
  }
  clipVector.multiplyScalar(2 / clipVector.dot(cornerVector));
  e[2] = clipVector.x - e[3]!;
  e[6] = clipVector.y - e[7]!;
  e[10] = clipVector.z - e[11]!;
  e[14] = clipVector.w - e[15]!;
}

/** Depth range of a renderer; `WebGLRenderer` and `WebGPURenderer` both expose it. */
export function rendererCoordinateSystem(renderer: unknown): THREE.CoordinateSystem {
  const value = (renderer as { coordinateSystem?: THREE.CoordinateSystem }).coordinateSystem;
  return value === THREE.WebGPUCoordinateSystem ? value : THREE.WebGLCoordinateSystem;
}

export interface PlanarReflectorOptions {
  /** World height of the reflecting plane. */
  readonly height: number;
  /** World bounds of every surface that samples this reflector. */
  readonly bounds: THREE.Box3;
  /** Longest side of the target in pixels. */
  readonly size: number;
  readonly uniforms: PlanarReflectionUniforms;
}

/** Margin around the surface so normal distortion never samples outside the target. */
const FIT_MARGIN = 0.06;
/** Keeps the surface itself out of the clipped volume. */
const CLIP_BIAS = 0.003;
const MIN_SIDE = 64;

const BIAS_MATRIX = new THREE.Matrix4().set(
  0.5,
  0,
  0,
  0.5,
  0,
  0.5,
  0,
  0.5,
  0,
  0,
  0.5,
  0.5,
  0,
  0,
  0,
  1,
);

/** Quantised target side so panning the camera does not reallocate every frame. */
export function targetDimensions(rect: ViewRect, size: number): [number, number] {
  const width = rect.maxX - rect.minX;
  const height = rect.maxY - rect.minY;
  if (!(width > 0) || !(height > 0)) return [size, size];
  const quantise = (side: number) =>
    Math.min(size, Math.max(MIN_SIDE, Math.round(side / MIN_SIDE) * MIN_SIDE));
  return width >= height
    ? [size, quantise((size * height) / width)]
    : [quantise((size * width) / height), size];
}

export class PlanarReflector {
  readonly uniforms: PlanarReflectionUniforms;
  readonly target: THREE.WebGLRenderTarget;
  readonly camera = new THREE.OrthographicCamera();
  private readonly height: number;
  private readonly bounds: THREE.Box3;
  private readonly size: number;
  private readonly corners = Array.from({ length: 8 }, () => new THREE.Vector3());
  private readonly quad = Array.from({ length: 4 }, () => new THREE.Vector3());
  private readonly scratch = { near: new THREE.Vector3(), far: new THREE.Vector3() };
  private readonly lookScratch = new THREE.Vector3();
  private readonly surfaceRect = emptyRect({ minX: 0, maxX: 0, minY: 0, maxY: 0 });
  private readonly visibleRect = emptyRect({ minX: 0, maxX: 0, minY: 0, maxY: 0 });
  private readonly clearColor = new THREE.Color();
  private readonly fitted = emptyRect({ minX: 0, maxX: 0, minY: 0, maxY: 0 });
  private readonly previousVisible: boolean[] = [];
  private disposed = false;

  constructor(options: PlanarReflectorOptions) {
    this.height = options.height;
    this.bounds = options.bounds.clone();
    this.size = Math.max(MIN_SIDE, Math.floor(options.size));
    this.uniforms = options.uniforms;
    this.target = new THREE.WebGLRenderTarget(this.size, this.size, {
      type: THREE.HalfFloatType,
      generateMipmaps: true,
      minFilter: THREE.LinearMipmapLinearFilter,
      magFilter: THREE.LinearFilter,
      depthBuffer: true,
    });
    this.target.texture.name = 'planar-reflection';
  }

  /**
   * Fits the mirrored camera to the visible part of the surface. Returns false
   * when nothing of the surface is on screen or the camera is below the plane.
   */
  fit(
    camera: THREE.Camera,
    coordinateSystem: THREE.CoordinateSystem = THREE.WebGLCoordinateSystem,
  ): boolean {
    camera.updateMatrixWorld();
    const cameraY = this.lookScratch.setFromMatrixPosition(camera.matrixWorld).y;
    if (cameraY <= this.height + CLIP_BIAS) return false;

    mirrorCamera(camera, this.camera, this.height, this.lookScratch);
    const viewInverse = this.camera.matrixWorldInverse;

    const { min, max } = this.bounds;
    emptyRect(this.surfaceRect);
    for (let i = 0; i < 8; i++) {
      const corner = this.corners[i]!.set(
        i & 1 ? max.x : min.x,
        i & 2 ? max.y : min.y,
        i & 4 ? max.z : min.z,
      );
      includePoint(this.surfaceRect, corner, viewInverse);
    }

    const rect = this.surfaceRect;
    if (visiblePlaneQuad(camera, this.height, this.quad, this.scratch)) {
      emptyRect(this.visibleRect);
      for (const point of this.quad) includePoint(this.visibleRect, point, viewInverse);
      rect.minX = Math.max(rect.minX, this.visibleRect.minX);
      rect.maxX = Math.min(rect.maxX, this.visibleRect.maxX);
      rect.minY = Math.max(rect.minY, this.visibleRect.minY);
      rect.maxY = Math.min(rect.maxY, this.visibleRect.maxY);
    }
    if (!(rect.maxX > rect.minX) || !(rect.maxY > rect.minY)) return false;

    const padX = (rect.maxX - rect.minX) * FIT_MARGIN;
    const padY = (rect.maxY - rect.minY) * FIT_MARGIN;
    const mirror = this.camera;
    mirror.left = rect.minX - padX;
    mirror.right = rect.maxX + padX;
    mirror.bottom = rect.minY - padY;
    mirror.top = rect.maxY + padY;
    mirror.zoom = 1;
    if (camera instanceof THREE.OrthographicCamera || camera instanceof THREE.PerspectiveCamera) {
      mirror.near = camera.near;
      mirror.far = camera.far;
    }
    // A renderer re-projects a camera whose depth range differs from its own,
    // which would drop the oblique clip; match it before building the matrix.
    mirror.coordinateSystem = coordinateSystem;
    mirror.updateProjectionMatrix();

    clipPlane.set(UP, -(this.height + CLIP_BIAS));
    clipPlane.applyMatrix4(viewInverse);
    applyObliqueClip(mirror.projectionMatrix, clipPlane, coordinateSystem);
    mirror.projectionMatrixInverse.copy(mirror.projectionMatrix).invert();
    return true;
  }

  /**
   * Renders the reflection. `hidden` materials (the reflecting surfaces) are
   * skipped for this render only. Returns false when nothing was rendered.
   */
  update(
    renderer: THREE.WebGLRenderer,
    scene: THREE.Scene,
    camera: THREE.Camera,
    hidden: readonly THREE.Material[],
  ): boolean {
    if (this.disposed) return false;
    const coordinateSystem = rendererCoordinateSystem(renderer);
    if (!this.fit(camera, coordinateSystem)) return false;

    const fitted = this.fitted;
    fitted.minX = this.camera.left;
    fitted.maxX = this.camera.right;
    fitted.minY = this.camera.bottom;
    fitted.maxY = this.camera.top;
    const [width, height] = targetDimensions(fitted, this.size);
    if (this.target.width !== width || this.target.height !== height) {
      this.target.setSize(width, height);
    }

    const previousTarget = renderer.getRenderTarget();
    const previousShadowUpdate = renderer.shadowMap.autoUpdate;
    const previousBackground = scene.background;
    const previousAlpha = renderer.getClearAlpha();
    renderer.getClearColor(this.clearColor);
    const previousVisible = this.previousVisible;
    previousVisible.length = hidden.length;
    for (let i = 0; i < hidden.length; i++) previousVisible[i] = hidden[i]!.visible;

    try {
      for (const material of hidden) material.visible = false;
      renderer.shadowMap.autoUpdate = false;
      // Sky: alpha 0 lets the shader keep the environment reflection there.
      scene.background = null;
      renderer.setRenderTarget(this.target);
      renderer.setClearColor(0x000000, 0);
      renderer.clear(true, true, false);
      renderer.render(scene, this.camera);
    } finally {
      for (let i = 0; i < hidden.length; i++) hidden[i]!.visible = previousVisible[i] ?? true;
      scene.background = previousBackground;
      renderer.shadowMap.autoUpdate = previousShadowUpdate;
      renderer.setClearColor(this.clearColor, previousAlpha);
      renderer.setRenderTarget(previousTarget);
    }

    this.uniforms.uPrMatrix.value
      .copy(BIAS_MATRIX)
      .multiply(this.camera.projectionMatrix)
      .multiply(this.camera.matrixWorldInverse);
    this.uniforms.uPrMap.value = this.target.texture;
    this.uniforms.uPrMaxLod.value = Math.floor(Math.log2(Math.max(width, height)));
    this.uniforms.uPrActive.value = 1;
    return true;
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.uniforms.uPrActive.value = 0;
    if (this.uniforms.uPrMap.value === this.target.texture) this.uniforms.uPrMap.value = null;
    this.target.dispose();
  }

  get isDisposed(): boolean {
    return this.disposed;
  }
}
