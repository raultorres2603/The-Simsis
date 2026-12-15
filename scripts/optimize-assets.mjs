#!/usr/bin/env node
// Asset optimization pipeline (TASK-047, pilot set).
//
// Converts source textures to KTX2 (Basis Universal) and source GLBs to KTX2 + meshopt, writing only
// to the NEW folder apps/web/public/assets/optimized/. Existing assets are never modified. It also
// self-hosts the Basis transcoder and the meshopt decoder from three.js under apps/web/public/libs/.
//
// Usage:
//   pnpm assets:optimize                       # pilot set (plaza grass, mall floors, prop GLBs)
//   pnpm assets:optimize <files...>            # explicit source files (.webp, .jpg, .png, .glb)
//   pnpm assets:optimize --meshopt-only        # GLBs only, no KTX2 (no KTX-Software needed)
//   pnpm assets:optimize --report <file.md>    # also write the before/after byte table
//
// External tools (free, not installed by pnpm):
//   - toktx from KTX-Software on PATH (https://github.com/KhronosGroup/KTX-Software/releases)
//   - ffmpeg on PATH, to decode WebP/JPEG sources (toktx reads PNG only)
// See docs/technical/assets-licensing.md for the pipeline section.

import { execFile } from 'node:child_process';
import { realpathSync } from 'node:fs';
import { copyFile, mkdir, mkdtemp, readFile, readdir, rm, stat, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { basename, dirname, extname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';

const run = promisify(execFile);
const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const PUBLIC = join(ROOT, 'apps/web/public');
const TEXTURE_DIRS = [join(PUBLIC, 'assets/textures/grass'), join(PUBLIC, 'assets/textures/mall')];
const PROPS_DIR = join(PUBLIC, 'assets/models/props');
const OUT_DIR = join(PUBLIC, 'assets/optimized');
const GLTF_TRANSFORM = join(ROOT, 'node_modules/.bin/gltf-transform');
const COLOUR_SLOTS = '{baseColorTexture,emissiveTexture,occlusionTexture,metallicRoughnessTexture}';
const NORMAL_SLOTS = '{normalTexture}';

const args = process.argv.slice(2);
const meshoptOnly = args.includes('--meshopt-only');
const reportIndex = args.indexOf('--report');
const reportPath = reportIndex === -1 ? null : resolve(ROOT, args[reportIndex + 1] ?? '');
const explicit = args.filter((arg, i) => !arg.startsWith('--') && args[i - 1] !== '--report');

const formatBytes = (bytes) => `${(bytes / 1024).toFixed(1)} KB`;

async function commandExists(command, versionFlag) {
  try {
    await run(command, [versionFlag]);
    return true;
  } catch {
    return false;
  }
}

async function listPilot() {
  const files = [];
  for (const dir of TEXTURE_DIRS) {
    for (const name of await readdir(dir)) {
      if (/\.(webp|jpg)$/.test(name)) files.push(join(dir, name));
    }
  }
  for (const name of await readdir(PROPS_DIR)) {
    if (name.endsWith('.glb')) files.push(join(PROPS_DIR, name));
  }
  return files.sort();
}

// toktx reads PNG only, so WebP/JPEG sources are decoded to PNG with ffmpeg first.
async function toPng(source, workDir) {
  if (extname(source) === '.png') return source;
  const target = join(workDir, `${basename(source, extname(source))}.png`);
  await run('ffmpeg', ['-y', '-loglevel', 'error', '-i', source, '-frames:v', '1', target]);
  return target;
}

function textureArgs(name) {
  // Normal maps are data, not colour: linear transfer and UASTC for quality. Colour and roughness use
  // ETC1S (smaller). Roughness is single-channel data, so it is linear too.
  if (/normal|nor_gl/.test(name))
    return { encode: ['--uastc', '2', '--zcmp', '18'], oetf: 'linear' };
  if (/rough/.test(name)) return { encode: ['--encode', 'etc1s'], oetf: 'linear' };
  return { encode: ['--encode', 'etc1s'], oetf: 'srgb' };
}

async function optimizeTexture(source, outFile, workDir) {
  const png = await toPng(source, workDir);
  const { encode, oetf } = textureArgs(basename(source));
  await run('toktx', ['--t2', ...encode, '--genmipmap', '--assign_oetf', oetf, outFile, png]);
}

// Decodes EXT_texture_webp images to PNG inside the document so the texture tools can read them.
async function decodeWebpTextures(document, workDir) {
  let index = 0;
  for (const texture of document.getRoot().listTextures()) {
    if (texture.getMimeType() !== 'image/webp') continue;
    const webpPath = join(workDir, `decode-${index++}.webp`);
    await writeFile(webpPath, texture.getImage());
    const pngPath = await toPng(webpPath, workDir);
    texture.setImage(await readFile(pngPath)).setMimeType('image/png');
  }
  for (const extension of document.getRoot().listExtensionsUsed()) {
    if (extension.extensionName === 'EXT_texture_webp') extension.dispose();
  }
}

async function optimizeGlb(source, outFile, workDir) {
  const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
  const document = await io.read(source);
  await decodeWebpTextures(document, workDir);
  const decoded = join(workDir, 'decoded.glb');
  await io.write(decoded, document);

  const normal = join(workDir, 'normal.glb');
  const colour = join(workDir, 'colour.glb');
  await run(GLTF_TRANSFORM, ['uastc', decoded, normal, '--slots', NORMAL_SLOTS]);
  await run(GLTF_TRANSFORM, ['etc1s', normal, colour, '--slots', COLOUR_SLOTS]);
  await run(GLTF_TRANSFORM, ['meshopt', colour, outFile]);
}

async function optimizeGlbMeshoptOnly(source, outFile) {
  await run(GLTF_TRANSFORM, ['meshopt', source, outFile]);
}

// Self-host the decoders from three.js. No CDN at runtime.
async function copyDecoders() {
  // three's package.json is not exported, so resolve the workspace link to its real directory.
  const threeDir = realpathSync(join(ROOT, 'apps/web/node_modules/three'));
  const basisDir = join(PUBLIC, 'libs/basis');
  const meshoptDir = join(PUBLIC, 'libs/meshopt');
  await mkdir(basisDir, { recursive: true });
  await mkdir(meshoptDir, { recursive: true });
  await copyFile(
    join(threeDir, 'examples/jsm/libs/basis/basis_transcoder.js'),
    join(basisDir, 'basis_transcoder.js'),
  );
  await copyFile(
    join(threeDir, 'examples/jsm/libs/basis/basis_transcoder.wasm'),
    join(basisDir, 'basis_transcoder.wasm'),
  );
  await copyFile(
    join(threeDir, 'examples/jsm/libs/meshopt_decoder.module.js'),
    join(meshoptDir, 'meshopt_decoder.module.js'),
  );
  return [
    'libs/basis/basis_transcoder.js',
    'libs/basis/basis_transcoder.wasm',
    'libs/meshopt/meshopt_decoder.module.js',
  ];
}

async function main() {
  const sources = explicit.length > 0 ? explicit.map((file) => resolve(file)) : await listPilot();
  const hasKtx = meshoptOnly ? true : await commandExists('toktx', '--version');
  if (!hasKtx) {
    throw new Error('toktx (KTX-Software) is not on PATH. Install it or run with --meshopt-only.');
  }
  if (!meshoptOnly && !(await commandExists('ffmpeg', '-version'))) {
    throw new Error('ffmpeg is not on PATH; it is needed to decode WebP/JPEG sources.');
  }

  const libs = await copyDecoders();
  const workRoot = await mkdtemp(join(tmpdir(), 'simsis-assets-'));
  const rows = [];

  try {
    for (const source of sources) {
      const isGlb = extname(source) === '.glb';
      const assetsDir = join(PUBLIC, 'assets');
      const rel = relative(assetsDir, source);
      if (rel.startsWith('..')) {
        throw new Error(`Source must live under apps/web/public/assets/: ${source}`);
      }
      const outRel = isGlb ? rel : rel.replace(/\.[a-z]+$/, '.ktx2');
      const outFile = join(OUT_DIR, outRel);
      await mkdir(dirname(outFile), { recursive: true });
      const workDir = await mkdtemp(join(workRoot, 'item-'));
      const tmpOut = join(workDir, `out${extname(outFile)}`);

      if (isGlb && meshoptOnly) await optimizeGlbMeshoptOnly(source, tmpOut);
      else if (isGlb) await optimizeGlb(source, tmpOut, workDir);
      else await optimizeTexture(source, tmpOut, workDir);

      await copyFile(tmpOut, outFile);
      const before = (await stat(source)).size;
      const after = (await stat(outFile)).size;
      rows.push({ file: relative(PUBLIC, outFile), before, after });
    }
  } finally {
    await rm(workRoot, { recursive: true, force: true });
  }

  const totalBefore = rows.reduce((sum, row) => sum + row.before, 0);
  const totalAfter = rows.reduce((sum, row) => sum + row.after, 0);
  const lines = [
    '| File | Before | After | Change |',
    '| --- | ---: | ---: | ---: |',
    ...rows.map(
      (row) =>
        `| \`${row.file}\` | ${formatBytes(row.before)} | ${formatBytes(row.after)} | ${(((row.after - row.before) / row.before) * 100).toFixed(1)}% |`,
    ),
    `| **Total** | **${formatBytes(totalBefore)}** | **${formatBytes(totalAfter)}** | **${(((totalAfter - totalBefore) / totalBefore) * 100).toFixed(1)}%** |`,
    '',
    `Self-hosted decoders: ${libs.map((lib) => `\`${lib}\``).join(', ')}.`,
  ];
  const table = lines.join('\n');
  console.log(table);
  if (reportPath) {
    await mkdir(dirname(reportPath), { recursive: true });
    await writeFile(reportPath, `# TASK-047 pipeline sizes\n\n${table}\n`);
    console.log(`Report written: ${relative(ROOT, reportPath)}`);
  }
}

main().catch((error) => {
  console.error(error.message);
  process.exit(1);
});
