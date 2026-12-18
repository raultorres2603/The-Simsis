import { EMPTY_EQUIPMENT, SHOP_ITEMS } from '@the-simsis/game-config';
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import type { DetailLevel } from '../settings/GraphicsConfig';
import {
  accessoryModelTriangles,
  getAccessoryMaterials,
  getAccessoryModelGeometry,
  instantiateAccessoryModel,
  type AccessoryModelId,
} from './accessoryModels';
import { getProceduralVisual } from './cosmeticVisuals';

const IDS: AccessoryModelId[] = [
  'gym-sack',
  'crossbody',
  'leather-satchel',
  'sport-cap',
  'felt-hat',
  'round-specs',
];
const DETAILS: DetailLevel[] = ['low', 'medium', 'high', 'ultra'];

function specFor(id: AccessoryModelId) {
  for (const item of SHOP_ITEMS) {
    const visual = getProceduralVisual(item.id);
    if (visual?.kind === 'accessory' && visual.model?.id === id) return visual.model;
  }
  throw new Error(`no catalog item uses ${id}`);
}

describe('accessory models', () => {
  it('every model is used by exactly one catalog item', () => {
    for (const id of IDS) expect(specFor(id).id).toBe(id);
  });

  it('adds detail as the tier rises and stays inside a draw-call and triangle budget', () => {
    for (const id of IDS) {
      const counts = DETAILS.map((detail) => accessoryModelTriangles(id, detail));
      for (let index = 1; index < counts.length; index += 1) {
        expect(counts[index], `${id} ${DETAILS[index]}`).toBeGreaterThanOrEqual(counts[index - 1]!);
      }
      expect(counts[3], `${id} ultra detail`).toBeGreaterThan(counts[0]!);
      expect(counts[0], `${id} low budget`).toBeLessThan(6000);
      expect(counts[3], `${id} ultra budget`).toBeLessThan(40000);
    }
  });

  it('is many times richer than the old box stand-ins', () => {
    for (const id of IDS) {
      // The old visuals were 2 to 4 boxes (12 triangles each).
      expect(accessoryModelTriangles(id, 'medium')).toBeGreaterThan(200);
    }
  });

  it('keeps every model inside a sensible body-metre envelope', () => {
    const limits: Record<AccessoryModelId, THREE.Box3> = {
      'gym-sack': new THREE.Box3(
        new THREE.Vector3(-0.2, -0.3, -0.22),
        new THREE.Vector3(0.2, 0.25, 0.15),
      ),
      crossbody: new THREE.Box3(
        new THREE.Vector3(-0.2, -0.5, -0.2),
        new THREE.Vector3(0.3, 0.25, 0.2),
      ),
      'leather-satchel': new THREE.Box3(
        new THREE.Vector3(-0.22, -0.34, -0.26),
        new THREE.Vector3(0.22, 0.25, 0.14),
      ),
      'sport-cap': new THREE.Box3(
        new THREE.Vector3(-0.14, 0.05, -0.16),
        new THREE.Vector3(0.14, 0.27, 0.27),
      ),
      'felt-hat': new THREE.Box3(
        new THREE.Vector3(-0.22, 0.06, -0.23),
        new THREE.Vector3(0.22, 0.3, 0.23),
      ),
      'round-specs': new THREE.Box3(
        new THREE.Vector3(-0.125, 0.04, -0.1),
        new THREE.Vector3(0.125, 0.13, 0.125),
      ),
    };
    for (const id of IDS) {
      const box = new THREE.Box3();
      for (const geometry of Object.values(getAccessoryModelGeometry(id, 'ultra'))) {
        geometry.computeBoundingBox();
        if (geometry.boundingBox) box.union(geometry.boundingBox);
      }
      expect(box.isEmpty(), id).toBe(false);
      expect(limits[id].containsBox(box), `${id} ${JSON.stringify(box)}`).toBe(true);
    }
  });

  it('produces valid geometry: finite positions, normals and UVs on every slot', () => {
    for (const id of IDS) {
      for (const detail of ['low', 'ultra'] as const) {
        for (const [slot, geometry] of Object.entries(getAccessoryModelGeometry(id, detail))) {
          for (const name of ['position', 'normal', 'uv'] as const) {
            const attribute = geometry.getAttribute(name);
            expect(attribute, `${id} ${detail} ${slot} ${name}`).toBeDefined();
            const array = attribute.array as Float32Array;
            for (let index = 0; index < array.length; index += 1) {
              if (!Number.isFinite(array[index])) throw new Error(`${id} ${slot} ${name} NaN`);
            }
          }
        }
      }
    }
  });

  it('caches geometry and materials, and gives each character its own meshes', () => {
    const spec = specFor('leather-satchel');
    expect(getAccessoryModelGeometry(spec.id, 'high')).toBe(
      getAccessoryModelGeometry(spec.id, 'high'),
    );
    expect(getAccessoryMaterials(spec, 'standard')).toBe(getAccessoryMaterials(spec, 'standard'));
    const a = instantiateAccessoryModel(spec, 'high', 'physical', true);
    const b = instantiateAccessoryModel(spec, 'high', 'physical', true);
    expect(a.length).toBeGreaterThan(2);
    expect(a.length).toBeLessThanOrEqual(7);
    expect(a[0]).not.toBe(b[0]);
    expect(a[0]!.geometry).toBe(b[0]!.geometry);
    expect(a[0]!.material).toBe(b[0]!.material);
    expect(a.some((mesh) => mesh.castShadow)).toBe(true);
    expect(
      instantiateAccessoryModel(spec, 'high', 'physical', false).every((m) => !m.castShadow),
    ).toBe(true);
  });

  it('chooses surface realism by quality: flat, normal-mapped, then sheen or clearcoat', () => {
    const satchel = specFor('leather-satchel');
    const sack = specFor('gym-sack');
    const basic = getAccessoryMaterials(satchel, 'basic').primary as THREE.MeshStandardMaterial;
    const standard = getAccessoryMaterials(satchel, 'standard')
      .primary as THREE.MeshStandardMaterial;
    const physical = getAccessoryMaterials(satchel, 'physical')
      .primary as THREE.MeshPhysicalMaterial;
    expect(basic.normalMap).toBeNull();
    expect(standard.normalMap).not.toBeNull();
    expect(standard).not.toBeInstanceOf(THREE.MeshPhysicalMaterial);
    expect(physical.isMeshPhysicalMaterial).toBe(true);
    expect(physical.clearcoat).toBeGreaterThan(0);
    const fabric = getAccessoryMaterials(sack, 'physical').primary as THREE.MeshPhysicalMaterial;
    expect(fabric.sheen).toBeGreaterThan(0);
    // Glass lenses stay see-through.
    const lens = getAccessoryMaterials(specFor('round-specs'), 'standard').lens;
    expect(lens.transparent).toBe(true);
  });

  it('keeps the catalog free of GLB and model clashes', () => {
    for (const item of SHOP_ITEMS) {
      const visual = getProceduralVisual(item.id);
      if (visual?.kind !== 'accessory') continue;
      expect(!(visual.mesh && visual.model), item.id).toBe(true);
    }
    expect(Object.keys(EMPTY_EQUIPMENT).length).toBeGreaterThan(0);
  });
});
