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
 * - the shipped tree is exactly 68 unique files, under the TASK-017 absolute cap
 *   (20,524,092 bytes, at most 4,194,304 bytes over the 14,261,218-byte
 *   post-TASK-016 baseline) and every group cap holds;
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
  ALL_ASSET_ENTRIES,
  ASSET_MANIFEST,
  getAllAssetPaths,
  getAssetFilePaths,
} from '../apps/web/src/game/loaders/assetManifest.ts';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PUBLIC_ROOT = path.join(ROOT, 'apps', 'web', 'public');
const NOTICE_PATH = path.join(ROOT, 'THIRD_PARTY_NOTICES.md');
const MAX_TOTAL_BYTES = 20_524_092;
const BASELINE_BYTES = 14_261_218;
const MAX_NET_INCREASE_BYTES = 4 * 1024 * 1024;
const MAX_FILE_BYTES = 5 * 1024 * 1024;
const EXPECTED_FILE_COUNT = 68;
// These extensions are decoded by Three.js itself. Anything else (notably
// Draco or Meshopt) would require fetching a third-party decoder.
const ALLOWED_REQUIRED_EXTENSIONS = new Set(['KHR_mesh_quantization', 'EXT_texture_webp']);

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

/** TASK-016 and TASK-017 §4.6 group caps, keyed by the texture directory. */
const GROUP_CAPS = {
  road: 1_310_720,
  pavement: 917_504,
  facade: 393_216,
  grass: 393_216,
  bark: 655_360,
  car: 131_072,
  foliage: 262_144,
  ...TASK_017_GROUP_CAPS,
};

/** Texture entries that must carry provenance fields. */
const PROVENANCE_TEXTURE_KEYS = [
  'grass',
  'road',
  'pavement',
  'facade',
  'bark',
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
  bark: 'https://polyhaven.com/a/bark_brown_02',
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
  };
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

/** Every file below apps/web/public/assets, relative to that directory. */
function listPublicAssetFiles() {
  const files = [];
  function walk(directory) {
    for (const entry of readdirSync(directory, { withFileTypes: true })) {
      const fullPath = path.join(directory, entry.name);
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

function main() {
  const notice = (readRequired(NOTICE_PATH, 'notices') ?? Buffer.alloc(0)).toString('utf8');
  if (!notice.includes('Mixamo')) {
    fail('THIRD_PARTY_NOTICES.md is missing the Mixamo note');
  }
  if (!/Animated Human/.test(notice) || !/CC0/.test(notice)) {
    fail('THIRD_PARTY_NOTICES.md is missing the CC0 character choice');
  }
  checkNoDirectShareTexturesUrl(notice, 'THIRD_PARTY_NOTICES.md');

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

  const manifestPaths = getAllAssetPaths();
  const uniqueManifestPaths = new Set(manifestPaths);
  if (uniqueManifestPaths.size !== manifestPaths.length) {
    fail('getAllAssetPaths() returned duplicate paths');
  }
  if (manifestPaths.length !== EXPECTED_FILE_COUNT) {
    fail(
      `getAllAssetPaths() returns ${manifestPaths.length} paths, expected ${EXPECTED_FILE_COUNT}`,
    );
  }
  for (const taskPath of TASK_017_PATHS) {
    if (!uniqueManifestPaths.has(taskPath)) {
      fail(`manifest is missing the required TASK-017 path ${taskPath}`);
    }
  }

  let totalBytes = 0;
  let fileCount = 0;
  const inspected = new Set();
  const groupBytes = Object.fromEntries(Object.keys(GROUP_CAPS).map((group) => [group, 0]));

  for (const entry of ALL_ASSET_ENTRIES) {
    for (const assetPath of getAssetFilePaths(entry)) {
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
  if (filesOnDisk.length !== EXPECTED_FILE_COUNT) {
    fail(`filesystem contains ${filesOnDisk.length} files, expected ${EXPECTED_FILE_COUNT}`);
  }

  for (const [group, cap] of Object.entries(GROUP_CAPS)) {
    if (groupBytes[group] > cap) {
      fail(`texture group "${group}" is ${groupBytes[group]} bytes, cap is ${cap}`);
    }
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
      `total asset size ${totalBytes} bytes exceeds the TASK-017 cap of ${MAX_TOTAL_BYTES} bytes`,
    );
  }
  if (netIncrease > MAX_NET_INCREASE_BYTES) {
    fail(`net asset increase ${netIncrease} bytes exceeds the 4 MiB cap`);
  }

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
      `(cap ${MAX_TOTAL_BYTES} B; net +${netIncrease} B of 4 MiB)`,
  );
  for (const [group, bytes] of Object.entries(groupBytes)) {
    console.log(
      `    group ${group.padEnd(9)} ${String(bytes).padStart(8)} B / cap ${GROUP_CAPS[group]}`,
    );
  }
  console.log(`    group caps total ${groupCapSum} B`);

  for (const warning of warnings) console.warn(`WARN ${warning}`);
  for (const failure of failures) console.error(`FAIL ${failure}`);

  if (failures.length > 0) {
    console.error(`\n${failures.length} failure(s)`);
    process.exit(1);
  }

  console.log('\nAll checks passed.');
}

main();
