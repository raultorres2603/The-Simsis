import * as THREE from 'three';

/**
 * The pictures of the veil (TASK-094): patches of light that run into each other, as something out
 * of focus.
 */

export const VEIL_PATCHES = 16;

/** How light a patch is, always the same. */
function patchShade(column: number, row: number): number {
  const hash = (Math.imul(column + 911, 73856093) ^ Math.imul(row + 357, 19349663)) >>> 0;
  return 0.89 + ((hash % 97) / 97) * 0.11;
}

function softTexture(width: number, height: number, shadeAt: typeof patchShade): THREE.DataTexture {
  const data = new Uint8Array(width * height * 4).fill(255);
  for (let index = 0; index < width * height; index += 1) {
    const shade = shadeAt(index % width, Math.floor(index / width));
    data.fill(Math.round(shade * 255), index * 4, index * 4 + 3);
  }
  const texture = new THREE.DataTexture(data, width, height);
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearFilter;
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.needsUpdate = true;
  return texture;
}

const made = new Map<string, THREE.DataTexture>();

function kept(key: string, make: () => THREE.DataTexture): THREE.DataTexture {
  const texture = made.get(key) ?? make();
  made.set(key, texture);
  return texture;
}

/** One for all, and it is never freed. It repeats every `VEIL_PATCHES` patches. */
export const veilPicture = (): THREE.DataTexture =>
  kept('body', () => softTexture(VEIL_PATCHES, VEIL_PATCHES, patchShade));

/** Where a zone is in a capsule of the simple figure, from its bottom to its top. */
export type CapsuleBand = readonly [from: number, to: number];

const CAPSULE_ROWS = 24;

/**
 * The same for the simple figure of who is far or of the lowest graphics: only the bands have
 * patches.
 */
export const capsulePicture = (bands: readonly CapsuleBand[]): THREE.DataTexture =>
  kept(JSON.stringify(bands), () =>
    softTexture(VEIL_PATCHES, CAPSULE_ROWS, (column, row) => {
      const height = (row + 0.5) / CAPSULE_ROWS;
      const isIn = bands.some(([from, to]) => height > from && height < to);
      return isIn ? patchShade(column, row) - 0.1 : 1;
    }),
  );
