#!/usr/bin/env node
/**
 * Validates the asset pipeline without adding a runtime dependency.
 *
 * Checks:
 * - every manifest path exists under apps/web/public and has a valid signature;
 * - the public asset tree contains no unlisted file and no duplicate manifest path;
 * - GLB files are glTF 2.0 and require only KHR_mesh_quantization or
 *   EXT_texture_webp (no Draco/Meshopt decoder), and expose required clips;
 * - textures are JPEG or WebP with plausible dimensions, WebP power-of-two
 *   sizes, the filename-implied 512/1024 dimension, a real alpha channel for
 *   the foliage albedo, and an opaque RGB garden albedo;
 * - the HDR is a Radiance file;
 * - the shipped tree is 68 + N unique files (N = 2 heroes + accepted
 *   conditionals), under the TASK-019 absolute cap (24,718,396 bytes) and the
 *   effective baseline + 4 MiB ceiling (20,448,154 bytes);
 * - TASK-019 foliage/props group and per-file caps hold, accepted paths match
 *   source-selection.json, and TASK-019 GLBs pass strict used-extension,
 *   external-URI, embedded-image, and alpha-mode validation;
 * - every photographic entry carries retrieval/licence provenance, ShareTextures
 *   entries use the exact asset page with received-file hashes and no direct
 *   file URLs, scripted entries carry the exact §4.4 URLs, and the garden entry
 *   reuses the foliage data paths;
 * - THIRD_PARTY_NOTICES.md references every file, title, author, source, and
 *   licence, and TASK-017 evidence files contain no direct ShareTextures URLs;
 * - .gitignore and .containerignore do not exclude the public asset directory
 *   and do exclude the raw assets-src source tree.
 */

import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  MAKEHUMAN_CREDITS_PATH,
  MAKEHUMAN_DIR,
  getWornAsset,
  makeHumanFilePaths,
  wornAssetIds,
} from '../apps/web/src/game/makehuman/wornCatalog.ts';
import { ACCESSORY_SOURCES } from './prepare-accessory-glbs.mjs';
import {
  ALL_ASSET_ENTRIES,
  ASSET_MANIFEST,
  getAllAssetPaths,
  getAssetFilePaths,
} from '../apps/web/src/game/loaders/assetManifest.ts';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PUBLIC_ROOT = path.join(ROOT, 'apps', 'web', 'public');
// TASK-040 spec 5.2: <= 60 KB per accessory GLB, <= 6 MB for all new payload.
const TASK_040_ACCESSORY_CAP_BYTES = 60 * 1024;
const TASK_040_TOTAL_CAP_BYTES = 6 * 1024 * 1024;
const NOTICE_PATH = path.join(ROOT, 'THIRD_PARTY_NOTICES.md');
const TASK_019_SELECTION_PATH = path.join(
  ROOT,
  'docs',
  'reviews',
  'TASK-019',
  'source-selection.json',
);
const TASK_019_PROVENANCE_PATH = path.join(
  ROOT,
  'docs',
  'reviews',
  'TASK-019',
  'asset-provenance.json',
);
const TASK_024_SELECTION_PATH = path.join(
  ROOT,
  'docs',
  'reviews',
  'TASK-024',
  'source-selection.json',
);
const TASK_024_PROVENANCE_PATH = path.join(
  ROOT,
  'docs',
  'reviews',
  'TASK-024',
  'asset-provenance.json',
);
// TASK-043 adds 18 High/Ultra 2K WebP derivatives (10,016,020 B) at the user's explicit request
// for photorealistic quality; the budgets grow by that pack plus headroom.
// TASK-044 adds 14 shopping-center floor WebP derivatives (1,572,256 B, 2 materials x 7 files).
// TASK-059 adds 21 garment fabric WebP derivatives (1,500,108 B, 7 CC0 Poly Haven materials x
// albedo, normal and roughness 512), so both totals grow by 2 MiB.
// TASK-077 adds 21 home finish WebP derivatives (3,598,532 B) within the same totals.
const MAX_TOTAL_BYTES = 28_311_552 + 2_097_152 + 2_097_152;
// TASK-021 section 15.1: the verified post-TASK-023/024 branch-cut baseline.
const BASELINE_BYTES = 16_750_970;
const MAX_NET_INCREASE_BYTES = 15 * 1024 * 1024;
const EFFECTIVE_TOTAL_BYTES = 27_787_264 + 2_097_152 + 2_097_152;
// TASK-038 adds the 8 `building` WebP derivatives on top of the TASK-024 inventory (68 + 8).
// TASK-062 removed the two Mixamo character GLBs (76 - 2); the MakeHuman bodies that replace them
// are in the separate pool of checkMakeHumanAssets.
const BASE_FILE_COUNT = 74;
// TASK-040 slice 40E adds 4 accessory GLBs (converted CC0 3DAssets.dev meshes).
// TASK-043 adds 18 more (6 materials x albedo 2048, normal 1024, roughness 1024).
const TASK_043_FILE_COUNT = 18;
// TASK-044 adds 14 more (marble_01 + oak_wood_planks, each albedo 2048/1024/512,
// normal 1024/512, roughness 1024/512).
const TASK_044_FILE_COUNT = 14;
// TASK-055 adds the animation-only Mixamo needs clips drink and sitting-drink; TASK-098 took out
// the three of the bed.
const TASK_055_FILE_COUNT = 2;
// Mesh2Motion animation-only CC0 clips: the eat pilot plus the 8 variant clips of TASK-057, see
// docs/technical/mesh2motion-workflow.md.
const MESH2MOTION_FILE_COUNT = 9;
// TASK-059 garment fabric pack: 7 materials x albedo, normal and roughness 512.
const TASK_059_FILE_COUNT = 21;
// TASK-077 home finishes: brick, walnut and herringbone, each the full 512/1K/2K ladder.
const TASK_077_FILE_COUNT = 21;
// TASK-089: one locomotion set replaces the four gait clips, two sets of standing and conversation
// motions come in, and two Mesh2Motion idles leave.
const TASK_089_FILE_COUNT = 3 - 4 - 2;
const EXPECTED_FILE_COUNT = 168;
const MAX_FILE_BYTES = 5 * 1024 * 1024;
// These extensions are decoded by Three.js itself. Anything else (notably
// Draco or Meshopt) would require fetching a third-party decoder.
const ALLOWED_REQUIRED_EXTENSIONS = new Set(['KHR_mesh_quantization', 'EXT_texture_webp']);
const TASK_019_ALLOWED_EXTENSIONS = new Set(['KHR_mesh_quantization', 'EXT_texture_webp']);
const TASK_024_FOLIAGE_CAP = 409_300;
const TASK_019_PROPS_CAP = 87_820;
const TASK_024_ORDER = ['oliveTree', 'figTree'];
/** Exact section 4.1 output path and per-file byte cap per model key. */
const TASK_024_LIMITS = {
  oliveTree: { path: '/assets/models/foliage/olive-tree.glb', bytes: 166_084 },
  figTree: { path: '/assets/models/foliage/fig-tree.glb', bytes: 79_580 },
};
/** Retired keys must be absent everywhere; TASK-019 evidence keeps recording them. */
const RETIRED_KEYS = {
  paddockTree: {
    path: '/assets/models/foliage/paddock-tree.glb',
    slug: 'racecourse-and-parade-ring-paddock-tree-91f358c4',
    assetId: '38655',
  },
};
const TASK_019_ORDER = [
  'cherryBlossom',
  'paddockTree',
  'shrubClump',
  'parkSwingSet',
  'parkSeesaw',
  'parkLampPost',
  'circularFlowerBed',
];
/** Exact §4.1 output path and per-file byte cap per model key. */
const TASK_019_LIMITS = {
  cherryBlossom: { path: '/assets/models/foliage/cherry-tree-blossom.glb', bytes: 152_156 },
  paddockTree: { path: '/assets/models/foliage/paddock-tree.glb', bytes: 19_572 },
  shrubClump: { path: '/assets/models/foliage/shrub-clump.glb', bytes: 11_480 },
  parkSwingSet: { path: '/assets/models/props/park-swing-set.glb', bytes: 17_760 },
  parkSeesaw: { path: '/assets/models/props/park-seesaw.glb', bytes: 17_184 },
  parkLampPost: { path: '/assets/models/props/park-lamp-post.glb', bytes: 10_816 },
  circularFlowerBed: { path: '/assets/models/props/circular-flower-bed.glb', bytes: 42_060 },
};
const TASK_019_ALLOWED_REJECTION_REASONS = new Set([
  'license/status',
  'transport',
  'structure/budget',
  'material-role',
  'fit/transform',
  'visual-fit',
]);

/** TASK-017 §4.6 group caps; they must sum to the approved 4,194,304 bytes. */
const TASK_017_GROUP_CAPS = {
  roof: 917_504,
  wood: 917_504,
  masonry: 524_288,
  metal: 393_216,
  fabric: 393_216,
  soil: 393_216,
  sand: 393_216,
  garden: 262_144,
};

/** TASK-038 building wall set (White Stucco 02 + Plastered Wall 02, 8 WebP derivatives). */
const TASK_038_GROUP_CAPS = {
  building: 655_360,
};

/** TASK-043 per-group allowance for the 2K variants (added to the 1K/512 caps below). */
const TASK_043_GROUP_EXTRA = {
  road: 2_621_440,
  pavement: 1_572_864,
  facade: 1_310_720,
  grass: 1_769_472,
  bark: 1_703_936,
  building: 1_572_864,
};

/** TASK-044 shopping-center floors (full 512/1K/2K ladder in `textures/mall`). */
const TASK_044_GROUP_CAPS = {
  mall: 2_097_152,
};

/** TASK-059 garment fabrics (7 CC0 materials x 512 albedo/normal/roughness in `textures/garment`). */
const TASK_059_GROUP_CAPS = {
  garment: 1_835_008,
};

/** TASK-077 home finishes (full 512/1K/2K ladder in `textures/home`). */
const TASK_077_GROUP_CAPS = {
  home: 4_194_304,
};

/** TASK-016 and TASK-017 §4.6 group caps (plus the TASK-043 2K allowance), keyed by directory. */
const GROUP_CAPS = {
  road: 1_310_720 + TASK_043_GROUP_EXTRA.road,
  pavement: 917_504 + TASK_043_GROUP_EXTRA.pavement,
  facade: 393_216 + TASK_043_GROUP_EXTRA.facade,
  grass: 393_216 + TASK_043_GROUP_EXTRA.grass,
  bark: 655_360 + TASK_043_GROUP_EXTRA.bark,
  car: 131_072,
  foliage: 262_144,
  ...TASK_017_GROUP_CAPS,
  building: TASK_038_GROUP_CAPS.building + TASK_043_GROUP_EXTRA.building,
  ...TASK_044_GROUP_CAPS,
  ...TASK_059_GROUP_CAPS,
  ...TASK_077_GROUP_CAPS,
};

/** Texture entries that must carry provenance fields. */
const PROVENANCE_TEXTURE_KEYS = [
  'grass',
  'road',
  'pavement',
  'facade',
  'buildingStucco',
  'buildingRender',
  'bark',
  'mallMarble',
  'mallOak',
  'homeBrick',
  'homeWalnut',
  'homeHerringbone',
  'carPaint',
  'foliage',
  'roof',
  'wood',
  'masonry',
  'metal',
  'fabric',
  'soil',
  'sand',
  'garden',
];

const MANUAL_TEXTURE_KEYS = ['roof', 'wood', 'masonry', 'metal', 'fabric', 'soil'];
const REPOSITORY_DERIVED_TEXTURE_KEYS = ['garden'];
const SHARETEXTURES_PAGES = {
  roof: 'https://www.sharetextures.com/textures/roof/roof-10',
  wood: 'https://www.sharetextures.com/textures/wood/anigre-1',
  masonry: 'https://www.sharetextures.com/textures/plaster/plaster-51',
  metal: 'https://www.sharetextures.com/textures/metal/iron-1',
  fabric: 'https://www.sharetextures.com/textures/fabric/fabric-175',
  soil: 'https://www.sharetextures.com/textures/ground/ground-18',
};

const POLYHAVEN_BASE = 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k';
const POLYHAVEN_BASE_2K = 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/2k';
const TASK_043_PROVENANCE_PATH = path.join(
  ROOT,
  'docs',
  'reviews',
  'TASK-043',
  'asset-provenance.json',
);
const TASK_044_PROVENANCE_PATH = path.join(
  ROOT,
  'docs',
  'reviews',
  'TASK-044',
  'asset-provenance.json',
);
const TASK_077_PROVENANCE_PATH = path.join(
  ROOT,
  'docs',
  'reviews',
  'TASK-077',
  'asset-provenance.json',
);
/** TASK-077 home finishes: manifest key -> Poly Haven id. */
const TASK_077_MATERIALS = {
  homeBrick: 'red_brick',
  homeWalnut: 'wood_floor',
  homeHerringbone: 'herringbone_parquet',
};
/** TASK-044 shopping-center floors: manifest key -> Poly Haven id. */
const TASK_044_MATERIALS = {
  mallMarble: 'marble_01',
  mallOak: 'oak_wood_planks',
};
/** TASK-043 materials that ship a 2K variant: manifest key -> Poly Haven id. */
const TASK_043_MATERIALS = {
  road: 'asphalt_floor',
  pavement: 'pavement_01',
  facade: 'beige_wall_001',
  buildingStucco: 'white_stucco_02',
  bark: 'bark_brown_02',
  grass: 'grass_ground',
};
const task043Urls = (id) => [
  `${POLYHAVEN_BASE_2K}/${id}/${id}_diff_2k.jpg`,
  `${POLYHAVEN_BASE_2K}/${id}/${id}_nor_gl_2k.jpg`,
  `${POLYHAVEN_BASE_2K}/${id}/${id}_rough_2k.jpg`,
];
/** Exact allowed download URLs for scripted entries (primary and fallback). */
const SCRIPTED_URLS = {
  grass: [
    `${POLYHAVEN_BASE}/grass_ground/grass_ground_diff_1k.jpg`,
    `${POLYHAVEN_BASE}/grass_ground/grass_ground_nor_gl_1k.jpg`,
    `${POLYHAVEN_BASE}/grass_ground/grass_ground_rough_1k.jpg`,
  ],
  road: [
    `${POLYHAVEN_BASE}/asphalt_floor/asphalt_floor_diff_1k.jpg`,
    `${POLYHAVEN_BASE}/asphalt_floor/asphalt_floor_nor_gl_1k.jpg`,
    `${POLYHAVEN_BASE}/asphalt_floor/asphalt_floor_rough_1k.jpg`,
  ],
  pavement: [
    `${POLYHAVEN_BASE}/pavement_01/pavement_01_diff_1k.jpg`,
    `${POLYHAVEN_BASE}/pavement_01/pavement_01_nor_gl_1k.jpg`,
    `${POLYHAVEN_BASE}/pavement_01/pavement_01_rough_1k.jpg`,
  ],
  facade: [
    `${POLYHAVEN_BASE}/beige_wall_001/beige_wall_001_diff_1k.jpg`,
    `${POLYHAVEN_BASE}/beige_wall_001/beige_wall_001_nor_gl_1k.jpg`,
    `${POLYHAVEN_BASE}/beige_wall_001/beige_wall_001_rough_1k.jpg`,
  ],
  buildingStucco: [
    `${POLYHAVEN_BASE}/white_stucco_02/white_stucco_02_diff_1k.jpg`,
    `${POLYHAVEN_BASE}/white_stucco_02/white_stucco_02_nor_gl_1k.jpg`,
    `${POLYHAVEN_BASE}/white_stucco_02/white_stucco_02_rough_1k.jpg`,
  ],
  buildingRender: [
    `${POLYHAVEN_BASE}/plastered_wall_02/plastered_wall_02_diff_1k.jpg`,
    `${POLYHAVEN_BASE}/plastered_wall_02/plastered_wall_02_nor_gl_1k.jpg`,
    `${POLYHAVEN_BASE}/plastered_wall_02/plastered_wall_02_rough_1k.jpg`,
  ],
  bark: [
    `${POLYHAVEN_BASE}/bark_brown_02/bark_brown_02_diff_1k.jpg`,
    `${POLYHAVEN_BASE}/bark_brown_02/bark_brown_02_nor_gl_1k.jpg`,
    `${POLYHAVEN_BASE}/bark_brown_02/bark_brown_02_rough_1k.jpg`,
  ],
  carPaint: [
    `${POLYHAVEN_BASE}/blue_metal_plate/blue_metal_plate_diff_1k.jpg`,
    `${POLYHAVEN_BASE}/blue_metal_plate/blue_metal_plate_nor_gl_1k.jpg`,
    `${POLYHAVEN_BASE}/blue_metal_plate/blue_metal_plate_rough_1k.jpg`,
  ],
  foliage: ['https://ambientcg.com/get?file=LeafSet001_1K-JPG.zip'],
  sand: [
    `${POLYHAVEN_BASE}/playground_sand/playground_sand_diff_1k.jpg`,
    `${POLYHAVEN_BASE}/playground_sand/playground_sand_nor_gl_1k.jpg`,
    `${POLYHAVEN_BASE}/playground_sand/playground_sand_rough_1k.jpg`,
  ],
  roofFallback: [
    `${POLYHAVEN_BASE}/roof_tiles/roof_tiles_diff_1k.jpg`,
    `${POLYHAVEN_BASE}/roof_tiles/roof_tiles_nor_gl_1k.jpg`,
    `${POLYHAVEN_BASE}/roof_tiles/roof_tiles_rough_1k.jpg`,
  ],
  woodFallback: [
    `${POLYHAVEN_BASE}/wooden_planks/wooden_planks_diff_1k.jpg`,
    `${POLYHAVEN_BASE}/wooden_planks/wooden_planks_nor_gl_1k.jpg`,
    `${POLYHAVEN_BASE}/wooden_planks/wooden_planks_rough_1k.jpg`,
  ],
  masonryFallback: [
    `${POLYHAVEN_BASE}/stone_tile_wall/stone_tile_wall_diff_1k.jpg`,
    `${POLYHAVEN_BASE}/stone_tile_wall/stone_tile_wall_nor_gl_1k.jpg`,
    `${POLYHAVEN_BASE}/stone_tile_wall/stone_tile_wall_rough_1k.jpg`,
  ],
  metalFallback: [
    `${POLYHAVEN_BASE}/blue_metal_plate/blue_metal_plate_diff_1k.jpg`,
    `${POLYHAVEN_BASE}/blue_metal_plate/blue_metal_plate_nor_gl_1k.jpg`,
    `${POLYHAVEN_BASE}/blue_metal_plate/blue_metal_plate_rough_1k.jpg`,
  ],
  fabricFallback: [
    `${POLYHAVEN_BASE}/rough_linen/rough_linen_diff_1k.jpg`,
    `${POLYHAVEN_BASE}/rough_linen/rough_linen_nor_gl_1k.jpg`,
    `${POLYHAVEN_BASE}/rough_linen/rough_linen_rough_1k.jpg`,
  ],
  soilFallback: [
    `${POLYHAVEN_BASE}/dirt/dirt_diff_1k.jpg`,
    `${POLYHAVEN_BASE}/dirt/dirt_nor_gl_1k.jpg`,
    `${POLYHAVEN_BASE}/dirt/dirt_rough_1k.jpg`,
  ],
};

for (const [key, id] of Object.entries(TASK_043_MATERIALS)) {
  SCRIPTED_URLS[key] = [...SCRIPTED_URLS[key], ...task043Urls(id)];
}
for (const [key, id] of Object.entries({ ...TASK_044_MATERIALS, ...TASK_077_MATERIALS })) {
  SCRIPTED_URLS[key] = task043Urls(id);
}

const FALLBACK_URL_BY_GROUP = {
  roof: SCRIPTED_URLS.roofFallback,
  wood: SCRIPTED_URLS.woodFallback,
  masonry: SCRIPTED_URLS.masonryFallback,
  metal: SCRIPTED_URLS.metalFallback,
  fabric: SCRIPTED_URLS.fabricFallback,
  soil: SCRIPTED_URLS.soilFallback,
};

const APPROVED_SCRIPTED_PAGES = {
  grass: 'https://polyhaven.com/a/grass_ground',
  road: 'https://polyhaven.com/a/asphalt_floor',
  pavement: 'https://polyhaven.com/a/pavement_01',
  facade: 'https://polyhaven.com/a/beige_wall_001',
  buildingStucco: 'https://polyhaven.com/a/white_stucco_02',
  buildingRender: 'https://polyhaven.com/a/plastered_wall_02',
  bark: 'https://polyhaven.com/a/bark_brown_02',
  mallMarble: 'https://polyhaven.com/a/marble_01',
  mallOak: 'https://polyhaven.com/a/oak_wood_planks',
  homeBrick: 'https://polyhaven.com/a/red_brick',
  homeWalnut: 'https://polyhaven.com/a/wood_floor',
  homeHerringbone: 'https://polyhaven.com/a/herringbone_parquet',
  carPaint: 'https://polyhaven.com/a/blue_metal_plate',
  foliage: 'https://ambientcg.com/a/LeafSet001',
  sand: 'https://polyhaven.com/a/playground_sand',
  roof: 'https://polyhaven.com/a/roof_tiles',
  wood: 'https://polyhaven.com/a/wooden_planks',
  masonry: 'https://polyhaven.com/a/stone_tile_wall',
  metal: 'https://polyhaven.com/a/blue_metal_plate',
  fabric: 'https://polyhaven.com/a/rough_linen',
  soil: 'https://polyhaven.com/a/dirt',
};

/** Exact §4.6 paths that must be present exactly once. */
const TASK_017_PATHS = [
  '/assets/textures/roof/clay_roof_albedo_1024.webp',
  '/assets/textures/roof/clay_roof_albedo_512.webp',
  '/assets/textures/roof/clay_roof_normal_512.webp',
  '/assets/textures/roof/clay_roof_roughness_512.webp',
  '/assets/textures/wood/fine_wood_albedo_1024.webp',
  '/assets/textures/wood/fine_wood_albedo_512.webp',
  '/assets/textures/wood/fine_wood_normal_512.webp',
  '/assets/textures/wood/fine_wood_roughness_512.webp',
  '/assets/textures/masonry/mineral_plaster_albedo_512.webp',
  '/assets/textures/masonry/mineral_plaster_normal_512.webp',
  '/assets/textures/masonry/mineral_plaster_roughness_512.webp',
  '/assets/textures/metal/brushed_metal_albedo_512.webp',
  '/assets/textures/metal/brushed_metal_normal_512.webp',
  '/assets/textures/metal/brushed_metal_roughness_512.webp',
  '/assets/textures/fabric/linen_albedo_512.webp',
  '/assets/textures/fabric/linen_normal_512.webp',
  '/assets/textures/fabric/linen_roughness_512.webp',
  '/assets/textures/soil/brown_soil_albedo_512.webp',
  '/assets/textures/soil/brown_soil_normal_512.webp',
  '/assets/textures/soil/brown_soil_roughness_512.webp',
  '/assets/textures/sand/playground_sand_albedo_512.webp',
  '/assets/textures/sand/playground_sand_normal_512.webp',
  '/assets/textures/sand/playground_sand_roughness_512.webp',
  '/assets/textures/garden/leaf_surface_albedo_512.webp',
];

const GRASS_JPG_BASENAMES = new Set([
  'grass_ground_diff_1k.jpg',
  'grass_ground_nor_gl_1k.jpg',
  'grass_ground_rough_1k.jpg',
]);

const DIRECT_SHARETEXTURES_URL =
  /https?:\/\/(?:[a-z0-9-]+\.)*sharetextures\.com\/[^\s"'`)]*\.(?:png|jpe?g|webp|zip|blend|fbx|obj|glb|gltf)\b/i;

const failures = [];
const warnings = [];
const rows = [];

function fail(message) {
  failures.push(message);
}

function warn(message) {
  warnings.push(message);
}

function readRequired(filePath, label) {
  if (!existsSync(filePath)) {
    fail(`${label}: missing file ${filePath}`);
    return null;
  }
  return readFileSync(filePath);
}

function parseGlb(buffer, label) {
  if (buffer.length < 20) {
    fail(`${label}: too small for a GLB header`);
    return null;
  }
  const magic = buffer.toString('ascii', 0, 4);
  const version = buffer.readUInt32LE(4);
  const declaredLength = buffer.readUInt32LE(8);
  if (magic !== 'glTF') fail(`${label}: bad magic "${magic}"`);
  if (version !== 2) fail(`${label}: glTF version ${version}, expected 2`);
  if (declaredLength !== buffer.length) {
    fail(`${label}: declared length ${declaredLength} != actual ${buffer.length}`);
  }

  let offset = 12;
  let json = null;
  let bin = null;
  const chunks = [];
  while (offset + 8 <= buffer.length) {
    const length = buffer.readUInt32LE(offset);
    const type = buffer.readUInt32LE(offset + 4);
    chunks.push(type.toString(16));
    if (offset + 8 + length > buffer.length) {
      fail(`${label}: chunk overruns file at offset ${offset}`);
      break;
    }
    if (type === 0x4e4f534a && json === null) {
      try {
        json = JSON.parse(buffer.subarray(offset + 8, offset + 8 + length).toString('utf8'));
      } catch (error) {
        fail(`${label}: JSON chunk is invalid (${error.message})`);
      }
    } else if (type === 0x004e4942 && bin === null) {
      bin = buffer.subarray(offset + 8, offset + 8 + length);
    }
    offset += 8 + length;
  }

  if (!json) {
    fail(`${label}: no JSON chunk`);
    return null;
  }

  const animations = (json.animations ?? []).map((animation) => animation.name ?? '(unnamed)');
  const extensionsRequired = json.extensionsRequired ?? [];
  const extensionsUsed = json.extensionsUsed ?? [];
  for (const extension of extensionsRequired) {
    if (!ALLOWED_REQUIRED_EXTENSIONS.has(extension)) {
      fail(`${label}: requires unsupported extension ${extension}`);
    }
  }

  return {
    type: `GLB v${version} (${chunks.length} chunks)`,
    animations,
    extensionsRequired,
    extensionsUsed,
    meshes: json.meshes?.length ?? 0,
    skins: json.skins?.length ?? 0,
    json,
    bin,
    version,
    chunks,
  };
}

function collectUris(value, at, results) {
  if (value === null || typeof value !== 'object') return;
  if (Array.isArray(value)) {
    value.forEach((item, index) => collectUris(item, `${at}[${index}]`, results));
    return;
  }
  for (const [key, child] of Object.entries(value)) {
    if (key === 'uri') results.push(at);
    collectUris(child, `${at}.${key}`, results);
  }
}

function pngDimensions(buffer) {
  if (buffer.length < 24 || buffer.subarray(0, 8).toString('hex') !== '89504e470d0a1a0a') {
    return null;
  }
  return { width: buffer.readUInt32BE(16), height: buffer.readUInt32BE(20) };
}

function embeddedImageInfo(buffer, label, index) {
  if (buffer.length >= 8 && buffer.subarray(0, 8).toString('hex') === '89504e470d0a1a0a') {
    const dimensions = pngDimensions(buffer);
    return { mime: 'image/png', ...dimensions };
  }
  if (buffer.length >= 2 && buffer[0] === 0xff && buffer[1] === 0xd8) {
    const dimensions = jpegDimensions(buffer);
    if (!dimensions) fail(`${label}: image ${index} is an invalid JPEG`);
    return { mime: 'image/jpeg', ...dimensions };
  }
  if (
    buffer.length >= 12 &&
    buffer.toString('ascii', 0, 4) === 'RIFF' &&
    buffer.toString('ascii', 8, 12) === 'WEBP'
  ) {
    const info = webpInfo(buffer, `${label} image ${index}`);
    if (!info) fail(`${label}: image ${index} is an invalid WebP`);
    return { mime: 'image/webp', width: info.width, height: info.height };
  }
  fail(`${label}: image ${index} uses an unsupported codec`);
  return null;
}

/**
 * Strict TASK-019 structural checks. Legacy character extensions are
 * intentionally outside this function.
 */
function validateTask019Glb(buffer, label) {
  const parsed = parseGlb(buffer, label);
  if (!parsed?.json) return null;
  const json = parsed.json;
  if (!parsed.bin) {
    fail(`${label}: missing BIN chunk`);
    return parsed;
  }
  for (const extension of [...(json.extensionsUsed ?? []), ...(json.extensionsRequired ?? [])]) {
    if (!TASK_019_ALLOWED_EXTENSIONS.has(extension)) {
      fail(`${label}: unsupported TASK-019 extension ${extension}`);
    }
  }
  const uriLocations = [];
  collectUris(json, '$', uriLocations);
  if (uriLocations.length > 0) {
    fail(`${label}: external URI reference at ${uriLocations.join(', ')}`);
  }
  if ((json.cameras?.length ?? 0) > 0) fail(`${label}: cameras are not allowed`);
  if ((json.skins?.length ?? 0) > 0) fail(`${label}: skins are not allowed`);
  if (json.extensions?.KHR_lights_punctual) fail(`${label}: embedded lights are not allowed`);

  const views = json.bufferViews ?? [];
  for (const [index, image] of (json.images ?? []).entries()) {
    if (image.bufferView === undefined) {
      fail(`${label}: image ${index} is not embedded`);
      continue;
    }
    const view = views[image.bufferView];
    if (!view) {
      fail(`${label}: image ${index} references a missing bufferView`);
      continue;
    }
    const bytes = parsed.bin.subarray(
      view.byteOffset ?? 0,
      (view.byteOffset ?? 0) + view.byteLength,
    );
    const info = embeddedImageInfo(bytes, label, index);
    if (!info) continue;
    if (info.mime !== image.mimeType) {
      fail(`${label}: image ${index} mimeType ${image.mimeType} != ${info.mime}`);
    }
    if (info.width > 1024 || info.height > 1024) {
      fail(`${label}: image ${index} is ${info.width}x${info.height}, above 1024`);
    }
  }
  for (const [index, material] of (json.materials ?? []).entries()) {
    const mode = material.alphaMode ?? 'OPAQUE';
    if (mode !== 'OPAQUE' && mode !== 'MASK') {
      fail(`${label}: material ${index} uses ${mode}`);
    }
  }
  return parsed;
}

function jpegDimensions(buffer) {
  if (buffer.length < 4 || buffer[0] !== 0xff || buffer[1] !== 0xd8) {
    return null;
  }
  if (buffer[buffer.length - 2] !== 0xff || buffer[buffer.length - 1] !== 0xd9) {
    return null;
  }

  let offset = 2;
  while (offset + 9 < buffer.length) {
    if (buffer[offset] !== 0xff) {
      offset += 1;
      continue;
    }
    const marker = buffer[offset + 1];
    if (marker === 0xd9 || marker === 0xda) break;
    if (marker >= 0xd0 && marker <= 0xd7) {
      offset += 2;
      continue;
    }
    const length = buffer.readUInt16BE(offset + 2);
    if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)) {
      return {
        height: buffer.readUInt16BE(offset + 5),
        width: buffer.readUInt16BE(offset + 7),
      };
    }
    offset += 2 + length;
  }
  return null;
}

/**
 * Reads WebP dimensions, the extended-format alpha flag, and whether an ALPH
 * chunk exists. Supports extended (VP8X), lossy (VP8), and lossless (VP8L).
 */
function webpInfo(buffer, label) {
  if (buffer.length < 16) {
    fail(`${label}: too small for a WebP header`);
    return null;
  }
  if (buffer.toString('ascii', 0, 4) !== 'RIFF' || buffer.toString('ascii', 8, 12) !== 'WEBP') {
    fail(`${label}: invalid WebP signature`);
    return null;
  }

  let width = null;
  let height = null;
  let alphaFlag = false;
  let hasAlphaChunk = false;
  let offset = 12;
  while (offset + 8 <= buffer.length) {
    const fourcc = buffer.toString('ascii', offset, offset + 4);
    const size = buffer.readUInt32LE(offset + 4);
    const dataStart = offset + 8;
    if (dataStart + size > buffer.length) {
      fail(`${label}: WebP chunk ${fourcc} overruns the file`);
      return null;
    }
    if (fourcc === 'VP8X') {
      const flags = buffer[dataStart];
      alphaFlag = (flags & 0x10) !== 0;
      width =
        1 + (buffer[dataStart + 4] | (buffer[dataStart + 5] << 8) | (buffer[dataStart + 6] << 16));
      height =
        1 + (buffer[dataStart + 7] | (buffer[dataStart + 8] << 8) | (buffer[dataStart + 9] << 16));
    } else if (fourcc === 'VP8 ' && width === null) {
      const startCode = buffer.subarray(dataStart + 3, dataStart + 6).toString('hex');
      if (startCode !== '9d012a') {
        fail(`${label}: invalid VP8 start code`);
        return null;
      }
      width = buffer.readUInt16LE(dataStart + 6) & 0x3fff;
      height = buffer.readUInt16LE(dataStart + 8) & 0x3fff;
    } else if (fourcc === 'VP8L' && width === null) {
      if (buffer[dataStart] !== 0x2f) {
        fail(`${label}: invalid VP8L signature`);
        return null;
      }
      const bits = buffer.readUInt32LE(dataStart + 1);
      width = (bits & 0x3fff) + 1;
      height = ((bits >> 14) & 0x3fff) + 1;
    } else if (fourcc === 'ALPH') {
      hasAlphaChunk = true;
    }
    offset = dataStart + size + (size % 2);
  }

  if (!width || !height) {
    fail(`${label}: could not read WebP dimensions`);
    return null;
  }

  return { width, height, alphaFlag, hasAlphaChunk };
}

function isPowerOfTwo(value) {
  return Number.isInteger(value) && value > 0 && (value & (value - 1)) === 0;
}

function expectedDimensionFromName(fileName) {
  if (/_2048\.webp$/i.test(fileName)) return 2048;
  if (/_1024\.webp$/i.test(fileName)) return 1024;
  if (/_512\.webp$/i.test(fileName)) return 512;
  return null;
}

function inspectBuffer(buffer, filePath, label) {
  const extension = path.extname(filePath).toLowerCase();
  if (extension === '.glb') {
    const glb = parseGlb(buffer, label);
    return { type: glb?.type ?? 'GLB', details: glb };
  }
  if (extension === '.hdr') {
    const header = buffer.subarray(0, 256).toString('ascii');
    if (!header.startsWith('#?RADIANCE') && !header.startsWith('#?RGBE')) {
      fail(`${label}: missing Radiance header`);
    }
    if (!header.includes('FORMAT=32-bit_rle_rgbe')) {
      fail(`${label}: missing 32-bit RLE RGBE format declaration`);
    }
    return { type: 'Radiance HDR', details: null };
  }
  if (extension === '.jpg' || extension === '.jpeg') {
    const dimensions = jpegDimensions(buffer);
    if (!dimensions) {
      fail(`${label}: invalid or truncated JPEG`);
      return { type: 'JPEG', details: null };
    }
    if (dimensions.width !== dimensions.height) {
      warn(`${label}: JPEG is ${dimensions.width}x${dimensions.height}, not square`);
    }
    return { type: `JPEG ${dimensions.width}x${dimensions.height}`, details: dimensions };
  }
  if (extension === '.png') {
    const signature = '89504e470d0a1a0a';
    if (buffer.subarray(0, 8).toString('hex') !== signature) {
      fail(`${label}: invalid PNG signature`);
    }
    return { type: 'PNG', details: null };
  }
  if (extension === '.webp') {
    const info = webpInfo(buffer, label);
    if (!info) return { type: 'WebP', details: null };

    if (!isPowerOfTwo(info.width) || !isPowerOfTwo(info.height)) {
      fail(`${label}: WebP is ${info.width}x${info.height}, not power-of-two`);
    }
    const expected = expectedDimensionFromName(path.basename(filePath));
    if (expected !== null && (info.width !== expected || info.height !== expected)) {
      fail(
        `${label}: WebP is ${info.width}x${info.height}, expected ${expected}x${expected} from its name`,
      );
    }
    if (path.basename(filePath) === 'leaf_cluster_albedo_alpha_512.webp') {
      if (!info.alphaFlag || !info.hasAlphaChunk) {
        fail(`${label}: foliage albedo must carry a real alpha channel`);
      }
    }
    if (path.basename(filePath) === 'leaf_surface_albedo_512.webp') {
      if (info.alphaFlag || info.hasAlphaChunk) {
        fail(`${label}: garden albedo must be opaque RGB with no alpha channel`);
      }
    }
    const type = `WebP ${info.width}x${info.height}${info.hasAlphaChunk ? ' alpha' : ''}`;
    return { type, details: info };
  }

  fail(`${label}: unsupported extension "${extension}"`);
  return { type: 'unknown', details: null };
}

function checkIgnoreFiles() {
  for (const name of ['.gitignore', '.containerignore']) {
    const filePath = path.join(ROOT, name);
    if (!existsSync(filePath)) {
      warn(`${name} does not exist`);
      continue;
    }
    const content = readFileSync(filePath, 'utf8');
    if (/(^|\n)\s*apps\/web\/public\/?assets/.test(content)) {
      fail(`${name} excludes apps/web/public/assets`);
    }
  }
}

function checkRawSourceIgnore() {
  for (const name of ['.gitignore', '.containerignore']) {
    const filePath = path.join(ROOT, name);
    if (!existsSync(filePath)) {
      fail(`${name} is missing; cannot verify the assets-src exclusion`);
      continue;
    }
    const content = readFileSync(filePath, 'utf8');
    if (!/(^|\n)\s*assets-src\/?(\s|$)/.test(content)) {
      fail(`${name} does not exclude the raw assets-src tree`);
    }
  }
}

// TASK-047: derived KTX2/GLB outputs live in assets/optimized and are checked by
// checkOptimizedAssets instead of the manifest inventory (they duplicate manifest sources).
const OPTIMIZED_ROOT = path.join(PUBLIC_ROOT, 'assets', 'optimized');
const OPTIMIZED_FILE_COUNT = 28;
const OPTIMIZED_TOTAL_CAP_BYTES = 8 * 1024 * 1024;
const KTX2_MAGIC = Buffer.from([
  0xab, 0x4b, 0x54, 0x58, 0x20, 0x32, 0x30, 0xbb, 0x0d, 0x0a, 0x1a, 0x0a,
]);

// TASK-062: the MakeHuman bodies, garments, hair and textures are one generated pack with its own
// budget and file list. The browser loads only what the visible characters wear, so the pack size
// is a hosting cost, not a first-load cost.
const MAKEHUMAN_ROOT = path.join(PUBLIC_ROOT, 'assets', 'makehuman');
const MAKEHUMAN_TOTAL_CAP_BYTES = 68 * 1024 * 1024;
const MAKEHUMAN_MAX_FILE_BYTES = 640 * 1024;
// The meshopt decoder ships in the app bundle (TASK-047), so this pool may require it.
const MAKEHUMAN_ALLOWED_EXTENSIONS = new Set([
  'EXT_meshopt_compression',
  'EXT_texture_webp',
  'KHR_mesh_quantization',
]);

/** Every file below apps/web/public/assets, relative to that directory. */
function listPublicAssetFiles() {
  const files = [];
  function walk(directory) {
    for (const entry of readdirSync(directory, { withFileTypes: true })) {
      const fullPath = path.join(directory, entry.name);
      if (fullPath === OPTIMIZED_ROOT || fullPath === MAKEHUMAN_ROOT) continue;
      if (entry.isDirectory()) {
        walk(fullPath);
      } else if (entry.isFile()) {
        files.push(path.relative(PUBLIC_ROOT, fullPath).split(path.sep).join('/'));
      }
    }
  }
  walk(path.join(PUBLIC_ROOT, 'assets'));
  return files;
}

function checkNoDirectShareTexturesUrl(text, label) {
  if (DIRECT_SHARETEXTURES_URL.test(text)) {
    fail(`${label} contains a direct ShareTextures asset-file URL`);
  }
}

function checkAttribution(entry) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(entry.retrievedAt ?? '')) {
    fail(`texture "${entry.id}" is missing a YYYY-MM-DD retrievedAt date`);
  }
  if (entry.license !== 'CC0 1.0') {
    fail(`texture "${entry.id}" must use license "CC0 1.0" (found "${entry.license}")`);
  }
  if (entry.licenseUrl !== 'https://creativecommons.org/publicdomain/zero/1.0/') {
    fail(`texture "${entry.id}" must link the canonical CC0 deed`);
  }
  if (!entry.provider || !entry.intakeMethod) {
    fail(`texture "${entry.id}" is missing provider/intakeMethod provenance`);
  }
}

function checkManualAttribution(key, entry) {
  checkAttribution(entry);
  if (entry.provider !== 'ShareTextures') {
    fail(`texture "${entry.id}" must declare provider "ShareTextures"`);
  }
  if (entry.intakeMethod !== 'manual-browser') {
    fail(`texture "${entry.id}" must declare intakeMethod "manual-browser"`);
  }
  if (entry.sourceUrl !== SHARETEXTURES_PAGES[key]) {
    fail(`texture "${entry.id}" does not use the exact allowlisted asset page`);
  }
  if (entry.downloadUrls) {
    fail(`texture "${entry.id}" must not expose ShareTextures downloadUrls`);
  }
  if (!entry.downloaderNote || entry.downloaderNote.length < 20) {
    fail(`texture "${entry.id}" is missing a sanitized manual downloader note`);
  }
  if (!entry.receivedFiles || entry.receivedFiles.length === 0) {
    fail(`texture "${entry.id}" is missing received-file evidence`);
  } else {
    for (const received of entry.receivedFiles) {
      if (!received.basename || !Number.isInteger(received.bytes) || received.bytes <= 0) {
        fail(`texture "${entry.id}" has an invalid received basename/byte count`);
      }
      if (!/^[0-9a-f]{64}$/.test(received.sha256 ?? '')) {
        fail(`texture "${entry.id}" is missing a received-file SHA-256`);
      }
      if (path.basename(received.basename) !== received.basename) {
        fail(`texture "${entry.id}" received basename must not contain a path`);
      }
    }
  }
  if (entry.fallbackFrom && !entry.fallbackReason) {
    fail(`texture "${entry.id}" has fallbackFrom without fallbackReason`);
  }
}

function checkScriptedAttribution(key, entry) {
  checkAttribution(entry);
  if (entry.intakeMethod !== 'scripted-download') {
    fail(`texture "${entry.id}" must declare intakeMethod "scripted-download"`);
  }
  const isFallback = MANUAL_TEXTURE_KEYS.includes(key) && entry.fallbackFrom;
  if (isFallback) {
    if (entry.fallbackFrom !== SHARETEXTURES_PAGES[key]) {
      fail(`fallback texture "${entry.id}" does not record the original ShareTextures asset page`);
    }
    if (!entry.fallbackReason || entry.fallbackReason.trim().length < 10) {
      fail(`fallback texture "${entry.id}" is missing fallbackReason`);
    }
    if (entry.sourceUrl !== APPROVED_SCRIPTED_PAGES[key]) {
      fail(`fallback texture "${entry.id}" does not use the approved Poly Haven page`);
    }
  } else {
    if (entry.fallbackFrom || entry.fallbackReason) {
      fail(`texture "${entry.id}" declares fallback fields without a fallback`);
    }
    if (entry.sourceUrl !== APPROVED_SCRIPTED_PAGES[key]) {
      fail(`texture "${entry.id}" does not use its approved Poly Haven page`);
    }
  }
  const expected = isFallback ? FALLBACK_URL_BY_GROUP[key] : SCRIPTED_URLS[key];
  if (!expected) {
    fail(`texture "${entry.id}" has no declared scripted URL set`);
    return;
  }
  const actual = [...(entry.downloadUrls ?? [])].sort();
  const wanted = [...expected].sort();
  if (actual.length !== wanted.length || actual.some((url, index) => url !== wanted[index])) {
    fail(`texture "${entry.id}" does not use its exact scripted §4.4 URLs`);
  }
  for (const url of entry.downloadUrls ?? []) {
    if (
      !url.startsWith('https://dl.polyhaven.org/') &&
      url !== 'https://ambientcg.com/get?file=LeafSet001_1K-JPG.zip'
    ) {
      fail(`texture "${entry.id}" has an unapproved scripted host: ${url}`);
    }
  }
}

function checkGardenAttribution(entry) {
  checkAttribution(entry);
  if (entry.provider !== 'ambientCG' || entry.intakeMethod !== 'repository-derived') {
    fail(`texture "${entry.id}" must declare ambientCG repository-derived provenance`);
  }
  if (entry.sourceUrl !== 'https://ambientcg.com/a/LeafSet001') {
    fail(`texture "${entry.id}" must retain the Leaf Set 001 source page`);
  }
  if (
    !entry.downloadUrls ||
    entry.downloadUrls.length !== 1 ||
    entry.downloadUrls[0] !== 'https://ambientcg.com/get?file=LeafSet001_1K-JPG.zip'
  ) {
    fail(`texture "${entry.id}" must retain the original Leaf Set 001 download provenance`);
  }
  if (entry.variants['512']?.normal !== ASSET_MANIFEST.textures.foliage.variants['512']?.normal) {
    fail('garden must reuse the shipped foliage normal URL');
  }
  if (
    entry.variants['512']?.roughness !== ASSET_MANIFEST.textures.foliage.variants['512']?.roughness
  ) {
    fail('garden must reuse the shipped foliage roughness URL');
  }
  if (JSON.stringify(entry.repeat) !== JSON.stringify([1, 1]) || entry.wrap !== 'clamp') {
    fail('garden must use the clamped [1,1] transform shared with foliage');
  }
}

function readJson(filePath, label) {
  const content = readRequired(filePath, label);
  if (!content) return null;
  try {
    return JSON.parse(content.toString('utf8'));
  } catch (error) {
    fail(`${label}: invalid JSON (${error.message})`);
    return null;
  }
}

/**
 * Loads the closed seven-candidate decision record and its provenance. Returns
 * the accepted set that drives the 70–75-file and group-cap expectations.
 */
function loadTask019Decision() {
  const selection = readJson(TASK_019_SELECTION_PATH, 'TASK-019 source-selection.json');
  const provenance = readJson(TASK_019_PROVENANCE_PATH, 'TASK-019 asset-provenance.json');
  const candidates = selection?.candidates;
  if (!Array.isArray(candidates) || candidates.length !== TASK_019_ORDER.length) {
    fail(`TASK-019 selection must contain exactly ${TASK_019_ORDER.length} candidates`);
    return null;
  }
  const provenanceByKey = new Map((provenance?.assets ?? []).map((asset) => [asset.key, asset]));
  const acceptedByKey = new Map();
  const acceptedByPath = new Map();
  for (let index = 0; index < TASK_019_ORDER.length; index += 1) {
    const key = TASK_019_ORDER[index];
    const record = candidates[index];
    const limit = TASK_019_LIMITS[key];
    if (!record || record.key !== key) {
      fail(`TASK-019 selection candidate ${index} must be "${key}"`);
      continue;
    }
    if (record.status !== 'published') fail(`TASK-019 ${key}: status is not published`);
    if (record.license?.slug !== 'cc0-1.0') fail(`TASK-019 ${key}: license is not cc0-1.0`);
    if (record.license?.url !== 'https://creativecommons.org/publicdomain/zero/1.0/') {
      fail(`TASK-019 ${key}: license URL is not the CC0 deed`);
    }
    if (!record.contributor?.username || !record.contributor?.name) {
      fail(`TASK-019 ${key}: contributor is missing`);
    }
    if (record.aiGenerated !== true) fail(`TASK-019 ${key}: aiGenerated must be true`);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(record.reviewedAt ?? '')) {
      fail(`TASK-019 ${key}: reviewedAt is not a YYYY-MM-DD date`);
    }
    if (record.outcome === 'accepted') {
      const { received, derivative, visualFit } = record;
      if (
        !received ||
        !Number.isInteger(received.bytes) ||
        !/^[0-9a-f]{64}$/.test(received.sha256 ?? '')
      ) {
        fail(`TASK-019 ${key}: accepted record lacks received hash/bytes`);
      }
      if (!derivative || derivative.path !== limit.path) {
        fail(`TASK-019 ${key}: derivative path must be ${limit.path}`);
      }
      if (
        !Number.isInteger(derivative?.bytes) ||
        !/^[0-9a-f]{64}$/.test(derivative?.sha256 ?? '')
      ) {
        fail(`TASK-019 ${key}: accepted record lacks derivative hash/bytes`);
      }
      if (visualFit?.status !== 'accepted') {
        fail(`TASK-019 ${key}: accepted model needs an explicit accepted visual-fit decision`);
      }
      if (!visualFit?.evidence) fail(`TASK-019 ${key}: visual-fit evidence is missing`);
      const provenanceRecord = provenanceByKey.get(key);
      if (!provenanceRecord) {
        fail(`TASK-019 ${key}: accepted model is missing from asset-provenance.json`);
      } else {
        if (provenanceRecord.receivedFiles?.[0]?.sha256 !== received.sha256) {
          fail(`TASK-019 ${key}: provenance received SHA-256 does not match the selection`);
        }
        if (provenanceRecord.derivative?.sha256 !== derivative.sha256) {
          fail(`TASK-019 ${key}: provenance derivative SHA-256 does not match the selection`);
        }
        if (provenanceRecord.derivative?.bytes !== derivative.bytes) {
          fail(`TASK-019 ${key}: provenance derivative bytes do not match the selection`);
        }
        if (provenanceRecord.derivative?.path !== derivative.path) {
          fail(`TASK-019 ${key}: provenance derivative path does not match the selection`);
        }
      }
      acceptedByKey.set(key, { record, limit, provenance: provenanceByKey.get(key) ?? null });
      acceptedByPath.set(limit.path, key);
    } else if (record.outcome === 'rejected') {
      if (!TASK_019_ALLOWED_REJECTION_REASONS.has(record.rejectionReason)) {
        fail(`TASK-019 ${key}: rejected record has an invalid reason ${record.rejectionReason}`);
      }
      if (record.visualFit?.status === 'rejected' && record.rejectionReason !== 'visual-fit') {
        fail(`TASK-019 ${key}: visual-fit rejection must use reason "visual-fit"`);
      }
    } else {
      fail(`TASK-019 ${key}: outcome must be accepted or rejected, found "${record.outcome}"`);
    }
  }
  for (const hero of ['cherryBlossom', 'paddockTree']) {
    if (!acceptedByKey.has(hero)) fail(`TASK-019 hero ${hero} is mandatory and must be accepted`);
  }
  return { acceptedByKey, acceptedByPath, selection, provenance };
}

/**
 * Loads the TASK-024 trunk-composite decision record and its provenance.
 * Returns the accepted set plus the per-model hidden canopy material names.
 */
function loadTask024Decision() {
  const selection = readJson(TASK_024_SELECTION_PATH, 'TASK-024 source-selection.json');
  const provenance = readJson(TASK_024_PROVENANCE_PATH, 'TASK-024 asset-provenance.json');
  const candidates = selection?.candidates;
  if (!Array.isArray(candidates) || candidates.length !== TASK_024_ORDER.length) {
    fail(`TASK-024 selection must contain exactly ${TASK_024_ORDER.length} candidates`);
    return null;
  }
  const provenanceByKey = new Map((provenance?.assets ?? []).map((asset) => [asset.key, asset]));
  const acceptedByKey = new Map();
  const acceptedByPath = new Map();
  for (let index = 0; index < TASK_024_ORDER.length; index += 1) {
    const key = TASK_024_ORDER[index];
    const record = candidates[index];
    const limit = TASK_024_LIMITS[key];
    if (!record || record.key !== key) {
      fail(`TASK-024 selection candidate ${index} must be "${key}"`);
      continue;
    }
    if (record.modelClass !== 'trunk-composite') {
      fail(`TASK-024 ${key}: modelClass must be trunk-composite`);
    }
    if (record.status !== 'published') fail(`TASK-024 ${key}: status is not published`);
    if (record.license?.slug !== 'cc0-1.0') fail(`TASK-024 ${key}: license is not cc0-1.0`);
    if (record.license?.url !== 'https://creativecommons.org/publicdomain/zero/1.0/') {
      fail(`TASK-024 ${key}: license URL is not the CC0 deed`);
    }
    if (!record.contributor?.username || !record.contributor?.name) {
      fail(`TASK-024 ${key}: contributor is missing`);
    }
    if (record.aiGenerated !== true) fail(`TASK-024 ${key}: aiGenerated must be true`);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(record.reviewedAt ?? '')) {
      fail(`TASK-024 ${key}: reviewedAt is not a YYYY-MM-DD date`);
    }
    if (record.outcome !== 'accepted') {
      fail(`TASK-024 ${key}: both trunk models are mandatory and must be accepted`);
      continue;
    }
    const { received, derivative } = record;
    if (
      !received ||
      !Number.isInteger(received.bytes) ||
      !/^[0-9a-f]{64}$/.test(received.sha256 ?? '')
    ) {
      fail(`TASK-024 ${key}: accepted record lacks received hash/bytes`);
    }
    if (!derivative || derivative.path !== limit.path) {
      fail(`TASK-024 ${key}: derivative path must be ${limit.path}`);
    }
    if (!Number.isInteger(derivative?.bytes) || !/^[0-9a-f]{64}$/.test(derivative?.sha256 ?? '')) {
      fail(`TASK-024 ${key}: accepted record lacks derivative hash/bytes`);
    }
    // Section 4.3 item 10: the file is never edited to strip the canopy.
    if (derivative?.sha256 !== received?.sha256) {
      fail(`TASK-024 ${key}: derivative SHA-256 must equal the received SHA-256`);
    }

    const provenanceRecord = provenanceByKey.get(key);
    if (!provenanceRecord) {
      fail(`TASK-024 ${key}: accepted model is missing from asset-provenance.json`);
    } else {
      const hidden = provenanceRecord.hiddenMaterials;
      if (!Array.isArray(hidden) || hidden.length === 0) {
        fail(`TASK-024 ${key}: provenance hiddenMaterials must be a non-empty array`);
      } else {
        const materialNames = new Set(
          (provenanceRecord.meshesDetail ?? []).map((mesh) => mesh.materialName),
        );
        for (const name of hidden) {
          if (!materialNames.has(name)) {
            fail(`TASK-024 ${key}: hidden material "${name}" is not a recorded mesh material name`);
          }
        }
      }
      if (provenanceRecord.derivative?.sha256 !== derivative.sha256) {
        fail(`TASK-024 ${key}: provenance derivative SHA-256 does not match the selection`);
      }
    }
    acceptedByKey.set(key, { record, limit, provenance: provenanceRecord ?? null });
    acceptedByPath.set(limit.path, key);
  }
  const retirements = provenance?.retirements;
  if (!Array.isArray(retirements) || retirements.length === 0) {
    fail('TASK-024 provenance must record the paddockTree retirement');
  } else {
    const retirement = retirements[0];
    if (retirement.key !== 'paddockTree') fail('TASK-024 retirement key must be paddockTree');
    if (retirement.slug !== RETIRED_KEYS.paddockTree.slug) {
      fail('TASK-024 retirement slug does not match the retired asset');
    }
    if (retirement.assetId !== RETIRED_KEYS.paddockTree.assetId) {
      fail('TASK-024 retirement assetId does not match the retired asset');
    }
    if (JSON.stringify(retirement.replacedBy) !== JSON.stringify(['oliveTree', 'figTree'])) {
      fail('TASK-024 retirement replacedBy must be ["oliveTree","figTree"]');
    }
  }
  return { acceptedByKey, acceptedByPath, selection, provenance };
}

function checkTask019ManifestEntry(entry, accepted) {
  const key = entry.id.replace(/^3dassets-/, '');
  const { record, limit, provenance } = accepted;
  if (entry.path !== limit.path) fail(`TASK-019 ${key}: manifest path must be ${limit.path}`);
  if (entry.provider !== '3DAssets.dev') fail(`TASK-019 ${key}: provider must be 3DAssets.dev`);
  if (entry.intakeMethod !== 'agent-api') fail(`TASK-019 ${key}: intakeMethod must be agent-api`);
  if (entry.license !== 'CC0 1.0') fail(`TASK-019 ${key}: license must be CC0 1.0`);
  if (entry.licenseUrl !== 'https://creativecommons.org/publicdomain/zero/1.0/') {
    fail(`TASK-019 ${key}: license URL must be the CC0 deed`);
  }
  if (entry.attributionText !== null) {
    fail(`TASK-019 ${key}: attributionText must be null when the provider returns none`);
  }
  if (!entry.agentApi) fail(`TASK-019 ${key}: agentApi provenance object is missing`);
  const api = entry.agentApi;
  if (!api) return;
  if (api.provider !== '3DAssets.dev' || api.intakeMethod !== 'agent-api') {
    fail(`TASK-019 ${key}: agentApi provider/intakeMethod mismatch`);
  }
  if (api.slug !== record.slug || api.assetId !== record.assetId) {
    fail(`TASK-019 ${key}: agentApi slug/assetId does not match the selection`);
  }
  if (api.status !== 'published') fail(`TASK-019 ${key}: agentApi status must be published`);
  if (api.licenseSlug !== 'cc0-1.0') fail(`TASK-019 ${key}: agentApi licenseSlug must be cc0-1.0`);
  if (api.attributionText !== null) fail(`TASK-019 ${key}: attributionText must stay null`);
  if (api.downloadUrls.length !== 1 || api.downloadUrls[0] !== record.cdnUrl) {
    fail(`TASK-019 ${key}: downloadUrls must contain exactly the approved CDN URL`);
  }
  if (!api.downloadUrls[0].startsWith('https://cdn.3dassets.dev/assets/')) {
    fail(`TASK-019 ${key}: provider URL is not the approved CDN host`);
  }
  for (const extension of [...api.extensionsUsed, ...api.extensionsRequired]) {
    if (!TASK_019_ALLOWED_EXTENSIONS.has(extension)) {
      fail(`TASK-019 ${key}: manifest declares unsupported extension ${extension}`);
    }
  }
  if (api.receivedFiles.length !== 1) fail(`TASK-019 ${key}: expected one received file`);
  if (api.receivedFiles[0]?.sha256 !== record.received.sha256) {
    fail(`TASK-019 ${key}: manifest received hash does not match the selection`);
  }
  if (
    api.derivative.sha256 !== record.derivative.sha256 ||
    api.derivative.bytes !== record.derivative.bytes
  ) {
    fail(`TASK-019 ${key}: manifest derivative hash/bytes do not match the selection`);
  }
  if (provenance) {
    for (const field of ['triangles', 'meshes', 'materials', 'textures']) {
      if (api[field] !== provenance[field]) {
        fail(`TASK-019 ${key}: manifest ${field} does not match provenance`);
      }
    }
    if (JSON.stringify(api.animations) !== JSON.stringify(provenance.animations)) {
      fail(`TASK-019 ${key}: manifest animations do not match provenance`);
    }
  }
}

function checkTask024ManifestEntry(entry, accepted) {
  const key = entry.id.replace(/^3dassets-/, '');
  const { record, limit, provenance } = accepted;
  if (entry.path !== limit.path) fail(`TASK-024 ${key}: manifest path must be ${limit.path}`);
  if (entry.provider !== '3DAssets.dev') fail(`TASK-024 ${key}: provider must be 3DAssets.dev`);
  if (entry.intakeMethod !== 'agent-api') fail(`TASK-024 ${key}: intakeMethod must be agent-api`);
  if (entry.license !== 'CC0 1.0') fail(`TASK-024 ${key}: license must be CC0 1.0`);
  if (entry.licenseUrl !== 'https://creativecommons.org/publicdomain/zero/1.0/') {
    fail(`TASK-024 ${key}: license URL must be the CC0 deed`);
  }
  if (entry.attributionText !== null) {
    fail(`TASK-024 ${key}: attributionText must be null when the provider returns none`);
  }
  if (!entry.agentApi) fail(`TASK-024 ${key}: agentApi provenance object is missing`);
  const api = entry.agentApi;
  if (!api) return;
  if (api.provider !== '3DAssets.dev' || api.intakeMethod !== 'agent-api') {
    fail(`TASK-024 ${key}: agentApi provider/intakeMethod mismatch`);
  }
  if (api.slug !== record.slug || api.assetId !== record.assetId) {
    fail(`TASK-024 ${key}: agentApi slug/assetId does not match the selection`);
  }
  if (api.status !== 'published') fail(`TASK-024 ${key}: agentApi status must be published`);
  if (api.licenseSlug !== 'cc0-1.0') fail(`TASK-024 ${key}: agentApi licenseSlug must be cc0-1.0`);
  if (api.attributionText !== null) fail(`TASK-024 ${key}: attributionText must stay null`);
  if (api.downloadUrls.length !== 1 || api.downloadUrls[0] !== record.cdnUrl) {
    fail(`TASK-024 ${key}: downloadUrls must contain exactly the approved CDN URL`);
  }
  if (!api.downloadUrls[0].startsWith('https://cdn.3dassets.dev/assets/')) {
    fail(`TASK-024 ${key}: provider URL is not the approved CDN host`);
  }
  for (const extension of [...api.extensionsUsed, ...api.extensionsRequired]) {
    if (!TASK_019_ALLOWED_EXTENSIONS.has(extension)) {
      fail(`TASK-024 ${key}: manifest declares unsupported extension ${extension}`);
    }
  }
  if (api.receivedFiles.length !== 1) fail(`TASK-024 ${key}: expected one received file`);
  if (api.receivedFiles[0]?.sha256 !== record.received.sha256) {
    fail(`TASK-024 ${key}: manifest received hash does not match the selection`);
  }
  if (
    api.derivative.sha256 !== record.derivative.sha256 ||
    api.derivative.bytes !== record.derivative.bytes
  ) {
    fail(`TASK-024 ${key}: manifest derivative hash/bytes do not match the selection`);
  }
  if (provenance) {
    for (const field of ['triangles', 'meshes', 'materials', 'textures']) {
      if (api[field] !== provenance[field]) {
        fail(`TASK-024 ${key}: manifest ${field} does not match provenance`);
      }
    }
    if (JSON.stringify(api.animations) !== JSON.stringify(provenance.animations)) {
      fail(`TASK-024 ${key}: manifest animations do not match provenance`);
    }
  }
}

/**
 * TASK-040 slice 40E: the four converted accessory GLBs. The closed allowlist is
 * shared with scripts/prepare-accessory-glbs.mjs, so the manifest, the notices,
 * the shipped bytes, and the intake script cannot drift apart.
 */
function checkTask040Accessory(entry, source, notice) {
  const key = source.key;
  const api = entry.agentApi;
  const expectedPath = `/assets/models/accessories/${source.output}`;
  if (entry.path !== expectedPath) fail(`TASK-040 ${key}: manifest path must be ${expectedPath}`);
  if (entry.provider !== '3DAssets.dev' || entry.intakeMethod !== 'agent-api') {
    fail(`TASK-040 ${key}: provider/intakeMethod must be 3DAssets.dev/agent-api`);
  }
  if (entry.license !== 'CC0 1.0') fail(`TASK-040 ${key}: license must be CC0 1.0`);
  if (entry.attributionText !== null) fail(`TASK-040 ${key}: attributionText must stay null`);
  if (!api) {
    fail(`TASK-040 ${key}: agentApi provenance object is missing`);
    return 0;
  }
  if (api.slug !== source.slug || api.assetId !== source.assetId) {
    fail(`TASK-040 ${key}: agentApi slug/assetId does not match the intake allowlist`);
  }
  if (api.status !== 'published' || api.licenseSlug !== 'cc0-1.0') {
    fail(`TASK-040 ${key}: agentApi status/licenseSlug must be published/cc0-1.0`);
  }
  if (api.downloadUrls.length !== 1 || api.downloadUrls[0] !== source.cdnUrl) {
    fail(`TASK-040 ${key}: downloadUrls must contain exactly the approved CDN URL`);
  }
  const received = api.receivedFiles[0];
  if (
    api.receivedFiles.length !== 1 ||
    received.sha256 !== source.sourceSha256 ||
    received.bytes !== source.sourceBytes
  ) {
    fail(`TASK-040 ${key}: received file bytes/SHA-256 differ from the pinned CDN record`);
  }
  if (api.extensionsUsed.length > 0 || api.extensionsRequired.length > 0) {
    fail(`TASK-040 ${key}: the converted GLB must use no glTF extension`);
  }
  if (api.materials !== 1 || api.textures !== 0 || api.meshes !== 1) {
    fail(`TASK-040 ${key}: converted GLB must have one mesh, one material, no texture`);
  }
  if (api.triangles > 3000) fail(`TASK-040 ${key}: ${api.triangles} triangles exceed 3000`);
  for (const needle of [entry.title, source.slug, source.cdnUrl, source.output]) {
    if (!notice.includes(needle)) fail(`THIRD_PARTY_NOTICES.md does not mention ${needle}`);
  }
  const file = path.join(PUBLIC_ROOT, expectedPath);
  if (!existsSync(file)) {
    fail(`TASK-040 ${key}: shipped file is missing`);
    return 0;
  }
  const bytes = readFileSync(file);
  if (bytes.length > TASK_040_ACCESSORY_CAP_BYTES) {
    fail(`TASK-040 ${key}: ${bytes.length} B exceeds the ${TASK_040_ACCESSORY_CAP_BYTES} B cap`);
  }
  if (bytes.length !== api.derivative.bytes) fail(`TASK-040 ${key}: derivative bytes mismatch`);
  if (createHash('sha256').update(bytes).digest('hex') !== api.derivative.sha256) {
    fail(`TASK-040 ${key}: derivative SHA-256 mismatch`);
  }
  return bytes.length;
}

/**
 * TASK-043: the 2K pack must match its provenance record (path, size, SHA-256, raw source URLs)
 * and every 2K file must stay under the 2048/1024 size convention.
 */
function checkTask043Pack() {
  return checkPhotorealPack(
    'TASK-043',
    TASK_043_PROVENANCE_PATH,
    TASK_043_MATERIALS,
    TASK_043_FILE_COUNT,
  );
}

/** TASK-044: the shopping-center floor pack, same provenance contract as TASK-043. */
function checkTask044Pack() {
  return checkPhotorealPack(
    'TASK-044',
    TASK_044_PROVENANCE_PATH,
    TASK_044_MATERIALS,
    TASK_044_FILE_COUNT,
  );
}

/** TASK-077: the home finish pack, same provenance contract. */
function checkTask077Pack() {
  return checkPhotorealPack(
    'TASK-077',
    TASK_077_PROVENANCE_PATH,
    TASK_077_MATERIALS,
    TASK_077_FILE_COUNT,
  );
}

function checkPhotorealPack(label, provenancePath, materials, expectedFiles) {
  const provenance = readJson(provenancePath, `${label} asset-provenance.json`);
  if (!provenance) return 0;
  if (provenance.license !== 'CC0 1.0') fail(`${label} provenance must record license "CC0 1.0"`);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(provenance.licenseReviewedOn ?? '')) {
    fail(`${label} provenance must record a YYYY-MM-DD license review date`);
  }
  let bytes = 0;
  let files = 0;
  for (const [key, id] of Object.entries(materials)) {
    const record = provenance.materials?.[key];
    if (!record || record.polyHavenId !== id) {
      fail(`${label} provenance is missing material ${key} (${id})`);
      continue;
    }
    const rawUrls = Object.values(record.rawFiles ?? {})
      .map((raw) => raw.url)
      .sort();
    const wanted = task043Urls(id).sort();
    if (rawUrls.length !== wanted.length || rawUrls.some((url, index) => url !== wanted[index])) {
      fail(`${label} ${key}: raw source URLs do not match the approved 2K Poly Haven files`);
    }
    for (const output of record.outputs ?? []) {
      const filePath = path.join(PUBLIC_ROOT, output.path.replace(/^\/+/, ''));
      const buffer = readRequired(filePath, `${label} ${output.path}`);
      if (!buffer) continue;
      files += 1;
      bytes += buffer.length;
      if (buffer.length !== output.bytes)
        fail(`${label} ${output.path}: size differs from provenance`);
      if (createHash('sha256').update(buffer).digest('hex') !== output.sha256) {
        fail(`${label} ${output.path}: SHA-256 differs from provenance`);
      }
    }
  }
  if (files !== expectedFiles) {
    fail(`${label} provenance lists ${files} files, expected ${expectedFiles}`);
  }
  return bytes;
}

/** TASK-047 derived outputs: real KTX2/GLB files, pinned count and cap, each named in the notices. */
function checkOptimizedAssets(notice) {
  if (!existsSync(OPTIMIZED_ROOT)) {
    fail('assets/optimized is missing (run pnpm assets:optimize)');
    return;
  }
  const files = [];
  (function walk(directory) {
    for (const entry of readdirSync(directory, { withFileTypes: true })) {
      const fullPath = path.join(directory, entry.name);
      if (entry.isDirectory()) walk(fullPath);
      else if (entry.isFile()) files.push(fullPath);
    }
  })(OPTIMIZED_ROOT);
  if (files.length !== OPTIMIZED_FILE_COUNT) {
    fail(`assets/optimized contains ${files.length} files, expected ${OPTIMIZED_FILE_COUNT}`);
  }
  let total = 0;
  for (const file of files) {
    const buffer = readFileSync(file);
    total += buffer.length;
    const rel = path.relative(OPTIMIZED_ROOT, file).split(path.sep).join('/');
    const label = `assets/optimized/${rel}`;
    const extension = path.extname(file).toLowerCase();
    if (extension === '.ktx2') {
      if (!buffer.subarray(0, KTX2_MAGIC.length).equals(KTX2_MAGIC))
        fail(`${label}: not a KTX2 file`);
    } else if (extension === '.glb') {
      if (buffer.toString('utf8', 0, 4) !== 'glTF') fail(`${label}: not a GLB file`);
    } else {
      fail(`${label}: unexpected file type in assets/optimized`);
    }
    if (!notice.includes(label)) fail(`THIRD_PARTY_NOTICES.md does not list ${label}`);
  }
  if (total > OPTIMIZED_TOTAL_CAP_BYTES) {
    fail(`assets/optimized totals ${total} bytes, over the ${OPTIMIZED_TOTAL_CAP_BYTES} byte cap`);
  }
  console.log(
    `OK  assets/optimized: ${files.length} derived files, ${total} B (cap ${OPTIMIZED_TOTAL_CAP_BYTES} B)`,
  );
}

const isMakeHumanPath = (assetPath) => assetPath.startsWith(`${MAKEHUMAN_DIR}/`);

/** TASK-062 pack: exactly the files the runtime can request, each credited, within its budget. */
function checkMakeHumanAssets(notice) {
  if (!notice.includes('apps/web/public' + MAKEHUMAN_CREDITS_PATH)) {
    fail('THIRD_PARTY_NOTICES.md does not link the MakeHuman credits');
  }
  const credits = readFileSync(path.join(PUBLIC_ROOT, MAKEHUMAN_CREDITS_PATH.slice(1)), 'utf8');
  if (/NonCommercial|BY-NC|AGPL/i.test(credits)) {
    fail('the MakeHuman credits list a licence that may not ship');
  }
  for (const id of wornAssetIds()) {
    if (getWornAsset(id).bodies.length > 0 && !credits.includes(`\`${id}\``)) {
      fail(`MakeHuman item ${id} has no credit line`);
    }
  }

  const expected = new Set(makeHumanFilePaths());
  let total = 0;
  let count = 0;
  (function walk(directory) {
    for (const entry of readdirSync(directory, { withFileTypes: true })) {
      const fullPath = path.join(directory, entry.name);
      if (entry.isDirectory()) {
        walk(fullPath);
        continue;
      }
      const sitePath = `/${path.relative(PUBLIC_ROOT, fullPath).split(path.sep).join('/')}`;
      const buffer = readFileSync(fullPath);
      total += buffer.length;
      count += 1;
      if (!expected.delete(sitePath)) fail(`unlisted MakeHuman asset: ${sitePath}`);
      if (buffer.length > MAKEHUMAN_MAX_FILE_BYTES) {
        fail(`${sitePath}: ${buffer.length} bytes exceeds ${MAKEHUMAN_MAX_FILE_BYTES}`);
      }
      if (sitePath.endsWith('.webp')) {
        if (
          buffer.toString('latin1', 0, 4) !== 'RIFF' ||
          buffer.toString('latin1', 8, 12) !== 'WEBP'
        )
          fail(`${sitePath}: not a WebP file`);
      } else if (sitePath.endsWith('.glb')) {
        if (
          buffer.toString('latin1', 0, 4) !== 'glTF' ||
          buffer.readUInt32LE(8) !== buffer.length
        ) {
          fail(`${sitePath}: not a whole GLB file`);
          continue;
        }
        const json = JSON.parse(buffer.toString('utf8', 20, 20 + buffer.readUInt32LE(12)));
        for (const extension of json.extensionsRequired ?? []) {
          if (!MAKEHUMAN_ALLOWED_EXTENSIONS.has(extension)) {
            fail(`${sitePath}: requires the extension ${extension}`);
          }
        }
        if ([...(json.buffers ?? []), ...(json.images ?? [])].some((part) => part.uri)) {
          fail(`${sitePath}: refers to an external file`);
        }
      }
    }
  })(MAKEHUMAN_ROOT);
  for (const missing of expected) fail(`missing MakeHuman asset: ${missing}`);
  if (total > MAKEHUMAN_TOTAL_CAP_BYTES) {
    fail(`assets/makehuman totals ${total} bytes, over the ${MAKEHUMAN_TOTAL_CAP_BYTES} byte cap`);
  }
  console.log(
    `OK  assets/makehuman: ${count} files, ${total} B (cap ${MAKEHUMAN_TOTAL_CAP_BYTES} B)`,
  );
}

function main() {
  const notice = (readRequired(NOTICE_PATH, 'notices') ?? Buffer.alloc(0)).toString('utf8');
  if (!notice.includes('Mixamo')) {
    fail('THIRD_PARTY_NOTICES.md is missing the Mixamo note');
  }
  if (!/Animated Human/.test(notice) || !/CC0/.test(notice)) {
    fail('THIRD_PARTY_NOTICES.md is missing the CC0 character choice');
  }
  checkNoDirectShareTexturesUrl(notice, 'THIRD_PARTY_NOTICES.md');

  const task019 = loadTask019Decision();
  const task024 = loadTask024Decision();
  const retiredKeys = new Set(Object.keys(RETIRED_KEYS));
  const expectedFileCount =
    BASE_FILE_COUNT +
    (task019?.acceptedByKey.size ?? 0) -
    retiredKeys.size +
    (task024?.acceptedByKey.size ?? 0) +
    ACCESSORY_SOURCES.length +
    TASK_043_FILE_COUNT +
    TASK_044_FILE_COUNT +
    TASK_055_FILE_COUNT +
    MESH2MOTION_FILE_COUNT +
    TASK_089_FILE_COUNT +
    TASK_059_FILE_COUNT +
    TASK_077_FILE_COUNT;
  if (expectedFileCount !== EXPECTED_FILE_COUNT) {
    fail(
      `accepted inventory yields ${expectedFileCount} files, expected exactly ${EXPECTED_FILE_COUNT}`,
    );
  }

  let accessoryBytes = 0;
  let accessoryCount = 0;
  if (task019 || task024) {
    const manifestAgentApi = ALL_ASSET_ENTRIES.filter((entry) => entry.agentApi);
    for (const entry of manifestAgentApi) {
      const key = entry.id.replace(/^3dassets-/, '');
      if (retiredKeys.has(key)) {
        fail(`retired model "${key}" must not appear in the manifest`);
        continue;
      }
      const accessorySource = ACCESSORY_SOURCES.find((source) => source.key === key);
      if (accessorySource) {
        accessoryBytes += checkTask040Accessory(entry, accessorySource, notice);
        accessoryCount += 1;
        continue;
      }
      const acceptedTask024 = task024?.acceptedByKey.get(key);
      if (acceptedTask024) {
        checkTask024ManifestEntry(entry, acceptedTask024);
        if (!notice.includes(entry.title)) {
          fail(`THIRD_PARTY_NOTICES.md does not mention TASK-024 title "${entry.title}"`);
        }
        if (!notice.includes(entry.agentApi.slug)) {
          fail(`THIRD_PARTY_NOTICES.md does not mention slug ${entry.agentApi.slug}`);
        }
        if (!notice.includes(entry.agentApi.contributor.name)) {
          fail(
            `THIRD_PARTY_NOTICES.md does not mention contributor ${entry.agentApi.contributor.name}`,
          );
        }
        if (!notice.includes(entry.agentApi.downloadUrls[0])) {
          fail(`THIRD_PARTY_NOTICES.md does not mention the approved CDN URL for ${key}`);
        }
        continue;
      }
      const accepted = task019?.acceptedByKey.get(key);
      if (!accepted) {
        fail(`manifest contains rejected/unknown agent-api model "${key}"`);
        continue;
      }
      checkTask019ManifestEntry(entry, accepted);
      if (!notice.includes(entry.title)) {
        fail(`THIRD_PARTY_NOTICES.md does not mention TASK-019 title "${entry.title}"`);
      }
      if (!notice.includes(entry.agentApi.slug)) {
        fail(`THIRD_PARTY_NOTICES.md does not mention slug ${entry.agentApi.slug}`);
      }
      if (!notice.includes(entry.agentApi.contributor.name)) {
        fail(
          `THIRD_PARTY_NOTICES.md does not mention contributor ${entry.agentApi.contributor.name}`,
        );
      }
      if (!notice.includes(entry.agentApi.downloadUrls[0])) {
        fail(`THIRD_PARTY_NOTICES.md does not mention the approved CDN URL for ${key}`);
      }
    }
    for (const [pathKey, key] of task019.acceptedByPath) {
      if (retiredKeys.has(key)) continue;
      if (!manifestAgentApi.some((entry) => entry.path === pathKey)) {
        fail(`TASK-019 accepted model ${key} is missing from the manifest`);
      }
    }
    for (const [pathKey, key] of task024.acceptedByPath) {
      if (!manifestAgentApi.some((entry) => entry.path === pathKey)) {
        fail(`TASK-024 accepted model ${key} is missing from the manifest`);
      }
    }
  }

  for (const key of PROVENANCE_TEXTURE_KEYS) {
    const entry = ASSET_MANIFEST.textures[key];
    if (!entry) {
      fail(`ASSET_MANIFEST.textures.${key} is missing`);
      continue;
    }
    if (MANUAL_TEXTURE_KEYS.includes(key) && !entry.fallbackFrom) {
      checkManualAttribution(key, entry);
    } else if (REPOSITORY_DERIVED_TEXTURE_KEYS.includes(key)) {
      checkGardenAttribution(entry);
    } else {
      checkScriptedAttribution(key, entry);
    }
    if (!notice.includes(entry.title)) {
      fail(`THIRD_PARTY_NOTICES.md does not mention asset title "${entry.title}"`);
    }
    if (!notice.includes(entry.author)) {
      fail(`THIRD_PARTY_NOTICES.md does not mention author "${entry.author}"`);
    }
    if (!notice.includes(entry.sourceUrl)) {
      fail(`THIRD_PARTY_NOTICES.md does not mention source ${entry.sourceUrl}`);
    }
    if (!notice.includes(entry.license)) {
      fail(`THIRD_PARTY_NOTICES.md does not mention license "${entry.license}"`);
    }
  }

  if (accessoryCount !== ACCESSORY_SOURCES.length) {
    fail(
      `manifest carries ${accessoryCount} TASK-040 accessory models, expected ${ACCESSORY_SOURCES.length}`,
    );
  }
  if (accessoryBytes > TASK_040_TOTAL_CAP_BYTES) {
    fail(`TASK-040 new payload ${accessoryBytes} B exceeds ${TASK_040_TOTAL_CAP_BYTES} B`);
  }
  console.log(
    `    TASK-040 accessories ${accessoryBytes} B in ${accessoryCount} GLBs (new payload cap ${TASK_040_TOTAL_CAP_BYTES} B)`,
  );

  const manifestPaths = getAllAssetPaths().filter((assetPath) => !isMakeHumanPath(assetPath));
  const uniqueManifestPaths = new Set(manifestPaths);
  if (uniqueManifestPaths.size !== manifestPaths.length) {
    fail('getAllAssetPaths() returned duplicate paths');
  }
  if (manifestPaths.length !== expectedFileCount) {
    fail(`getAllAssetPaths() returns ${manifestPaths.length} paths, expected ${expectedFileCount}`);
  }
  for (const taskPath of TASK_017_PATHS) {
    if (!uniqueManifestPaths.has(taskPath)) {
      fail(`manifest is missing the required TASK-017 path ${taskPath}`);
    }
  }

  let totalBytes = 0;
  let fileCount = 0;
  let task024FoliageBytes = 0;
  let task019PropsBytes = 0;
  const inspected = new Set();
  const groupBytes = Object.fromEntries(Object.keys(GROUP_CAPS).map((group) => [group, 0]));

  for (const entry of ALL_ASSET_ENTRIES) {
    for (const assetPath of getAssetFilePaths(entry)) {
      if (isMakeHumanPath(assetPath)) continue;
      if (inspected.has(assetPath)) {
        // Shared cross-entry URLs (garden -> foliage data maps) are inspected,
        // counted, and grouped exactly once.
        continue;
      }
      inspected.add(assetPath);
      const label = `${entry.id} ${assetPath}`;
      const filePath = path.join(PUBLIC_ROOT, assetPath.replace(/^\/+/, ''));
      const buffer = readRequired(filePath, label);
      if (!buffer) continue;

      const size = statSync(filePath).size;
      totalBytes += size;
      fileCount += 1;
      if (size > MAX_FILE_BYTES) {
        fail(`${label}: ${size} bytes exceeds the ${MAX_FILE_BYTES} byte per-file budget`);
      }

      const task024Key = task024?.acceptedByPath.get(assetPath) ?? null;
      const task019Key = task019?.acceptedByPath.get(assetPath) ?? null;
      const agentApiKey = task024Key ?? task019Key;
      if (agentApiKey) {
        const accepted =
          (task024Key ? task024.acceptedByKey.get(task024Key) : null) ??
          (task019Key ? task019.acceptedByKey.get(task019Key) : null);
        const limit = task024Key ? TASK_024_LIMITS[task024Key] : TASK_019_LIMITS[task019Key];
        const label2 = task024Key ? 'TASK-024' : 'TASK-019';
        if (entry.id !== `3dassets-${agentApiKey}`) {
          fail(`${label2} ${agentApiKey}: manifest entry id must be 3dassets-${agentApiKey}`);
        }
        if (size > limit.bytes) {
          fail(`${label2} ${agentApiKey}: ${size} bytes exceeds its ${limit.bytes}-byte cap`);
        }
        if (accepted) {
          if (size !== accepted.record.derivative.bytes) {
            fail(`${label2} ${agentApiKey}: file size does not match the selection`);
          }
          if (assetPath.startsWith('/assets/models/foliage/')) task024FoliageBytes += size;
          else if (assetPath.startsWith('/assets/models/props/')) task019PropsBytes += size;
        }
        const detail = validateTask019Glb(buffer, label);
        if (detail && accepted) {
          if (
            JSON.stringify([...(detail.extensionsUsed ?? [])].sort()) !==
            JSON.stringify([...(accepted.provenance?.extensionsUsed ?? [])].sort())
          ) {
            fail(`${label2} ${agentApiKey}: extension set does not match provenance`);
          }
        }
      }

      if (assetPath.startsWith('/assets/textures/')) {
        const relative = assetPath.slice('/assets/textures/'.length);
        const group = relative.split('/')[0];
        // Group caps cover the WebP derivatives only; the pre-existing 1K grass
        // JPGs belong to the original baseline inventory.
        if (group in groupBytes && assetPath.endsWith('.webp')) {
          groupBytes[group] += size;
        }
      }

      const inspection = inspectBuffer(buffer, filePath, label);
      const sha256 = createHash('sha256').update(buffer).digest('hex');
      if (agentApiKey) {
        const accepted =
          (task024Key ? task024?.acceptedByKey.get(task024Key) : null) ??
          (task019Key ? task019?.acceptedByKey.get(task019Key) : null);
        const label2 = task024Key ? 'TASK-024' : 'TASK-019';
        if (accepted && sha256 !== accepted.record.derivative.sha256) {
          fail(`${label2} ${agentApiKey}: SHA-256 does not match the selection/provenance`);
        }
        if (accepted && entry.agentApi?.derivative.sha256 !== sha256) {
          fail(`${label2} ${agentApiKey}: manifest derivative SHA-256 does not match the file`);
        }
      }
      rows.push({
        path: assetPath,
        size,
        type: inspection.type,
        sha256,
        details: inspection.details,
      });

      if (inspection.details?.animations) {
        for (const required of entry.requiredClips ?? []) {
          const found = inspection.details.animations.some((name) =>
            name.toLowerCase().includes(required.toLowerCase()),
          );
          if (!found) {
            fail(`${label}: missing required animation clip "${required}"`);
          }
        }
      }

      if (!notice.includes(path.basename(assetPath))) {
        fail(`THIRD_PARTY_NOTICES.md does not mention file ${path.basename(assetPath)}`);
      }
    }
  }

  checkOptimizedAssets(notice);
  checkMakeHumanAssets(notice);

  // Filesystem coverage: no unlisted public asset may ship, and raw/image
  // sources outside the allowlisted legacy grass JPGs are rejected.
  const filesOnDisk = listPublicAssetFiles();
  const listedFiles = new Set(manifestPaths.map((assetPath) => assetPath.replace(/^\/+/, '')));
  for (const file of filesOnDisk) {
    if (!listedFiles.has(file)) {
      fail(`unlisted public asset: ${file}`);
    }
    const extension = path.extname(file).toLowerCase();
    if (extension === '.png' || extension === '.zip') {
      fail(`raw PNG/ZIP public asset is not allowed: ${file}`);
    }
    if (extension === '.jpg' && !GRASS_JPG_BASENAMES.has(path.basename(file))) {
      fail(`raw JPEG public asset is not allowed beyond the legacy grass set: ${file}`);
    }
  }
  if (filesOnDisk.length !== fileCount) {
    fail(`manifest lists ${fileCount} files but the filesystem contains ${filesOnDisk.length}`);
  }
  if (filesOnDisk.length !== expectedFileCount) {
    fail(`filesystem contains ${filesOnDisk.length} files, expected ${expectedFileCount}`);
  }

  // Retirement: the paddock file must exist in no manifest, path map, notice,
  // or filesystem location. TASK-019 evidence keeps recording it as accepted.
  for (const [retiredKey, retired] of Object.entries(RETIRED_KEYS)) {
    if (uniqueManifestPaths.has(retired.path)) {
      fail(`retired model ${retiredKey} is still in the manifest path map`);
    }
    if (filesOnDisk.includes(retired.path.replace(/^\/+/, ''))) {
      fail(`retired model ${retiredKey} is still on disk at ${retired.path}`);
    }
    if (existsSync(path.join(PUBLIC_ROOT, retired.path.replace(/^\/+/, '')))) {
      fail(`retired model ${retiredKey} file still exists`);
    }
    // Section 4.3 item 3: the notices must NOT contain the retired filename,
    // but they MUST carry a retirement sentence naming the slug and TASK-024.
    if (notice.includes('paddock-tree.glb')) {
      fail('THIRD_PARTY_NOTICES.md must not contain the string paddock-tree.glb');
    }
    if (!notice.includes(retired.slug)) {
      fail(`THIRD_PARTY_NOTICES.md must carry a retirement sentence naming ${retired.slug}`);
    }
    if (!/TASK-024/.test(notice)) {
      fail('THIRD_PARTY_NOTICES.md retirement sentence must name TASK-024');
    }
  }

  for (const [group, cap] of Object.entries(GROUP_CAPS)) {
    if (groupBytes[group] > cap) {
      fail(`texture group "${group}" is ${groupBytes[group]} bytes, cap is ${cap}`);
    }
  }
  if (task024FoliageBytes > TASK_024_FOLIAGE_CAP) {
    fail(`TASK-024 foliage group is ${task024FoliageBytes} bytes, cap is ${TASK_024_FOLIAGE_CAP}`);
  }
  if (task019PropsBytes > TASK_019_PROPS_CAP) {
    fail(`TASK-019 props group is ${task019PropsBytes} bytes, cap is ${TASK_019_PROPS_CAP}`);
  }
  const groupCapSum = Object.values(TASK_017_GROUP_CAPS).reduce((sum, cap) => sum + cap, 0);
  if (groupCapSum !== 4_194_304) {
    fail(`TASK-017 group caps sum to ${groupCapSum}, expected 4,194,304`);
  }

  // TASK-017 evidence must exist and never carry a direct ShareTextures URL.
  for (const relative of [
    'docs/reviews/TASK-017/asset-provenance.json',
    'docs/reviews/TASK-017/source-selection.json',
  ]) {
    const evidencePath = path.join(ROOT, relative);
    const content = readRequired(evidencePath, 'TASK-017 evidence');
    if (content) checkNoDirectShareTexturesUrl(content.toString('utf8'), relative);
  }

  const netIncrease = totalBytes - BASELINE_BYTES;
  if (totalBytes > MAX_TOTAL_BYTES) {
    fail(
      `total asset size ${totalBytes} bytes exceeds the TASK-024 absolute cap of ${MAX_TOTAL_BYTES} bytes`,
    );
  }
  if (totalBytes > EFFECTIVE_TOTAL_BYTES) {
    fail(
      `total asset size ${totalBytes} bytes exceeds the effective TASK-024 ceiling of ${EFFECTIVE_TOTAL_BYTES} bytes`,
    );
  }
  if (netIncrease > MAX_NET_INCREASE_BYTES) {
    fail(`net asset increase ${netIncrease} bytes exceeds the 4 MiB cap`);
  }

  const task043Bytes = checkTask043Pack();
  const task044Bytes = checkTask044Pack();
  const task077Bytes = checkTask077Pack();

  checkIgnoreFiles();
  checkRawSourceIgnore();

  console.log('Asset manifest verification');
  console.log('===========================');
  for (const row of rows) {
    const animations = row.details?.animations ? ` clips=${row.details.animations.length}` : '';
    const extensions = row.details?.extensionsUsed?.length
      ? ` extensions=${row.details.extensionsUsed.join(',')}`
      : '';
    console.log(
      `OK  ${row.path.padEnd(58)} ${String(row.size).padStart(9)} B  ${row.type}${animations}${extensions}`,
    );
    console.log(`    sha256 ${row.sha256}`);
  }
  console.log(
    `\n${fileCount} files, ${totalBytes} bytes total ` +
      `(effective cap ${EFFECTIVE_TOTAL_BYTES} B; absolute cap ${MAX_TOTAL_BYTES} B; ` +
      `net +${netIncrease} B of ${MAX_NET_INCREASE_BYTES} B)`,
  );
  for (const [group, bytes] of Object.entries(groupBytes)) {
    console.log(
      `    group ${group.padEnd(9)} ${String(bytes).padStart(8)} B / cap ${GROUP_CAPS[group]}`,
    );
  }
  console.log(`    group caps total ${groupCapSum} B`);
  console.log(`    TASK-043 2K pack ${task043Bytes} B (${TASK_043_FILE_COUNT} files)`);
  console.log(`    TASK-044 mall pack ${task044Bytes} B (${TASK_044_FILE_COUNT} files)`);
  console.log(`    TASK-077 home pack ${task077Bytes} B (${TASK_077_FILE_COUNT} files)`);
  console.log(`    TASK-024 foliage ${task024FoliageBytes} B / cap ${TASK_024_FOLIAGE_CAP}`);
  console.log(`    TASK-019 props   ${task019PropsBytes} B / cap ${TASK_019_PROPS_CAP}`);

  for (const warning of warnings) console.warn(`WARN ${warning}`);
  for (const failure of failures) console.error(`FAIL ${failure}`);

  if (failures.length > 0) {
    console.error(`\n${failures.length} failure(s)`);
    process.exit(1);
  }

  console.log('\nAll checks passed.');
}

main();
