#!/usr/bin/env node
/**
 * Validates the Phase 3.1 asset pipeline without adding a runtime dependency.
 *
 * Checks:
 * - every manifest path exists under apps/web/public and has a valid signature;
 * - GLB files are glTF 2.0 and require only KHR_mesh_quantization or
 *   EXT_texture_webp (no Draco/Meshopt decoder), and expose required clips;
 * - textures are JPEGs with plausible dimensions;
 * - the HDR is a Radiance file;
 * - total size stays under the 15 MiB phase budget;
 * - THIRD_PARTY_NOTICES.md references every file, title, author, and source;
 * - .gitignore and .containerignore do not exclude the public asset directory
 *   and do exclude the raw assets-src source tree.
 */

import { createHash } from 'node:crypto';
import { existsSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  ALL_ASSET_ENTRIES,
  getAssetFilePaths,
} from '../apps/web/src/game/loaders/assetManifest.ts';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PUBLIC_ROOT = path.join(ROOT, 'apps', 'web', 'public');
const NOTICE_PATH = path.join(ROOT, 'THIRD_PARTY_NOTICES.md');
const MAX_TOTAL_BYTES = 15 * 1024 * 1024;
const MAX_FILE_BYTES = 5 * 1024 * 1024;
// These extensions are decoded by Three.js itself. Anything else (notably
// Draco or Meshopt) would require fetching a third-party decoder.
const ALLOWED_REQUIRED_EXTENSIONS = new Set(['KHR_mesh_quantization', 'EXT_texture_webp']);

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
    if (buffer.toString('ascii', 0, 4) !== 'RIFF' || buffer.toString('ascii', 8, 12) !== 'WEBP') {
      fail(`${label}: invalid WebP signature`);
    }
    return { type: 'WebP', details: null };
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

function main() {
  const notice = readRequired(NOTICE_PATH, 'notices')?.toString('utf8') ?? '';
  if (!notice.includes('Mixamo')) {
    fail('THIRD_PARTY_NOTICES.md is missing the Mixamo note');
  }
  if (!/Animated Human/.test(notice) || !/CC0/.test(notice)) {
    fail('THIRD_PARTY_NOTICES.md is missing the CC0 character choice');
  }

  let totalBytes = 0;
  let fileCount = 0;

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

  if (totalBytes > MAX_TOTAL_BYTES) {
    fail(
      `total asset size ${(totalBytes / 1024 / 1024).toFixed(2)} MiB exceeds the 15 MiB phase budget`,
    );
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
    `\n${fileCount} files, ${(totalBytes / 1024 / 1024).toFixed(2)} MiB total ` +
      `(limit ${(MAX_TOTAL_BYTES / 1024 / 1024).toFixed(0)} MiB)`,
  );

  for (const warning of warnings) console.warn(`WARN ${warning}`);
  for (const failure of failures) console.error(`FAIL ${failure}`);

  if (failures.length > 0) {
    console.error(`\n${failures.length} failure(s)`);
    process.exit(1);
  }

  console.log('\nAll checks passed.');
}

main();
