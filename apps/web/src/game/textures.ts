import { useEffect, useMemo } from 'react';
import * as THREE from 'three';

/**
 * Procedural surface maps. The authored grass set comes from the asset
 * pipeline; everything else in the plaza is generated here so the scene can
 * show albedo, normal, and roughness detail without shipping extra downloads.
 */
export interface SurfaceTextures {
  readonly map: THREE.Texture;
  readonly normalMap: THREE.Texture;
  readonly roughnessMap: THREE.Texture;
  dispose(): void;
}

export type SurfaceKind = 'plaster' | 'shingle' | 'stone';

function createCanvas(size: number): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  return canvas;
}

function mulberry32(seed: number): () => number {
  let value = seed;
  return () => {
    value |= 0;
    value = (value + 0x6d2b79f5) | 0;
    let result = Math.imul(value ^ (value >>> 15), 1 | value);
    result = (result + Math.imul(result ^ (result >>> 7), 61 | result)) ^ result;
    return ((result ^ (result >>> 14)) >>> 0) / 4294967296;
  };
}

/** Small deterministic hash so per-pixel grain ignores render order. */
function hash2(x: number, y: number, seed: number): number {
  let value = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(seed, 2246822519);
  value = Math.imul(value ^ (value >>> 13), 1274126177);
  return ((value ^ (value >>> 16)) >>> 0) / 4294967296;
}

function positiveModulo(value: number, modulo: number): number {
  return ((value % modulo) + modulo) % modulo;
}

function smoothstep(value: number): number {
  return value * value * (3 - 2 * value);
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

/** Tileable value noise, used for stains and large-scale color variation. */
function valueNoise(x: number, y: number, size: number, cells: number, seed: number): number {
  const scaledX = (x / size) * cells;
  const scaledY = (y / size) * cells;
  const cellX = Math.floor(scaledX);
  const cellY = Math.floor(scaledY);
  const localX = smoothstep(scaledX - cellX);
  const localY = smoothstep(scaledY - cellY);
  const wrapX = positiveModulo(cellX, cells);
  const wrapY = positiveModulo(cellY, cells);
  const nextX = positiveModulo(cellX + 1, cells);
  const nextY = positiveModulo(cellY + 1, cells);

  const top = lerp(hash2(wrapX, wrapY, seed), hash2(nextX, wrapY, seed), localX);
  const bottom = lerp(hash2(wrapX, nextY, seed), hash2(nextX, nextY, seed), localX);
  return lerp(top, bottom, localY);
}

interface SurfaceSample {
  readonly red: number;
  readonly green: number;
  readonly blue: number;
  readonly height: number;
  readonly roughness: number;
}

type SurfaceSampler = (x: number, y: number) => SurfaceSample;

function clamp01(value: number): number {
  return Math.min(1, Math.max(0, value));
}

function toByte(value: number): number {
  return Math.round(clamp01(value) * 255);
}

function createColorTexture(canvas: HTMLCanvasElement, anisotropy: number): THREE.CanvasTexture {
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.anisotropy = anisotropy;
  return texture;
}

function createLinearTexture(canvas: HTMLCanvasElement, anisotropy: number): THREE.CanvasTexture {
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.NoColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.anisotropy = anisotropy;
  return texture;
}

function heightToNormalCanvas(
  height: Float32Array,
  size: number,
  strength: number,
): HTMLCanvasElement {
  const canvas = createCanvas(size);
  const context = canvas.getContext('2d');
  if (!context) throw new Error('2D canvas is not available');

  const image = context.createImageData(size, size);
  const sample = (x: number, y: number): number => {
    const wrappedX = positiveModulo(x, size);
    const wrappedY = positiveModulo(y, size);
    return height[wrappedY * size + wrappedX] ?? 0.5;
  };

  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const dx = (sample(x - 1, y) - sample(x + 1, y)) * strength;
      const dy = (sample(x, y - 1) - sample(x, y + 1)) * strength;
      const length = Math.sqrt(dx * dx + dy * dy + 1);
      const offset = (y * size + x) * 4;
      image.data[offset] = toByte(dx / length / 2 + 0.5);
      image.data[offset + 1] = toByte(dy / length / 2 + 0.5);
      image.data[offset + 2] = toByte(1 / length / 2 + 0.5);
      image.data[offset + 3] = 255;
    }
  }

  context.putImageData(image, 0, 0);
  return canvas;
}

function buildSurfaceTextures(
  size: number,
  anisotropy: number,
  normalStrength: number,
  sampler: SurfaceSampler,
): SurfaceTextures {
  const albedoCanvas = createCanvas(size);
  const roughnessCanvas = createCanvas(size);
  const albedoContext = albedoCanvas.getContext('2d');
  const roughnessContext = roughnessCanvas.getContext('2d');
  if (!albedoContext || !roughnessContext) throw new Error('2D canvas is not available');

  const albedo = albedoContext.createImageData(size, size);
  const roughness = roughnessContext.createImageData(size, size);
  const height = new Float32Array(size * size);

  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const index = y * size + x;
      const sample = sampler(x, y);
      height[index] = sample.height;

      const offset = index * 4;
      albedo.data[offset] = toByte(sample.red);
      albedo.data[offset + 1] = toByte(sample.green);
      albedo.data[offset + 2] = toByte(sample.blue);
      albedo.data[offset + 3] = 255;
      roughness.data[offset] = toByte(sample.roughness);
      roughness.data[offset + 1] = toByte(sample.roughness);
      roughness.data[offset + 2] = toByte(sample.roughness);
      roughness.data[offset + 3] = 255;
    }
  }

  albedoContext.putImageData(albedo, 0, 0);
  roughnessContext.putImageData(roughness, 0, 0);

  const map = createColorTexture(albedoCanvas, anisotropy);
  const normalMap = createLinearTexture(
    heightToNormalCanvas(height, size, normalStrength),
    anisotropy,
  );
  const roughnessMap = createLinearTexture(roughnessCanvas, anisotropy);

  return {
    map,
    normalMap,
    roughnessMap,
    dispose() {
      map.dispose();
      normalMap.dispose();
      roughnessMap.dispose();
    },
  };
}

function createPavementSampler(seed: number, size: number): SurfaceSampler {
  const brickWidth = size / 8;
  const brickHeight = size / 16;
  const mortar = Math.max(2, Math.round(size / 128));

  return (x, y) => {
    const row = Math.floor(y / brickHeight);
    const offset = (row % 2) * (brickWidth / 2);
    const shiftedX = x + offset;
    const column = Math.floor(shiftedX / brickWidth);
    const localX = positiveModulo(shiftedX, brickWidth);
    const localY = positiveModulo(y, brickHeight);
    const edge = Math.min(localX, brickWidth - localX, localY, brickHeight - localY);
    const brickHash = hash2(column, row, seed);
    const grain = hash2(x, y, seed + 1) - 0.5;
    const stain = valueNoise(x, y, size, 4, seed + 2);

    if (edge < mortar) {
      const mortarTone = 0.56 + grain * 0.04;
      return {
        red: mortarTone * 0.92,
        green: mortarTone * 0.85,
        blue: mortarTone * 0.73,
        height: 0.12 + grain * 0.02,
        roughness: 0.94 + grain * 0.04,
      };
    }

    const bevel = clamp01((edge - mortar) / 3);
    const tone = (brickHash - 0.5) * 0.085 + grain * 0.035 + (stain - 0.5) * 0.05;
    return {
      red: 0.84 + tone,
      green: 0.76 + tone,
      blue: 0.65 + tone * 0.9,
      height: 0.54 + bevel * 0.26 + grain * 0.012,
      roughness: 0.58 + brickHash * 0.18 + (stain - 0.5) * 0.08,
    };
  };
}

function createPlasterSampler(seed: number, size: number): SurfaceSampler {
  return (x, y) => {
    const stain = valueNoise(x, y, size, 3, seed);
    const fine = valueNoise(x, y, size, 24, seed + 1);
    const grain = hash2(x, y, seed + 2) - 0.5;
    const tone = 0.95 + (stain - 0.5) * 0.07 + (fine - 0.5) * 0.03 + grain * 0.025;
    return {
      red: tone,
      green: tone * 0.985,
      blue: tone * 0.955,
      height: 0.5 + (fine - 0.5) * 0.04 + grain * 0.01,
      roughness: 0.88 + grain * 0.06 + (stain - 0.5) * 0.04,
    };
  };
}

function createShingleSampler(seed: number, size: number): SurfaceSampler {
  const rowHeight = size / 8;
  const tileWidth = size / 6;
  const gap = Math.max(1.5, size / 128);

  return (x, y) => {
    const row = Math.floor(y / rowHeight);
    const offset = (row % 2) * (tileWidth / 2);
    const shiftedX = x + offset;
    const column = Math.floor(shiftedX / tileWidth);
    const localX = positiveModulo(shiftedX, tileWidth);
    const localY = positiveModulo(y, rowHeight);
    const edge = Math.min(localX, tileWidth - localX, localY, rowHeight - localY);
    const tileHash = hash2(column, row, seed);
    const grain = hash2(x, y, seed + 1) - 0.5;

    if (edge < gap) {
      return {
        red: 0.48 + grain * 0.04,
        green: 0.43 + grain * 0.04,
        blue: 0.39 + grain * 0.04,
        height: 0.15,
        roughness: 0.96,
      };
    }

    const bevel = clamp01((edge - gap) / 2.5);
    const tone = 0.78 + (tileHash - 0.5) * 0.1 + grain * 0.03;
    return {
      red: tone,
      green: tone * 0.96,
      blue: tone * 0.9,
      height: 0.52 + bevel * 0.3 + grain * 0.012,
      roughness: 0.68 + tileHash * 0.16 + grain * 0.03,
    };
  };
}

function createStoneSampler(seed: number, size: number): SurfaceSampler {
  return (x, y) => {
    const stain = valueNoise(x, y, size, 5, seed);
    const speckle = hash2(x, y, seed + 1);
    const grain = hash2(x, y, seed + 2) - 0.5;
    const tone = 0.85 + (stain - 0.5) * 0.09 + (speckle > 0.93 ? 0.08 : 0) + grain * 0.035;
    return {
      red: tone,
      green: tone * 0.97,
      blue: tone * 0.91,
      height: 0.5 + (stain - 0.5) * 0.03 + grain * 0.02,
      roughness: 0.78 + speckle * 0.12 + (stain - 0.5) * 0.05,
    };
  };
}

export function createPavementTextures(size = 512, anisotropy = 8, seed = 7): SurfaceTextures {
  return buildSurfaceTextures(size, anisotropy, 3.2, createPavementSampler(seed, size));
}

export function createPlasterTextures(size = 256, anisotropy = 8, seed = 11): SurfaceTextures {
  return buildSurfaceTextures(size, anisotropy, 1.4, createPlasterSampler(seed, size));
}

export function createShingleTextures(size = 256, anisotropy = 8, seed = 13): SurfaceTextures {
  return buildSurfaceTextures(size, anisotropy, 3, createShingleSampler(seed, size));
}

export function createStoneTextures(size = 256, anisotropy = 8, seed = 17): SurfaceTextures {
  return buildSurfaceTextures(size, anisotropy, 1.8, createStoneSampler(seed, size));
}

export function createSurfaceTextures(
  kind: SurfaceKind,
  seed: number,
  size = 256,
  anisotropy = 8,
): SurfaceTextures {
  if (kind === 'shingle') return createShingleTextures(size, anisotropy, seed);
  if (kind === 'stone') return createStoneTextures(size, anisotropy, seed);
  return createPlasterTextures(size, anisotropy, seed);
}

/**
 * Integer wave vectors (cycles per tile) so the height field tiles exactly.
 * Mixed directions and 2-14 cycles read as choppy water once two layers at
 * different scale and direction are blended in the shader (TASK-039).
 */
const WATER_WAVES: ReadonlyArray<readonly [number, number, number, number]> = [
  // kx, ky, amplitude, phase
  [2, 1, 0.34, 0.4],
  [-3, 2, 0.28, 1.9],
  [4, 3, 0.2, 3.3],
  [-5, 4, 0.16, 0.9],
  [7, -2, 0.12, 2.6],
  [6, 8, 0.09, 4.4],
  [-9, 5, 0.07, 5.2],
  [11, 7, 0.05, 1.3],
  [-13, 9, 0.04, 3.9],
];

/** Tileable ripple normal for the fountain water. */
export function createWaterNormalTexture(size = 256, anisotropy = 4): THREE.Texture {
  const height = new Float32Array(size * size);
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const u = x / size;
      const v = y / size;
      let wave = 0;
      for (const [kx, ky, amplitude, phase] of WATER_WAVES) {
        wave += Math.sin((u * kx + v * ky) * Math.PI * 2 + phase) * amplitude;
      }
      // Choppy crests: sharpen the positive lobes a little, keep troughs soft.
      height[y * size + x] = 0.5 + wave + Math.max(0, wave) * wave * 0.6;
    }
  }

  const texture = createLinearTexture(heightToNormalCanvas(height, size, 5), anisotropy);
  texture.repeat.set(2, 2);
  return texture;
}

export interface SurfaceMaterialOptions {
  envMapIntensity?: number;
  normalScale?: number;
  metalness?: number;
  repeat?: number;
  flatShading?: boolean;
}

/**
 * Builds a MeshStandardMaterial from a procedural surface set. The maps are
 * shared by every surface that uses the same material, so a building only pays
 * for one wall and one roof set. Roughness comes from the map (`roughness = 1`).
 */
export function useSurfaceMaterial(
  kind: SurfaceKind,
  seed: number,
  color: THREE.ColorRepresentation,
  options: SurfaceMaterialOptions = {},
): THREE.MeshStandardMaterial {
  const envMapIntensity = options.envMapIntensity ?? 0.45;
  const normalScale = options.normalScale ?? 1;
  const metalness = options.metalness ?? 0;
  const repeat = options.repeat ?? 2;
  const flatShading = options.flatShading ?? false;
  const textures = useMemo(() => createSurfaceTextures(kind, seed), [kind, seed]);

  const material = useMemo(() => {
    const scale = new THREE.Vector2(normalScale, normalScale);
    const roughnessMap = textures.roughnessMap;
    roughnessMap.repeat.set(repeat, repeat);
    textures.map.repeat.set(repeat, repeat);
    textures.normalMap.repeat.set(repeat, repeat);
    return new THREE.MeshStandardMaterial({
      color,
      map: textures.map,
      normalMap: textures.normalMap,
      normalScale: scale,
      roughnessMap,
      roughness: 1,
      metalness,
      envMapIntensity,
      flatShading,
    });
  }, [color, envMapIntensity, flatShading, metalness, normalScale, repeat, textures]);

  useEffect(
    () => () => {
      material.dispose();
      textures.dispose();
    },
    [material, textures],
  );

  return material;
}

export function createGrassTexture(): THREE.Texture {
  const size = 256;
  const canvas = createCanvas(size);
  const context = canvas.getContext('2d');
  if (!context) throw new Error('2D canvas is not available');

  const random = mulberry32(21);
  context.fillStyle = '#8cb873';
  context.fillRect(0, 0, size, size);

  const colors = ['#7fa968', '#98c67e', '#74a05e', '#a5cf8c', '#6c9858'];
  for (let index = 0; index < 3200; index += 1) {
    context.fillStyle = colors[Math.floor(random() * colors.length)] ?? '#8cb873';
    const x = random() * size;
    const y = random() * size;
    context.fillRect(x, y, 1 + random() * 2, 1 + random() * 3);
  }

  context.globalAlpha = 0.12;
  context.fillStyle = '#f7e5a5';
  for (let index = 0; index < 80; index += 1) {
    context.beginPath();
    context.arc(random() * size, random() * size, 1 + random() * 2, 0, Math.PI * 2);
    context.fill();
  }
  context.globalAlpha = 1;

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(20, 20);
  texture.anisotropy = 4;
  return texture;
}
