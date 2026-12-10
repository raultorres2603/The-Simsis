#!/usr/bin/env node
/**
 * TASK-023 Amendment 1 bounded pre-screen (spec sections 15.1-15.3).
 *
 * One-time GET of exactly the four immutable CDN URLs of section 15.2 into the
 * external cache, structural parsing only, then the canopy probe. Pre-screen
 * files NEVER ship: this driver writes no derivative, touches no manifest, and
 * only emits docs/reviews/TASK-023/pre-screen.json.
 *
 * The closed allowlist below is deliberately NOT part of the shipping
 * `ASSETS_BY_SET` sets: a pre-screen candidate is not an approved asset.
 */

import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  ROOT,
  assertExternalCachePath,
  fetchExact,
  readCacheMeta,
  sha256,
  validateGlb,
  writeCache,
} from './prepare-glb-foliage-props.mjs';
import { CANOPY_PASS_COVERAGE, CANOPY_RULE, probeCanopy } from './canopy-probe.mjs';

/** Section 15.2 closed pre-screen set, in table order, URLs verbatim. */
export const PRESCREEN_ASSETS = Object.freeze([
  {
    key: 'p1-olive-vineyard',
    modelClass: 'prescreen',
    slug: 'vineyard-and-winery-olive-tree-dbf0bd4f',
    assetId: '36824',
    title: 'Olive Tree (Vineyard and Winery)',
    aiModel: 'Claude Opus 5',
    pageUrl: 'https://3dassets.dev/assets/vineyard-and-winery-olive-tree-dbf0bd4f',
    cdnUrl: 'https://cdn.3dassets.dev/assets/36824/v1/model.glb',
    outputPath: '/assets/models/foliage/prescreen-olive-vineyard.glb',
    capBytes: 98_276,
    stats: {
      fileSize: 98_276,
      triangles: 672,
      meshes: 3,
      materials: 3,
      textures: 2,
      animations: [],
      sizeMeters: [3.398, 3.338, 2.737],
      extensionsUsed: ['KHR_mesh_quantization', 'EXT_texture_webp'],
    },
    requiredNodes: [],
  },
  {
    key: 'p2-flowering-park-tree',
    modelClass: 'prescreen',
    slug: 'theme-park-rides-and-coasters-theme-park-rides-and-coa-0a2475e3',
    assetId: '28703',
    title: 'Flowering Park Tree (Theme Park Rides and Coasters)',
    aiModel: 'Claude Fable 5.1',
    pageUrl:
      'https://3dassets.dev/assets/theme-park-rides-and-coasters-theme-park-rides-and-coa-0a2475e3',
    cdnUrl: 'https://cdn.3dassets.dev/assets/28703/v1/model.glb',
    outputPath: '/assets/models/foliage/prescreen-flowering-park-tree.glb',
    capBytes: 68_020,
    stats: {
      fileSize: 68_020,
      triangles: 1_132,
      meshes: 4,
      materials: 4,
      textures: 1,
      animations: [],
      sizeMeters: [3.8, 5.05, 3.446],
      extensionsUsed: ['KHR_mesh_quantization', 'EXT_texture_webp'],
    },
    requiredNodes: [],
  },
  {
    key: 'p3-orchard-apple',
    modelClass: 'prescreen',
    slug: 'allotments-and-community-garden-orchard-tree-328296cc',
    assetId: '35167',
    title: 'Orchard Apple Tree (Allotments and Community Garden)',
    aiModel: 'Claude Opus 5',
    pageUrl: 'https://3dassets.dev/assets/allotments-and-community-garden-orchard-tree-328296cc',
    cdnUrl: 'https://cdn.3dassets.dev/assets/35167/v1/model.glb',
    outputPath: '/assets/models/foliage/prescreen-orchard-apple.glb',
    capBytes: 34_320,
    stats: {
      fileSize: 34_320,
      triangles: 516,
      meshes: 4,
      materials: 4,
      textures: 1,
      animations: [],
      sizeMeters: [2.738, 3.247, 2.428],
      extensionsUsed: ['KHR_mesh_quantization', 'EXT_texture_webp'],
    },
    requiredNodes: [],
  },
  {
    key: 'p4-broadleaf-park-tree',
    modelClass: 'prescreen',
    slug: 'city-park-and-playground-park-tree-broadleaf-0d7e2fa1',
    assetId: '33684',
    title: 'Broadleaf Park Tree (City Park and Playground)',
    aiModel: 'Claude Opus 5',
    pageUrl: 'https://3dassets.dev/assets/city-park-and-playground-park-tree-broadleaf-0d7e2fa1',
    cdnUrl: 'https://cdn.3dassets.dev/assets/33684/v1/model.glb',
    outputPath: '/assets/models/foliage/prescreen-broadleaf-park-tree.glb',
    capBytes: 21_424,
    stats: {
      fileSize: 21_424,
      triangles: 278,
      meshes: 2,
      materials: 2,
      textures: 1,
      animations: [],
      sizeMeters: [3.19, 4.068, 2.708],
      extensionsUsed: ['KHR_mesh_quantization', 'EXT_texture_webp'],
    },
    requiredNodes: [],
  },
]);

/** Section 15.2 calibration control: already received, never downloaded again. */
const CONTROL_PATH = path.join(
  ROOT,
  'apps/web/public/assets/models/foliage/cherry-tree-blossom.glb',
);

/** Dated licence evidence rechecked with the read-only get_asset tool. */
const LICENCE_EVIDENCE = Object.freeze({
  reviewedAt: '2026-12-10',
  status: 'published',
  licenseSlug: 'cc0-1.0',
  licenseName: 'CC0 1.0 Universal',
  licenseUrl: 'https://creativecommons.org/publicdomain/zero/1.0/',
  attributionRequired: false,
  attributionText: null,
  contributor: { username: '3dassets', name: '3D Assets', url: 'https://3dassets.dev/u/3dassets' },
  aiGenerated: true,
});

function round(value, digits = 6) {
  return Number(value.toFixed(digits));
}

function summariseCanopy(report) {
  return {
    canopyRule: report.canopyRule,
    modelTriangles: report.modelTriangles,
    bounds: report.bounds,
    images: report.images,
    meshes: report.meshes.map((mesh) => ({
      meshName: mesh.meshName,
      materialName: mesh.materialName,
      triangles: mesh.triangles,
      hasBaseColorTexture: mesh.hasBaseColorTexture,
      baseColorImage: mesh.baseColorImage,
      alphaMode: mesh.alphaMode,
      alphaCutoff: mesh.alphaCutoff,
      doubleSided: mesh.doubleSided,
      hasUv: mesh.hasUv,
      hasColor0: mesh.hasColor0,
      flatShadedFraction: round(mesh.flatShadedFraction, 4),
      meanCentroidHeight: round(mesh.meanCentroidHeight),
      bounds: mesh.bounds,
      isCanopy: report.canopy.meshNames.includes(mesh.meshName),
    })),
    canopy: {
      meshNames: report.canopy.meshNames,
      materialNames: report.canopy.materialNames,
      triangles: report.canopy.triangles,
      texturedTriangles: report.canopy.texturedTriangles,
      maskAlphaTriangles: report.canopy.maskAlphaTriangles,
      coveredTriangles: report.canopy.coveredTriangles,
      coverage: round(report.canopy.coverage, 4),
      threshold: report.canopy.threshold,
      pass: report.canopy.pass,
    },
  };
}

export async function runPrescreen({
  cache,
  reviewDate,
  offline = false,
  fetchImpl = globalThis.fetch,
  now = () => new Date(),
  root = ROOT,
}) {
  const cacheDir = assertExternalCachePath(cache, root);
  const candidates = [];

  const control = probeCanopy(readFileSync(CONTROL_PATH));
  const controlValid = control.canopy.pass;

  for (const asset of PRESCREEN_ASSETS) {
    const record = {
      key: asset.key,
      slug: asset.slug,
      assetId: asset.assetId,
      title: asset.title,
      pageUrl: asset.pageUrl,
      cdnUrl: asset.cdnUrl,
      licence: {
        ...LICENCE_EVIDENCE,
        aiModel: asset.aiModel,
        recheckedAt: reviewDate,
      },
      outcome: 'rejected',
      rejectionReason: null,
      rejectionDetail: null,
      received: null,
      retrievedAt: null,
      structural: null,
      canopy: null,
      prescreen: { pass: false, reason: null },
    };
    try {
      let buffer;
      let meta;
      const cached = readCacheMeta(cacheDir, asset);
      if (cached) {
        buffer = cached.buffer;
        meta = cached.meta;
      } else {
        if (offline) throw new Error(`${asset.key}: cache miss in offline mode`);
        const response = await fetchExact(asset.cdnUrl, fetchImpl, PRESCREEN_ASSETS);
        buffer = response.buffer;
        meta = {
          sourceUrl: asset.cdnUrl,
          sha256: sha256(buffer),
          bytes: buffer.length,
          retrievedAt: now().toISOString(),
          reviewedAt: reviewDate,
          rateLimit: response.rateLimit,
        };
        writeCache(cacheDir, asset, buffer, meta);
      }
      record.retrievedAt = meta.retrievedAt;
      record.received = { basename: 'model.glb', bytes: buffer.length, sha256: sha256(buffer) };
      if (meta.rateLimit) record.rateLimit = meta.rateLimit;

      const structural = validateGlb(buffer, asset, { set: 'prescreen' });
      record.structural = {
        extensionsUsed: structural.extensionsUsed,
        extensionsRequired: structural.extensionsRequired,
        triangles: structural.triangles,
        meshes: structural.meshes,
        materials: structural.materials,
        textures: structural.textures,
        images: structural.images,
        sizeMeters: structural.sizeMeters,
        bounds: structural.bounds,
      };

      const report = probeCanopy(buffer);
      record.canopy = summariseCanopy(report);
      record.prescreen.pass = report.canopy.pass;
      record.prescreen.reason = report.canopy.pass
        ? `Canopy-dominant meshes carry a base-colour texture or MASK alpha for ${round(report.canopy.coverage * 100, 2)} % of canopy triangles (threshold ${CANOPY_PASS_COVERAGE * 100} %).`
        : `Only ${round(report.canopy.coverage * 100, 2)} % of canopy triangles are textured or MASK-alpha (threshold ${CANOPY_PASS_COVERAGE * 100} %).`;
      record.outcome = record.prescreen.pass ? 'accepted' : 'rejected';
      if (!record.prescreen.pass) record.rejectionReason = 'canopy-untextured';
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      record.outcome = 'rejected';
      record.rejectionDetail = message;
      record.rejectionReason = /material/i.test(message)
        ? 'material-role'
        : /HTTP|timeout|download|response|cache miss/i.test(message)
          ? 'transport'
          : 'structure/budget';
    }
    candidates.push(record);
  }

  return {
    task: 'TASK-023',
    amendment: 'Amendment 1 (spec section 15)',
    reviewedAt: reviewDate,
    note: 'Bounded pre-screen: one-time GET of exactly the four section 15.2 immutable CDN URLs into an external cache, structural parsing only. Pre-screen files are never shipped, never enter Git, apps/web/public, or the manifest.',
    probe: {
      module: 'scripts/canopy-probe.mjs',
      canopyRule: CANOPY_RULE,
      passCriterion: `>= ${CANOPY_PASS_COVERAGE * 100} % of canopy triangles on a base-colour-textured or MASK-alpha material`,
    },
    control: {
      path: '/assets/models/foliage/cherry-tree-blossom.glb',
      expected: 'canopy classified as textured',
      canopy: summariseCanopy(control),
      valid: controlValid,
      failureReason: controlValid
        ? null
        : 'The section 15.2 control premise does not hold for the shipped file: the cherry canopy mesh carries no baseColorTexture, no TEXCOORD_0 and no COLOR_0. The probe reports what the bytes contain, so the control classifies the cherry canopy as UNTEXTURED. Per section 15.2 a probe that fails the control is invalid.',
    },
    candidates,
  };
}

async function main() {
  const argv = process.argv.slice(2);
  let cache = null;
  let reviewDate = null;
  let offline = false;
  for (let index = 0; index < argv.length; index += 1) {
    const value = argv[index];
    if (value === '--cache') cache = argv[++index];
    else if (value.startsWith('--cache=')) cache = value.slice('--cache='.length);
    else if (value === '--confirm-cc0-review') reviewDate = argv[++index];
    else if (value.startsWith('--confirm-cc0-review='))
      reviewDate = value.slice('--confirm-cc0-review='.length);
    else if (value === '--offline') offline = true;
    else throw new Error(`Unknown argument "${value}".`);
  }
  if (!cache) throw new Error('--cache <external-directory> is required.');
  if (!offline && !/^\d{4}-\d{2}-\d{2}$/.test(reviewDate ?? '')) {
    throw new Error('--confirm-cc0-review YYYY-MM-DD is required for a live download.');
  }

  const result = await runPrescreen({ cache, reviewDate, offline });
  const outputPath = path.join(ROOT, 'docs/reviews/TASK-023/pre-screen.json');
  writeFileSync(outputPath, `${JSON.stringify(result, null, 2)}\n`);

  console.log('TASK-023 Amendment 1 canopy pre-screen');
  console.log('=======================================');
  console.log(
    `control cherry-tree-blossom.glb: ${result.control.valid ? 'VALID' : 'INVALID'} ` +
      `(canopy coverage ${result.control.canopy.canopy.coverage * 100} %)`,
  );
  for (const candidate of result.candidates) {
    const coverage = candidate.canopy ? `${candidate.canopy.canopy.coverage * 100} %` : 'n/a';
    console.log(
      `${candidate.prescreen.pass ? 'PASS' : 'FAIL'} ${candidate.key.padEnd(24)} ` +
        `${candidate.received ? `${String(candidate.received.bytes).padStart(7)} B` : '       -'} ` +
        `canopy ${coverage.padStart(8)} ${candidate.rejectionReason ?? ''}`,
    );
    if (candidate.rejectionDetail) console.error(`     ${candidate.rejectionDetail}`);
  }
  console.log(`\npre-screen: ${path.relative(ROOT, outputPath)}`);
  if (!result.control.valid) {
    console.error('\nControl failed: the probe is invalid per section 15.2.');
    process.exit(1);
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((error) => {
    console.error(`Error: ${error instanceof Error ? error.message : String(error)}`);
    process.exit(1);
  });
}
