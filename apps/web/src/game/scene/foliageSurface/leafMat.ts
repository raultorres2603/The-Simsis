/**
 * A mat of leaves for everything that is a mass of foliage: hedges, shrubs, tree crowns
 * (TASK-083).
 *
 * The photograph the game ships has six loose leaves on a transparent sheet. Stretched over a ball
 * it looks like a cabbage. Here the same six leaves are laid over each other by the hundred, the
 * lower ones in the shade of the upper ones, and every leaf leans its own way. It is made once for
 * each visit, in a worker, from a file that the plaza already downloads.
 */
import { DataTexture, LinearFilter, LinearMipmapLinearFilter, RepeatWrapping } from 'three';
import { ASSET_ENTRIES } from '../../loaders/assetManifest';
import { LEAF_MAT_MEAN, LEAF_MAT_SIDE as SIDE } from './leafMatSize';
import type { LeafMatAnswer } from './leafMatWorker';

/** Even grey leaning nowhere, in the size of the finished mat: storage on the GPU cannot grow. */
function plainMat(): Uint8Array {
  const pixels = new Uint8Array(SIDE * SIDE * 4).fill(Math.round(LEAF_MAT_MEAN * 255));
  for (let index = 3; index < pixels.length; index += 4) pixels[index] = 255;
  return pixels;
}

let shared: DataTexture | null = null;
const arrivals = new Set<(mat: DataTexture) => void>();

/**
 * Calls back when the leaves replace the plain mat. WebGPU only looks at the textures of a still
 * object on its first draw, so its renderer has to upload them itself. Returns the way to stop.
 */
export function onLeafMatArrival(listener: (mat: DataTexture) => void): () => void {
  arrivals.add(listener);
  return () => arrivals.delete(listener);
}

/**
 * The mat every foliage surface reads, for the whole visit. It is plain until the sheet has been
 * read, and stays so if it cannot be.
 */
export function leafMatTexture(): DataTexture {
  if (shared) return shared;
  const texture = new DataTexture(plainMat(), SIDE, SIDE);
  texture.wrapS = RepeatWrapping;
  texture.wrapT = RepeatWrapping;
  texture.magFilter = LinearFilter;
  texture.minFilter = LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.needsUpdate = true;
  shared = texture;
  if (typeof Worker === 'undefined') return texture;

  const worker = new Worker(new URL('./leafMatWorker.ts', import.meta.url), { type: 'module' });
  worker.onerror = () => worker.terminate();
  worker.onmessage = ({ data: mat }: MessageEvent<LeafMatAnswer>) => {
    worker.terminate();
    if (!mat) return;
    texture.image.data = mat;
    texture.needsUpdate = true;
    for (const listener of arrivals) listener(texture);
  };
  worker.postMessage(new URL(ASSET_ENTRIES.foliage.variants['512']!.albedo, location.href).href);
  return texture;
}
