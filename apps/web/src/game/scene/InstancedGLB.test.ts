import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { buildResources } from './InstancedGLB';
import { HIDDEN_CANOPY_MATERIALS, type GLBModelKey } from './glbModels';

/**
 * TASK-024 section 4.5 item 4 / AC-05: the hidden canopy skip is static and
 * leaks nothing. A hidden material name must yield zero batches, zero material
 * clones, and zero depth materials; a visible name must yield exactly one
 * batch per (geometry, material, role).
 */

function sourceMesh(
  materialName: string,
  options: {
    mask?: boolean;
    geometry?: THREE.BufferGeometry;
    material?: THREE.MeshStandardMaterial;
  } = {},
): THREE.Mesh {
  const geometry = options.geometry ?? new THREE.PlaneGeometry(1, 1);
  const material = options.material ?? new THREE.MeshStandardMaterial({ name: materialName });
  if (options.mask) {
    material.alphaTest = 0.5;
    material.transparent = false;
  }
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = `${materialName}-mesh`;
  return mesh;
}

function sceneOf(...meshes: THREE.Mesh[]): THREE.Scene {
  const scene = new THREE.Scene();
  for (const mesh of meshes) scene.add(mesh);
  return scene;
}

function batchesFor(
  model: GLBModelKey,
  meshes: THREE.Mesh[],
  capacity: { green: number; pink: number } = { green: 4, pink: 0 },
) {
  return buildResources(model, sceneOf(...meshes), capacity);
}

describe('TASK-024 hidden canopy batches (section 4.5 / AC-05)', () => {
  it('creates zero batches, clones, and depth materials for hidden canopy materials', () => {
    const oak = sourceMesh('oak');
    const leaf = sourceMesh('leaf');
    const stone = sourceMesh('stone');
    const resources = batchesFor('oliveTree', [oak, leaf, stone]);

    expect(resources.batches).toHaveLength(1);
    expect(resources.batches[0]?.key).toContain(oak.geometry.uuid);
    const batchGeometries = resources.batches.map((batch) => batch.geometry.uuid);
    expect(batchGeometries).not.toContain(leaf.geometry.uuid);
    expect(batchGeometries).not.toContain(stone.geometry.uuid);
    expect(resources.materials).toHaveLength(1);
    expect(resources.materials[0]?.name).toBe('oak::bark');
    expect(resources.depthMaterials).toHaveLength(0);

    // An all-hidden source creates nothing at all.
    const hiddenOnly = batchesFor('oliveTree', [sourceMesh('leaf'), sourceMesh('stone')]);
    expect(hiddenOnly.batches).toHaveLength(0);
    expect(hiddenOnly.materials).toHaveLength(0);
    expect(hiddenOnly.depthMaterials).toHaveLength(0);
  });

  it('applies the same zero-batch rule to the fig canopy and the shrub foliage', () => {
    const figOak = sourceMesh('oak');
    const figLeaf = sourceMesh('leaf');
    const fig = batchesFor('figTree', [figOak, figLeaf], { green: 3, pink: 0 });
    expect(fig.batches).toHaveLength(1);
    expect(fig.batches[0]?.key).toContain(figOak.geometry.uuid);
    expect(fig.materials.map((material) => material.name)).toEqual(['oak::bark']);

    const charcoal = sourceMesh('charcoal');
    const grass = sourceMesh('grass');
    const shrub = batchesFor('shrubClump', [grass, charcoal], { green: 6, pink: 1 });
    expect(shrub.batches).toHaveLength(1);
    expect(shrub.batches[0]?.key).toContain(charcoal.geometry.uuid);
    expect(shrub.batches[0]?.variant).toBe('all');
    expect(shrub.batches[0]?.capacity).toBe(7);
    expect(shrub.materials.map((material) => material.name)).toEqual(['charcoal::shrubWoody']);
  });

  it('keeps every non-composite model free of a hidden set', () => {
    for (const [model, names] of Object.entries(HIDDEN_CANOPY_MATERIALS)) {
      if (model === 'oliveTree' || model === 'figTree' || model === 'shrubClump') continue;
      expect(names).toEqual([]);
    }
    const blossom = sourceMesh('blossom');
    const cherry = batchesFor(
      'cherryBlossom',
      [sourceMesh('timber'), blossom, sourceMesh('concrete')],
      {
        green: 2,
        pink: 0,
      },
    );
    expect(cherry.batches).toHaveLength(3);
    expect(cherry.batches.some((batch) => batch.key.includes(blossom.geometry.uuid))).toBe(true);
  });

  it('creates exactly one batch per geometry, material, and role for visible materials', () => {
    const timber = sourceMesh('timber');
    const blossom = sourceMesh('blossom');
    const concrete = sourceMesh('concrete');
    const cherry = batchesFor('cherryBlossom', [timber, blossom, concrete], { green: 2, pink: 0 });
    const materialOf = (mesh: THREE.Mesh): THREE.Material =>
      Array.isArray(mesh.material) ? mesh.material[0]! : mesh.material;
    const sources = new Map(
      [timber, blossom, concrete].map((mesh) => [mesh.geometry.uuid, materialOf(mesh).uuid]),
    );

    expect(cherry.batches).toHaveLength(3);
    for (const batch of cherry.batches) {
      const role = batch.key.split(':').at(-1);
      const same = cherry.batches.filter(
        (other) =>
          other.key === `${batch.geometry.uuid}:${sources.get(batch.geometry.uuid)}:${role}`,
      );
      expect(same).toHaveLength(1);
    }
    expect(
      cherry.batches.find((batch) => batch.key.includes(timber.geometry.uuid))?.castShadow,
    ).toBe(true);
    expect(
      cherry.batches.find((batch) => batch.key.includes(concrete.geometry.uuid))?.castShadow,
    ).toBe(false);
    expect(cherry.batches.every((batch) => batch.receiveShadow)).toBe(true);

    // A second mesh that shares geometry and material must not add a batch.
    const shared = sourceMesh('oak', {
      geometry: timber.geometry,
      material: timber.material as THREE.MeshStandardMaterial,
    });
    const merged = batchesFor('oliveTree', [timber, shared]);
    expect(merged.batches).toHaveLength(1);
  });

  it('keeps the raw source material and no depth material for the preserve role', () => {
    const charcoal = sourceMesh('charcoal');
    const resources = batchesFor('parkLampPost', [charcoal], { green: 4, pink: 0 });
    expect(resources.batches).toHaveLength(1);
    expect(resources.batches[0]?.material).toBe(charcoal.material);
    expect(resources.batches[0]?.depthMaterial).toBeNull();
    expect(resources.materials).toHaveLength(0);
  });

  it('creates one shared alpha-matched depth material for a visible MASK source and none for a hidden one', () => {
    const oak = sourceMesh('oak', { mask: true });
    const leaf = sourceMesh('leaf', { mask: true });
    const resources = batchesFor('oliveTree', [oak, leaf]);

    expect(resources.batches).toHaveLength(1);
    expect(resources.depthMaterials).toHaveLength(1);
    const depth = resources.depthMaterials[0];
    expect(depth).toBeInstanceOf(THREE.MeshDepthMaterial);
    const depthMaterial = depth as THREE.MeshDepthMaterial;
    expect(depthMaterial.alphaTest).toBe(0.45);
    expect(depthMaterial.side).toBe(THREE.DoubleSide);
    expect(depthMaterial.depthPacking).toBe(THREE.RGBADepthPacking);
    expect(resources.batches[0]?.depthMaterial).toBe(depth);

    const clone = resources.materials[0] as THREE.MeshStandardMaterial;
    expect(clone.alphaTest).toBe(0.45);
    expect(clone.transparent).toBe(false);
    expect(clone.depthWrite).toBe(true);
    expect(clone.side).toBe(THREE.DoubleSide);
  });
});
