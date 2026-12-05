import { describe, expect, it } from 'vitest';
import {
  ALL_ASSET_ENTRIES,
  ASSET_ENTRIES,
  getAssetFilePaths,
  getAllAssetPaths,
  selectTextureVariant,
} from './assetManifest';

describe('asset manifest', () => {
  it('lists every published file under /assets with no duplicates', () => {
    const paths = getAllAssetPaths();

    expect(paths).toHaveLength(6);
    expect(new Set(paths).size).toBe(paths.length);
    for (const path of paths) {
      expect(path.startsWith('/assets/')).toBe(true);
    }
  });

  it('keeps every entry attributed and licensed', () => {
    for (const entry of ALL_ASSET_ENTRIES) {
      expect(entry.title.trim()).not.toBe('');
      expect(entry.author.trim()).not.toBe('');
      expect(entry.sourceUrl).toMatch(/^https:\/\//);
      expect(entry.license.trim()).not.toBe('');
      expect(entry.licenseUrl).toMatch(/^https:\/\//);
      expect(entry.modifications.trim()).not.toBe('');
    }
  });

  it('requires idle and walk clips on the animated humanoid', () => {
    expect(ASSET_ENTRIES.humanoid.requiredClips).toEqual(['Idle', 'Walk']);
    expect(ASSET_ENTRIES.humanoid.clips).toEqual(expect.arrayContaining(['Idle', 'Walk']));
  });

  it('counts the three maps of the grass texture set', () => {
    expect(getAssetFilePaths(ASSET_ENTRIES.grass)).toEqual([
      '/assets/textures/grass/grass_ground_diff_1k.jpg',
      '/assets/textures/grass/grass_ground_nor_gl_1k.jpg',
      '/assets/textures/grass/grass_ground_rough_1k.jpg',
    ]);
  });

  it('selects the requested texture resolution and falls back safely', () => {
    expect(selectTextureVariant(ASSET_ENTRIES.grass, '1k').resolution).toBe('1k');
    expect(selectTextureVariant(ASSET_ENTRIES.grass, '2k').resolution).toBe('1k');
  });
});
