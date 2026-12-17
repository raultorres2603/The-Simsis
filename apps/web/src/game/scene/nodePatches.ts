/**
 * Renderer-neutral descriptors for custom material shading.
 *
 * WebGL applies the water and planar-reflection shading through
 * `onBeforeCompile` GLSL patches. `WebGPURenderer` converts classic materials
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

export interface NodePatches {
  water?: WaterNodePatch;
  planar?: PlanarNodePatch;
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
