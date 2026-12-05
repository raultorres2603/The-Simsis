/**
 * Central inventory for every third-party asset shipped with the web app.
 *
 * Keep this file dependency-free: `scripts/verify-assets.mjs` imports it with
 * Node's TypeScript stripping to validate file signatures and attribution.
 */

export type AssetKind = 'model' | 'texture' | 'hdri';

export type TextureResolution = '1k' | '2k';

export interface AssetAttribution {
  readonly id: string;
  readonly kind: AssetKind;
  readonly title: string;
  readonly author: string;
  readonly sourceUrl: string;
  readonly originalSourceUrl?: string;
  readonly license: string;
  readonly licenseUrl: string;
  readonly modifications: string;
}

export interface ModelAsset extends AssetAttribution {
  readonly kind: 'model';
  readonly path: string;
  readonly clips?: readonly string[];
  readonly requiredClips?: readonly string[];
}

export interface PBRTextureVariant {
  readonly albedo: string;
  readonly normal: string;
  readonly roughness: string;
}

export interface TextureAsset extends AssetAttribution {
  readonly kind: 'texture';
  readonly variants: Partial<Record<TextureResolution, PBRTextureVariant>>;
  readonly repeat: readonly [number, number];
}

export interface HdriAsset extends AssetAttribution {
  readonly kind: 'hdri';
  readonly path: string;
}

export type AssetEntry = ModelAsset | TextureAsset | HdriAsset;

const HUMANOID: ModelAsset = {
  id: 'quaternius-animated-human',
  kind: 'model',
  title: 'Animated Human',
  author: 'Quaternius',
  sourceUrl: 'https://poly.pizza/m/c3Ibh9I3udk',
  originalSourceUrl: 'https://quaternius.com',
  license: 'CC0 1.0',
  licenseUrl: 'https://creativecommons.org/publicdomain/zero/1.0/',
  modifications:
    'None by this project. The GLB is used as downloaded from Poly Pizza, which converted the original FBX to GLB.',
  path: '/assets/models/characters/humanoid.glb',
  clips: ['ArmatureAction.002', 'Death', 'Idle', 'Jump', 'Punch', 'Run', 'Walk', 'Working'],
  requiredClips: ['Idle', 'Walk'],
};

const BENCH: ModelAsset = {
  id: 'quaternius-bench',
  kind: 'model',
  title: 'Bench',
  author: 'Quaternius',
  sourceUrl: 'https://poly.pizza/m/jLxjFxFRpw',
  originalSourceUrl: 'https://quaternius.com',
  license: 'CC0 1.0',
  licenseUrl: 'https://creativecommons.org/publicdomain/zero/1.0/',
  modifications:
    'None by this project. The GLB is used as downloaded from Poly Pizza, which converted the original FBX to GLB.',
  path: '/assets/models/props/bench.glb',
};

const GRASS_1K: PBRTextureVariant = {
  albedo: '/assets/textures/grass/grass_ground_diff_1k.jpg',
  normal: '/assets/textures/grass/grass_ground_nor_gl_1k.jpg',
  roughness: '/assets/textures/grass/grass_ground_rough_1k.jpg',
};

const GRASS: TextureAsset = {
  id: 'polyhaven-grass-ground',
  kind: 'texture',
  title: 'Grass Ground',
  author: 'Charlotte Baglioni',
  sourceUrl: 'https://polyhaven.com/a/grass_ground',
  license: 'CC0',
  licenseUrl: 'https://creativecommons.org/publicdomain/zero/1.0/',
  modifications: 'None. The 1K JPG variant is used as downloaded; no color or content edits.',
  variants: { '1k': GRASS_1K },
  repeat: [6, 6],
};

const LATE_AFTERNOON_HDRI: HdriAsset = {
  id: 'polyhaven-kiara-7-late-afternoon',
  kind: 'hdri',
  title: 'Kiara 7 Late-Afternoon',
  author: 'Greg Zaal',
  sourceUrl: 'https://polyhaven.com/a/kiara_7_late-afternoon',
  license: 'CC0',
  licenseUrl: 'https://creativecommons.org/publicdomain/zero/1.0/',
  modifications: 'None. The 1K HDR variant is used as downloaded.',
  path: '/assets/hdri/kiara_7_late-afternoon_1k.hdr',
};

/** Flat, typed inventory used by loaders, tests, and the verification script. */
export const ASSET_ENTRIES = {
  humanoid: HUMANOID,
  bench: BENCH,
  grass: GRASS,
  environment: LATE_AFTERNOON_HDRI,
} as const;

/** Iterable form for verification and attribution checks. */
export const ALL_ASSET_ENTRIES: readonly AssetEntry[] = [
  HUMANOID,
  BENCH,
  GRASS,
  LATE_AFTERNOON_HDRI,
];

/**
 * Spec-shaped manifest. Entries are richer than bare paths so licence data
 * travels with every asset and cannot drift away from its runtime URL.
 */
export const ASSET_MANIFEST = {
  characters: { base: HUMANOID },
  props: { bench: BENCH },
  textures: { grass: GRASS },
  hdri: { '1k': LATE_AFTERNOON_HDRI },
} as const;

/** Convenience paths for components that only need a URL. */
export const ASSET_PATHS = {
  humanoid: HUMANOID.path,
  bench: BENCH.path,
  grass: GRASS_1K,
  environment1k: LATE_AFTERNOON_HDRI.path,
} as const;

export function getTextureFilePaths(asset: TextureAsset): readonly string[] {
  return Object.values(asset.variants).flatMap((variant) =>
    variant ? [variant.albedo, variant.normal, variant.roughness] : [],
  );
}

export function getAssetFilePaths(entry: AssetEntry): readonly string[] {
  return entry.kind === 'texture' ? getTextureFilePaths(entry) : [entry.path];
}

export function getAllAssetPaths(): readonly string[] {
  return ALL_ASSET_ENTRIES.flatMap(getAssetFilePaths);
}

/**
 * Picks the requested variant, then falls back to the largest available one.
 * The scene rebuild can request 2K before a 2K download exists without
 * breaking; it receives the 1K set and a resolved resolution label.
 */
export function selectTextureVariant(
  asset: TextureAsset,
  preferred: TextureResolution,
): { resolution: TextureResolution; variant: PBRTextureVariant } {
  const exact = asset.variants[preferred];
  if (exact) {
    return { resolution: preferred, variant: exact };
  }

  const resolutions: readonly TextureResolution[] = ['2k', '1k'];
  for (const resolution of resolutions) {
    const variant = asset.variants[resolution];
    if (variant) {
      return { resolution, variant };
    }
  }

  throw new Error(`Texture asset "${asset.id}" has no resolution variants`);
}
