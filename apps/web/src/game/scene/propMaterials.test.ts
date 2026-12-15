import { describe, expect, it } from 'vitest';
import { ASSET_ENTRIES } from '../loaders/assetManifest';
import {
  PROP_COVERAGE,
  PROP_MATERIAL_PRESETS,
  presetIdsForAsset,
  propMaterialOptions,
  type PropPresetId,
} from './propMaterials';

interface ExpectedPreset {
  asset: keyof typeof ASSET_ENTRIES;
  repeat: [number, number];
  clamp: boolean;
  normalScale: number;
  roughness: number;
  metalness: number;
  envMapIntensity: number;
  flatShading: boolean;
}

/** Section 4.1 values, written out independently of the implementation. */
const EXPECTED: Record<PropPresetId, ExpectedPreset> = {
  grass: {
    asset: 'grass',
    repeat: [32, 32],
    clamp: false,
    normalScale: 1,
    roughness: 1,
    metalness: 0,
    envMapIntensity: 1,
    flatShading: false,
  },
  road: {
    asset: 'road',
    repeat: [1, 1],
    clamp: false,
    normalScale: 0.35,
    roughness: 1,
    metalness: 0.02,
    envMapIntensity: 0.3,
    flatShading: false,
  },
  pavement: {
    asset: 'pavement',
    repeat: [1, 1],
    clamp: false,
    normalScale: 0.48,
    roughness: 0.62,
    metalness: 0.02,
    envMapIntensity: 0.7,
    flatShading: false,
  },
  facade: {
    asset: 'facade',
    repeat: [2, 2],
    clamp: false,
    normalScale: 0.45,
    roughness: 1,
    metalness: 0,
    envMapIntensity: 1,
    flatShading: false,
  },
  'building.stucco': {
    asset: 'buildingStucco',
    repeat: [1, 1],
    clamp: false,
    normalScale: 0.7,
    roughness: 1,
    metalness: 0,
    envMapIntensity: 0.6,
    flatShading: false,
  },
  'building.render': {
    asset: 'buildingRender',
    repeat: [1, 1],
    clamp: false,
    normalScale: 0.8,
    roughness: 1,
    metalness: 0,
    envMapIntensity: 0.6,
    flatShading: false,
  },
  'building.glass': {
    asset: 'carPaint',
    repeat: [1, 1],
    clamp: true,
    normalScale: 0.02,
    roughness: 0.2,
    metalness: 0.55,
    envMapIntensity: 1.35,
    flatShading: false,
  },
  bark: {
    asset: 'bark',
    repeat: [2, 3],
    clamp: false,
    normalScale: 0.9,
    roughness: 1,
    metalness: 0,
    envMapIntensity: 0.2,
    flatShading: false,
  },
  foliageCard: {
    asset: 'foliage',
    repeat: [1, 1],
    clamp: true,
    normalScale: 1,
    roughness: 1,
    metalness: 0,
    envMapIntensity: 0.2,
    flatShading: false,
  },
  carPaint: {
    asset: 'carPaint',
    repeat: [1, 1],
    clamp: true,
    normalScale: 0.18,
    roughness: 1,
    metalness: 0.45,
    envMapIntensity: 0.5,
    flatShading: false,
  },
  roof: {
    asset: 'roof',
    repeat: [2, 2],
    clamp: false,
    normalScale: 0.65,
    roughness: 1,
    metalness: 0,
    envMapIntensity: 0.3,
    flatShading: true,
  },
  'wood.raw': {
    asset: 'wood',
    repeat: [1, 1],
    clamp: false,
    normalScale: 0.35,
    roughness: 1,
    metalness: 0,
    envMapIntensity: 0.3,
    flatShading: false,
  },
  'wood.trim': {
    asset: 'wood',
    repeat: [1, 1],
    clamp: false,
    normalScale: 0.22,
    roughness: 1,
    metalness: 0,
    envMapIntensity: 0.3,
    flatShading: false,
  },
  'wood.playground': {
    asset: 'wood',
    repeat: [1, 1],
    clamp: false,
    normalScale: 0.55,
    roughness: 1,
    metalness: 0,
    envMapIntensity: 0.25,
    flatShading: false,
  },
  'masonry.mineral': {
    asset: 'masonry',
    repeat: [2, 2],
    clamp: false,
    normalScale: 0.55,
    roughness: 1,
    metalness: 0,
    envMapIntensity: 0.4,
    flatShading: false,
  },
  'masonry.ceramic': {
    asset: 'masonry',
    repeat: [2, 2],
    clamp: false,
    normalScale: 0.25,
    roughness: 0.35,
    metalness: 0,
    envMapIntensity: 0.35,
    flatShading: false,
  },
  'masonry.paint': {
    asset: 'masonry',
    repeat: [2, 2],
    clamp: false,
    normalScale: 0.12,
    roughness: 1,
    metalness: 0,
    envMapIntensity: 0.35,
    flatShading: false,
  },
  'metal.structural': {
    asset: 'metal',
    repeat: [1, 1],
    clamp: false,
    normalScale: 0.25,
    roughness: 1,
    metalness: 0.35,
    envMapIntensity: 0.55,
    flatShading: false,
  },
  'metal.playground': {
    asset: 'metal',
    repeat: [1, 1],
    clamp: false,
    normalScale: 0.25,
    roughness: 1,
    metalness: 0.12,
    envMapIntensity: 0.45,
    flatShading: false,
  },
  'metal.rubber': {
    asset: 'metal',
    repeat: [1, 1],
    clamp: false,
    normalScale: 0.25,
    roughness: 1,
    metalness: 0.05,
    envMapIntensity: 0.45,
    flatShading: false,
  },
  'metal.fastener': {
    asset: 'metal',
    repeat: [1, 1],
    clamp: false,
    normalScale: 0.2,
    roughness: 1,
    metalness: 0.45,
    envMapIntensity: 0.6,
    flatShading: false,
  },
  'metal.handle': {
    asset: 'metal',
    repeat: [1, 1],
    clamp: false,
    normalScale: 0.2,
    roughness: 1,
    metalness: 0.55,
    envMapIntensity: 0.6,
    flatShading: false,
  },
  'metal.chrome': {
    asset: 'metal',
    repeat: [1, 1],
    clamp: false,
    normalScale: 0.2,
    roughness: 0.5,
    metalness: 0.7,
    envMapIntensity: 0.6,
    flatShading: false,
  },
  fabric: {
    asset: 'fabric',
    repeat: [3, 3],
    clamp: false,
    normalScale: 0.35,
    roughness: 1,
    metalness: 0,
    envMapIntensity: 0.25,
    flatShading: false,
  },
  soil: {
    asset: 'soil',
    repeat: [2, 2],
    clamp: false,
    normalScale: 0.75,
    roughness: 1,
    metalness: 0,
    envMapIntensity: 0.2,
    flatShading: false,
  },
  sand: {
    asset: 'sand',
    repeat: [2, 2],
    clamp: false,
    normalScale: 0.65,
    roughness: 1,
    metalness: 0,
    envMapIntensity: 0.2,
    flatShading: false,
  },
  'sand.pastry': {
    asset: 'sand',
    repeat: [2, 2],
    clamp: false,
    normalScale: 0.2,
    roughness: 1,
    metalness: 0,
    envMapIntensity: 0.2,
    flatShading: false,
  },
  garden: {
    asset: 'garden',
    repeat: [1, 1],
    clamp: true,
    normalScale: 0.35,
    roughness: 1,
    metalness: 0,
    envMapIntensity: 0.2,
    flatShading: false,
  },
  'carPaint.glass': {
    asset: 'carPaint',
    repeat: [1, 1],
    clamp: true,
    normalScale: 0.03,
    roughness: 0.25,
    metalness: 0.12,
    envMapIntensity: 1,
    flatShading: false,
  },
  'carPaint.lens': {
    asset: 'carPaint',
    repeat: [1, 1],
    clamp: true,
    normalScale: 0.03,
    roughness: 0.75,
    metalness: 0.1,
    envMapIntensity: 0.7,
    flatShading: false,
  },
};

describe('prop material presets', () => {
  it('covers every §4.1 preset with the exact canonical values', () => {
    expect(Object.keys(PROP_MATERIAL_PRESETS).sort()).toEqual(
      (Object.keys(EXPECTED) as PropPresetId[]).sort(),
    );
    for (const id of Object.keys(EXPECTED) as PropPresetId[]) {
      const preset = PROP_MATERIAL_PRESETS[id];
      const expected = EXPECTED[id];
      expect(preset.asset).toBe(ASSET_ENTRIES[expected.asset]);
      expect(preset.asset.repeat).toEqual(expected.repeat);
      expect(preset.asset.wrap).toBe(expected.clamp ? 'clamp' : 'repeat');
      expect(preset.normalScale).toBe(expected.normalScale);
      expect(preset.roughness).toBe(expected.roughness);
      expect(preset.metalness).toBe(expected.metalness);
      expect(preset.envMapIntensity).toBe(expected.envMapIntensity);
      expect(preset.flatShading).toBe(expected.flatShading);
    }
  });

  it('derives repeat and clamp from the shared asset, never per consumer', () => {
    for (const id of Object.keys(EXPECTED) as PropPresetId[]) {
      const options = propMaterialOptions(id, {
        resolution: '512',
        anisotropy: 4,
        color: '#ffffff',
      });
      const preset = PROP_MATERIAL_PRESETS[id];
      expect(options.repeat).toEqual(preset.asset.repeat);
      expect(options.clamp).toBe(preset.asset.wrap === 'clamp');
    }
  });

  it('gives every shared texture URL one repeat/wrapping contract', () => {
    const contracts = new Map<string, string>();
    for (const preset of Object.values(PROP_MATERIAL_PRESETS)) {
      const signature = `${preset.asset.repeat.join('x')}|${preset.asset.wrap}`;
      const urls = Object.values(preset.asset.variants).flatMap((variant) =>
        variant ? [variant.albedo, variant.normal, variant.roughness] : [],
      );
      for (const url of urls) {
        const existing = contracts.get(url);
        if (existing) {
          expect(existing).toBe(signature);
        } else {
          contracts.set(url, signature);
        }
      }
    }
    // Garden deliberately shares the two clamped foliage data URLs.
    expect(ASSET_ENTRIES.garden.variants['512']?.normal).toBe(
      ASSET_ENTRIES.foliage.variants['512']?.normal,
    );
    expect(ASSET_ENTRIES.garden.variants['512']?.roughness).toBe(
      ASSET_ENTRIES.foliage.variants['512']?.roughness,
    );
  });

  it('keeps per-element color and emissive as caller inputs', () => {
    const options = propMaterialOptions('carPaint.lens', {
      resolution: '1k',
      anisotropy: 8,
      color: '#ffe2a1',
      emissive: '#ffc76a',
      emissiveIntensity: 0.8,
    });
    expect(options.color).toBe('#ffe2a1');
    expect(options.emissive).toBe('#ffc76a');
    expect(options.emissiveIntensity).toBe(0.8);
    expect(options.resolution).toBe('1k');
    expect(options.anisotropy).toBe(8);
  });

  it('keeps opaque garden settings and the leaf-card alpha contract', () => {
    const gardenOptions = propMaterialOptions('garden', {
      resolution: '512',
      anisotropy: 4,
      color: '#ffffff',
    });
    expect(gardenOptions.alphaTest).toBe(0);
    expect(gardenOptions.clamp).toBe(true);
    expect(gardenOptions.repeat).toEqual([1, 1]);
    const cardOptions = propMaterialOptions('foliageCard', {
      resolution: '512',
      anisotropy: 4,
      color: '#ffffff',
    });
    expect(cardOptions.alphaTest).toBe(0.45);
  });

  it('accounts for every §2.3 coverage row exactly once', () => {
    const expectedKeys = [
      'ground-photos',
      'ground-borders',
      'road-markings',
      'distant-houses',
      'cafe-shell',
      'cafe-trim',
      'cafe-awning',
      'cafe-terrace',
      'menu-board',
      'residence-masonry',
      'residence-trim',
      'residence-metal',
      'house-masonry',
      'house-roofs',
      'house-trim',
      'fountain-stone',
      'fountain-water',
      'playground-sand',
      'playground-timber',
      'playground-equipment',
      'benches',
      'street-lamps',
      'flower-beds',
      'decorative-vegetation',
      'trees-and-bushes',
      'instanced-flowers-grass',
      'traffic-cars',
      'cafe-sign-lettering',
      'lighting-hdri',
      'characters-and-hud',
    ];
    expect(PROP_COVERAGE.map((row) => row.key)).toEqual(expectedKeys);
    expect(new Set(PROP_COVERAGE.map((row) => row.key)).size).toBe(expectedKeys.length);
    for (const row of PROP_COVERAGE) {
      for (const id of row.presets) {
        expect(PROP_MATERIAL_PRESETS[id]).toBeDefined();
      }
    }
    // The only intentionally non-preset paths are the animated water, the
    // unchanged HDRI/lighting, and the excluded characters/HUD.
    const empty = PROP_COVERAGE.filter((row) => row.presets.length === 0).map((row) => row.key);
    expect(empty).toEqual(['fountain-water', 'lighting-hdri', 'characters-and-hud']);
    // The café sign lettering is DOM text over a wood backing.
    expect(PROP_COVERAGE.find((row) => row.key === 'cafe-sign-lettering')?.presets).toEqual([
      'wood.raw',
    ]);
  });

  it('uses shared asset objects across presets of the same group', () => {
    expect(presetIdsForAsset(ASSET_ENTRIES.wood)).toEqual(
      expect.arrayContaining(['wood.raw', 'wood.trim', 'wood.playground']),
    );
    expect(presetIdsForAsset(ASSET_ENTRIES.masonry)).toEqual(
      expect.arrayContaining(['masonry.mineral', 'masonry.ceramic', 'masonry.paint']),
    );
    expect(presetIdsForAsset(ASSET_ENTRIES.carPaint)).toEqual(
      expect.arrayContaining(['carPaint', 'carPaint.glass', 'carPaint.lens']),
    );
  });
});
