/**
 * Central inventory for every third-party asset shipped with the web app.
 *
 * Keep this file dependency-free apart from erased type imports:
 * `scripts/verify-assets.mjs` imports it with Node's TypeScript stripping to
 * validate file signatures and attribution.
 */

import type { CharacterModel } from '@the-simsis/game-types';

export type AssetKind = 'model' | 'texture' | 'hdri';

export type TextureResolution = '512' | '1k' | '2k';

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

export type CharacterClipRole =
  | 'Idle'
  | 'Walk'
  | 'Run'
  | 'Wave'
  | 'SitDown'
  | 'Sitting'
  | 'StandUp'
  | 'Talking'
  | 'SittingTalking';

export interface ModelAsset extends AssetAttribution {
  readonly kind: 'model';
  readonly path: string;
  readonly clips?: readonly string[];
  readonly requiredClips?: readonly string[];
  readonly clipRole?: CharacterClipRole;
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

const MIXAMO_SOURCE = 'https://www.mixamo.com/';
const MIXAMO_LICENSE = 'Mixamo License';
const MIXAMO_LICENSE_URL = 'https://helpx.adobe.com/creative-cloud/faq/mixamo-faq.html';

const REMY: ModelAsset = {
  id: 'mixamo-remy',
  kind: 'model',
  title: 'Remy',
  author: 'Mixamo (Adobe)',
  sourceUrl: MIXAMO_SOURCE,
  license: MIXAMO_LICENSE,
  licenseUrl: MIXAMO_LICENSE_URL,
  modifications:
    'Converted from the user-provided Remy.fbx to glTF 2.0 with assimp, then optimized with glTF Transform using float positions (no quantization), WebP textures at 1024 px, and untouched named meshes/materials. The embedded mixamo.com clip is a seated pose and is not used for playback; idle comes from remy-idle.glb. Root translation and scale are removed at runtime; only quaternion tracks play.',
  path: '/assets/models/characters/remy.glb',
};

const KATE: ModelAsset = {
  id: 'mixamo-kate',
  kind: 'model',
  title: 'Kate',
  author: 'Mixamo (Adobe)',
  sourceUrl: MIXAMO_SOURCE,
  license: MIXAMO_LICENSE,
  licenseUrl: MIXAMO_LICENSE_URL,
  modifications:
    'Converted from the user-provided Kate.fbx to glTF 2.0 with assimp, then optimized with glTF Transform using float positions (no quantization), WebP textures at 1024 px, and untouched named meshes/materials. The embedded mixamo.com clip is a seated pose and is not used for playback; idle comes from kate-idle.glb. Root translation and scale are removed at runtime; only quaternion tracks play.',
  path: '/assets/models/characters/kate.glb',
};

const REMY_IDLE: ModelAsset = {
  id: 'mixamo-remy-idle',
  kind: 'model',
  title: 'Remy Idle',
  author: 'Mixamo (Adobe)',
  sourceUrl: MIXAMO_SOURCE,
  license: MIXAMO_LICENSE,
  licenseUrl: MIXAMO_LICENSE_URL,
  modifications:
    'Converted from the user-provided male-locomotion idle.fbx to glTF 2.0 with assimp, recompressed with glTF Transform without geometry or texture compression to preserve keyframes, and renamed Idle. Root translation and scale are removed at runtime; helper-node rotations are remapped to base bones.',
  path: '/assets/models/animations/remy-idle.glb',
  clips: ['Idle'],
  requiredClips: ['Idle'],
  clipRole: 'Idle',
};

const KATE_IDLE: ModelAsset = {
  id: 'mixamo-kate-idle',
  kind: 'model',
  title: 'Kate Idle',
  author: 'Mixamo (Adobe)',
  sourceUrl: MIXAMO_SOURCE,
  license: MIXAMO_LICENSE,
  licenseUrl: MIXAMO_LICENSE_URL,
  modifications:
    'Converted from the user-provided female-locomotion idle.fbx to glTF 2.0 with assimp, recompressed with glTF Transform without geometry or texture compression to preserve keyframes, and renamed Idle. Root translation and scale are removed at runtime; helper-node rotations are remapped to base bones.',
  path: '/assets/models/animations/kate-idle.glb',
  clips: ['Idle'],
  requiredClips: ['Idle'],
  clipRole: 'Idle',
};

const REMY_WALK: ModelAsset = {
  id: 'mixamo-remy-walk',
  kind: 'model',
  title: 'Remy Walk',
  author: 'Mixamo (Adobe)',
  sourceUrl: MIXAMO_SOURCE,
  license: MIXAMO_LICENSE,
  licenseUrl: MIXAMO_LICENSE_URL,
  modifications:
    'Converted from the user-provided male-locomotion walking.fbx to glTF 2.0 with assimp, recompressed with glTF Transform without geometry or texture compression to preserve keyframes, and renamed Walk. Root translation and scale are removed at runtime; helper-node rotations are remapped to base bones.',
  path: '/assets/models/animations/remy-walk.glb',
  clips: ['Walk'],
  requiredClips: ['Walk'],
  clipRole: 'Walk',
};

const REMY_RUN: ModelAsset = {
  id: 'mixamo-remy-run',
  kind: 'model',
  title: 'Remy Run',
  author: 'Mixamo (Adobe)',
  sourceUrl: MIXAMO_SOURCE,
  license: MIXAMO_LICENSE,
  licenseUrl: MIXAMO_LICENSE_URL,
  modifications:
    'Converted from the user-provided male-locomotion running.fbx to glTF 2.0 with assimp, recompressed with glTF Transform without geometry or texture compression to preserve keyframes, and renamed Run. Root translation and scale are removed at runtime; helper-node rotations are remapped to base bones.',
  path: '/assets/models/animations/remy-run.glb',
  clips: ['Run'],
  requiredClips: ['Run'],
  clipRole: 'Run',
};

const KATE_WALK: ModelAsset = {
  id: 'mixamo-kate-walk',
  kind: 'model',
  title: 'Kate Walk',
  author: 'Mixamo (Adobe)',
  sourceUrl: MIXAMO_SOURCE,
  license: MIXAMO_LICENSE,
  licenseUrl: MIXAMO_LICENSE_URL,
  modifications:
    'Converted from the user-provided female-locomotion walking.fbx to glTF 2.0 with assimp, recompressed with glTF Transform without geometry or texture compression to preserve keyframes, and renamed Walk. Root translation and scale are removed at runtime; helper-node rotations are remapped to base bones.',
  path: '/assets/models/animations/kate-walk.glb',
  clips: ['Walk'],
  requiredClips: ['Walk'],
  clipRole: 'Walk',
};

const KATE_RUN: ModelAsset = {
  id: 'mixamo-kate-run',
  kind: 'model',
  title: 'Kate Run',
  author: 'Mixamo (Adobe)',
  sourceUrl: MIXAMO_SOURCE,
  license: MIXAMO_LICENSE,
  licenseUrl: MIXAMO_LICENSE_URL,
  modifications:
    'Converted from the user-provided female-locomotion running.fbx to glTF 2.0 with assimp, recompressed with glTF Transform without geometry or texture compression to preserve keyframes, and renamed Run. Root translation and scale are removed at runtime; helper-node rotations are remapped to base bones.',
  path: '/assets/models/animations/kate-run.glb',
  clips: ['Run'],
  requiredClips: ['Run'],
  clipRole: 'Run',
};

const WAVE: ModelAsset = {
  id: 'mixamo-wave',
  kind: 'model',
  title: 'Wave',
  author: 'Mixamo (Adobe)',
  sourceUrl: MIXAMO_SOURCE,
  license: MIXAMO_LICENSE,
  licenseUrl: MIXAMO_LICENSE_URL,
  modifications:
    'Converted from the user-provided waving.fbx to glTF 2.0 with assimp, recompressed with glTF Transform without geometry or texture compression to preserve keyframes, and renamed Wave. Animation-only: no meshes, skins, textures, or cameras. Root translation and scale are removed at runtime; helper-node rotations are remapped to base bones. Shared by both Remy and Kate presets.',
  path: '/assets/models/animations/wave.glb',
  clips: ['Wave'],
  requiredClips: ['Wave'],
  clipRole: 'Wave',
};

const SIT_DOWN: ModelAsset = {
  id: 'mixamo-sit-down',
  kind: 'model',
  title: 'Sit Down',
  author: 'Mixamo (Adobe)',
  sourceUrl: MIXAMO_SOURCE,
  license: MIXAMO_LICENSE,
  licenseUrl: MIXAMO_LICENSE_URL,
  modifications:
    'Converted from the user-provided common-gestures sitting.fbx to glTF 2.0 with assimp, recompressed with glTF Transform without geometry or texture compression to preserve keyframes, and renamed SitDown. Animation-only: no meshes, skins, textures, or cameras. Root translation and scale are removed at runtime; helper-node rotations are remapped to base bones. Shared by both Remy and Kate presets.',
  path: '/assets/models/animations/sit-down.glb',
  clips: ['SitDown'],
  requiredClips: ['SitDown'],
  clipRole: 'SitDown',
};

const SITTING: ModelAsset = {
  id: 'mixamo-sitting',
  kind: 'model',
  title: 'Sitting',
  author: 'Mixamo (Adobe)',
  sourceUrl: MIXAMO_SOURCE,
  license: MIXAMO_LICENSE,
  licenseUrl: MIXAMO_LICENSE_URL,
  modifications:
    'Converted from the user-provided male-locomotion sitting idle.fbx to glTF 2.0 with assimp, recompressed with glTF Transform without geometry or texture compression to preserve keyframes, and renamed Sitting. Animation-only: no meshes, skins, textures, or cameras. Root translation and scale are removed at runtime; helper-node rotations are remapped to base bones. Shared by both Remy and Kate presets.',
  path: '/assets/models/animations/sitting.glb',
  clips: ['Sitting'],
  requiredClips: ['Sitting'],
  clipRole: 'Sitting',
};

const STAND_UP: ModelAsset = {
  id: 'mixamo-stand-up',
  kind: 'model',
  title: 'Stand Up',
  author: 'Mixamo (Adobe)',
  sourceUrl: MIXAMO_SOURCE,
  license: MIXAMO_LICENSE,
  licenseUrl: MIXAMO_LICENSE_URL,
  modifications:
    'Converted from the user-provided common-gestures stand up.fbx to glTF 2.0 with assimp, recompressed with glTF Transform without geometry or texture compression to preserve keyframes, and renamed StandUp. Animation-only: no meshes, skins, textures, or cameras. Root translation and scale are removed at runtime; helper-node rotations are remapped to base bones. Shared by both Remy and Kate presets.',
  path: '/assets/models/animations/stand-up.glb',
  clips: ['StandUp'],
  requiredClips: ['StandUp'],
  clipRole: 'StandUp',
};

const TALKING: ModelAsset = {
  id: 'mixamo-talking',
  kind: 'model',
  title: 'Talking',
  author: 'Mixamo (Adobe)',
  sourceUrl: MIXAMO_SOURCE,
  license: MIXAMO_LICENSE,
  licenseUrl: MIXAMO_LICENSE_URL,
  modifications:
    'Converted from the user-provided common-gestures talking-1.fbx to glTF 2.0 with assimp, recompressed with glTF Transform without geometry or texture compression to preserve keyframes, and renamed Talking. Animation-only: no meshes, skins, textures, or cameras. Root translation and scale are removed at runtime; helper-node rotations are remapped to base bones. Shared by both Remy and Kate presets.',
  path: '/assets/models/animations/talking.glb',
  clips: ['Talking'],
  requiredClips: ['Talking'],
  clipRole: 'Talking',
};

const SITTING_TALKING: ModelAsset = {
  id: 'mixamo-sitting-talking',
  kind: 'model',
  title: 'Sitting Talking',
  author: 'Mixamo (Adobe)',
  sourceUrl: MIXAMO_SOURCE,
  license: MIXAMO_LICENSE,
  licenseUrl: MIXAMO_LICENSE_URL,
  modifications:
    'Converted from the user-provided common-gestures sitting talking.fbx to glTF 2.0 with assimp, recompressed with glTF Transform without geometry or texture compression to preserve keyframes, and renamed SittingTalking. Animation-only: no meshes, skins, textures, or cameras. Root translation and scale are removed at runtime; helper-node rotations are remapped to base bones. Shared by both Remy and Kate presets.',
  path: '/assets/models/animations/sitting-talking.glb',
  clips: ['SittingTalking'],
  requiredClips: ['SittingTalking'],
  clipRole: 'SittingTalking',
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
  remy: REMY,
  kate: KATE,
  remyIdle: REMY_IDLE,
  kateIdle: KATE_IDLE,
  remyWalk: REMY_WALK,
  remyRun: REMY_RUN,
  kateWalk: KATE_WALK,
  kateRun: KATE_RUN,
  wave: WAVE,
  sitDown: SIT_DOWN,
  sitting: SITTING,
  standUp: STAND_UP,
  talking: TALKING,
  sittingTalking: SITTING_TALKING,
  bench: BENCH,
  grass: GRASS,
  environment: LATE_AFTERNOON_HDRI,
} as const;

/** Iterable form for verification and attribution checks. */
export const ALL_ASSET_ENTRIES: readonly AssetEntry[] = [
  HUMANOID,
  REMY,
  KATE,
  REMY_IDLE,
  KATE_IDLE,
  REMY_WALK,
  REMY_RUN,
  KATE_WALK,
  KATE_RUN,
  WAVE,
  SIT_DOWN,
  SITTING,
  STAND_UP,
  TALKING,
  SITTING_TALKING,
  BENCH,
  GRASS,
  LATE_AFTERNOON_HDRI,
];

/**
 * Spec-shaped manifest. Entries are richer than bare paths so licence data
 * travels with every asset and cannot drift away from its runtime URL.
 */
export const ASSET_MANIFEST = {
  characters: { base: HUMANOID, remy: REMY, kate: KATE },
  animations: {
    remyIdle: REMY_IDLE,
    kateIdle: KATE_IDLE,
    remyWalk: REMY_WALK,
    remyRun: REMY_RUN,
    kateWalk: KATE_WALK,
    kateRun: KATE_RUN,
    wave: WAVE,
    sitDown: SIT_DOWN,
    sitting: SITTING,
    standUp: STAND_UP,
    talking: TALKING,
    sittingTalking: SITTING_TALKING,
  },
  props: { bench: BENCH },
  textures: { grass: GRASS },
  hdri: { '1k': LATE_AFTERNOON_HDRI },
} as const;

/** Convenience paths for components that only need a URL. */
export const ASSET_PATHS = {
  humanoid: HUMANOID.path,
  remy: REMY.path,
  kate: KATE.path,
  remyIdle: REMY_IDLE.path,
  kateIdle: KATE_IDLE.path,
  remyWalk: REMY_WALK.path,
  remyRun: REMY_RUN.path,
  kateWalk: KATE_WALK.path,
  kateRun: KATE_RUN.path,
  wave: WAVE.path,
  sitDown: SIT_DOWN.path,
  sitting: SITTING.path,
  standUp: STAND_UP.path,
  talking: TALKING.path,
  sittingTalking: SITTING_TALKING.path,
  bench: BENCH.path,
  grass: GRASS_1K,
  environment1k: LATE_AFTERNOON_HDRI.path,
} as const;

export interface CharacterModelAssets {
  readonly character: string;
  readonly idle: string;
  readonly walk: string;
  readonly run: string;
  readonly wave: string;
  /** Action-overlay clip paths keyed by catalog role; Wave stays a named field. */
  readonly actionClips: Partial<Record<CharacterClipRole, string>>;
}

const SHARED_ACTION_CLIPS: Partial<Record<CharacterClipRole, string>> = {
  SitDown: SIT_DOWN.path,
  Sitting: SITTING.path,
  StandUp: STAND_UP.path,
  Talking: TALKING.path,
  SittingTalking: SITTING_TALKING.path,
};

/**
 * Maps the closed appearance preset to its fixed ship paths. Runtime code
 * indexes this object; it never interpolates the user-supplied value into a URL.
 * The character GLB's embedded clip is a seated pose, so idle always comes from
 * the separate animation file. Both presets share the same wave.glb and the
 * generic action clip map, so a new catalog clip is registered in one place.
 */
export const CHARACTER_MODEL_ASSETS: Record<CharacterModel, CharacterModelAssets> = {
  remy: {
    character: REMY.path,
    idle: REMY_IDLE.path,
    walk: REMY_WALK.path,
    run: REMY_RUN.path,
    wave: WAVE.path,
    actionClips: SHARED_ACTION_CLIPS,
  },
  kate: {
    character: KATE.path,
    idle: KATE_IDLE.path,
    walk: KATE_WALK.path,
    run: KATE_RUN.path,
    wave: WAVE.path,
    actionClips: SHARED_ACTION_CLIPS,
  },
};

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

  const resolutions: readonly TextureResolution[] = ['2k', '1k', '512'];
  for (const resolution of resolutions) {
    const variant = asset.variants[resolution];
    if (variant) {
      return { resolution, variant };
    }
  }

  throw new Error(`Texture asset "${asset.id}" has no resolution variants`);
}

/**
 * Maps the tier texture multiplier to a committed variant. Low selects the
 * 512 set; Medium and above select the 1K set. No 2K file ships.
 */
export function resolutionForTextureScale(textureScale: number): TextureResolution {
  return textureScale <= 0.5 ? '512' : '1k';
}
