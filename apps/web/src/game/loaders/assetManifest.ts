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

/** Canonical wrapping for a shared texture URL. */
export type TextureWrap = 'repeat' | 'clamp';

export type AssetProvider = 'ShareTextures' | 'Poly Haven' | 'ambientCG';

export type AssetIntakeMethod = 'manual-browser' | 'scripted-download' | 'repository-derived';

/** Sanitized received-source inventory for a manual-browser intake. */
export interface ReceivedAssetFile {
  readonly basename: string;
  readonly bytes: number;
  readonly sha256: string;
}

/** Declared fallback order, largest first; no 2K file ships today. */
export const TEXTURE_RESOLUTIONS: readonly TextureResolution[] = ['2k', '1k', '512'];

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
  /**
   * ISO date (YYYY-MM-DD) on which the source files were retrieved. Optional
   * for legacy entries and mandatory for the photographic texture entries.
   */
  readonly retrievedAt?: string;
  /** Exact HTTPS download URLs. Mandatory for the photographic textures. */
  readonly downloadUrls?: readonly string[];
  /** Original asset provider for photographic intake (TASK-017). */
  readonly provider?: AssetProvider;
  /** How the source bytes were obtained (TASK-017). */
  readonly intakeMethod?: AssetIntakeMethod;
  /** Sanitized manual-download note; mandatory for ShareTextures entries. */
  readonly downloaderNote?: string;
  /** Sanitized received basenames/bytes/SHA-256 for a manual intake. */
  readonly receivedFiles?: readonly ReceivedAssetFile[];
  /** Original ShareTextures asset page when this entry is a fallback. */
  readonly fallbackFrom?: string;
  /** Specific reason the fallback was selected. */
  readonly fallbackReason?: string;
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
  /** Canonical wrapping; every consumer must match it for the shared URLs. */
  readonly wrap: TextureWrap;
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

const GRASS_512: PBRTextureVariant = {
  albedo: '/assets/textures/grass/grass_ground_albedo_512.webp',
  normal: '/assets/textures/grass/grass_ground_normal_512.webp',
  roughness: '/assets/textures/grass/grass_ground_roughness_512.webp',
};

const GRASS: TextureAsset = {
  id: 'polyhaven-grass-ground',
  kind: 'texture',
  title: 'Grass Ground',
  author: 'Charlotte Baglioni',
  sourceUrl: 'https://polyhaven.com/a/grass_ground',
  license: 'CC0 1.0',
  licenseUrl: 'https://creativecommons.org/publicdomain/zero/1.0/',
  modifications:
    'The 1K JPG variant is used as downloaded with no color or content edits. The 512 WebP variant was derived offline by Lanczos downsampling (albedo quality 88, normal quality 95, roughness quality 90, metadata stripped) for the Low tier.',
  retrievedAt: '2026-12-06',
  provider: 'Poly Haven',
  intakeMethod: 'scripted-download',
  downloadUrls: [
    'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/grass_ground/grass_ground_diff_1k.jpg',
    'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/grass_ground/grass_ground_nor_gl_1k.jpg',
    'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/grass_ground/grass_ground_rough_1k.jpg',
  ],
  variants: { '1k': GRASS_1K, '512': GRASS_512 },
  repeat: [32, 32],
  wrap: 'repeat',
};

const CC0_LICENSE = 'CC0 1.0';
const CC0_URL = 'https://creativecommons.org/publicdomain/zero/1.0/';

const ROAD: TextureAsset = {
  id: 'polyhaven-asphalt-floor',
  kind: 'texture',
  title: 'Asphalt Floor',
  author: 'eye-candy.xyz',
  sourceUrl: 'https://polyhaven.com/a/asphalt_floor',
  license: CC0_LICENSE,
  licenseUrl: CC0_URL,
  modifications:
    'Lanczos resize to WebP: 1024 albedo (quality 88), 512 OpenGL +Y normal (quality 95), 512 roughness (quality 90), method 6. No color grading, crop, or content edit; metadata stripped. Runtime tint #b9d2eb and normalScale 0.35 are material settings.',
  retrievedAt: '2026-12-08',
  provider: 'Poly Haven',
  intakeMethod: 'scripted-download',
  downloadUrls: [
    'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/asphalt_floor/asphalt_floor_diff_1k.jpg',
    'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/asphalt_floor/asphalt_floor_nor_gl_1k.jpg',
    'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/asphalt_floor/asphalt_floor_rough_1k.jpg',
  ],
  variants: {
    '1k': {
      albedo: '/assets/textures/road/asphalt_floor_albedo_1024.webp',
      normal: '/assets/textures/road/asphalt_floor_normal_512.webp',
      roughness: '/assets/textures/road/asphalt_floor_roughness_512.webp',
    },
    '512': {
      albedo: '/assets/textures/road/asphalt_floor_albedo_512.webp',
      normal: '/assets/textures/road/asphalt_floor_normal_512.webp',
      roughness: '/assets/textures/road/asphalt_floor_roughness_512.webp',
    },
  },
  repeat: [1, 1],
  wrap: 'repeat',
};

const PAVEMENT: TextureAsset = {
  id: 'polyhaven-pavement-01',
  kind: 'texture',
  title: 'Pavement 01',
  author: 'Rob Tuytel',
  sourceUrl: 'https://polyhaven.com/a/pavement_01',
  license: CC0_LICENSE,
  licenseUrl: CC0_URL,
  modifications:
    'Lanczos resize to WebP (1024 albedo, 512 OpenGL +Y normal, 512 roughness). Albedo normalized from the 5th-95th Rec.709 luma percentile to the 0.65-1.0 range with equal R/G/B; data maps stay linear; metadata stripped. Runtime tint #d8c5aa and normalScale 0.55 are material settings.',
  retrievedAt: '2026-12-08',
  provider: 'Poly Haven',
  intakeMethod: 'scripted-download',
  downloadUrls: [
    'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/pavement_01/pavement_01_diff_1k.jpg',
    'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/pavement_01/pavement_01_nor_gl_1k.jpg',
    'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/pavement_01/pavement_01_rough_1k.jpg',
  ],
  variants: {
    '1k': {
      albedo: '/assets/textures/pavement/pavement_01_albedo_1024.webp',
      normal: '/assets/textures/pavement/pavement_01_normal_512.webp',
      roughness: '/assets/textures/pavement/pavement_01_roughness_512.webp',
    },
    '512': {
      albedo: '/assets/textures/pavement/pavement_01_albedo_512.webp',
      normal: '/assets/textures/pavement/pavement_01_normal_512.webp',
      roughness: '/assets/textures/pavement/pavement_01_roughness_512.webp',
    },
  },
  repeat: [1, 1],
  wrap: 'repeat',
};

const FACADE: TextureAsset = {
  id: 'polyhaven-beige-wall-001',
  kind: 'texture',
  title: 'Beige Wall 001',
  author: 'Dimitrios Savva (photography) and Rico Cilliers (processing)',
  sourceUrl: 'https://polyhaven.com/a/beige_wall_001',
  license: CC0_LICENSE,
  licenseUrl: CC0_URL,
  modifications:
    'Lanczos resize to WebP (1024 albedo, 512 OpenGL +Y normal, 512 roughness). Albedo normalized from the 5th-95th Rec.709 luma percentile to the 0.78-1.0 range with equal R/G/B; data maps stay linear; metadata stripped. Each building keeps its runtime wall tint and normalScale 0.45.',
  retrievedAt: '2026-12-08',
  provider: 'Poly Haven',
  intakeMethod: 'scripted-download',
  downloadUrls: [
    'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/beige_wall_001/beige_wall_001_diff_1k.jpg',
    'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/beige_wall_001/beige_wall_001_nor_gl_1k.jpg',
    'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/beige_wall_001/beige_wall_001_rough_1k.jpg',
  ],
  variants: {
    '1k': {
      albedo: '/assets/textures/facade/beige_wall_001_albedo_1024.webp',
      normal: '/assets/textures/facade/beige_wall_001_normal_512.webp',
      roughness: '/assets/textures/facade/beige_wall_001_roughness_512.webp',
    },
    '512': {
      albedo: '/assets/textures/facade/beige_wall_001_albedo_512.webp',
      normal: '/assets/textures/facade/beige_wall_001_normal_512.webp',
      roughness: '/assets/textures/facade/beige_wall_001_roughness_512.webp',
    },
  },
  repeat: [2, 2],
  wrap: 'repeat',
};

const BARK: TextureAsset = {
  id: 'polyhaven-bark-brown-02',
  kind: 'texture',
  title: 'Bark Brown 02',
  author: 'Rob Tuytel',
  sourceUrl: 'https://polyhaven.com/a/bark_brown_02',
  license: CC0_LICENSE,
  licenseUrl: CC0_URL,
  modifications:
    'Lanczos resize to 512 WebP: albedo quality 88, OpenGL +Y normal quality 95, roughness quality 90. Albedo normalized from the 5th-95th Rec.709 luma percentile to the 0.45-0.85 range with equal R/G/B; metadata stripped. Runtime tint #a67c5b, normalScale 0.90, repeat [2,3].',
  retrievedAt: '2026-12-08',
  provider: 'Poly Haven',
  intakeMethod: 'scripted-download',
  downloadUrls: [
    'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/bark_brown_02/bark_brown_02_diff_1k.jpg',
    'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/bark_brown_02/bark_brown_02_nor_gl_1k.jpg',
    'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/bark_brown_02/bark_brown_02_rough_1k.jpg',
  ],
  variants: {
    '512': {
      albedo: '/assets/textures/bark/bark_brown_02_albedo_512.webp',
      normal: '/assets/textures/bark/bark_brown_02_normal_512.webp',
      roughness: '/assets/textures/bark/bark_brown_02_roughness_512.webp',
    },
  },
  repeat: [2, 3],
  wrap: 'repeat',
};

const CAR_PAINT: TextureAsset = {
  id: 'polyhaven-blue-metal-plate',
  kind: 'texture',
  title: 'Blue Metal Plate',
  author: 'Rob Tuytel',
  sourceUrl: 'https://polyhaven.com/a/blue_metal_plate',
  license: CC0_LICENSE,
  licenseUrl: CC0_URL,
  modifications:
    'All three maps cropped to (left=320, top=256, right=704, bottom=640) to exclude vertical panel seams, then resized to 512 WebP: albedo quality 88, OpenGL +Y normal quality 95, roughness quality 90. Albedo normalized to the 0.75-1.0 Rec.709 luma range with equal R/G/B; roughness remapped per channel to 0.24 + 0.16 x source; metadata stripped. Runtime clamped UVs, normalScale 0.18, metalness 0.45, and per-instance paint tints.',
  retrievedAt: '2026-12-08',
  provider: 'Poly Haven',
  intakeMethod: 'scripted-download',
  downloadUrls: [
    'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/blue_metal_plate/blue_metal_plate_diff_1k.jpg',
    'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/blue_metal_plate/blue_metal_plate_nor_gl_1k.jpg',
    'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/blue_metal_plate/blue_metal_plate_rough_1k.jpg',
  ],
  variants: {
    '512': {
      albedo: '/assets/textures/car/car_paint_albedo_512.webp',
      normal: '/assets/textures/car/car_paint_normal_512.webp',
      roughness: '/assets/textures/car/car_paint_roughness_512.webp',
    },
  },
  repeat: [1, 1],
  wrap: 'clamp',
};

const FOLIAGE: TextureAsset = {
  id: 'ambientcg-leaf-set-001',
  kind: 'texture',
  title: 'Leaf Set 001',
  author: 'ambientCG',
  sourceUrl: 'https://ambientcg.com/a/LeafSet001',
  license: CC0_LICENSE,
  licenseUrl: CC0_URL,
  modifications:
    'The four named 1K JPG maps from the official ZIP were resized with Lanczos filtering to 512 WebP: albedo quality 88, OpenGL +Y normal quality 95, roughness quality 90. Albedo normalized from the opacity>128 Rec.709 luma 5th-95th percentile to the 0.55-1.0 range with equal R/G/B; source opacity became the WebP alpha channel; nearest opaque RGB dilated four pixels into transparent regions; metadata stripped. Runtime per-instance tint from the existing green/pink palettes and clamped UVs.',
  retrievedAt: '2026-12-08',
  provider: 'ambientCG',
  intakeMethod: 'scripted-download',
  downloadUrls: ['https://ambientcg.com/get?file=LeafSet001_1K-JPG.zip'],
  variants: {
    '512': {
      albedo: '/assets/textures/foliage/leaf_cluster_albedo_alpha_512.webp',
      normal: '/assets/textures/foliage/leaf_cluster_normal_512.webp',
      roughness: '/assets/textures/foliage/leaf_cluster_roughness_512.webp',
    },
  },
  repeat: [1, 1],
  wrap: 'clamp',
};

const MANUAL_DOWNLOADER_NOTE =
  'Manual interactive browser download from the asset page; no login, Patreon, API, or direct-link redistribution.';

const ROOF: TextureAsset = {
  id: 'sharetextures-roof-10',
  kind: 'texture',
  title: 'Roof 10',
  author: 'M.Tolga Arslan (processing), Ozgen Karagol Arslan (photography)',
  sourceUrl: 'https://www.sharetextures.com/textures/roof/roof-10',
  license: CC0_LICENSE,
  licenseUrl: CC0_URL,
  modifications:
    'Lanczos resize to WebP: 1024 and 512 albedo (quality 88), 512 OpenGL +Y normal (quality 95), 512 roughness (quality 90), method 6. Albedo converted to Rec.709 luma, normalized from the 5th-95th percentile to the 0.55-0.95 range with equal R/G/B. The received normal map uses the DirectX -Y convention (recorded), so its green channel was inverted once; data maps stay linear and metadata is stripped.',
  retrievedAt: '2026-12-08',
  provider: 'ShareTextures',
  intakeMethod: 'manual-browser',
  downloaderNote: MANUAL_DOWNLOADER_NOTE,
  receivedFiles: [
    {
      basename: 'roof_10-uNh-1K.zip',
      bytes: 14_606_846,
      sha256: '434ba2ac1030ffc549afedab05785274cbe1a864eb8a2f1dbc3812034d9e39a3',
    },
  ],
  variants: {
    '1k': {
      albedo: '/assets/textures/roof/clay_roof_albedo_1024.webp',
      normal: '/assets/textures/roof/clay_roof_normal_512.webp',
      roughness: '/assets/textures/roof/clay_roof_roughness_512.webp',
    },
    '512': {
      albedo: '/assets/textures/roof/clay_roof_albedo_512.webp',
      normal: '/assets/textures/roof/clay_roof_normal_512.webp',
      roughness: '/assets/textures/roof/clay_roof_roughness_512.webp',
    },
  },
  repeat: [2, 2],
  wrap: 'repeat',
};

const WOOD: TextureAsset = {
  id: 'sharetextures-anigre-1',
  kind: 'texture',
  title: 'Anigre 1',
  author: 'M.Tolga Arslan (processing), Ozgen Karagol Arslan (photography)',
  sourceUrl: 'https://www.sharetextures.com/textures/wood/anigre-1',
  license: CC0_LICENSE,
  licenseUrl: CC0_URL,
  modifications:
    'Lanczos resize to WebP: 1024 and 512 albedo (quality 88), 512 OpenGL +Y normal (quality 95), 512 roughness (quality 90), method 6. Albedo converted to Rec.709 luma, normalized from the 5th-95th percentile to the 0.45-0.90 range with equal R/G/B. The received normal map uses the DirectX -Y convention (recorded), so its green channel was inverted once; data maps stay linear and metadata is stripped.',
  retrievedAt: '2026-12-08',
  provider: 'ShareTextures',
  intakeMethod: 'manual-browser',
  downloaderNote: MANUAL_DOWNLOADER_NOTE,
  receivedFiles: [
    {
      basename: 'anigre_1-1K.zip',
      bytes: 11_119_823,
      sha256: 'ac6023fc6267ca15c24088d8e0f797752e47bfe51600164b8bced9c0f6638e85',
    },
  ],
  variants: {
    '1k': {
      albedo: '/assets/textures/wood/fine_wood_albedo_1024.webp',
      normal: '/assets/textures/wood/fine_wood_normal_512.webp',
      roughness: '/assets/textures/wood/fine_wood_roughness_512.webp',
    },
    '512': {
      albedo: '/assets/textures/wood/fine_wood_albedo_512.webp',
      normal: '/assets/textures/wood/fine_wood_normal_512.webp',
      roughness: '/assets/textures/wood/fine_wood_roughness_512.webp',
    },
  },
  repeat: [1, 1],
  wrap: 'repeat',
};

const MASONRY: TextureAsset = {
  id: 'sharetextures-plaster-51',
  kind: 'texture',
  title: 'Plaster 51',
  author: 'M.Tolga Arslan (processing)',
  sourceUrl: 'https://www.sharetextures.com/textures/plaster/plaster-51',
  license: CC0_LICENSE,
  licenseUrl: CC0_URL,
  modifications:
    'Lanczos resize to 512 WebP: albedo quality 88, OpenGL +Y normal quality 95, roughness quality 90, method 6. Albedo converted to Rec.709 luma, normalized from the 5th-95th percentile to the 0.65-1.0 range with equal R/G/B; the matte source albedo is flat, so its zero-width percentile interval maps to the range midpoint. The received normal map uses the DirectX -Y convention (recorded), so its green channel was inverted once; data maps stay linear and metadata is stripped.',
  retrievedAt: '2026-12-08',
  provider: 'ShareTextures',
  intakeMethod: 'manual-browser',
  downloaderNote: MANUAL_DOWNLOADER_NOTE,
  receivedFiles: [
    {
      basename: 'plaster_51-1K.zip',
      bytes: 5_226_044,
      sha256: 'a2092d0e9b95bb3b502804e8e27f5231da89f4a50e1fe72937e9f1b431cb49be',
    },
  ],
  variants: {
    '512': {
      albedo: '/assets/textures/masonry/mineral_plaster_albedo_512.webp',
      normal: '/assets/textures/masonry/mineral_plaster_normal_512.webp',
      roughness: '/assets/textures/masonry/mineral_plaster_roughness_512.webp',
    },
  },
  repeat: [2, 2],
  wrap: 'repeat',
};

const METAL: TextureAsset = {
  id: 'sharetextures-iron-1',
  kind: 'texture',
  title: 'Iron 1',
  author: 'M.Tolga Arslan (processing)',
  sourceUrl: 'https://www.sharetextures.com/textures/metal/iron-1',
  license: CC0_LICENSE,
  licenseUrl: CC0_URL,
  modifications:
    'Lanczos resize to 512 WebP: albedo quality 88, OpenGL +Y normal quality 95, roughness quality 90, method 6. Albedo converted to Rec.709 luma, normalized from the 5th-95th percentile to the 0.55-0.95 range with equal R/G/B. The received normal map uses the DirectX -Y convention (recorded), so its green channel was inverted once; data maps stay linear and metadata is stripped.',
  retrievedAt: '2026-12-08',
  provider: 'ShareTextures',
  intakeMethod: 'manual-browser',
  downloaderNote: MANUAL_DOWNLOADER_NOTE,
  receivedFiles: [
    {
      basename: 'iron_1-1K.zip',
      bytes: 8_626_846,
      sha256: 'fbbf77d44a388109ec56a59a282935b405fe12ed791ee9dd1d1f641e255a8925',
    },
  ],
  variants: {
    '512': {
      albedo: '/assets/textures/metal/brushed_metal_albedo_512.webp',
      normal: '/assets/textures/metal/brushed_metal_normal_512.webp',
      roughness: '/assets/textures/metal/brushed_metal_roughness_512.webp',
    },
  },
  repeat: [1, 1],
  wrap: 'repeat',
};

const FABRIC: TextureAsset = {
  id: 'sharetextures-fabric-175',
  kind: 'texture',
  title: 'Fabric 175',
  author: 'M.Tolga Arslan (processing), Ozgen Karagol Arslan (photography)',
  sourceUrl: 'https://www.sharetextures.com/textures/fabric/fabric-175',
  license: CC0_LICENSE,
  licenseUrl: CC0_URL,
  modifications:
    'Lanczos resize to 512 WebP: albedo quality 88, OpenGL +Y normal quality 95, roughness quality 90, method 6. Albedo converted to Rec.709 luma, normalized from the 5th-95th percentile to the 0.60-1.0 range with equal R/G/B. The received normal map uses the DirectX -Y convention (recorded), so its green channel was inverted once; data maps stay linear and metadata is stripped.',
  retrievedAt: '2026-12-08',
  provider: 'ShareTextures',
  intakeMethod: 'manual-browser',
  downloaderNote: MANUAL_DOWNLOADER_NOTE,
  receivedFiles: [
    {
      basename: 'fabric_175-fdT-1K.zip',
      bytes: 9_000_072,
      sha256: '9f1f3993e3a65ba9efe2c82c7c117481b4948f2dc3a6c8199fe3dbfe495dcd6f',
    },
  ],
  variants: {
    '512': {
      albedo: '/assets/textures/fabric/linen_albedo_512.webp',
      normal: '/assets/textures/fabric/linen_normal_512.webp',
      roughness: '/assets/textures/fabric/linen_roughness_512.webp',
    },
  },
  repeat: [3, 3],
  wrap: 'repeat',
};

const SOIL: TextureAsset = {
  id: 'sharetextures-ground-18',
  kind: 'texture',
  title: 'Ground 18',
  author: 'M.Tolga Arslan (processing)',
  sourceUrl: 'https://www.sharetextures.com/textures/ground/ground-18',
  license: CC0_LICENSE,
  licenseUrl: CC0_URL,
  modifications:
    'Lanczos resize to 512 WebP: albedo quality 88, OpenGL +Y normal quality 95, roughness quality 90, method 6. Albedo converted to Rec.709 luma, normalized from the 5th-95th percentile to the 0.35-0.80 range with equal R/G/B. The received normal map uses the DirectX -Y convention (recorded), so its green channel was inverted once; data maps stay linear and metadata is stripped.',
  retrievedAt: '2026-12-08',
  provider: 'ShareTextures',
  intakeMethod: 'manual-browser',
  downloaderNote: MANUAL_DOWNLOADER_NOTE,
  receivedFiles: [
    {
      basename: 'ground_18-1K.zip',
      bytes: 16_906_610,
      sha256: '316c0d5a2723a4a499c66b8944eaf4eb5b324a91de9cffae4e8f41519d76bac5',
    },
  ],
  variants: {
    '512': {
      albedo: '/assets/textures/soil/brown_soil_albedo_512.webp',
      normal: '/assets/textures/soil/brown_soil_normal_512.webp',
      roughness: '/assets/textures/soil/brown_soil_roughness_512.webp',
    },
  },
  repeat: [2, 2],
  wrap: 'repeat',
};

const SAND: TextureAsset = {
  id: 'polyhaven-playground-sand',
  kind: 'texture',
  title: 'Playground Sand',
  author: 'eye-candy.xyz',
  sourceUrl: 'https://polyhaven.com/a/playground_sand',
  license: CC0_LICENSE,
  licenseUrl: CC0_URL,
  modifications:
    'Lanczos resize to 512 WebP: albedo quality 88, OpenGL +Y normal quality 95, roughness quality 90, method 6. Albedo converted to Rec.709 luma, normalized from the 5th-95th percentile to the 0.65-1.0 range with equal R/G/B; data maps stay linear and metadata is stripped.',
  retrievedAt: '2026-12-08',
  provider: 'Poly Haven',
  intakeMethod: 'scripted-download',
  downloaderNote:
    'Scripted download of the exact spec section 4.4 Poly Haven URLs; no ShareTextures, account, API, or third-party mirror.',
  receivedFiles: [
    {
      basename: 'playground_sand_diff_1k.jpg',
      bytes: 899_067,
      sha256: '088d1ec47d0caec5c66dc84354ab5ed7cc8ae65d864529d020591f9a62993e2f',
    },
    {
      basename: 'playground_sand_nor_gl_1k.jpg',
      bytes: 1_282_042,
      sha256: 'b652bc852532a4423a63e01f32f8961ecf9b99be54244a23f03e14c5202743bf',
    },
    {
      basename: 'playground_sand_rough_1k.jpg',
      bytes: 303_518,
      sha256: 'cf97c214e8b96129c50c13357b6c67a21b61286834f43456f96bade9e0e4b77e',
    },
  ],
  downloadUrls: [
    'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/playground_sand/playground_sand_diff_1k.jpg',
    'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/playground_sand/playground_sand_nor_gl_1k.jpg',
    'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/playground_sand/playground_sand_rough_1k.jpg',
  ],
  variants: {
    '512': {
      albedo: '/assets/textures/sand/playground_sand_albedo_512.webp',
      normal: '/assets/textures/sand/playground_sand_normal_512.webp',
      roughness: '/assets/textures/sand/playground_sand_roughness_512.webp',
    },
  },
  repeat: [2, 2],
  wrap: 'repeat',
};

const GARDEN: TextureAsset = {
  id: 'ambientcg-leaf-surface-512',
  kind: 'texture',
  title: 'Leaf Surface 512',
  author: 'ambientCG',
  sourceUrl: 'https://ambientcg.com/a/LeafSet001',
  license: CC0_LICENSE,
  licenseUrl: CC0_URL,
  modifications:
    'Repository-derived from the shipped foliage albedo: every transparent and semitransparent pixel was filled with the nearest originally opaque RGB using an exact Euclidean distance transform, alpha was removed, and the existing normalized luma was preserved. Encoded as opaque RGB WebP quality 88 method 6 with metadata stripped. The normal and roughness URLs reuse the unchanged foliage maps and keep the same clamped [1,1] transform.',
  retrievedAt: '2026-12-08',
  provider: 'ambientCG',
  intakeMethod: 'repository-derived',
  downloaderNote:
    'Derived offline from the shipped Leaf Set 001 foliage derivative; no new download and no second source.',
  downloadUrls: ['https://ambientcg.com/get?file=LeafSet001_1K-JPG.zip'],
  variants: {
    '512': {
      albedo: '/assets/textures/garden/leaf_surface_albedo_512.webp',
      normal: '/assets/textures/foliage/leaf_cluster_normal_512.webp',
      roughness: '/assets/textures/foliage/leaf_cluster_roughness_512.webp',
    },
  },
  repeat: [1, 1],
  wrap: 'clamp',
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
  road: ROAD,
  pavement: PAVEMENT,
  facade: FACADE,
  bark: BARK,
  carPaint: CAR_PAINT,
  foliage: FOLIAGE,
  roof: ROOF,
  wood: WOOD,
  masonry: MASONRY,
  metal: METAL,
  fabric: FABRIC,
  soil: SOIL,
  sand: SAND,
  garden: GARDEN,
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
  ROAD,
  PAVEMENT,
  FACADE,
  BARK,
  CAR_PAINT,
  FOLIAGE,
  ROOF,
  WOOD,
  MASONRY,
  METAL,
  FABRIC,
  SOIL,
  SAND,
  GARDEN,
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
  textures: {
    grass: GRASS,
    road: ROAD,
    pavement: PAVEMENT,
    facade: FACADE,
    bark: BARK,
    carPaint: CAR_PAINT,
    foliage: FOLIAGE,
    roof: ROOF,
    wood: WOOD,
    masonry: MASONRY,
    metal: METAL,
    fabric: FABRIC,
    soil: SOIL,
    sand: SAND,
    garden: GARDEN,
  },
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
  const paths = new Set<string>();
  // Texture variants use numeric-looking keys ("512"), so Object.values would
  // sort them numerically. Iterate the declared fallback order instead.
  for (const resolution of TEXTURE_RESOLUTIONS) {
    const variant = asset.variants[resolution];
    if (!variant) continue;
    paths.add(variant.albedo);
    paths.add(variant.normal);
    paths.add(variant.roughness);
  }
  return [...paths];
}

export function getAssetFilePaths(entry: AssetEntry): readonly string[] {
  return entry.kind === 'texture' ? getTextureFilePaths(entry) : [entry.path];
}

export function getAllAssetPaths(): readonly string[] {
  return [...new Set(ALL_ASSET_ENTRIES.flatMap(getAssetFilePaths))];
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

  const resolutions = TEXTURE_RESOLUTIONS;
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
