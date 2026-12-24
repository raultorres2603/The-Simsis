import { describe, expect, it } from 'vitest';
import {
  ALL_ASSET_ENTRIES,
  ASSET_ENTRIES,
  ASSET_MANIFEST,
  ASSET_PATHS,
  CHARACTER_MODEL_ASSETS,
  getAssetFilePaths,
  getAllAssetPaths,
  resolutionForTextureScale,
  selectTextureVariant,
} from './assetManifest';
import { getGraphicsConfig } from '../settings/GraphicsConfig';

describe('asset manifest', () => {
  it('lists every published file under /assets with no duplicates', () => {
    const paths = getAllAssetPaths();

    expect(paths).toHaveLength(176);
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

  it('records retrieval dates and download URLs for the photographic textures', () => {
    const required = [
      'grass',
      'road',
      'pavement',
      'facade',
      'bark',
      'carPaint',
      'foliage',
    ] as const;

    for (const key of required) {
      const entry = ASSET_MANIFEST.textures[key];
      expect(entry.license).toBe('CC0 1.0');
      expect(entry.licenseUrl).toBe('https://creativecommons.org/publicdomain/zero/1.0/');
      expect(entry.retrievedAt).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(entry.downloadUrls?.length).toBeGreaterThan(0);
      for (const url of entry.downloadUrls ?? []) {
        expect(url).toMatch(/^https:\/\//);
      }
    }

    expect(ASSET_MANIFEST.textures.grass.retrievedAt).toBe('2026-12-06');
    for (const key of ['road', 'pavement', 'facade', 'bark', 'carPaint', 'foliage'] as const) {
      expect(ASSET_MANIFEST.textures[key].retrievedAt).toBe('2026-12-08');
    }
  });

  it('records manual ShareTextures provenance without direct file URLs', () => {
    const manual = ['roof', 'wood', 'masonry', 'metal', 'fabric', 'soil'] as const;
    const pages = {
      roof: 'https://www.sharetextures.com/textures/roof/roof-10',
      wood: 'https://www.sharetextures.com/textures/wood/anigre-1',
      masonry: 'https://www.sharetextures.com/textures/plaster/plaster-51',
      metal: 'https://www.sharetextures.com/textures/metal/iron-1',
      fabric: 'https://www.sharetextures.com/textures/fabric/fabric-175',
      soil: 'https://www.sharetextures.com/textures/ground/ground-18',
    } as const;

    for (const key of manual) {
      const entry = ASSET_MANIFEST.textures[key];
      expect(entry.provider).toBe('ShareTextures');
      expect(entry.intakeMethod).toBe('manual-browser');
      expect(entry.sourceUrl).toBe(pages[key]);
      expect(entry.license).toBe('CC0 1.0');
      expect(entry.retrievedAt).toBe('2026-12-08');
      expect(entry.downloadUrls).toBeUndefined();
      expect(entry.downloaderNote?.length).toBeGreaterThan(20);
      expect(entry.receivedFiles?.length).toBeGreaterThan(0);
      for (const received of entry.receivedFiles ?? []) {
        expect(received.basename.length).toBeGreaterThan(0);
        expect(received.bytes).toBeGreaterThan(0);
        expect(received.sha256).toMatch(/^[0-9a-f]{64}$/);
      }
      expect(entry.fallbackFrom).toBeUndefined();
    }
  });

  it('records scripted sand and the repository-derived garden entry', () => {
    const sand = ASSET_MANIFEST.textures.sand;
    expect(sand.provider).toBe('Poly Haven');
    expect(sand.intakeMethod).toBe('scripted-download');
    expect(sand.sourceUrl).toBe('https://polyhaven.com/a/playground_sand');
    expect(sand.downloadUrls).toHaveLength(3);
    for (const url of sand.downloadUrls ?? []) {
      expect(url).toMatch(/^https:\/\/dl\.polyhaven\.org\//);
    }
    expect(sand.fallbackReason).toBeUndefined();

    const garden = ASSET_MANIFEST.textures.garden;
    expect(garden.provider).toBe('ambientCG');
    expect(garden.intakeMethod).toBe('repository-derived');
    expect(garden.sourceUrl).toBe('https://ambientcg.com/a/LeafSet001');
    expect(garden.downloadUrls).toEqual(['https://ambientcg.com/get?file=LeafSet001_1K-JPG.zip']);
  });

  it('shares the 512 data maps between the roof and wood 1K variants', () => {
    for (const key of ['roof', 'wood'] as const) {
      const entry = ASSET_MANIFEST.textures[key];
      const oneK = entry.variants['1k'];
      const fiveTwelve = entry.variants['512'];
      expect(oneK).toBeDefined();
      expect(fiveTwelve).toBeDefined();
      expect(oneK?.normal).toBe(fiveTwelve?.normal);
      expect(oneK?.roughness).toBe(fiveTwelve?.roughness);
      expect(oneK?.albedo).toContain('_1024.webp');
      expect(fiveTwelve?.albedo).toContain('_512.webp');
      expect(getAssetFilePaths(entry)).toHaveLength(4);
    }
  });

  it('reuses the foliage data maps for the opaque garden derivative', () => {
    const garden = ASSET_MANIFEST.textures.garden;
    expect(Object.keys(garden.variants)).toEqual(['512']);
    expect(garden.variants['512']?.normal).toBe(
      ASSET_MANIFEST.textures.foliage.variants['512']?.normal,
    );
    expect(garden.variants['512']?.roughness).toBe(
      ASSET_MANIFEST.textures.foliage.variants['512']?.roughness,
    );
    expect(garden.repeat).toEqual([1, 1]);
    expect(garden.wrap).toBe('clamp');
    expect(getAssetFilePaths(garden)).toHaveLength(3);
    // Only the opaque albedo is a new file; both data URLs are counted once.
    expect(getAllAssetPaths()).toHaveLength(176);
  });

  it('ships only 512 variants for the 512-only TASK-017 groups', () => {
    for (const key of ['masonry', 'metal', 'fabric', 'soil', 'sand'] as const) {
      const entry = ASSET_MANIFEST.textures[key];
      expect(Object.keys(entry.variants)).toEqual(['512']);
      expect(getAssetFilePaths(entry)).toHaveLength(3);
      expect(selectTextureVariant(entry, '2k').resolution).toBe('512');
    }
  });

  it('shares the 512 data maps between the 1K and 512 variants', () => {
    for (const key of ['road', 'pavement', 'facade'] as const) {
      const entry = ASSET_MANIFEST.textures[key];
      const oneK = entry.variants['1k'];
      const fiveTwelve = entry.variants['512'];
      expect(oneK).toBeDefined();
      expect(fiveTwelve).toBeDefined();
      expect(oneK?.normal).toBe(fiveTwelve?.normal);
      expect(oneK?.roughness).toBe(fiveTwelve?.roughness);
      expect(oneK?.albedo).toContain('_1024.webp');
      expect(fiveTwelve?.albedo).toContain('_512.webp');
      // The 1K and 512 variants share two maps (four unique files); the TASK-043
      // 2K variant adds three more.
      expect(getAssetFilePaths(entry)).toHaveLength(7);
    }
  });

  it('ships only 512 variants for car paint and foliage', () => {
    for (const key of ['carPaint', 'foliage'] as const) {
      const entry = ASSET_MANIFEST.textures[key];
      expect(Object.keys(entry.variants)).toEqual(['512']);
      expect(getAssetFilePaths(entry)).toHaveLength(3);
      expect(selectTextureVariant(entry, '2k').resolution).toBe('512');
    }
  });

  it('ships the full 512, 1K and 2K ladder for the TASK-044 mall floors', () => {
    for (const key of ['mallMarble', 'mallOak'] as const) {
      const entry = ASSET_MANIFEST.textures[key];
      expect(Object.keys(entry.variants).sort()).toEqual(['1k', '2k', '512']);
      expect(entry.license).toBe('CC0 1.0');
      expect(entry.retrievedAt).toBe('2026-12-14');
      expect(entry.variants['1k']?.normal).toBe(entry.variants['512']?.normal);
      expect(entry.variants['1k']?.roughness).toBe(entry.variants['512']?.roughness);
      expect(getAssetFilePaths(entry)).toHaveLength(7);
      expect(selectTextureVariant(entry, resolutionForTextureScale(2)).resolution).toBe('2k');
      expect(selectTextureVariant(entry, resolutionForTextureScale(0.5)).resolution).toBe('512');
    }
  });

  it('ships the full 512, 1K and 2K ladder for the TASK-077 home finishes', () => {
    for (const key of ['homeBrick', 'homeWalnut', 'homeHerringbone'] as const) {
      const entry = ASSET_MANIFEST.textures[key];
      expect(Object.keys(entry.variants).sort()).toEqual(['1k', '2k', '512']);
      expect(entry.license).toBe('CC0 1.0');
      expect(getAssetFilePaths(entry)).toHaveLength(7);
    }
  });

  it('ships 512 and 2K variants for bark', () => {
    const entry = ASSET_MANIFEST.textures.bark;
    expect(Object.keys(entry.variants).sort()).toEqual(['2k', '512']);
    expect(getAssetFilePaths(entry)).toHaveLength(6);
    expect(selectTextureVariant(entry, '1k').resolution).toBe('2k');
  });

  it('requires idle and walk clips on the animated humanoid probe', () => {
    expect(ASSET_ENTRIES.humanoid.requiredClips).toEqual(['Idle', 'Walk']);
    expect(ASSET_ENTRIES.humanoid.clips).toEqual(expect.arrayContaining(['Idle', 'Walk']));
  });

  it('registers the two MakeHuman bodies under the remy and kate ids without a playback clip claim', () => {
    expect(ASSET_ENTRIES.remy.path).toBe('/assets/makehuman/bodies/male.glb');
    expect(ASSET_ENTRIES.kate.path).toBe('/assets/makehuman/bodies/female.glb');
    // The bodies carry no clip: idle comes from the separate animation files.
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
      LieDown: '/assets/models/animations/lie-down.glb',
      Sleeping: '/assets/models/animations/sleeping.glb',
      WakeUp: '/assets/models/animations/wake-up.glb',
      Drink: '/assets/models/animations/drink.glb',
      SittingDrink: '/assets/models/animations/sitting-drink.glb',
      Eat: '/assets/models/animations/eat.glb',
    };
    const sharedVariantClips = {
      IdleRelaxed: '/assets/models/animations/idle-relaxed.glb',
      IdleArmsFolded: '/assets/models/animations/idle-arms-folded.glb',
      IdleHandOnHip: '/assets/models/animations/idle-hand-on-hip.glb',
      IdleShake: '/assets/models/animations/idle-shake.glb',
      TalkingGesture: '/assets/models/animations/talking-gesture.glb',
      TalkingNod: '/assets/models/animations/talking-nod.glb',
      WaveGreeting: '/assets/models/animations/wave-greeting.glb',
      SittingChat: '/assets/models/animations/sitting-chat.glb',
    };
    expect(CHARACTER_MODEL_ASSETS).toEqual({
      remy: {
        character: '/assets/makehuman/bodies/male.glb',
        idle: '/assets/models/animations/remy-idle.glb',
        walk: '/assets/models/animations/remy-walk.glb',
        run: '/assets/models/animations/remy-run.glb',
        wave: '/assets/models/animations/wave.glb',
        actionClips: sharedActionClips,
        variantClips: sharedVariantClips,
      },
      kate: {
        character: '/assets/makehuman/bodies/female.glb',
        idle: '/assets/models/animations/kate-idle.glb',
        walk: '/assets/models/animations/kate-walk.glb',
        run: '/assets/models/animations/kate-run.glb',
        wave: '/assets/models/animations/wave.glb',
        actionClips: sharedActionClips,
        variantClips: sharedVariantClips,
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

  it('counts the nine maps of the three grass variants', () => {
    expect(getAssetFilePaths(ASSET_ENTRIES.grass)).toEqual([
      '/assets/textures/grass/grass_ground_albedo_2048.webp',
      '/assets/textures/grass/grass_ground_normal_1024.webp',
      '/assets/textures/grass/grass_ground_roughness_1024.webp',
      '/assets/textures/grass/grass_ground_diff_1k.jpg',
      '/assets/textures/grass/grass_ground_nor_gl_1k.jpg',
      '/assets/textures/grass/grass_ground_rough_1k.jpg',
      '/assets/textures/grass/grass_ground_albedo_512.webp',
      '/assets/textures/grass/grass_ground_normal_512.webp',
      '/assets/textures/grass/grass_ground_roughness_512.webp',
    ]);
  });

  it('selects the requested texture resolution and falls back safely', () => {
    expect(selectTextureVariant(ASSET_ENTRIES.grass, '1k').resolution).toBe('1k');
    expect(selectTextureVariant(ASSET_ENTRIES.grass, '2k').resolution).toBe('2k');
    expect(selectTextureVariant(ASSET_ENTRIES.road, '512').resolution).toBe('512');
    expect(selectTextureVariant(ASSET_ENTRIES.road, '1k').resolution).toBe('1k');
    expect(selectTextureVariant(ASSET_ENTRIES.road, '2k').resolution).toBe('2k');
    expect(selectTextureVariant(ASSET_ENTRIES.roof, '2k').resolution).toBe('1k');
    expect(selectTextureVariant(ASSET_ENTRIES.carPaint, '2k').resolution).toBe('512');
  });

  it('maps texture scale 0.5 to 512, 1 to 1K and 2 to 2K', () => {
    expect(resolutionForTextureScale(0.5)).toBe('512');
    expect(resolutionForTextureScale(1)).toBe('1k');
    expect(resolutionForTextureScale(1.5)).toBe('1k');
    expect(resolutionForTextureScale(2)).toBe('2k');
  });

  it('adapts the shipped texture size to each quality tier', () => {
    const resolved = (['low', 'medium', 'high', 'ultra'] as const).map((setting) =>
      selectTextureVariant(
        ASSET_ENTRIES.pavement,
        resolutionForTextureScale(getGraphicsConfig(setting).textureScale),
      ),
    );
    expect(resolved.map((entry) => entry.resolution)).toEqual(['512', '1k', '2k', '2k']);
    expect(resolved[2]?.variant.albedo).toContain('_2048.webp');
    expect(resolved[2]?.variant.normal).toContain('_1024.webp');
  });

  it('registers the eight agent-api models under exact same-origin paths', () => {
    const expected = {
      cherryBlossom: '/assets/models/foliage/cherry-tree-blossom.glb',
      oliveTree: '/assets/models/foliage/olive-tree.glb',
      figTree: '/assets/models/foliage/fig-tree.glb',
      shrubClump: '/assets/models/foliage/shrub-clump.glb',
      parkSwingSet: '/assets/models/props/park-swing-set.glb',
      parkSeesaw: '/assets/models/props/park-seesaw.glb',
      parkLampPost: '/assets/models/props/park-lamp-post.glb',
      circularFlowerBed: '/assets/models/props/circular-flower-bed.glb',
    } as const;
    const entries = [
      ASSET_MANIFEST.foliage.cherryBlossom,
      ASSET_MANIFEST.foliage.oliveTree,
      ASSET_MANIFEST.foliage.figTree,
      ASSET_MANIFEST.foliage.shrubClump,
      ASSET_MANIFEST.parkProps.parkSwingSet,
      ASSET_MANIFEST.parkProps.parkSeesaw,
      ASSET_MANIFEST.parkProps.parkLampPost,
      ASSET_MANIFEST.parkProps.circularFlowerBed,
    ];
    expect(entries).toHaveLength(8);
    for (const [key, entry] of Object.entries(expected)) {
      expect(ASSET_PATHS[key as keyof typeof expected]).toBe(entry);
      const manifestEntry = entries.find((candidate) => candidate.path === entry);
      expect(manifestEntry).toBeDefined();
      expect(manifestEntry?.provider).toBe('3DAssets.dev');
      expect(manifestEntry?.intakeMethod).toBe('agent-api');
      expect(manifestEntry?.license).toBe('CC0 1.0');
      expect(manifestEntry?.licenseUrl).toBe('https://creativecommons.org/publicdomain/zero/1.0/');
      expect(manifestEntry?.attributionText).toBeNull();
      expect(manifestEntry?.modifications).toMatch(/byte-identical/);
      expect(manifestEntry?.downloaderNote).toMatch(/Credential-free HTTPS/);
      expect(manifestEntry?.receivedFiles).toHaveLength(1);
      expect(manifestEntry?.agentApi?.provider).toBe('3DAssets.dev');
      expect(manifestEntry?.agentApi?.intakeMethod).toBe('agent-api');
      expect(manifestEntry?.agentApi?.status).toBe('published');
      expect(manifestEntry?.agentApi?.licenseSlug).toBe('cc0-1.0');
      expect(manifestEntry?.agentApi?.attributionText).toBeNull();
      expect(manifestEntry?.agentApi?.aiGenerated).toBe(true);
      expect(manifestEntry?.agentApi?.retrievedAt).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(manifestEntry?.agentApi?.reviewedAt).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(manifestEntry?.agentApi?.downloadUrls).toHaveLength(1);
      for (const url of manifestEntry?.agentApi?.downloadUrls ?? []) {
        expect(url).toMatch(/^https:\/\/cdn\.3dassets\.dev\/assets\/\d+\/v1\/model\.glb$/);
      }
      for (const extension of [
        ...(manifestEntry?.agentApi?.extensionsUsed ?? []),
        ...(manifestEntry?.agentApi?.extensionsRequired ?? []),
      ]) {
        expect(['KHR_mesh_quantization', 'EXT_texture_webp']).toContain(extension);
      }
      expect(manifestEntry?.agentApi?.derivative.path).toBe(entry);
      expect(manifestEntry?.agentApi?.derivative.sha256).toMatch(/^[0-9a-f]{64}$/);
      expect(manifestEntry?.agentApi?.derivative.bytes).toBeGreaterThan(0);
    }
    for (const entry of entries) expect(getAssetFilePaths(entry)).toEqual([entry.path]);
  });

  it('retires the paddock model from every manifest surface', () => {
    const paths = getAllAssetPaths();
    expect(paths).not.toContain('/assets/models/foliage/paddock-tree.glb');
    expect(Object.keys(ASSET_MANIFEST.foliage).sort()).toEqual([
      'cherryBlossom',
      'figTree',
      'oliveTree',
      'shrubClump',
    ]);
    expect(Object.keys(ASSET_ENTRIES)).not.toContain('paddockTree');
    expect(Object.keys(ASSET_PATHS)).not.toContain('paddockTree');
    expect(ALL_ASSET_ENTRIES.some((entry) => entry.id === '3dassets-paddockTree')).toBe(false);
  });

  it('points the two trunk models at the TASK-024 visual-fit evidence', () => {
    for (const [key, assetId, slug] of [
      ['oliveTree', '37095', 'greek-island-village-and-harbour-olive-tree-b7baf3c7'],
      ['figTree', '37096', 'greek-island-village-and-harbour-fig-tree-15e48fe1'],
    ] as const) {
      const entry = ASSET_MANIFEST.foliage[key];
      expect(entry.agentApi?.assetId).toBe(assetId);
      expect(entry.agentApi?.slug).toBe(slug);
      expect(entry.agentApi?.visualFitEvidence).toBe(
        `docs/reviews/TASK-024/source-selection.json#${key}`,
      );
      expect(entry.agentApi?.reviewedAt).toBe('2026-12-10');
      expect(entry.agentApi?.derivative.sha256).toBe(entry.agentApi?.receivedFiles[0]?.sha256);
    }
    expect(ASSET_MANIFEST.foliage.cherryBlossom.agentApi?.visualFitEvidence).toBe(
      'docs/reviews/TASK-019/source-selection.json#cherryBlossom',
    );
  });

  it('resolves the single 512 foliage and garden variant at every texture scale', () => {
    for (const key of ['foliage', 'garden'] as const) {
      const asset = ASSET_MANIFEST.textures[key];
      for (const scale of [0.5, 1]) {
        expect(selectTextureVariant(asset, resolutionForTextureScale(scale)).resolution).toBe(
          '512',
        );
      }
      expect(Object.keys(asset.variants)).toEqual(['512']);
    }
  });

  it('ships 2K only for the six TASK-043 and two TASK-044 Poly Haven materials and no KTX2/Basis asset', () => {
    for (const path of getAllAssetPaths()) {
      expect(path).not.toMatch(/\.(ktx2|basis)$/i);
      expect(path).not.toMatch(/_4096|_4k/i);
    }
    const withTwoK = Object.entries(ASSET_MANIFEST.textures)
      .filter(([, asset]) => asset.variants['2k'])
      .map(([key]) => key)
      .sort();
    expect(withTwoK).toEqual([
      'bark',
      'buildingStucco',
      'facade',
      'grass',
      'homeBrick',
      'homeHerringbone',
      'homeWalnut',
      'mallMarble',
      'mallOak',
      'pavement',
      'road',
    ]);
    for (const key of withTwoK) {
      const variant =
        ASSET_MANIFEST.textures[key as keyof typeof ASSET_MANIFEST.textures].variants['2k'];
      expect(variant?.albedo).toMatch(/_2048\.webp$/);
      expect(variant?.normal).toMatch(/_1024\.webp$/);
      expect(variant?.roughness).toMatch(/_1024\.webp$/);
    }
  });
});
