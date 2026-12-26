/**
 * Renderer-neutral descriptors for custom material shading.
 *
 * WebGL applies the water, planar-reflection, glass, building-surface and
 * native-hair shading through `onBeforeCompile` GLSL patches. `WebGPURenderer` converts classic materials
 * to node materials and ignores those patches, so each patched material also
 * records what it needs here: plain data and the shared uniform holders. The
 * opt-in WebGPU renderer (`webgpu/nodeMaterialPatches.ts`) builds equivalent
 * TSL nodes from these descriptors when it converts the material. This module
 * has no node imports, so the default WebGL bundle does not change.
 */
import type * as THREE from 'three';
import type {
  PlanarMaterialUniforms,
  PlanarReflectionUniforms,
} from './reflections/planarReflection';
import type { BuildingSurfaceOptions } from './buildingSurface';
import type { GlassSurfaceOptions } from './glassSurface';
import type { WaterSurfaceLevel, WaterUniforms } from './waterSurface';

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
}

const registry = new WeakMap<THREE.Material, NodePatches>();

export function setNodePatch<K extends keyof NodePatches>(
  material: THREE.Material,
  key: K,
  patch: NonNullable<NodePatches[K]>,
): void {
  const patches = registry.get(material) ?? {};
  patches[key] = patch;
  registry.set(material, patches);
}

export function getNodePatches(material: THREE.Material): Readonly<NodePatches> | undefined {
  return registry.get(material);
}
