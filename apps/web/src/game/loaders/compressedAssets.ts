import type * as THREE from 'three';
import type { KTX2Loader } from 'three/examples/jsm/loaders/KTX2Loader.js';

/**
 * TASK-047 compressed-asset pilot.
 *
 * `scripts/optimize-assets.mjs` writes KTX2 textures and meshopt GLBs under
 * `/assets/optimized/`. While the pilot is on, the loaders swap the listed source
 * URLs for those outputs; every other asset keeps its source file. It is on by
 * default (plaza iGPU benchmark: +11–15% FPS on Medium to Ultra, see
 * docs/reviews/TASK-047/runtime-pilot.md); `?ktx2=0` loads the source files.
 *
 * Decoders are self-hosted. KTX2 uses the Basis Universal transcoder copied to
 * `/libs/basis/`; meshopt uses the decoder bundled in `three-stdlib` (inline
 * WebAssembly). Nothing is fetched from another origin.
 */

/** Self-hosted Basis Universal transcoder. Never point this at a CDN. */
export const BASIS_TRANSCODER_PATH = '/libs/basis/';

const TEXTURE_ROOT = '/assets/textures/';
const MODEL_ROOT = '/assets/models/';
const OPTIMIZED_ROOT = '/assets/optimized/';

/** Pilot textures: every resolution of the plaza grass set. */
export const PILOT_TEXTURE_SOURCES: ReadonlySet<string> = new Set([
  '/assets/textures/grass/grass_ground_albedo_2048.webp',
  '/assets/textures/grass/grass_ground_normal_1024.webp',
  '/assets/textures/grass/grass_ground_roughness_1024.webp',
  '/assets/textures/grass/grass_ground_diff_1k.jpg',
  '/assets/textures/grass/grass_ground_nor_gl_1k.jpg',
  '/assets/textures/grass/grass_ground_rough_1k.jpg',
  '/assets/textures/grass/grass_ground_albedo_512.webp',
  '/assets/textures/grass/grass_ground_normal_512.webp',
  '/assets/textures/grass/grass_ground_roughness_512.webp',
]);

/** Pilot models: the five TASK-019 plaza props. */
export const PILOT_MODEL_SOURCES: ReadonlySet<string> = new Set([
  '/assets/models/props/bench.glb',
  '/assets/models/props/circular-flower-bed.glb',
  '/assets/models/props/park-lamp-post.glb',
  '/assets/models/props/park-seesaw.glb',
  '/assets/models/props/park-swing-set.glb',
]);

export function isCompressedAssetPilotRequested(search: string): boolean {
  return new URLSearchParams(search).get('ktx2') !== '0';
}

let pilotEnabled =
  typeof window === 'undefined' || isCompressedAssetPilotRequested(window.location.search);

export function isCompressedAssetPilotEnabled(): boolean {
  return pilotEnabled;
}

/** Test hook; the app reads the URL once at module load. */
export function setCompressedAssetPilotEnabled(enabled: boolean): void {
  pilotEnabled = enabled;
}

/** The URL a loader should fetch for a texture source path. */
export function runtimeTextureUrl(source: string): string {
  if (!pilotEnabled || !PILOT_TEXTURE_SOURCES.has(source)) return source;
  return (
    OPTIMIZED_ROOT +
    'textures/' +
    source.slice(TEXTURE_ROOT.length).replace(/\.(webp|jpg|jpeg|png)$/, '.ktx2')
  );
}

/** The URL a loader should fetch for a GLB source path. */
export function runtimeModelUrl(source: string): string {
  if (!pilotEnabled || !PILOT_MODEL_SOURCES.has(source)) return source;
  return OPTIMIZED_ROOT + 'models/' + source.slice(MODEL_ROOT.length);
}

export function isKtx2Url(url: string): boolean {
  return url.endsWith('.ktx2');
}

/**
 * Loader extension for R3F `useLoader(KTX2Loader, …)`. R3F keeps one loader
 * instance per class, so the transcoder worker pool is shared.
 */
export function ktx2LoaderExtension(gl: THREE.WebGLRenderer): (loader: KTX2Loader) => void {
  return (loader) => {
    loader.setTranscoderPath(BASIS_TRANSCODER_PATH);
    loader.detectSupport(gl);
  };
}
