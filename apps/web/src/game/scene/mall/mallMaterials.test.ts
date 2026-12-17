import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { createMallMaterials } from './mallMaterials';

const options = { anisotropy: 4 } as const;

describe('mall material realism ladder', () => {
  it('keeps Low flat, untextured and inexpensive', () => {
    const materials = createMallMaterials({ ...options, quality: 'basic' });
    expect(materials.tileFloor).toBeInstanceOf(THREE.MeshLambertMaterial);
    expect((materials.slots.leafCard as THREE.MeshLambertMaterial).map).toBeNull();
    expect(materials.slots.glass.opacity).toBe(0.2);
    expect(materials.slots.flowerC).toBeInstanceOf(THREE.MeshLambertMaterial);
    materials.dispose();
  });

  it('uses PBR detail on Medium without the Physical-only clearcoat shader', () => {
    const materials = createMallMaterials({ ...options, quality: 'standard' });
    expect(materials.tileFloor).toBeInstanceOf(THREE.MeshStandardMaterial);
    expect(materials.tileFloor).not.toBeInstanceOf(THREE.MeshPhysicalMaterial);
    expect((materials.tileFloor as THREE.MeshStandardMaterial).roughness).toBe(0.46);
    expect(materials.slots.leafCard.alphaTest).toBe(0.38);
    materials.dispose();
  });

  it('gives High and Ultra a bright clear-coated floor and reflective accents', () => {
    const materials = createMallMaterials({ ...options, quality: 'physical' });
    const floor = materials.tileFloor as THREE.MeshPhysicalMaterial;
    expect(floor).toBeInstanceOf(THREE.MeshPhysicalMaterial);
    expect(floor.roughness).toBe(0.22);
    expect(floor.clearcoat).toBe(0.92);
    expect(floor.clearcoatRoughness).toBe(0.055);
    expect(floor.envMapIntensity).toBe(1.2);
    expect((materials.slots.chrome as THREE.MeshStandardMaterial).roughness).toBe(0.08);
    expect((materials.slots.glass as THREE.MeshStandardMaterial).envMapIntensity).toBe(1.5);
    materials.dispose();
  });

  it('makes glass a dielectric whose reflection survives its low opacity (TASK-058)', () => {
    for (const quality of ['basic', 'standard', 'physical'] as const) {
      const materials = createMallMaterials({ ...options, quality });
      const glass = materials.slots.glass;
      expect(glass.premultipliedAlpha).toBe(true);
      expect(glass.transparent).toBe(true);
      expect(glass.customProgramCacheKey()).toBe(
        quality === 'basic' ? 'glass:t:sky' : 'glass:t:env',
      );
      if (glass instanceof THREE.MeshPhysicalMaterial) expect(glass.clearcoat).toBe(0);
      if (glass instanceof THREE.MeshStandardMaterial) expect(glass.metalness).toBe(0);
      materials.dispose();
    }
  });

  it('animates the fountain water on Medium and up and keeps Low flat (TASK-058)', () => {
    const low = createMallMaterials({ ...options, quality: 'basic', waterLevel: 0 });
    expect(low.slots.water).toBeInstanceOf(THREE.MeshLambertMaterial);
    low.dispose();
    for (const waterLevel of [1, 2, 3] as const) {
      const quality = waterLevel === 1 ? 'standard' : 'physical';
      const waterNormal = new THREE.Texture();
      const materials = createMallMaterials({ ...options, quality, waterLevel, waterNormal });
      const water = materials.slots.water as THREE.MeshStandardMaterial;
      expect(water.customProgramCacheKey()).toBe(`water-surface:${waterLevel}`);
      expect(water.normalMap).toBe(waterNormal);
      materials.waterClock.set(3);
      expect(materials.waterClock.value).toBe(3);
      materials.dispose();
    }
  });
});
