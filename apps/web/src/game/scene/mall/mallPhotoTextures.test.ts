import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import { ASSET_ENTRIES } from '../../loaders/assetManifest';
import { createMallMaterials } from './mallMaterials';
import {
  applyLawnPhoto,
  applyMallPhotoTextures,
  LAWN_TILE_METRES,
  MARBLE_TILE_METRES,
  OAK_REPEAT,
} from './mallPhotoTextures';

function fakeLoader() {
  const urls: string[] = [];
  const textures: THREE.Texture[] = [];
  const load = (url: string): Promise<THREE.Texture> => {
    urls.push(url);
    const texture = new THREE.Texture();
    textures.push(texture);
    return Promise.resolve(texture);
  };
  return { load, urls, textures };
}

const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

describe('mall photographic floors', () => {
  it('never loads a file on Low', async () => {
    const loader = fakeLoader();
    const materials = createMallMaterials({ quality: 'basic', anisotropy: 4 });
    const stop = applyMallPhotoTextures(materials, {
      quality: 'basic',
      anisotropy: 4,
      textureScale: 0.5,
      load: loader.load,
    });
    await flush();
    expect(loader.urls).toEqual([]);
    stop();
    materials.dispose();
  });

  it('loads the 1K set on Medium and swaps the maps in place', async () => {
    const loader = fakeLoader();
    const materials = createMallMaterials({ quality: 'standard', anisotropy: 4 });
    const floor = materials.tileFloor as THREE.MeshStandardMaterial;
    const procedural = floor.map;
    const stop = applyMallPhotoTextures(materials, {
      quality: 'standard',
      anisotropy: 4,
      textureScale: 1,
      load: loader.load,
    });
    await flush();
    expect(loader.urls).toHaveLength(9);
    expect(loader.urls.filter((url) => url.startsWith('/assets/textures/mall/'))).toHaveLength(6);
    expect(loader.urls).toContain(ASSET_ENTRIES.mallMarble.variants['1k']?.albedo);
    expect(loader.urls).toContain(ASSET_ENTRIES.mallOak.variants['1k']?.albedo);
    expect(floor.map).not.toBe(procedural);
    expect(floor.map?.colorSpace).toBe(THREE.SRGBColorSpace);
    expect(floor.normalMap?.colorSpace).toBe(THREE.NoColorSpace);
    expect(floor.map?.repeat.x).toBeCloseTo(1 / MARBLE_TILE_METRES);
    const planks = materials.plankFloor as THREE.MeshStandardMaterial;
    expect(planks.map?.repeat.toArray()).toEqual([...OAK_REPEAT]);
    stop();
    materials.dispose();
  });

  it('lays the grass of the plaza on the garden beds, always from the small files', async () => {
    const loader = fakeLoader();
    const materials = createMallMaterials({ quality: 'physical', anisotropy: 4 });
    const lawn = materials.slots.lawn as THREE.MeshStandardMaterial;
    const stop = applyLawnPhoto(lawn, { quality: 'physical', anisotropy: 4, load: loader.load });
    await flush();
    const { albedo, normal, roughness } = ASSET_ENTRIES.grass.variants['512']!;
    expect(loader.urls).toEqual([albedo, normal, roughness]);
    expect(lawn.map?.repeat.x).toBeCloseTo(1 / LAWN_TILE_METRES);
    const freed = vi.fn();
    lawn.map!.addEventListener('dispose', freed);
    stop();
    expect(freed).toHaveBeenCalledOnce();
    materials.dispose();
  });

  it('picks the 2K set on High and the 512 set on Low-scale tiers', async () => {
    const high = fakeLoader();
    const materials = createMallMaterials({ quality: 'physical', anisotropy: 8, textureScale: 2 });
    const stopHigh = applyMallPhotoTextures(materials, {
      quality: 'physical',
      anisotropy: 8,
      textureScale: 2,
      load: high.load,
    });
    await flush();
    expect(high.urls).toContain(ASSET_ENTRIES.mallMarble.variants['2k']?.albedo);
    stopHigh();

    const small = fakeLoader();
    const stopSmall = applyMallPhotoTextures(materials, {
      quality: 'standard',
      anisotropy: 4,
      textureScale: 0.5,
      load: small.load,
    });
    await flush();
    expect(small.urls).toContain(ASSET_ENTRIES.mallMarble.variants['512']?.albedo);
    stopSmall();
    materials.dispose();
  });

  it('keeps the procedural floor when a download fails and frees late textures after dispose', async () => {
    const materials = createMallMaterials({ quality: 'standard', anisotropy: 4 });
    const floor = materials.tileFloor as THREE.MeshStandardMaterial;
    const procedural = floor.map;
    const stopFailing = applyMallPhotoTextures(materials, {
      quality: 'standard',
      anisotropy: 4,
      textureScale: 1,
      load: () => Promise.reject(new Error('offline')),
    });
    await flush();
    expect(floor.map).toBe(procedural);
    stopFailing();

    const late: THREE.Texture[] = [];
    let release: () => void = () => undefined;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    const stopLate = applyMallPhotoTextures(materials, {
      quality: 'standard',
      anisotropy: 4,
      textureScale: 1,
      load: async () => {
        await gate;
        const texture = new THREE.Texture();
        late.push(texture);
        return texture;
      },
    });
    stopLate();
    release();
    await flush();
    expect(floor.map).toBe(procedural);
    expect(late.length).toBeGreaterThan(0);
    materials.dispose();
  });
});
