import * as THREE from 'three/webgpu';
import { TBNViewMatrix } from 'three/tsl';
import { describe, expect, it } from 'vitest';
import { createWaterClock, createWaterMaterial } from '../scene/waterSurface';
import {
  applyPlanarReflection,
  createPlanarReflectionUniforms,
} from '../scene/reflections/planarReflection';
import { installNodeMaterialPatches, liveTexture } from './nodeMaterialPatches';

const POOL = { radius: 3, rippleOrigin: 2, rippleStrength: 0.3 } as const;

/** Stands in for `renderer.library`: converts like three's NodeLibrary does. */
function fakeRenderer() {
  const library = {
    fromMaterial(material: THREE.Material): THREE.Material | null {
      if ((material as { isNodeMaterial?: boolean }).isNodeMaterial) return material;
      if (!(material instanceof THREE.MeshStandardMaterial)) return null;
      const converted = new THREE.MeshStandardNodeMaterial();
      converted.copy(material);
      return converted;
    },
  };
  installNodeMaterialPatches({ library } as unknown as THREE.WebGPURenderer);
  return library;
}

/** True when `target` is reachable from `root` through the node graph. */
function graphContains(root: THREE.Node, target: THREE.Node): boolean {
  const seen = new Set<THREE.Node>();
  const stack = [root];
  while (stack.length > 0) {
    const node = stack.pop()!;
    if (node === target) return true;
    if (seen.has(node)) continue;
    seen.add(node);
    for (const child of node.getChildren()) stack.push(child);
  }
  return false;
}

describe('WebGPU node material patches', () => {
  it('gives converted water materials the water normal, colour, alpha and emissive nodes', () => {
    const library = fakeRenderer();
    const water = createWaterMaterial({
      level: 3,
      normalMap: new THREE.Texture(),
      time: createWaterClock(),
      pool: POOL,
    });
    const converted = library.fromMaterial(water) as THREE.MeshStandardNodeMaterial;
    expect(converted).not.toBe(water);
    expect(converted.normalNode).not.toBeNull();
    expect(converted.colorNode).not.toBeNull();
    expect(converted.opacityNode).not.toBeNull();
    expect(converted.emissiveNode).not.toBeNull();
  });

  it('bends water normals in the surface tangent frame, not the local axes', () => {
    // The mall pool is a box top facing local +Y, the fountain a disc in local
    // XY; only the UV-derived frame (GLSL `tbn`) is right for both.
    const library = fakeRenderer();
    const water = createWaterMaterial({
      level: 2,
      normalMap: new THREE.Texture(),
      time: createWaterClock(),
      pool: POOL,
    });
    const converted = library.fromMaterial(water) as THREE.MeshStandardNodeMaterial;
    expect(graphContains(converted.normalNode!, TBNViewMatrix)).toBe(true);
  });

  it('wraps the lighting hooks of planar reflection surfaces', () => {
    const library = fakeRenderer();
    const floor = new THREE.MeshStandardMaterial();
    applyPlanarReflection(floor, createPlanarReflectionUniforms(), {
      strength: 0.4,
      distortion: 0.03,
    });
    const converted = library.fromMaterial(floor) as THREE.MeshStandardNodeMaterial;
    expect(Object.hasOwn(converted, 'setupLightingModel')).toBe(true);
    expect(Object.hasOwn(converted, 'setupLighting')).toBe(true);
    expect(converted.normalNode).toBeNull();
  });

  it('marks scene water materials as node-driven so three re-uploads the water time', () => {
    const library = fakeRenderer();
    const water = createWaterMaterial({
      level: 2,
      normalMap: new THREE.Texture(),
      time: createWaterClock(),
      pool: POOL,
    });
    library.fromMaterial(water);
    expect((water as unknown as { waterSurfaceNode?: THREE.Node }).waterSurfaceNode?.isNode).toBe(
      true,
    );
  });

  it('marks the scene material as node-driven so three re-validates the reflection binding', () => {
    // three judges per-render binding refresh on the material the scene holds;
    // without a node on it, a resized (destroyed) reflection target stays bound.
    const library = fakeRenderer();
    const floor = new THREE.MeshStandardMaterial();
    applyPlanarReflection(floor, createPlanarReflectionUniforms(), {
      strength: 0.4,
      distortion: 0.03,
    });
    library.fromMaterial(floor);
    const marker = (floor as unknown as Record<string, { isNode?: boolean }>).planarReflectionNode;
    expect(marker?.isNode).toBe(true);
  });

  it('leaves materials without a descriptor untouched', () => {
    const library = fakeRenderer();
    const converted = library.fromMaterial(
      new THREE.MeshStandardMaterial(),
    ) as THREE.MeshStandardNodeMaterial;
    expect(Object.hasOwn(converted, 'setupLighting')).toBe(false);
    expect(converted.colorNode).toBeNull();
  });

  it('resolves a live texture, and every sampled copy of it, from the current source', () => {
    let current = new THREE.Texture();
    const node = liveTexture(() => current);
    const sampled = node.sample(THREE.TSL.vec2(0.5, 0.5)).level(THREE.TSL.float(1));
    expect(node.value).toBe(current);
    current = new THREE.Texture();
    expect(node.value).toBe(current);
    expect(sampled.value).toBe(current);
  });
});
