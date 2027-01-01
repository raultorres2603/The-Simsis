/**
 * The one place that changes the shader of a material, for both renderers.
 *
 * WebGL takes a GLSL patch in `onBeforeCompile`. `WebGPURenderer` converts classic materials to node
 * materials and ignores that patch without a word, so `patchShader` also asks for a descriptor:
 * plain data and the shared uniform holders. `webgpu/nodeMaterialPatches.ts` builds equivalent TSL
 * nodes from it when it converts the material. A test fails when a shader is changed anywhere else.
 *
 * This module has no node imports, so who plays with WebGL does not download them.
 */
import type * as THREE from 'three';
import type {
  PlanarMaterialUniforms,
  PlanarReflectionUniforms,
} from './reflections/planarReflection';
import type { BuildingSurfaceOptions } from './buildingSurface';
import type { GlassSurfaceOptions } from './glassSurface';
import type { SubsurfaceLook } from './subsurface';
import type { WaterClock, WaterSurfaceLevel, WaterUniforms } from './waterSurface';

export interface WaterNodePatch {
  readonly level: WaterSurfaceLevel;
  readonly uniforms: WaterUniforms;
  readonly normalMap: THREE.Texture;
}

export interface PlanarNodePatch {
  readonly shared: PlanarReflectionUniforms;
  readonly own: PlanarMaterialUniforms;
}

export interface GlassNodePatch {
  readonly options: GlassSurfaceOptions;
  readonly sky: { value: THREE.Color };
}

/** Authored hair texture: luminance shades the dye, alpha keeps the cutout. */
export interface HairNodePatch {
  readonly map: THREE.Texture;
}

/** Mat of leaves laid in metres; `uLfTile` is mats per metre. */
export interface LeavesNodePatch {
  readonly uLfMat: { value: THREE.Texture };
  readonly uLfTile: { value: number };
}

export interface NodePatches {
  water?: WaterNodePatch;
  planar?: PlanarNodePatch;
  glass?: GlassNodePatch;
  building?: BuildingSurfaceOptions;
  hair?: HairNodePatch;
  leaves?: LeavesNodePatch;
  /** Light that goes in and comes out next to it: skin and leaves. */
  subsurface?: SubsurfaceLook;
  /** Loose leaves on cards: both faces keep the normal of the geometry. */
  leafCard?: true;
  /** Falling water with gaps that run along it. */
  spray?: { readonly time: WaterClock };
}

const registry = new WeakMap<THREE.Material, NodePatches>();

export interface ShaderPatch {
  /** Materials with the same key share a program. */
  readonly key: string;
  /** The change for WebGL. */
  readonly glsl: THREE.Material['onBeforeCompile'];
  /** The same change for WebGPU. */
  readonly nodes: NodePatches;
  /** Keeps the patch the material already has, which runs first. */
  readonly isAddition?: boolean;
}

/** Changes the shader of a material that the caller owns. */
export function patchShader(
  material: THREE.Material,
  { key, glsl, nodes, isAddition = false }: ShaderPatch,
): void {
  if (isAddition) {
    const previous = material.onBeforeCompile.bind(material);
    const previousKey = material.customProgramCacheKey.bind(material);
    material.onBeforeCompile = (shader, renderer) => {
      previous(shader, renderer);
      glsl(shader, renderer);
    };
    material.customProgramCacheKey = () => `${previousKey()}|${key}`;
  } else {
    material.onBeforeCompile = glsl;
    material.customProgramCacheKey = () => key;
  }
  registry.set(material, { ...(isAddition ? registry.get(material) : null), ...nodes });
  material.needsUpdate = true;
}

export function getNodePatches(material: THREE.Material): Readonly<NodePatches> | undefined {
  return registry.get(material);
}
