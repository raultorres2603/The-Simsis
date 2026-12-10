#!/usr/bin/env node
/**
 * Closed intake utility for the approved 3DAssets.dev GLBs (TASK-019 set and
 * the TASK-023 two-asset set).
 *
 * This is an opt-in host tool. It is never imported by the application, build,
 * CI, container startup, or smoke tests. It downloads only the literal CDN
 * URLs in the embedded allowlist for the selected set, once, into a
 * caller-selected external cache, validates the received GLB structure
 * fail-closed, and writes byte-identical same-origin derivatives plus
 * deterministic provenance/selection JSON.
 *
 * Node 24 built-ins only. No npm dependency, decoder, transcoder, or network
 * access outside the approved URLs is possible.
 */

import { createHash } from 'node:crypto';
import {
  existsSync,
  mkdirSync,
  readFileSync,
  realpathSync,
  renameSync,
  writeFileSync,
} from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const ALLOWED_EXTENSIONS = new Set(['KHR_mesh_quantization', 'EXT_texture_webp']);
const MAX_DOWNLOAD_BYTES = 5 * 1024 * 1024;
const MAX_TEXTURE_AXIS = 1024;
const REQUEST_TIMEOUT_MS = 30_000;
const CC0_URL = 'https://creativecommons.org/publicdomain/zero/1.0/';
const CDN_HOST = 'cdn.3dassets.dev';

/**
 * The closed set of downloadable records. Order is the §4.1 table order and is
 * preserved in every generated artifact.
 */
export const ASSETS = Object.freeze([
  {
    key: 'cherryBlossom',
    modelClass: 'hero',
    slug: 'japanese-school-and-city-street-cherry-tree-blossom-618a9f6d',
    assetId: '30082',
    title: 'Cherry Tree in Blossom (Japanese School and City Street)',
    aiModel: 'Claude Fable 5.1',
    pageUrl:
      'https://3dassets.dev/assets/japanese-school-and-city-street-cherry-tree-blossom-618a9f6d',
    cdnUrl: 'https://cdn.3dassets.dev/assets/30082/v1/model.glb',
    outputPath: '/assets/models/foliage/cherry-tree-blossom.glb',
    capBytes: 152_156,
    stats: {
      fileSize: 152_156,
      triangles: 2_294,
      meshes: 3,
      materials: 3,
      textures: 2,
      animations: [],
      sizeMeters: [4.091, 4.56, 4.088],
      extensionsUsed: ['KHR_mesh_quantization', 'EXT_texture_webp'],
    },
    requiredNodes: [],
  },
  {
    key: 'paddockTree',
    modelClass: 'hero',
    slug: 'racecourse-and-parade-ring-paddock-tree-91f358c4',
    assetId: '38655',
    title: 'Paddock Tree (Racecourse and Parade Ring)',
    aiModel: 'Claude Opus 5',
    pageUrl: 'https://3dassets.dev/assets/racecourse-and-parade-ring-paddock-tree-91f358c4',
    cdnUrl: 'https://cdn.3dassets.dev/assets/38655/v1/model.glb',
    outputPath: '/assets/models/foliage/paddock-tree.glb',
    capBytes: 19_572,
    stats: {
      fileSize: 19_572,
      triangles: 348,
      meshes: 3,
      materials: 3,
      textures: 0,
      animations: [],
      sizeMeters: [4.03, 4.68, 3.306],
      extensionsUsed: ['KHR_mesh_quantization'],
    },
    requiredNodes: [],
  },
  {
    key: 'shrubClump',
    modelClass: 'conditional',
    slug: 'city-park-and-playground-shrub-clump-6f521139',
    assetId: '33685',
    title: 'Shrub Clump (City Park and Playground)',
    aiModel: 'Claude Opus 5',
    pageUrl: 'https://3dassets.dev/assets/city-park-and-playground-shrub-clump-6f521139',
    cdnUrl: 'https://cdn.3dassets.dev/assets/33685/v1/model.glb',
    outputPath: '/assets/models/foliage/shrub-clump.glb',
    capBytes: 11_480,
    stats: {
      fileSize: 11_480,
      triangles: 202,
      meshes: 2,
      materials: 2,
      textures: 0,
      animations: [],
      sizeMeters: [1.643, 0.973, 1.331],
      extensionsUsed: ['KHR_mesh_quantization'],
    },
    requiredNodes: [],
  },
  {
    key: 'parkSwingSet',
    modelClass: 'conditional',
    slug: 'city-park-and-playground-swing-set-7056310c',
    assetId: '33652',
    title: 'Two Bay Swing Set (City Park and Playground)',
    aiModel: 'Claude Opus 5',
    pageUrl: 'https://3dassets.dev/assets/city-park-and-playground-swing-set-7056310c',
    cdnUrl: 'https://cdn.3dassets.dev/assets/33652/v1/model.glb',
    outputPath: '/assets/models/props/park-swing-set.glb',
    capBytes: 17_760,
    stats: {
      fileSize: 17_760,
      triangles: 356,
      meshes: 6,
      materials: 4,
      textures: 0,
      animations: ['swing'],
      sizeMeters: [3.76, 2.475, 1.69],
      extensionsUsed: ['KHR_mesh_quantization'],
    },
    requiredNodes: ['seat-left', 'seat-right'],
  },
  {
    key: 'parkSeesaw',
    modelClass: 'conditional',
    slug: 'city-park-and-playground-seesaw-4c3cc471',
    assetId: '33655',
    title: 'Two Seat Seesaw (City Park and Playground)',
    aiModel: 'Claude Opus 5',
    pageUrl: 'https://3dassets.dev/assets/city-park-and-playground-seesaw-4c3cc471',
    cdnUrl: 'https://cdn.3dassets.dev/assets/33655/v1/model.glb',
    outputPath: '/assets/models/props/park-seesaw.glb',
    capBytes: 17_184,
    stats: {
      fileSize: 17_184,
      triangles: 272,
      meshes: 6,
      materials: 4,
      textures: 0,
      animations: ['tilt'],
      sizeMeters: [0.9, 0.944, 3.2],
      extensionsUsed: ['KHR_mesh_quantization'],
    },
    requiredNodes: ['beam'],
  },
  {
    key: 'parkLampPost',
    modelClass: 'conditional',
    slug: 'city-park-and-playground-park-lamp-post-6771a338',
    assetId: '33677',
    title: 'Park Lamp Post (City Park and Playground)',
    aiModel: 'Claude Opus 5',
    pageUrl: 'https://3dassets.dev/assets/city-park-and-playground-park-lamp-post-6771a338',
    cdnUrl: 'https://cdn.3dassets.dev/assets/33677/v1/model.glb',
    outputPath: '/assets/models/props/park-lamp-post.glb',
    capBytes: 10_816,
    stats: {
      fileSize: 10_816,
      triangles: 188,
      meshes: 2,
      materials: 2,
      textures: 0,
      animations: [],
      sizeMeters: [0.48, 4.97, 0.44],
      extensionsUsed: ['KHR_mesh_quantization'],
    },
    requiredNodes: [],
  },
  {
    key: 'circularFlowerBed',
    modelClass: 'conditional',
    slug: 'city-park-and-playground-flower-bed-70ea69ff',
    assetId: '33682',
    title: 'Circular Flower Bed (City Park and Playground)',
    aiModel: 'Claude Opus 5',
    pageUrl: 'https://3dassets.dev/assets/city-park-and-playground-flower-bed-70ea69ff',
    cdnUrl: 'https://cdn.3dassets.dev/assets/33682/v1/model.glb',
    outputPath: '/assets/models/props/circular-flower-bed.glb',
    capBytes: 42_060,
    stats: {
      fileSize: 42_060,
      triangles: 560,
      meshes: 6,
      materials: 6,
      textures: 1,
      animations: [],
      sizeMeters: [3.0, 0.736, 3.0],
      extensionsUsed: ['KHR_mesh_quantization', 'EXT_texture_webp'],
    },
    requiredNodes: [],
  },
]);

/**
 * TASK-023 closed two-asset allowlist. Order is the §4.1 table order and is
 * preserved in every generated artifact. A `task023` run can never fetch or
 * write a TASK-019 record, and a `task019` run can never fetch or write one of
 * these two.
 */
export const TASK_023_ASSETS = Object.freeze([
  {
    key: 'oliveTree',
    modelClass: 'hero',
    slug: 'greek-island-village-and-harbour-olive-tree-b7baf3c7',
    assetId: '37095',
    title: 'Olive Tree (Greek Island Village and Harbour)',
    aiModel: 'Claude Opus 5',
    pageUrl: 'https://3dassets.dev/assets/greek-island-village-and-harbour-olive-tree-b7baf3c7',
    cdnUrl: 'https://cdn.3dassets.dev/assets/37095/v1/model.glb',
    outputPath: '/assets/models/foliage/olive-tree.glb',
    capBytes: 166_084,
    stats: {
      fileSize: 166_084,
      triangles: 1_982,
      meshes: 3,
      materials: 3,
      textures: 2,
      animations: [],
      sizeMeters: [3.454, 3.6, 3.886],
      extensionsUsed: ['KHR_mesh_quantization', 'EXT_texture_webp'],
    },
    requiredNodes: [],
  },
  {
    key: 'figTree',
    modelClass: 'hero',
    slug: 'greek-island-village-and-harbour-fig-tree-15e48fe1',
    assetId: '37096',
    title: 'Fig Tree (Greek Island Village and Harbour)',
    aiModel: 'Claude Opus 5',
    pageUrl: 'https://3dassets.dev/assets/greek-island-village-and-harbour-fig-tree-15e48fe1',
    cdnUrl: 'https://cdn.3dassets.dev/assets/37096/v1/model.glb',
    outputPath: '/assets/models/foliage/fig-tree.glb',
    capBytes: 79_580,
    stats: {
      fileSize: 79_580,
      triangles: 1_264,
      meshes: 2,
      materials: 2,
      textures: 1,
      animations: [],
      sizeMeters: [3.03, 2.904, 3.331],
      extensionsUsed: ['KHR_mesh_quantization', 'EXT_texture_webp'],
    },
    requiredNodes: [],
  },
]);

/**
 * TASK-024 closed two-asset trunk-source allowlist (spec section 4.1).
 *
 * Order is the section 4.1 table order. The records are field-identical to
 * `TASK_023_ASSETS` except for `modelClass`, `hiddenMaterials`, and
 * `compositeCanopyBounds`; `scripts/test-prepare-glb-foliage-props.mjs` pins
 * that parity field by field so a future edit to one set that is not mirrored
 * in the other fails the suite.
 *
 * `hiddenMaterials` is the section 4.5 canopy material-name set and
 * `compositeCanopyBounds` is the section 4.4 canopy envelope; both are proven
 * against the received bytes by `scripts/test-canopy-probe.mjs`.
 */
export const TASK_024_ASSETS = Object.freeze([
  {
    key: 'oliveTree',
    modelClass: 'trunk-composite',
    slug: 'greek-island-village-and-harbour-olive-tree-b7baf3c7',
    assetId: '37095',
    title: 'Olive Tree (Greek Island Village and Harbour)',
    aiModel: 'Claude Opus 5',
    pageUrl: 'https://3dassets.dev/assets/greek-island-village-and-harbour-olive-tree-b7baf3c7',
    cdnUrl: 'https://cdn.3dassets.dev/assets/37095/v1/model.glb',
    outputPath: '/assets/models/foliage/olive-tree.glb',
    capBytes: 166_084,
    stats: {
      fileSize: 166_084,
      triangles: 1_982,
      meshes: 3,
      materials: 3,
      textures: 2,
      animations: [],
      sizeMeters: [3.454, 3.6, 3.886],
      extensionsUsed: ['KHR_mesh_quantization', 'EXT_texture_webp'],
    },
    requiredNodes: [],
    hiddenMaterials: ['leaf', 'stone'],
    compositeCanopyBounds: {
      min: [-1.7565334187158024, 1.6563794440220778, -1.8971693515777588],
      max: [1.6974182472833073, 3.6004204922724776, 1.9884225130081177],
    },
  },
  {
    key: 'figTree',
    modelClass: 'trunk-composite',
    slug: 'greek-island-village-and-harbour-fig-tree-15e48fe1',
    assetId: '37096',
    title: 'Fig Tree (Greek Island Village and Harbour)',
    aiModel: 'Claude Opus 5',
    pageUrl: 'https://3dassets.dev/assets/greek-island-village-and-harbour-fig-tree-15e48fe1',
    cdnUrl: 'https://cdn.3dassets.dev/assets/37096/v1/model.glb',
    outputPath: '/assets/models/foliage/fig-tree.glb',
    capBytes: 79_580,
    stats: {
      fileSize: 79_580,
      triangles: 1_264,
      meshes: 2,
      materials: 2,
      textures: 1,
      animations: [],
      sizeMeters: [3.03, 2.904, 3.331],
      extensionsUsed: ['KHR_mesh_quantization', 'EXT_texture_webp'],
    },
    requiredNodes: [],
    hiddenMaterials: ['leaf'],
    compositeCanopyBounds: {
      min: [-1.7643359641543923, 1.1989427161659854, -1.7270232439041138],
      max: [1.2660234908572732, 2.90365332837442, 1.6038206815719604],
    },
  },
]);

/** The closed intake sets. Nothing outside these records is downloadable. */
export const ASSETS_BY_SET = Object.freeze({
  task019: ASSETS,
  task023: TASK_023_ASSETS,
  task024: TASK_024_ASSETS,
});

/**
 * TASK-024 retirement record (spec section 4.3 item 2). It is emitted only for
 * a `task024` run, because the retirement is true only when the replacement
 * trunks actually ship.
 */
export const TASK_024_RETIREMENTS = Object.freeze([
  {
    key: 'paddockTree',
    slug: 'racecourse-and-parade-ring-paddock-tree-91f358c4',
    assetId: '38655',
    reason: 'User-reported flat faceted canopy at close zoom.',
    replacedBy: ['oliveTree', 'figTree'],
    previousEvidence: 'docs/reviews/TASK-019/asset-provenance.json',
  },
]);

/** Human-readable list of the closed set names, for the generic CLI errors. */
const SET_NAMES = ['task019', 'task023', 'task024'];
const SET_ERROR = `Only ${SET_NAMES.slice(0, -1).join(', ')} and ${SET_NAMES.at(-1)} exist.`;

/** `task019` -> `docs/reviews/TASK-019/`, and so on. */
function evidenceDirForSet(setName) {
  return `docs/reviews/${setName.replace(/^task(\d+)$/, 'TASK-$1')}/`;
}

/**
 * Dated catalogue license evidence. Every record must be rechecked at intake;
 * the live run refuses to proceed without an explicit review date.
 */
export const CATALOGUE_RECORD = Object.freeze({
  status: 'published',
  license: {
    slug: 'cc0-1.0',
    name: 'CC0 1.0 Universal',
    url: CC0_URL,
    attributionRequired: false,
    attributionText: null,
  },
  contributor: { username: '3dassets', name: '3D Assets', url: 'https://3dassets.dev/u/3dassets' },
  aiGenerated: true,
});

const DOWNLOADER_NOTE =
  'Credential-free HTTPS download of the approved immutable 3DAssets.dev CDN URL by scripts/prepare-glb-foliage-props.mjs; one request per accepted source, no redirects, external cache only.';

export function sha256(buffer) {
  return createHash('sha256').update(buffer).digest('hex');
}
export function isHttpsUrl(value) {
  try {
    const url = new URL(value);
    return (
      url.protocol === 'https:' && url.hostname === CDN_HOST && url.search === '' && url.hash === ''
    );
  } catch {
    return false;
  }
}

/** Exact equality against the closed allowlist, not a host or prefix match. */
export function isAllowlistedUrl(value, set = ASSETS) {
  return set.some((asset) => asset.cdnUrl === value) && isHttpsUrl(value);
}

/** Resolves the selected closed set; an unknown name is a hard failure. */
export function assetsForSet(setName) {
  const set = ASSETS_BY_SET[setName];
  if (!set) fail(`Unknown --set "${setName}". ${SET_ERROR}`);
  return set;
}

function fail(message) {
  throw new Error(message);
}

function assert(condition, message) {
  if (!condition) fail(message);
}

function readU32(buffer, offset) {
  return buffer.readUInt32LE(offset);
}

function readU16(buffer, offset) {
  return buffer.readUInt16LE(offset);
}

export function parseArgs(argv) {
  const args = {
    set: 'task019',
    cache: null,
    output: 'apps/web/public/assets/models',
    provenance: 'docs/reviews/TASK-019/asset-provenance.json',
    selection: 'docs/reviews/TASK-019/source-selection.json',
    reviewDate: null,
    offline: false,
  };
  for (let index = 0; index < argv.length; index += 1) {
    const value = argv[index];
    if (value === '--set') args.set = argv[++index];
    else if (value.startsWith('--set=')) args.set = value.slice('--set='.length);
    else if (value === '--cache') args.cache = argv[++index];
    else if (value.startsWith('--cache=')) args.cache = value.slice('--cache='.length);
    else if (value === '--output') args.output = argv[++index];
    else if (value.startsWith('--output=')) args.output = value.slice('--output='.length);
    else if (value === '--provenance') args.provenance = argv[++index];
    else if (value.startsWith('--provenance='))
      args.provenance = value.slice('--provenance='.length);
    else if (value === '--selection') args.selection = argv[++index];
    else if (value.startsWith('--selection=')) args.selection = value.slice('--selection='.length);
    else if (value === '--confirm-cc0-review') args.reviewDate = argv[++index];
    else if (value.startsWith('--confirm-cc0-review=')) {
      args.reviewDate = value.slice('--confirm-cc0-review='.length);
    } else if (value === '--offline') args.offline = true;
    else if (value === '--help' || value === '-h') args.help = true;
    else
      fail(
        `Unknown argument "${value}". The allowlist and URLs are embedded; arbitrary URLs are rejected.`,
      );
  }
  if (!Object.hasOwn(ASSETS_BY_SET, args.set)) {
    fail(`Unknown --set "${args.set}". ${SET_ERROR}`);
  }
  return args;
}

/**
 * Evidence-path protection. Each set may write only its own
 * `docs/reviews/TASK-0xx/**` evidence directory, so a run can never overwrite
 * another task's records.
 */
export function assertEvidencePathForSet(setName, value, label, root = ROOT) {
  const absolute = path.isAbsolute(value) ? path.resolve(value) : path.resolve(root, value);
  const relative = path.relative(root, absolute).split(path.sep).join('/');
  if (relative.startsWith('docs/reviews/') && !relative.startsWith(evidenceDirForSet(setName))) {
    const owner = relative.slice('docs/reviews/'.length).split('/')[0];
    fail(`${label} must not target ${owner} evidence from a ${setName} run: ${value}`);
  }
  return absolute;
}

function resolveInsideRoot(value, label, root = ROOT) {
  const absolute = path.isAbsolute(value) ? path.resolve(value) : path.resolve(root, value);
  const relative = path.relative(root, absolute);
  if (relative.startsWith('..') || path.isAbsolute(relative)) {
    fail(`${label} must stay inside the repository: ${value}`);
  }
  return absolute;
}

/**
 * The external cache must be a real path outside the repository and outside
 * the application container root. Symlinks are resolved before the check and
 * every cached file is re-checked after resolution.
 */
export function assertExternalCachePath(cachePath, root = ROOT) {
  assert(
    typeof cachePath === 'string' && cachePath.length > 0,
    '--cache <external-directory> is required.',
  );
  const absolute = path.resolve(cachePath);
  mkdirSync(absolute, { recursive: true });
  const resolved = realpathSync(absolute);
  const rootRelative = path.relative(root, resolved);
  if (!rootRelative.startsWith('..') && !path.isAbsolute(rootRelative)) {
    fail(`--cache must be outside the repository; got ${cachePath}`);
  }
  const containerRelative = path.relative('/app', resolved);
  if (!containerRelative.startsWith('..') && !path.isAbsolute(containerRelative)) {
    fail(`--cache must be outside the container context; got ${cachePath}`);
  }
  return resolved;
}

export function assertInsideCache(cacheDir, filePath) {
  const resolved = realpathSync(filePath);
  const relative = path.relative(cacheDir, resolved);
  if (relative.startsWith('..') || path.isAbsolute(relative)) {
    fail(`cache file escapes the external cache: ${path.basename(filePath)}`);
  }
  return resolved;
}

function writeFileAtomic(filePath, data) {
  mkdirSync(path.dirname(filePath), { recursive: true });
  const temporaryPath = `${filePath}.${process.pid}.${Date.now()}.tmp`;
  writeFileSync(temporaryPath, data);
  renameSync(temporaryPath, filePath);
}

export function cacheNames(asset) {
  return {
    source: `${asset.assetId}-model.glb`,
    meta: `${asset.assetId}-meta.json`,
  };
}

export function readCacheMeta(cacheDir, asset) {
  const { source, meta } = cacheNames(asset);
  const sourcePath = path.join(cacheDir, source);
  const metaPath = path.join(cacheDir, meta);
  if (!existsSync(sourcePath) || !existsSync(metaPath)) return null;
  assertInsideCache(cacheDir, sourcePath);
  assertInsideCache(cacheDir, metaPath);
  let parsed;
  try {
    parsed = JSON.parse(readFileSync(metaPath, 'utf8'));
  } catch {
    return null;
  }
  if (
    !parsed ||
    parsed.sourceUrl !== asset.cdnUrl ||
    !/^[0-9a-f]{64}$/.test(parsed.sha256 ?? '') ||
    !Number.isInteger(parsed.bytes) ||
    !/^\d{4}-\d{2}-\d{2}T/.test(parsed.retrievedAt ?? '')
  ) {
    return null;
  }
  const buffer = readFileSync(sourcePath);
  if (buffer.length !== parsed.bytes || sha256(buffer) !== parsed.sha256) return null;
  return { buffer, meta: parsed };
}

export function writeCache(cacheDir, asset, buffer, meta) {
  const { source, meta: metaName } = cacheNames(asset);
  writeFileAtomic(path.join(cacheDir, source), buffer);
  writeFileAtomic(path.join(cacheDir, metaName), `${JSON.stringify(meta, null, 2)}\n`);
}

/** Streams a response with a hard cap and no redirects. One attempt only. */
export async function fetchExact(url, fetchImpl = globalThis.fetch, set = ASSETS) {
  if (!isAllowlistedUrl(url, set)) fail(`Refusing non-allowlisted URL: ${url}`);
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  try {
    const response = await fetchImpl(url, {
      redirect: 'manual',
      signal: controller.signal,
      headers: { accept: 'model/gltf-binary,application/octet-stream' },
    });
    const rateLimit = {
      limit: response.headers.get('ratelimit-limit'),
      remaining: response.headers.get('ratelimit-remaining'),
      reset: response.headers.get('ratelimit-reset'),
      retryAfter: response.headers.get('retry-after'),
    };
    if (response.status === 429 || response.status >= 300) {
      const error = new Error(
        `HTTP ${response.status} for ${url}` +
          (rateLimit.retryAfter ? ` (Retry-After ${rateLimit.retryAfter})` : ''),
      );
      error.status = response.status;
      error.rateLimit = rateLimit;
      throw error;
    }
    const reader = response.body?.getReader();
    if (!reader) fail('response has no readable body');
    const chunks = [];
    let total = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > MAX_DOWNLOAD_BYTES) fail(`response exceeds the 5 MiB download cap for ${url}`);
      chunks.push(Buffer.from(value));
    }
    return { buffer: Buffer.concat(chunks, total), rateLimit };
  } catch (error) {
    if (error.name === 'AbortError')
      fail(`download timed out after ${REQUEST_TIMEOUT_MS} ms: ${url}`);
    throw error;
  } finally {
    clearTimeout(timeout);
  }
}

function extensionOfBuffer(buffer) {
  if (
    buffer.length >= 12 &&
    buffer.toString('ascii', 0, 4) === 'RIFF' &&
    buffer.toString('ascii', 8, 12) === 'WEBP'
  ) {
    return 'image/webp';
  }
  if (buffer.length >= 8 && buffer.subarray(0, 8).toString('hex') === '89504e470d0a1a0a')
    return 'image/png';
  if (buffer.length >= 2 && buffer[0] === 0xff && buffer[1] === 0xd8) return 'image/jpeg';
  return null;
}

function jpegDimensions(buffer) {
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
    const length = readU16(buffer, offset + 2);
    if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)) {
      return { width: readU16(buffer, offset + 7), height: readU16(buffer, offset + 5) };
    }
    offset += 2 + length;
  }
  return null;
}

function webpDimensions(buffer) {
  let width = null;
  let height = null;
  let offset = 12;
  while (offset + 8 <= buffer.length) {
    const fourcc = buffer.toString('ascii', offset, offset + 4);
    const size = readU32(buffer, offset + 4);
    const dataStart = offset + 8;
    assert(dataStart + size <= buffer.length, 'WebP chunk overruns the image');
    if (fourcc === 'VP8X') {
      width =
        1 + (buffer[dataStart + 4] | (buffer[dataStart + 5] << 8) | (buffer[dataStart + 6] << 16));
      height =
        1 + (buffer[dataStart + 7] | (buffer[dataStart + 8] << 8) | (buffer[dataStart + 9] << 16));
    } else if (fourcc === 'VP8 ' && width === null) {
      assert(
        buffer.subarray(dataStart + 3, dataStart + 6).toString('hex') === '9d012a',
        'invalid VP8 start code',
      );
      width = readU16(buffer, dataStart + 6) & 0x3fff;
      height = readU16(buffer, dataStart + 8) & 0x3fff;
    } else if (fourcc === 'VP8L' && width === null) {
      assert(buffer[dataStart] === 0x2f, 'invalid VP8L signature');
      const bits = readU32(buffer, dataStart + 1);
      width = (bits & 0x3fff) + 1;
      height = ((bits >> 14) & 0x3fff) + 1;
    }
    offset = dataStart + size + (size % 2);
  }
  return width && height ? { width, height } : null;
}

export function imageDimensions(buffer) {
  if (buffer.length >= 24 && buffer.subarray(0, 8).toString('hex') === '89504e470d0a1a0a') {
    return { width: buffer.readUInt32BE(16), height: buffer.readUInt32BE(20) };
  }
  if (buffer.length >= 2 && buffer[0] === 0xff && buffer[1] === 0xd8) {
    const jpeg = jpegDimensions(buffer);
    if (!jpeg) fail('invalid or truncated JPEG image');
    return jpeg;
  }
  if (buffer.length >= 12 && buffer.toString('ascii', 0, 4) === 'RIFF') {
    const webp = webpDimensions(buffer);
    if (!webp) fail('invalid WebP image');
    return webp;
  }
  fail('unsupported embedded image codec');
}

/**
 * Additive recorded fact, derived from the actual image bytes. PNG: IHDR colour
 * type 4/6 or a `tRNS` chunk. WebP: a `VP8X` alpha flag or an `ALPH` chunk.
 * JPEG never carries alpha in this contract.
 */
export function imageHasAlpha(buffer) {
  if (buffer.length >= 26 && buffer.subarray(0, 8).toString('hex') === '89504e470d0a1a0a') {
    const colourType = buffer[25];
    if (colourType === 4 || colourType === 6) return true;
    let offset = 8;
    while (offset + 12 <= buffer.length) {
      const length = buffer.readUInt32BE(offset);
      const type = buffer.toString('ascii', offset + 4, offset + 8);
      if (type === 'tRNS') return true;
      offset += 12 + length;
    }
    return false;
  }
  if (
    buffer.length >= 12 &&
    buffer.toString('ascii', 0, 4) === 'RIFF' &&
    buffer.toString('ascii', 8, 12) === 'WEBP'
  ) {
    let offset = 12;
    while (offset + 8 <= buffer.length) {
      const fourcc = buffer.toString('ascii', offset, offset + 4);
      const size = readU32(buffer, offset + 4);
      const dataStart = offset + 8;
      if (dataStart + size > buffer.length) return false;
      if (fourcc === 'VP8X' && (buffer[dataStart] & 0x10) !== 0) return true;
      if (fourcc === 'ALPH') return true;
      offset = dataStart + size + (size % 2);
    }
    return false;
  }
  return false;
}

function componentCount(type) {
  return { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT2: 4, MAT3: 9, MAT4: 16 }[type] ?? 0;
}

function componentBytes(componentType) {
  return { 5120: 1, 5121: 1, 5122: 2, 5123: 2, 5125: 4, 5126: 4 }[componentType] ?? 0;
}

function identityMatrix() {
  return [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
}

export function multiply(a, b) {
  const out = new Array(16).fill(0);
  for (let column = 0; column < 4; column += 1) {
    for (let row = 0; row < 4; row += 1) {
      let sum = 0;
      for (let k = 0; k < 4; k += 1) sum += a[k * 4 + row] * b[column * 4 + k];
      out[column * 4 + row] = sum;
    }
  }
  return out;
}

export function nodeMatrix(node) {
  if (
    Array.isArray(node.matrix) &&
    node.matrix.length === 16 &&
    node.matrix.every(Number.isFinite)
  ) {
    return node.matrix;
  }
  const [tx, ty, tz] = node.translation ?? [0, 0, 0];
  const [qx, qy, qz, qw] = node.rotation ?? [0, 0, 0, 1];
  const [sx, sy, sz] = node.scale ?? [1, 1, 1];
  for (const value of [tx, ty, tz, qx, qy, qz, qw, sx, sy, sz]) {
    assert(Number.isFinite(value), 'non-finite node transform');
  }
  const xx = qx * qx;
  const yy = qy * qy;
  const zz = qz * qz;
  const xy = qx * qy;
  const xz = qx * qz;
  const yz = qy * qz;
  const wx = qw * qx;
  const wy = qw * qy;
  const wz = qw * qz;
  return [
    (1 - 2 * (yy + zz)) * sx,
    2 * (xy + wz) * sx,
    2 * (xz - wy) * sx,
    0,
    2 * (xy - wz) * sy,
    (1 - 2 * (xx + zz)) * sy,
    2 * (yz + wx) * sy,
    0,
    2 * (xz + wy) * sz,
    2 * (yz - wx) * sz,
    (1 - 2 * (xx + yy)) * sz,
    0,
    tx,
    ty,
    tz,
    1,
  ];
}

export function transformPoint(matrix, point) {
  const [x, y, z] = point;
  return [
    matrix[0] * x + matrix[4] * y + matrix[8] * z + matrix[12],
    matrix[1] * x + matrix[5] * y + matrix[9] * z + matrix[13],
    matrix[2] * x + matrix[6] * y + matrix[10] * z + matrix[14],
  ];
}

function accessorElementSize(accessor, view) {
  const bytes = componentBytes(accessor.componentType);
  assert(bytes > 0, `unsupported componentType ${accessor.componentType}`);
  const components = componentCount(accessor.type);
  assert(components > 0, `unsupported accessor type ${accessor.type}`);
  return view.byteStride ?? bytes * components;
}

function validateAccessorRange(accessor, views, buffers, binLength, label) {
  assert(
    Number.isInteger(accessor.count) && accessor.count >= 0,
    `${label}: invalid accessor count`,
  );
  if (accessor.bufferView === undefined) return;
  const view = views[accessor.bufferView];
  assert(view, `${label}: accessor references a missing bufferView`);
  const stride = accessorElementSize(accessor, view);
  const offset = (accessor.byteOffset ?? 0) + (view.byteOffset ?? 0);
  const end =
    offset +
    stride * Math.max(0, accessor.count - 1) +
    componentBytes(accessor.componentType) * componentCount(accessor.type);
  assert(offset >= 0, `${label}: negative accessor offset`);
  assert(
    view.byteOffset + view.byteLength <= buffers[view.buffer].byteLength,
    `${label}: bufferView exceeds buffer`,
  );
  assert(buffers[view.buffer].byteLength <= binLength, `${label}: buffer exceeds the BIN chunk`);
  assert(end <= view.byteOffset + view.byteLength, `${label}: accessor exceeds its bufferView`);
}

function readIndexValues(accessor, views, buffers, bin) {
  if (accessor.bufferView === undefined) return [];
  const view = views[accessor.bufferView];
  const stride = accessorElementSize(accessor, view);
  const base = (view.byteOffset ?? 0) + (accessor.byteOffset ?? 0);
  const values = [];
  for (let index = 0; index < accessor.count; index += 1) {
    const offset = base + index * stride;
    if (accessor.componentType === 5121) values.push(bin[offset]);
    else if (accessor.componentType === 5123) values.push(readU16(bin, offset));
    else if (accessor.componentType === 5125) values.push(readU32(bin, offset));
    else fail(`unsupported index componentType ${accessor.componentType}`);
  }
  return values;
}

function readPositionValues(accessor, views, buffers, bin) {
  if (accessor.bufferView === undefined || accessor.componentType !== 5126) return null;
  const view = views[accessor.bufferView];
  const stride = accessorElementSize(accessor, view);
  const base = (view.byteOffset ?? 0) + (accessor.byteOffset ?? 0);
  const values = [];
  for (let index = 0; index < accessor.count; index += 1) {
    const offset = base + index * stride;
    values.push(bin.readFloatLE(offset), bin.readFloatLE(offset + 4), bin.readFloatLE(offset + 8));
  }
  return values;
}

/** Decodes accessor min/max to scene units; quantized accessors store raw ints. */
function decodedAccessorBounds(accessor) {
  assert(
    Array.isArray(accessor.min) && Array.isArray(accessor.max),
    'POSITION lacks min/max bounds',
  );
  if (!accessor.normalized) return { min: accessor.min, max: accessor.max };
  const divisor = { 5120: 127, 5121: 255, 5122: 32767, 5123: 65535, 5125: 4294967295 }[
    accessor.componentType
  ];
  assert(divisor !== undefined, `unsupported normalized componentType ${accessor.componentType}`);
  return {
    min: accessor.min.map((value) => value / divisor),
    max: accessor.max.map((value) => value / divisor),
  };
}

function findUris(value, at, results) {
  if (value === null || typeof value !== 'object') return;
  if (Array.isArray(value)) {
    value.forEach((item, index) => findUris(item, `${at}[${index}]`, results));
    return;
  }
  for (const [key, child] of Object.entries(value)) {
    if (key === 'uri') results.push(at);
    findUris(child, `${at}.${key}`, results);
  }
}

/**
 * Fail-closed GLB validation for one allowlist record. Returns the actual
 * structural facts used by provenance, the manifest, and runtime role mapping.
 */
export function validateGlb(buffer, asset, options = {}) {
  const label = asset.key;
  assert(Buffer.isBuffer(buffer) && buffer.length >= 20, `${label}: too small for a GLB header`);
  assert(buffer.toString('ascii', 0, 4) === 'glTF', `${label}: bad GLB magic`);
  assert(readU32(buffer, 4) === 2, `${label}: expected glTF version 2`);
  assert(
    readU32(buffer, 8) === buffer.length,
    `${label}: declared length does not match the received bytes`,
  );
  assert(
    buffer.length === asset.capBytes,
    `${label}: ${buffer.length} bytes does not match the catalogue ${asset.capBytes}`,
  );
  assert(buffer.length <= MAX_DOWNLOAD_BYTES, `${label}: exceeds the 5 MiB per-file cap`);

  let offset = 12;
  let json = null;
  let bin = null;
  let chunks = 0;
  let sawJson = false;
  while (offset + 8 <= buffer.length) {
    const length = readU32(buffer, offset);
    const type = readU32(buffer, offset + 4);
    assert(length % 4 === 0, `${label}: chunk length is not 4-byte aligned`);
    assert(offset + 8 + length <= buffer.length, `${label}: chunk overruns the file`);
    if (type === 0x4e4f534a) {
      assert(!sawJson, `${label}: multiple JSON chunks`);
      assert(chunks === 0, `${label}: JSON must be the first chunk`);
      try {
        json = JSON.parse(buffer.subarray(offset + 8, offset + 8 + length).toString('utf8'));
      } catch (error) {
        fail(`${label}: JSON chunk is invalid (${error.message})`);
      }
      sawJson = true;
    } else if (type === 0x004e4942) {
      assert(json !== null, `${label}: BIN chunk precedes JSON`);
      assert(bin === null, `${label}: multiple BIN chunks`);
      bin = buffer.subarray(offset + 8, offset + 8 + length);
    } else {
      fail(`${label}: unexpected chunk type 0x${type.toString(16)}`);
    }
    chunks += 1;
    offset += 8 + length;
  }
  assert(offset === buffer.length, `${label}: trailing bytes after the last chunk`);
  assert(json && typeof json === 'object', `${label}: missing JSON chunk`);
  assert(json.asset?.version === '2.0', `${label}: asset.version must be 2.0`);
  assert(bin !== null, `${label}: missing BIN chunk`);

  const uriLocations = [];
  findUris(json, '$', uriLocations);
  assert(
    uriLocations.length === 0,
    `${label}: external URI reference at ${uriLocations.join(', ')}`,
  );

  const extensionsUsed = json.extensionsUsed ?? [];
  const extensionsRequired = json.extensionsRequired ?? [];
  assert(Array.isArray(extensionsUsed), `${label}: extensionsUsed must be an array`);
  assert(Array.isArray(extensionsRequired), `${label}: extensionsRequired must be an array`);
  for (const extension of [...extensionsUsed, ...extensionsRequired]) {
    assert(typeof extension === 'string', `${label}: non-string extension name`);
    assert(ALLOWED_EXTENSIONS.has(extension), `${label}: unsupported extension ${extension}`);
  }
  for (const extension of extensionsRequired) {
    assert(
      extensionsUsed.includes(extension),
      `${label}: required extension ${extension} is not in extensionsUsed`,
    );
  }
  assert(
    json.cameras === undefined || json.cameras.length === 0,
    `${label}: cameras are not allowed`,
  );
  assert(json.skins === undefined || json.skins.length === 0, `${label}: skins are not allowed`);
  assert(!json.extensions?.KHR_lights_punctual, `${label}: embedded lights are not allowed`);

  const buffers = json.buffers ?? [];
  assert(buffers.length === 1, `${label}: exactly one embedded buffer is required`);
  assert(buffers[0].uri === undefined, `${label}: external buffer URI`);
  assert(
    Number.isInteger(buffers[0].byteLength) && buffers[0].byteLength <= bin.length,
    `${label}: invalid buffer byteLength`,
  );
  assert(bin.length - buffers[0].byteLength < 4, `${label}: BIN chunk exceeds the declared buffer`);

  const views = json.bufferViews ?? [];
  for (const [index, view] of views.entries()) {
    assert(
      Number.isInteger(view.byteLength) && view.byteLength >= 0,
      `${label}: bufferView ${index} has an invalid byteLength`,
    );
    assert((view.byteOffset ?? 0) >= 0, `${label}: bufferView ${index} has a negative offset`);
    assert(view.buffer === 0, `${label}: bufferView ${index} references an external buffer`);
    assert(
      (view.byteOffset ?? 0) + view.byteLength <= buffers[0].byteLength,
      `${label}: bufferView ${index} exceeds the buffer`,
    );
    if (view.byteStride !== undefined) {
      assert(
        [4, 8, 12, 16, 20, 24, 28, 32, 36].includes(view.byteStride),
        `${label}: invalid byteStride`,
      );
    }
  }

  const accessors = json.accessors ?? [];
  for (const [index, accessor] of accessors.entries()) {
    validateAccessorRange(accessor, views, buffers, bin.length, `${label} accessor ${index}`);
    if (accessor.min !== undefined) {
      assert(
        Array.isArray(accessor.min) && accessor.min.every(Number.isFinite),
        `${label}: non-finite accessor min`,
      );
    }
    if (accessor.max !== undefined) {
      assert(
        Array.isArray(accessor.max) && accessor.max.every(Number.isFinite),
        `${label}: non-finite accessor max`,
      );
    }
  }

  const materials = json.materials ?? [];
  assert(
    materials.length === asset.stats.materials,
    `${label}: ${materials.length} materials, expected ${asset.stats.materials}`,
  );
  for (const [index, material] of materials.entries()) {
    const alphaMode = material.alphaMode ?? 'OPAQUE';
    assert(
      alphaMode === 'OPAQUE' || alphaMode === 'MASK',
      `${label}: material ${index} uses ${alphaMode}`,
    );
    if (alphaMode === 'MASK') {
      assert(
        material.alphaCutoff === undefined ||
          (Number.isFinite(material.alphaCutoff) &&
            material.alphaCutoff >= 0 &&
            material.alphaCutoff <= 1),
        `${label}: material ${index} has an invalid alphaCutoff`,
      );
    }
    if (material.pbrMetallicRoughness) {
      for (const value of [
        material.pbrMetallicRoughness.baseColorFactor,
        material.pbrMetallicRoughness.metallicFactor,
        material.pbrMetallicRoughness.roughnessFactor,
        material.emissiveFactor,
      ]) {
        if (Array.isArray(value))
          assert(value.every(Number.isFinite), `${label}: non-finite material factor`);
        else if (value !== undefined)
          assert(Number.isFinite(value), `${label}: non-finite material factor`);
      }
    }
  }

  const images = json.images ?? [];
  assert(images.length <= asset.stats.textures * 2, `${label}: too many embedded images`);
  const imageStats = [];
  for (const [index, image] of images.entries()) {
    assert(image.bufferView !== undefined, `${label}: image ${index} is not embedded`);
    assert(image.uri === undefined, `${label}: image ${index} has an external URI`);
    assert(typeof image.mimeType === 'string', `${label}: image ${index} has no mimeType`);
    const view = views[image.bufferView];
    assert(view, `${label}: image ${index} references a missing bufferView`);
    const bytes = bin.subarray(view.byteOffset ?? 0, (view.byteOffset ?? 0) + view.byteLength);
    const actualMime = extensionOfBuffer(bytes);
    assert(actualMime !== null, `${label}: image ${index} has an unsupported codec`);
    assert(
      actualMime === image.mimeType,
      `${label}: image ${index} mimeType does not match its signature`,
    );
    const dimensions = imageDimensions(bytes);
    assert(
      Number.isInteger(dimensions.width) &&
        Number.isInteger(dimensions.height) &&
        dimensions.width > 0 &&
        dimensions.height > 0,
      `${label}: image ${index} has invalid dimensions`,
    );
    assert(
      dimensions.width <= MAX_TEXTURE_AXIS && dimensions.height <= MAX_TEXTURE_AXIS,
      `${label}: image ${index} is ${dimensions.width}x${dimensions.height}, above 1024`,
    );
    imageStats.push({
      index,
      mimeType: actualMime,
      width: dimensions.width,
      height: dimensions.height,
      hasAlpha: imageHasAlpha(bytes),
    });
  }

  const textures = json.textures ?? [];
  assert(
    textures.length === asset.stats.textures,
    `${label}: ${textures.length} textures, expected ${asset.stats.textures}`,
  );
  for (const [index, texture] of textures.entries()) {
    assert(
      texture.source === undefined ||
        (Number.isInteger(texture.source) && texture.source < images.length),
      `${label}: texture ${index} references a missing image`,
    );
    if (texture.extensions?.EXT_texture_webp) {
      const source = texture.extensions.EXT_texture_webp.source;
      assert(
        Number.isInteger(source) && source < images.length,
        `${label}: texture ${index} has an invalid WebP source`,
      );
    }
  }
  if (textures.length > 0) {
    assert(
      textures.every(
        (texture) => texture.source !== undefined || texture.extensions?.EXT_texture_webp,
      ),
      `${label}: texture has no image source`,
    );
  }

  // TASK-023 strengthening gate (never applied to a TASK-019 record): a MASK
  // material must reference a base-colour image that actually carries alpha.
  // Otherwise the cutout would render as an opaque card and is a material-role
  // rejection.
  if (options.set === 'task023') {
    const imageSourceOfTexture = (textureIndex) => {
      const texture = textures[textureIndex];
      if (!texture) return null;
      if (texture.extensions?.EXT_texture_webp) return texture.extensions.EXT_texture_webp.source;
      return texture.source ?? null;
    };
    for (const [index, material] of materials.entries()) {
      if ((material.alphaMode ?? 'OPAQUE') !== 'MASK') continue;
      const textureIndex = material.pbrMetallicRoughness?.baseColorTexture?.index;
      assert(
        Number.isInteger(textureIndex),
        `${label}: material ${index} is MASK without a base-colour texture`,
      );
      const imageIndex = imageSourceOfTexture(textureIndex);
      assert(
        Number.isInteger(imageIndex) && imageStats[imageIndex],
        `${label}: material ${index} is MASK but its base-colour image is missing`,
      );
      assert(
        imageStats[imageIndex].hasAlpha === true,
        `${label}: material ${index} is MASK but its base-colour image carries no alpha`,
      );
    }
  }

  const meshes = json.meshes ?? [];
  assert(
    meshes.length === asset.stats.meshes,
    `${label}: ${meshes.length} meshes, expected ${asset.stats.meshes}`,
  );
  const meshStats = [];
  let totalTriangles = 0;
  for (const [meshIndex, mesh] of meshes.entries()) {
    assert(
      Array.isArray(mesh.primitives) && mesh.primitives.length === 1,
      `${label}: mesh ${meshIndex} must have exactly one primitive`,
    );
    const primitive = mesh.primitives[0];
    assert(
      primitive.mode === undefined || primitive.mode === 4,
      `${label}: mesh ${meshIndex} is not TRIANGLES`,
    );
    const attributes = primitive.attributes ?? {};
    assert(attributes.POSITION !== undefined, `${label}: mesh ${meshIndex} has no POSITION`);
    assert(attributes.NORMAL !== undefined, `${label}: mesh ${meshIndex} has no NORMAL`);
    const positionAccessor = accessors[attributes.POSITION];
    assert(positionAccessor, `${label}: mesh ${meshIndex} has an invalid POSITION accessor`);
    assert(
      positionAccessor.componentType === 5126 || extensionsUsed.includes('KHR_mesh_quantization'),
      `${label}: quantized positions without the allowed extension`,
    );

    const materialIndex = primitive.material;
    assert(
      Number.isInteger(materialIndex) && materialIndex >= 0 && materialIndex < materials.length,
      `${label}: mesh ${meshIndex} has an invalid material index`,
    );
    const material = materials[materialIndex];
    const materialUsesTexture = Boolean(
      material.pbrMetallicRoughness?.baseColorTexture ||
      material.pbrMetallicRoughness?.metallicRoughnessTexture ||
      material.normalTexture ||
      material.occlusionTexture ||
      material.emissiveTexture,
    );
    if (materialUsesTexture) {
      assert(
        attributes.TEXCOORD_0 !== undefined,
        `${label}: textured mesh ${meshIndex} has no UVs`,
      );
    }
    for (const [attributeName, accessorIndex] of Object.entries(attributes)) {
      assert(
        Number.isInteger(accessorIndex) && accessors[accessorIndex],
        `${label}: mesh ${meshIndex} attribute ${attributeName} is invalid`,
      );
      assert(
        accessors[accessorIndex].count === positionAccessor.count,
        `${label}: mesh ${meshIndex} attribute ${attributeName} count mismatches POSITION`,
      );
    }
    const positions = readPositionValues(positionAccessor, views, buffers, bin);
    if (positions)
      assert(
        positions.every(Number.isFinite),
        `${label}: mesh ${meshIndex} has a non-finite position`,
      );

    let triangleCount;
    if (primitive.indices === undefined) {
      assert(
        positionAccessor.count % 3 === 0,
        `${label}: mesh ${meshIndex} position count is not divisible by three`,
      );
      triangleCount = positionAccessor.count / 3;
    } else {
      const indexAccessor = accessors[primitive.indices];
      assert(indexAccessor, `${label}: mesh ${meshIndex} has an invalid index accessor`);
      assert(
        [5121, 5123, 5125].includes(indexAccessor.componentType),
        `${label}: mesh ${meshIndex} has an unsupported index type`,
      );
      assert(
        indexAccessor.count % 3 === 0,
        `${label}: mesh ${meshIndex} index count is not divisible by three`,
      );
      const indices = readIndexValues(indexAccessor, views, buffers, bin);
      assert(
        indices.every((value) => value < positionAccessor.count),
        `${label}: mesh ${meshIndex} has an out-of-range index`,
      );
      triangleCount = indexAccessor.count / 3;
    }
    totalTriangles += triangleCount;
    meshStats.push({
      meshIndex,
      name: mesh.name ?? null,
      materialIndex,
      materialName: material.name ?? null,
      triangles: triangleCount,
      hasUv: attributes.TEXCOORD_0 !== undefined,
      hasColor0: attributes.COLOR_0 !== undefined,
      alphaMode: material.alphaMode ?? 'OPAQUE',
      alphaCutoff: material.alphaCutoff ?? null,
      doubleSided: Boolean(material.doubleSided),
      baseColorFactor: material.pbrMetallicRoughness?.baseColorFactor ?? [1, 1, 1, 1],
      metallicFactor: material.pbrMetallicRoughness?.metallicFactor ?? 1,
      roughnessFactor: material.pbrMetallicRoughness?.roughnessFactor ?? 1,
      emissiveFactor: material.emissiveFactor ?? [0, 0, 0],
      hasBaseColorTexture: Boolean(material.pbrMetallicRoughness?.baseColorTexture),
      hasNormalTexture: Boolean(material.normalTexture),
      hasRoughnessTexture: Boolean(material.pbrMetallicRoughness?.metallicRoughnessTexture),
    });
  }
  assert(
    totalTriangles === asset.stats.triangles,
    `${label}: ${totalTriangles} triangles, expected ${asset.stats.triangles}`,
  );

  const animations = (json.animations ?? []).map((animation) => animation.name ?? '(unnamed)');
  assert(
    animations.length === asset.stats.animations.length &&
      animations.every((name, index) => name === asset.stats.animations[index]),
    `${label}: animation names ${JSON.stringify(animations)} do not match ${JSON.stringify(asset.stats.animations)}`,
  );

  const nodes = json.nodes ?? [];
  const nodeStats = nodes.map((node, index) => ({
    index,
    name: node.name ?? null,
    mesh: node.mesh ?? null,
    translation: node.translation ?? [0, 0, 0],
    rotation: node.rotation ?? [0, 0, 0, 1],
    scale: node.scale ?? [1, 1, 1],
    children: node.children ?? [],
  }));
  for (const required of asset.requiredNodes) {
    assert(
      nodeStats.some((node) => node.name === required),
      `${label}: required named node "${required}" is missing`,
    );
  }

  const sceneRoots = json.scenes?.[json.scene ?? 0]?.nodes ?? nodes.map((_, index) => index);
  const bounds = { min: [Infinity, Infinity, Infinity], max: [-Infinity, -Infinity, -Infinity] };
  const visit = (nodeIndex, parentMatrix) => {
    const node = json.nodes[nodeIndex];
    assert(node, `${label}: scene references a missing node ${nodeIndex}`);
    const world = multiply(parentMatrix, nodeMatrix(node));
    if (node.mesh !== undefined) {
      const mesh = meshes[node.mesh];
      assert(mesh, `${label}: node ${nodeIndex} references a missing mesh`);
      const primitive = mesh.primitives[0];
      const accessor = accessors[primitive.attributes.POSITION];
      const decoded = decodedAccessorBounds(accessor);
      for (let corner = 0; corner < 8; corner += 1) {
        const point = [
          corner & 1 ? decoded.max[0] : decoded.min[0],
          corner & 2 ? decoded.max[1] : decoded.min[1],
          corner & 4 ? decoded.max[2] : decoded.min[2],
        ];
        const worldPoint = transformPoint(world, point);
        for (let axis = 0; axis < 3; axis += 1) {
          bounds.min[axis] = Math.min(bounds.min[axis], worldPoint[axis]);
          bounds.max[axis] = Math.max(bounds.max[axis], worldPoint[axis]);
        }
      }
    }
    for (const child of node.children ?? []) visit(child, world);
  };
  for (const root of sceneRoots) visit(root, identityMatrix());

  assert(
    bounds.min.every(Number.isFinite) && bounds.max.every(Number.isFinite),
    `${label}: could not compute scene bounds`,
  );
  const size = [
    bounds.max[0] - bounds.min[0],
    bounds.max[1] - bounds.min[1],
    bounds.max[2] - bounds.min[2],
  ];
  asset.stats.sizeMeters.forEach((expected, axis) => {
    assert(
      Math.abs(size[axis] - expected) <= 0.01,
      `${label}: axis ${axis} size ${size[axis]} differs from catalogue ${expected}`,
    );
  });

  const extensionSet = [...extensionsUsed].sort();
  const expectedExtensions = [...asset.stats.extensionsUsed].sort();
  assert(
    extensionSet.length === expectedExtensions.length &&
      extensionSet.every((value, index) => value === expectedExtensions[index]),
    `${label}: extensions ${JSON.stringify(extensionSet)} do not match ${JSON.stringify(expectedExtensions)}`,
  );

  return {
    assetVersion: json.asset.version,
    generator: json.asset.generator ?? null,
    chunks,
    extensionsUsed,
    extensionsRequired,
    bytes: buffer.length,
    sha256: sha256(buffer),
    triangles: totalTriangles,
    meshes: meshes.length,
    materials: materials.length,
    textures: textures.length,
    images: imageStats,
    animations,
    nodes: nodeStats,
    meshesDetail: meshStats,
    bounds,
    sizeMeters: size.map((value) => Number(value.toFixed(6))),
  };
}

function catalogueStats(asset) {
  return {
    fileSize: asset.stats.fileSize,
    triangles: asset.stats.triangles,
    meshes: asset.stats.meshes,
    materials: asset.stats.materials,
    textures: asset.stats.textures,
    animations: [...asset.stats.animations],
    sizeMeters: [...asset.stats.sizeMeters],
    extensionsUsed: [...asset.stats.extensionsUsed],
  };
}

function baseSelectionRecord(asset, reviewDate) {
  return {
    key: asset.key,
    modelClass: asset.modelClass,
    title: asset.title,
    aiModel: asset.aiModel,
    slug: asset.slug,
    assetId: asset.assetId,
    pageUrl: asset.pageUrl,
    cdnUrl: asset.cdnUrl,
    outputPath: asset.outputPath,
    status: CATALOGUE_RECORD.status,
    license: { ...CATALOGUE_RECORD.license },
    contributor: { ...CATALOGUE_RECORD.contributor },
    aiGenerated: CATALOGUE_RECORD.aiGenerated,
    catalogueStats: catalogueStats(asset),
    reviewedAt: reviewDate,
    retrievedAt: null,
    outcome: 'rejected',
    rejectionReason: null,
    rejectionDetail: null,
    received: null,
    derivative: null,
    structuralStats: null,
    visualFit: { status: 'not-reached', evidence: null, reason: null },
  };
}

function normaliseReviewDate(value) {
  assert(
    typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value),
    '--confirm-cc0-review YYYY-MM-DD is required for a live download.',
  );
  const date = new Date(`${value}T00:00:00.000Z`);
  assert(
    Number.isFinite(date.getTime()) && date.toISOString().startsWith(value),
    '--confirm-cc0-review is not a real date.',
  );
  return value;
}

export async function runIntake({
  set = 'task019',
  cache,
  output,
  provenance,
  selection,
  reviewDate,
  offline = false,
  fetchImpl = globalThis.fetch,
  now = () => new Date(),
  root = ROOT,
}) {
  const assets = assetsForSet(set);
  const cacheDir = assertExternalCachePath(cache, root);
  const outputDir = resolveInsideRoot(output, '--output', root);
  const provenancePath = assertEvidencePathForSet(set, provenance, '--provenance', root);
  const selectionPath = assertEvidencePathForSet(set, selection, '--selection', root);
  if (!offline) normaliseReviewDate(reviewDate);

  // Preserve an existing visual-fit decision when regenerating from the same
  // cached bytes. The visual gate is recorded after intake and must survive a
  // deterministic rerun.
  const existingVisualFit = new Map();
  if (existsSync(selectionPath)) {
    try {
      const existing = JSON.parse(readFileSync(selectionPath, 'utf8'));
      for (const candidate of existing.candidates ?? []) {
        if (candidate?.key && candidate.visualFit) {
          existingVisualFit.set(candidate.key, candidate.visualFit);
        }
      }
    } catch {
      // A malformed prior file is replaced by this run.
    }
  }

  const records = [];
  const provenanceRecords = [];
  for (const asset of assets) {
    const record = baseSelectionRecord(asset, reviewDate ?? null);
    const priorVisualFit = existingVisualFit.get(asset.key);
    if (priorVisualFit) record.visualFit = priorVisualFit;
    try {
      let buffer;
      let meta;
      const cached = readCacheMeta(cacheDir, asset);
      if (cached) {
        buffer = cached.buffer;
        meta = cached.meta;
      } else {
        assert(!offline, `${asset.key}: cache miss in offline mode`);
        const response = await fetchExact(asset.cdnUrl, fetchImpl, assets);
        buffer = response.buffer;
        const retrievedAt = now().toISOString();
        meta = {
          sourceUrl: asset.cdnUrl,
          sha256: sha256(buffer),
          bytes: buffer.length,
          retrievedAt,
          reviewedAt: normaliseReviewDate(reviewDate),
          rateLimit: response.rateLimit,
        };
        writeCache(cacheDir, asset, buffer, meta);
      }

      record.retrievedAt = meta.retrievedAt;
      record.reviewedAt = meta.reviewedAt ?? reviewDate ?? record.reviewedAt;
      if (meta.rateLimit) record.rateLimit = meta.rateLimit;
      record.received = {
        basename: 'model.glb',
        bytes: buffer.length,
        sha256: sha256(buffer),
      };

      const structural = validateGlb(buffer, asset, { set });
      record.structuralStats = structural;

      const derivativePath = path.join(
        outputDir,
        asset.outputPath.replace(/^\/assets\/models\//, ''),
      );
      writeFileAtomic(derivativePath, buffer);
      record.derivative = {
        path: asset.outputPath,
        bytes: buffer.length,
        sha256: sha256(buffer),
      };
      record.rejectionReason = null;
      record.rejectionDetail = null;
      record.outcome = 'accepted';

      provenanceRecords.push({
        key: asset.key,
        modelClass: asset.modelClass,
        provider: '3DAssets.dev',
        intakeMethod: 'agent-api',
        title: asset.title,
        aiModel: asset.aiModel,
        slug: asset.slug,
        assetId: asset.assetId,
        sourceUrl: asset.pageUrl,
        downloadUrls: [asset.cdnUrl],
        status: CATALOGUE_RECORD.status,
        license: { ...CATALOGUE_RECORD.license },
        licenseSlug: CATALOGUE_RECORD.license.slug,
        licenseUrl: CATALOGUE_RECORD.license.url,
        licenseName: CATALOGUE_RECORD.license.name,
        attributionText: null,
        contributor: { ...CATALOGUE_RECORD.contributor },
        aiGenerated: CATALOGUE_RECORD.aiGenerated,
        retrievedAt: meta.retrievedAt,
        reviewedAt: meta.reviewedAt ?? reviewDate,
        downloaderNote: DOWNLOADER_NOTE,
        receivedFiles: [record.received],
        derivative: record.derivative,
        modifications:
          set === 'task024'
            ? 'None; shipped byte-identical; the canopy mesh is hidden at render, not removed from the file.'
            : 'None. The validated source bytes are shipped byte-identical under a same-origin static path.',
        extensionsUsed: structural.extensionsUsed,
        extensionsRequired: structural.extensionsRequired,
        triangles: structural.triangles,
        meshes: structural.meshes,
        materials: structural.materials,
        textures: structural.textures,
        images: structural.images,
        animations: structural.animations,
        boundingBox: structural.bounds,
        sizeMeters: structural.sizeMeters,
        nodes: structural.nodes,
        meshesDetail: structural.meshesDetail,
        visualFit: record.visualFit,
        ...(asset.hiddenMaterials ? { hiddenMaterials: [...asset.hiddenMaterials] } : {}),
        ...(asset.compositeCanopyBounds
          ? {
              compositeCanopyBounds: {
                min: [...asset.compositeCanopyBounds.min],
                max: [...asset.compositeCanopyBounds.max],
              },
            }
          : {}),
      });
    } catch (error) {
      record.outcome = 'rejected';
      const message = error instanceof Error ? error.message : String(error);
      if (/license|status/i.test(message)) record.rejectionReason = 'license/status';
      else if (/HTTP|timeout|download|response|cache miss/i.test(message))
        record.rejectionReason = 'transport';
      else if (/material/i.test(message)) record.rejectionReason = 'material-role';
      else if (/bounds|node|transform/i.test(message)) record.rejectionReason = 'fit/transform';
      else record.rejectionReason = 'structure/budget';
      record.rejectionDetail = message;
      if (asset.modelClass === 'hero') {
        record.rejectionDetail = `Hero intake failure: ${message}`;
      }
    }
    records.push(record);
  }

  const retirements =
    set === 'task024'
      ? TASK_024_RETIREMENTS.map((entry) => ({ ...entry, retiredAt: reviewDate ?? null }))
      : undefined;

  const taskId = set === 'task024' ? 'TASK-024' : set === 'task023' ? 'TASK-023' : 'TASK-019';
  const selectionPayload = {
    provider: '3DAssets.dev',
    registryClass: 'agent-api',
    task: taskId,
    reviewedAt: reviewDate ?? records[0]?.reviewedAt ?? null,
    catalogueStatusCheckedAt: reviewDate ?? null,
    note: `Closed ${records.length}-candidate ${taskId} selection. Catalogue facts were rechecked with the read-only 3DAssets.dev MCP get_asset tool on the review date; no catalogue page, snippet, or arbitrary URL was executed or followed.`,
    candidates: records,
    ...(retirements ? { retirements } : {}),
  };
  const provenancePayload = {
    provider: '3DAssets.dev',
    registryClass: 'agent-api',
    task: taskId,
    generatedAt: now().toISOString(),
    assets: provenanceRecords,
    ...(retirements ? { retirements } : {}),
  };
  writeFileAtomic(selectionPath, `${JSON.stringify(selectionPayload, null, 2)}\n`);
  writeFileAtomic(provenancePath, `${JSON.stringify(provenancePayload, null, 2)}\n`);

  return {
    records,
    provenanceRecords,
    selectionPath,
    provenancePath,
    accepted: records.filter((record) => record.outcome === 'accepted').length,
    rejected: records.filter((record) => record.outcome !== 'accepted').length,
  };
}

function printHelp() {
  console.log(`Closed GLB intake (TASK-019 and TASK-023 sets)

Usage:
  node scripts/prepare-glb-foliage-props.mjs --set task019|task023|task024 \\
    --cache <external-directory> --confirm-cc0-review YYYY-MM-DD [--offline] \\
    [--output <dir>] [--provenance <file>] [--selection <file>]

The cache is required and must be outside the repository/container context.
--offline validates and regenerates from the populated cache without network.
Only the literal https://cdn.3dassets.dev/assets/<id>/v1/model.glb URLs embedded
in the selected set's allowlist can be fetched. Each set refuses every other
set's URLs and every other task's evidence directory. Redirects, extra
query parameters, other hosts, catalogue searches, accounts, uploads, and
retries are rejected.`);
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  if (args.help) {
    printHelp();
    return;
  }
  if (!args.cache) {
    console.error('Error: --cache <external-directory> is required.');
    process.exit(2);
  }
  if (!args.offline && !args.reviewDate) {
    console.error('Error: --confirm-cc0-review YYYY-MM-DD is required for a live download.');
    process.exit(2);
  }
  const result = await runIntake(args);
  const taskId =
    args.set === 'task024' ? 'TASK-024' : args.set === 'task023' ? 'TASK-023' : 'TASK-019';
  console.log(`${taskId} GLB intake`);
  console.log('===================');
  for (const record of result.records) {
    console.log(
      `${record.outcome === 'accepted' ? 'OK  ' : 'FAIL'} ${record.key.padEnd(18)} ` +
        `${record.derivative ? `${String(record.derivative.bytes).padStart(7)} B` : '         '} ` +
        `${record.rejectionReason ?? ''}`,
    );
    if (record.rejectionDetail) console.error(`     ${record.rejectionDetail}`);
  }
  console.log(`\n${result.accepted} accepted, ${result.rejected} rejected`);
  console.log(`selection: ${path.relative(ROOT, result.selectionPath)}`);
  console.log(`provenance: ${path.relative(ROOT, result.provenancePath)}`);
  if (result.rejected > 0) process.exit(1);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((error) => {
    console.error(`Error: ${error instanceof Error ? error.message : String(error)}`);
    process.exit(1);
  });
}
