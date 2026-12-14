import * as THREE from 'three';

/**
 * Small tiling surface maps for worn items, drawn into `DataTexture`s so they work without a
 * canvas (and in node tests). Each map is built once and shared by every character.
 *
 * - weave: a twill thread pattern for cloth normals
 * - grain: a pebbled leather normal
 * - cloth patterns: smooth, anti-aliased multiply maps with thread-level variation
 */

const NORMAL_SIZE = 64;
const PATTERN_SIZE = 128;

function hash2(x: number, y: number, seed: number): number {
  let h = (Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(seed, 2147483647)) >>> 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177) >>> 0;
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
}

function smooth(t: number): number {
  return t * t * (3 - 2 * t);
}

/** Tileable value noise on a grid of `cells` x `cells`. */
function tileNoise(x: number, y: number, cells: number, seed: number): number {
  const fx = (x / NORMAL_SIZE) * cells;
  const fy = (y / NORMAL_SIZE) * cells;
  const x0 = Math.floor(fx);
  const y0 = Math.floor(fy);
  const tx = smooth(fx - x0);
  const ty = smooth(fy - y0);
  const at = (ix: number, iy: number) =>
    hash2(((ix % cells) + cells) % cells, ((iy % cells) + cells) % cells, seed);
  const top = at(x0, y0) * (1 - tx) + at(x0 + 1, y0) * tx;
  const bottom = at(x0, y0 + 1) * (1 - tx) + at(x0 + 1, y0 + 1) * tx;
  return top * (1 - ty) + bottom * ty;
}

function normalMapFrom(height: (x: number, y: number) => number, strength: number) {
  const data = new Uint8Array(NORMAL_SIZE * NORMAL_SIZE * 4);
  const wrap = (value: number) => (value + NORMAL_SIZE) % NORMAL_SIZE;
  for (let y = 0; y < NORMAL_SIZE; y += 1) {
    for (let x = 0; x < NORMAL_SIZE; x += 1) {
      const dx = (height(wrap(x + 1), y) - height(wrap(x - 1), y)) * strength;
      const dy = (height(x, wrap(y + 1)) - height(x, wrap(y - 1))) * strength;
      const length = Math.hypot(dx, dy, 1);
      const offset = (y * NORMAL_SIZE + x) * 4;
      data[offset] = ((-dx / length) * 0.5 + 0.5) * 255;
      data[offset + 1] = ((dy / length) * 0.5 + 0.5) * 255;
      data[offset + 2] = ((1 / length) * 0.5 + 0.5) * 255;
      data[offset + 3] = 255;
    }
  }
  const texture = new THREE.DataTexture(data, NORMAL_SIZE, NORMAL_SIZE, THREE.RGBAFormat);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.colorSpace = THREE.NoColorSpace;
  texture.needsUpdate = true;
  return texture;
}

let weave: THREE.DataTexture | null = null;
let grain: THREE.DataTexture | null = null;

/** Twill cloth: diagonal thread ridges with a little irregularity. */
export function getWeaveNormal(): THREE.DataTexture {
  weave ??= normalMapFrom((x, y) => {
    const warp = Math.sin((x / 4) * Math.PI * 2);
    const weft = Math.sin((y / 4) * Math.PI * 2);
    const twill = Math.sin(((x + y) / 8) * Math.PI * 2);
    return warp * weft * 0.5 + twill * 0.35 + tileNoise(x, y, 16, 5) * 0.25;
  }, 1.4);
  return weave;
}

/** Pebbled leather: soft irregular bumps with fine creases. */
export function getGrainNormal(): THREE.DataTexture {
  grain ??= normalMapFrom(
    (x, y) => tileNoise(x, y, 8, 11) * 0.7 + tileNoise(x, y, 16, 23) * 0.3,
    2.4,
  );
  return grain;
}

export type ClothPattern = 'stripes' | 'checker' | 'plaid' | 'dots' | 'splatter';

/** Smooth multiply value for a pattern at texel (x, y) of a 128 px tile, in 0.7 to 1. */
export function clothPatternValue(pattern: ClothPattern, x: number, y: number): number {
  const u = x / PATTERN_SIZE;
  const v = y / PATTERN_SIZE;
  // Thread variation baked into every pattern so flat colour never shows.
  const thread =
    0.965 + 0.035 * Math.sin(x * 1.57) * Math.sin(y * 1.57) + (hash2(x, y, 3) - 0.5) * 0.03;
  let base = 1;
  switch (pattern) {
    case 'stripes': {
      const band = Math.sin(v * Math.PI * 2 * 8);
      base = band > 0.15 ? 1 : 0.8 + 0.2 * smooth(Math.max(0, (band + 1) / 1.15));
      break;
    }
    case 'checker': {
      const a = Math.sin(u * Math.PI * 2 * 8) > 0 ? 1 : 0;
      const b = Math.sin(v * Math.PI * 2 * 8) > 0 ? 1 : 0;
      base = a ^ b ? 0.82 : 1;
      break;
    }
    case 'plaid': {
      const stripeX = 0.5 + 0.5 * Math.cos(u * Math.PI * 2 * 4);
      const stripeY = 0.5 + 0.5 * Math.cos(v * Math.PI * 2 * 4);
      const wide = Math.pow(stripeX, 6) * 0.22 + Math.pow(stripeY, 6) * 0.22;
      const fine =
        (Math.sin(u * Math.PI * 2 * 16) > 0.9 ? 0.07 : 0) +
        (Math.sin(v * Math.PI * 2 * 16) > 0.9 ? 0.07 : 0);
      base = 1 - wide - fine;
      break;
    }
    case 'dots': {
      const cell = 16;
      const dx = (x % cell) - cell / 2 + 0.5;
      const dy = (y % cell) - cell / 2 + 0.5;
      const distance = Math.hypot(dx, dy);
      base = 1 - 0.22 * (1 - smooth(Math.min(1, Math.max(0, (distance - 3) / 2))));
      break;
    }
    case 'splatter': {
      const blob = tileNoise(x * 0.5, y * 0.5, 12, 31);
      const speck = hash2(Math.floor(x / 2), Math.floor(y / 2), 17) > 0.93 ? 0.18 : 0;
      base = 1 - (blob > 0.7 ? 0.2 * smooth((blob - 0.7) / 0.3) : 0) - speck;
      break;
    }
  }
  return Math.max(0.7, Math.min(1, base * thread));
}

const clothTextures = new Map<ClothPattern, THREE.DataTexture>();

/** A smooth tiling multiply map for a pattern; shared and never disposed per character. */
export function getClothPattern(pattern: ClothPattern): THREE.DataTexture {
  const cached = clothTextures.get(pattern);
  if (cached) return cached;
  const data = new Uint8Array(PATTERN_SIZE * PATTERN_SIZE * 4);
  for (let y = 0; y < PATTERN_SIZE; y += 1) {
    for (let x = 0; x < PATTERN_SIZE; x += 1) {
      const value = Math.round(clothPatternValue(pattern, x, y) * 255);
      const offset = (y * PATTERN_SIZE + x) * 4;
      data[offset] = value;
      data[offset + 1] = value;
      data[offset + 2] = value;
      data[offset + 3] = 255;
    }
  }
  const texture = new THREE.DataTexture(data, PATTERN_SIZE, PATTERN_SIZE, THREE.RGBAFormat);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(3, 3);
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.needsUpdate = true;
  clothTextures.set(pattern, texture);
  return texture;
}
