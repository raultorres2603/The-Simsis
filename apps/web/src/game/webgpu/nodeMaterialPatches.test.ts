import * as THREE from 'three/webgpu';
import { TBNViewMatrix, vec3 } from 'three/tsl';
import { describe, expect, it, vi } from 'vitest';
import { applyLeafSurface } from '../scene/foliageSurface/leafSurface';
import { createWaterClock, createWaterMaterial } from '../scene/waterSurface';
import {
  applyPlanarReflection,
  createPlanarReflectionUniforms,
} from '../scene/reflections/planarReflection';
import { applyBuildingSurface } from '../scene/buildingSurface';
import { applyGlassSurface } from '../scene/glassSurface';
import { tintNativeHair } from '../scene/characterTint';
import { getNodePatches } from '../scene/nodePatches';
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

/** Calls `visit` once for every node reachable from `root`. */
function visitGraph(root: THREE.Node, visit: (node: THREE.Node) => void): void {
  const seen = new Set<THREE.Node>();
  const stack = [root];
  while (stack.length > 0) {
    const node = stack.pop()!;
    if (seen.has(node)) continue;
    seen.add(node);
    visit(node);
    for (const child of node.getChildren()) stack.push(child);
  }
}

/** True when `target` is reachable from `root` through the node graph. */
function graphContains(root: THREE.Node, target: THREE.Node): boolean {
  let found = false;
  visitGraph(root, (node) => (found ||= node === target));
  return found;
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

  it('mixes the mirror without a branch, which would write the lighting of a floor twice', () => {
    const lit = vec3(0.2, 0.4, 0.6);
    const setupLighting = vi
      .spyOn(THREE.NodeMaterial.prototype, 'setupLighting')
      .mockReturnValue(lit);
    const floor = new THREE.MeshStandardMaterial();
    applyPlanarReflection(floor, createPlanarReflectionUniforms(), {
      strength: 0.4,
      distortion: 0.03,
    });
    const converted = fakeRenderer().fromMaterial(floor) as THREE.MeshStandardNodeMaterial;
    const mixed = converted.setupLighting({} as THREE.NodeBuilder) as THREE.Node;
    setupLighting.mockRestore();

    const branchesWithLight: THREE.Node[] = [];
    visitGraph(mixed, (node) => {
      if (node.type === 'ConditionalNode' && graphContains(node, lit)) branchesWithLight.push(node);
    });
    expect(graphContains(mixed, lit)).toBe(true);
    expect(branchesWithLight).toEqual([]);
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

  describe('static surface ports', () => {
    it('gives building surfaces world-UV colour, roughness and normal nodes', () => {
      const library = fakeRenderer();
      const wall = new THREE.MeshStandardMaterial({
        map: new THREE.Texture(),
        roughnessMap: new THREE.Texture(),
        normalMap: new THREE.Texture(),
      });
      applyBuildingSurface(wall, { kind: 'wall', level: 2 });
      expect(getNodePatches(wall)?.building).toEqual({ kind: 'wall', level: 2 });
      const converted = library.fromMaterial(wall) as THREE.MeshStandardNodeMaterial;
      expect(converted.colorNode).not.toBeNull();
      expect(converted.roughnessNode).not.toBeNull();
      expect(converted.normalNode).not.toBeNull();
    });

    it('keeps the authored normal on building surfaces without a normal map', () => {
      const library = fakeRenderer();
      const roof = new THREE.MeshStandardMaterial({ map: new THREE.Texture() });
      applyBuildingSurface(roof, { kind: 'roof', level: 0 });
      const converted = library.fromMaterial(roof) as THREE.MeshStandardNodeMaterial;
      expect(converted.colorNode).not.toBeNull();
      expect(converted.normalNode).toBeNull();
    });

    it('gives glass its own output stage with the shared sky colour', () => {
      const library = fakeRenderer();
      const glass = new THREE.MeshStandardMaterial({ opacity: 0.4 });
      const sky = applyGlassSurface(glass, { transparent: true, sky: '#8fb8de' });
      expect(getNodePatches(glass)?.glass?.sky).toBe(sky);
      const converted = library.fromMaterial(glass) as THREE.MeshStandardNodeMaterial;
      expect(Object.hasOwn(converted, 'setupOutput')).toBe(true);
      expect(converted.premultipliedAlpha).toBe(true);
    });

    it('gives tinted hair a luminance-shaded colour node with the authored coverage', () => {
      const library = fakeRenderer();
      const hair = new THREE.MeshStandardMaterial({ map: new THREE.Texture() });
      tintNativeHair(hair, '#6b4226');
      expect(getNodePatches(hair)?.hair?.map).toBe(hair.map);
      const converted = library.fromMaterial(hair) as THREE.MeshStandardNodeMaterial;
      expect(converted.colorNode).not.toBeNull();
      expect(converted.alphaTest).toBe(0.47);
    });

    it('covers foliage in the leaf mat, with holes where the gaps are', () => {
      const library = fakeRenderer();
      const hedge = new THREE.MeshStandardMaterial({ map: new THREE.Texture() });
      applyLeafSurface(hedge);
      const converted = library.fromMaterial(hedge) as THREE.MeshStandardNodeMaterial;
      expect(converted.colorNode).not.toBeNull();
      expect(converted.normalNode).not.toBeNull();
      expect(converted.alphaTest).toBe(0.5);
    });

    it('registers no hair port when the hair has no texture', () => {
      const hair = new THREE.MeshStandardMaterial();
      tintNativeHair(hair, '#6b4226');
      expect(getNodePatches(hair)?.hair).toBeUndefined();
    });

    it('builds water and reflection surfaces per mesh, so their own uniforms are never shared', () => {
      const library = fakeRenderer();
      const floor = new THREE.MeshStandardMaterial();
      applyPlanarReflection(floor, createPlanarReflectionUniforms(), {
        strength: 0.4,
        distortion: 0.03,
      });
      const water = createWaterMaterial({
        level: 1,
        normalMap: new THREE.Texture(),
        time: createWaterClock(),
        pool: POOL,
      });
      for (const material of [floor, water]) {
        const converted = library.fromMaterial(material) as THREE.NodeMaterial;
        const builder = { objectSpecific: false };
        // Only the flag matters here; the real build needs a GPU context.
        try {
          converted.setup(builder as unknown as THREE.NodeBuilder);
        } catch {
          // expected without a renderer
        }
        expect(builder.objectSpecific).toBe(true);
      }
      const wall = new THREE.MeshStandardMaterial();
      applyBuildingSurface(wall, { kind: 'wall', level: 0 });
      expect(Object.hasOwn(library.fromMaterial(wall)!, 'setup')).toBe(false);
    });

    it('does not mark static ports node-driven, so three skips per-draw refreshes', () => {
      const library = fakeRenderer();
      const wall = new THREE.MeshStandardMaterial({ map: new THREE.Texture() });
      applyBuildingSurface(wall, { kind: 'wall', level: 1 });
      const glass = new THREE.MeshStandardMaterial();
      applyGlassSurface(glass, { transparent: false, sky: null });
      library.fromMaterial(wall);
      library.fromMaterial(glass);
      for (const material of [wall, glass]) {
        const nodes = Object.values(material).filter(
          (value) => (value as { isNode?: boolean } | null)?.isNode === true,
        );
        expect(nodes).toEqual([]);
      }
    });
  });

  it('samples the reflection top-down, so it is not upside down', () => {
    const lighting = vi
      .spyOn(THREE.NodeMaterial.prototype, 'setupLighting')
      .mockReturnValue(vec3(0) as unknown as THREE.Node<'vec3'>);
    const library = fakeRenderer();
    const floor = new THREE.MeshStandardMaterial();
    applyPlanarReflection(floor, createPlanarReflectionUniforms(), {
      strength: 0.4,
      distortion: 0.03,
    });
    const converted = library.fromMaterial(floor) as THREE.MeshStandardNodeMaterial;
    const outgoing = converted.setupLighting({} as unknown as THREE.NodeBuilder);
    lighting.mockRestore();

    type Sample = THREE.Node & { isTextureNode?: true; uvNode?: { nodes?: unknown[] } | null };
    const samples: Sample[] = [];
    visitGraph(outgoing as unknown as THREE.Node, (node) => {
      const sample = node as Sample;
      if (sample.isTextureNode && sample.uvNode?.nodes) samples.push(sample);
    });
    expect(samples.length).toBeGreaterThan(0);
    for (const sample of samples) {
      const v = sample.uvNode!.nodes![1] as { op: string; aNode: { value: number } };
      expect(v.op).toBe('-');
      expect(v.aNode.value).toBe(1);
    }
  });
});
