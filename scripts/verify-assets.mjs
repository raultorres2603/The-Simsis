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
 *   sizes, the filename-implied 512/1024 dimension, and a real alpha channel
 *   for the foliage albedo;
 * - the HDR is a Radiance file;
 * - total size stays under the TASK-016 absolute cap (16,329,788 bytes, a net
 *   increase of at most 4 MiB over the 12,135,484-byte baseline) and every
 *   per-group cap holds;
 * - the seven photographic entries carry a retrieval date and download URLs;
 * - THIRD_PARTY_NOTICES.md references every file, title, author, source, and
 *   licence;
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
const MAX_TOTAL_BYTES = 16_329_788;
const BASELINE_BYTES = 12_135_484;
const MAX_NET_INCREASE_BYTES = 4 * 1024 * 1024;
const MAX_FILE_BYTES = 5 * 1024 * 1024;
// These extensions are decoded by Three.js itself. Anything else (notably
// Draco or Meshopt) would require fetching a third-party decoder.
const ALLOWED_REQUIRED_EXTENSIONS = new Set(['KHR_mesh_quantization', 'EXT_texture_webp']);

/** TASK-016 §4.7 group caps, keyed by the directory under the texture root. */
const GROUP_CAPS = {
  road: 1_310_720,
  pavement: 917_504,
  facade: 393_216,
  grass: 393_216,
  bark: 655_360,
  car: 131_072,
  foliage: 262_144,
};

/** Texture entries that must carry provenance fields (TASK-016 §4.7). */
const PROVENANCE_TEXTURE_KEYS = [
  'grass',
  'road',
  'pavement',
  'facade',
  'bark',
  'carPaint',
  'foliage',
];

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

function main() {
  const notice = readRequired(NOTICE_PATH, 'notices')?.toString('utf8') ?? '';
  if (!notice.includes('Mixamo')) {
    fail('THIRD_PARTY_NOTICES.md is missing the Mixamo note');
  }
  if (!/Animated Human/.test(notice) || !/CC0/.test(notice)) {
    fail('THIRD_PARTY_NOTICES.md is missing the CC0 character choice');
  }

  for (const key of PROVENANCE_TEXTURE_KEYS) {
    const entry = ASSET_MANIFEST.textures[key];
    if (!entry) {
      fail(`ASSET_MANIFEST.textures.${key} is missing`);
      continue;
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(entry.retrievedAt ?? '')) {
      fail(`texture "${entry.id}" is missing a YYYY-MM-DD retrievedAt date`);
    }
    if (!entry.downloadUrls || entry.downloadUrls.length === 0) {
      fail(`texture "${entry.id}" is missing downloadUrls`);
    } else {
      for (const url of entry.downloadUrls) {
        if (!/^https:\/\//.test(url)) {
          fail(`texture "${entry.id}" has a non-HTTPS download URL: ${url}`);
        }
      }
    }
    if (entry.license !== 'CC0 1.0') {
      fail(`texture "${entry.id}" must use license "CC0 1.0" (found "${entry.license}")`);
    }
  }

  const manifestPaths = getAllAssetPaths();
  const uniqueManifestPaths = new Set(manifestPaths);
  if (uniqueManifestPaths.size !== manifestPaths.length) {
    fail('getAllAssetPaths() returned duplicate paths');
  }

  let totalBytes = 0;
  let fileCount = 0;
  const groupBytes = Object.fromEntries(Object.keys(GROUP_CAPS).map((group) => [group, 0]));

  for (const entry of ALL_ASSET_ENTRIES) {
    for (const assetPath of getAssetFilePaths(entry)) {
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
        // Group caps cover the TASK-016 WebP derivatives only; the pre-existing
        // 1K grass JPGs belong to the original baseline inventory.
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
      if (!notice.includes(path.basename(assetPath))) {
        fail(`THIRD_PARTY_NOTICES.md does not mention file ${path.basename(assetPath)}`);
      }
    }
  }

  // Filesystem coverage: no unlisted public asset may ship.
  const filesOnDisk = listPublicAssetFiles();
  const listedFiles = new Set(manifestPaths.map((assetPath) => assetPath.replace(/^\/+/, '')));
  for (const file of filesOnDisk) {
    if (!listedFiles.has(file)) {
      fail(`unlisted public asset: ${file}`);
    }
  }
  if (filesOnDisk.length !== fileCount) {
    fail(`manifest lists ${fileCount} files but the filesystem contains ${filesOnDisk.length}`);
  }

  for (const [group, cap] of Object.entries(GROUP_CAPS)) {
    if (groupBytes[group] > cap) {
      fail(`texture group "${group}" is ${groupBytes[group]} bytes, cap is ${cap}`);
    }
  }

  const netIncrease = totalBytes - BASELINE_BYTES;
  if (totalBytes > MAX_TOTAL_BYTES) {
    fail(
      `total asset size ${totalBytes} bytes exceeds the TASK-016 cap of ${MAX_TOTAL_BYTES} bytes`,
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

  for (const warning of warnings) console.warn(`WARN ${warning}`);
  for (const failure of failures) console.error(`FAIL ${failure}`);

  if (failures.length > 0) {
    console.error(`\n${failures.length} failure(s)`);
    process.exit(1);
  }

  console.log('\nAll checks passed.');
}

main();
