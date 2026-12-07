import { describe, expect, it } from 'vitest';
import {
  ALL_ASSET_ENTRIES,
  ASSET_ENTRIES,
  ASSET_MANIFEST,
  ASSET_PATHS,
  CHARACTER_MODEL_ASSETS,
  getAssetFilePaths,
  getAllAssetPaths,
  selectTextureVariant,
} from './assetManifest';

describe('asset manifest', () => {
  it('lists every published file under /assets with no duplicates', () => {
    const paths = getAllAssetPaths();

    expect(paths).toHaveLength(20);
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

  it('requires idle and walk clips on the animated humanoid probe', () => {
    expect(ASSET_ENTRIES.humanoid.requiredClips).toEqual(['Idle', 'Walk']);
    expect(ASSET_ENTRIES.humanoid.clips).toEqual(expect.arrayContaining(['Idle', 'Walk']));
  });

  it('registers the Remy and Kate character meshes without a playback clip claim', () => {
    expect(ASSET_ENTRIES.remy.path).toBe('/assets/models/characters/remy.glb');
    expect(ASSET_ENTRIES.kate.path).toBe('/assets/models/characters/kate.glb');
    // The embedded mixamo.com clip is a seated pose, so idle comes from the
    // separate animation files and the character entries claim no clip role.
    expect(ASSET_ENTRIES.remy.clipRole).toBeUndefined();
    expect(ASSET_ENTRIES.kate.clipRole).toBeUndefined();
    expect(ASSET_ENTRIES.remy.requiredClips).toBeUndefined();
    expect(ASSET_ENTRIES.kate.requiredClips).toBeUndefined();
    expect(ASSET_MANIFEST.characters.remy).toBe(ASSET_ENTRIES.remy);
    expect(ASSET_MANIFEST.characters.kate).toBe(ASSET_ENTRIES.kate);
  });

  it('registers two idle clips with the Idle role', () => {
    expect(ASSET_MANIFEST.animations.remyIdle.path).toBe('/assets/models/animations/remy-idle.glb');
    expect(ASSET_MANIFEST.animations.kateIdle.path).toBe('/assets/models/animations/kate-idle.glb');
    expect(ASSET_MANIFEST.animations.remyIdle.clipRole).toBe('Idle');
    expect(ASSET_MANIFEST.animations.kateIdle.clipRole).toBe('Idle');
    expect(ASSET_MANIFEST.animations.remyIdle.requiredClips).toEqual(['Idle']);
    expect(ASSET_MANIFEST.animations.kateIdle.requiredClips).toEqual(['Idle']);
  });

  it('registers four gait clips with their manifest roles', () => {
    expect(ASSET_MANIFEST.animations.remyWalk.clipRole).toBe('Walk');
    expect(ASSET_MANIFEST.animations.remyRun.clipRole).toBe('Run');
    expect(ASSET_MANIFEST.animations.kateWalk.clipRole).toBe('Walk');
    expect(ASSET_MANIFEST.animations.kateRun.clipRole).toBe('Run');
    expect(ASSET_MANIFEST.animations.remyWalk.requiredClips).toEqual(['Walk']);
    expect(ASSET_MANIFEST.animations.remyRun.requiredClips).toEqual(['Run']);
    expect(ASSET_MANIFEST.animations.kateWalk.requiredClips).toEqual(['Walk']);
    expect(ASSET_MANIFEST.animations.kateRun.requiredClips).toEqual(['Run']);
  });

  it('maps each preset to fixed character and animation paths', () => {
    const sharedActionClips = {
      SitDown: '/assets/models/animations/sit-down.glb',
      Sitting: '/assets/models/animations/sitting.glb',
      StandUp: '/assets/models/animations/stand-up.glb',
      Talking: '/assets/models/animations/talking.glb',
      SittingTalking: '/assets/models/animations/sitting-talking.glb',
    };
    expect(CHARACTER_MODEL_ASSETS).toEqual({
      remy: {
        character: '/assets/models/characters/remy.glb',
        idle: '/assets/models/animations/remy-idle.glb',
        walk: '/assets/models/animations/remy-walk.glb',
        run: '/assets/models/animations/remy-run.glb',
        wave: '/assets/models/animations/wave.glb',
        actionClips: sharedActionClips,
      },
      kate: {
        character: '/assets/models/characters/kate.glb',
        idle: '/assets/models/animations/kate-idle.glb',
        walk: '/assets/models/animations/kate-walk.glb',
        run: '/assets/models/animations/kate-run.glb',
        wave: '/assets/models/animations/wave.glb',
        actionClips: sharedActionClips,
      },
    });
    expect(ASSET_PATHS.remy).toBe(CHARACTER_MODEL_ASSETS.remy.character);
    expect(ASSET_PATHS.remyIdle).toBe(CHARACTER_MODEL_ASSETS.remy.idle);
    expect(ASSET_PATHS.remyWalk).toBe(CHARACTER_MODEL_ASSETS.remy.walk);
    expect(ASSET_PATHS.remyRun).toBe(CHARACTER_MODEL_ASSETS.remy.run);
    expect(ASSET_PATHS.kate).toBe(CHARACTER_MODEL_ASSETS.kate.character);
    expect(ASSET_PATHS.kateIdle).toBe(CHARACTER_MODEL_ASSETS.kate.idle);
    expect(ASSET_PATHS.kateWalk).toBe(CHARACTER_MODEL_ASSETS.kate.walk);
    expect(ASSET_PATHS.kateRun).toBe(CHARACTER_MODEL_ASSETS.kate.run);
    expect(ASSET_PATHS.wave).toBe('/assets/models/animations/wave.glb');
  });

  it('maps both presets to the same shared wave path', () => {
    expect(CHARACTER_MODEL_ASSETS.remy.wave).toBe(CHARACTER_MODEL_ASSETS.kate.wave);
    expect(CHARACTER_MODEL_ASSETS.remy.wave).toBe('/assets/models/animations/wave.glb');
  });

  it('registers the Wave clip with its manifest role', () => {
    expect(ASSET_MANIFEST.animations.wave.clipRole).toBe('Wave');
    expect(ASSET_MANIFEST.animations.wave.requiredClips).toEqual(['Wave']);
    expect(ASSET_ENTRIES.wave.path).toBe('/assets/models/animations/wave.glb');
  });

  it('registers the five interaction clips with their manifest roles', () => {
    const expected = [
      ['sitDown', 'SitDown'],
      ['sitting', 'Sitting'],
      ['standUp', 'StandUp'],
      ['talking', 'Talking'],
      ['sittingTalking', 'SittingTalking'],
    ] as const;

    for (const [key, role] of expected) {
      const entry = ASSET_MANIFEST.animations[key];
      expect(entry.clipRole).toBe(role);
      expect(entry.requiredClips).toEqual([role]);
      expect(
        entry.path.endsWith(`/${role.replace(/([a-z])([A-Z])/g, '$1-$2').toLowerCase()}.glb`),
      ).toBe(true);
    }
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
