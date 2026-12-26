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

export function createPavementTextures(size = 512, anisotropy = 8, seed = 7): SurfaceTextures {
  return buildSurfaceTextures(size, anisotropy, 3.2, createPavementSampler(seed, size));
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

/** Turns differences of height between texels into slopes. */
const WATER_STEEPNESS = 5;

/** Height of the waves at a point of the tile, both from 0 to 1. */
function waterHeight(u: number, v: number): number {
  let wave = 0;
  for (const [kx, ky, amplitude, phase] of WATER_WAVES) {
    wave += Math.sin((u * kx + v * ky) * Math.PI * 2 + phase) * amplitude;
  }
  // Choppy crests: sharpen the positive lobes a little, keep troughs soft.
  return 0.5 + wave + Math.max(0, wave) * wave * 0.6;
}

/** How far down the bottom is for the net of light, in tiles per unit of slope. */
const CAUSTIC_THROW = 0.0052;
/** Rays along each side of a texel. */
const CAUSTIC_RAYS = 2;
/** Light on the bottom of still water, which leaves room for four times as much. */
const CAUSTIC_MEAN = 0.25;

/**
 * The net of light that waves throw on the bottom of a pool (TASK-083): rays fall straight on the
 * surface, bend with its slope, and every texel of the bottom counts what lands on it. The result
 * is from 0 to 1 with a mean near a quarter, and tiles like the waves do.
 */
export function waterCaustics(height: Float32Array, size: number): Float32Array {
  const landed = new Float32Array(size * size);
  const reach = CAUSTIC_THROW * size * size;
  const wrap = (texel: number) => positiveModulo(texel, size);
  const at = (x: number, y: number) => height[wrap(y) * size + wrap(x)]!;
  const land = (x: number, y: number, light: number) => {
    const column = Math.floor(x);
    const row = Math.floor(y);
    const right = x - column;
    const down = y - row;
    const [left, top] = [wrap(column), wrap(row) * size];
    const [nextLeft, nextTop] = [wrap(column + 1), wrap(row + 1) * size];
    landed[top + left]! += light * (1 - right) * (1 - down);
    landed[top + nextLeft]! += light * right * (1 - down);
    landed[nextTop + left]! += light * (1 - right) * down;
    landed[nextTop + nextLeft]! += light * right * down;
  };
  const perRay = CAUSTIC_MEAN / CAUSTIC_RAYS ** 2;
  for (let row = 0; row < size; row += 1) {
    for (let column = 0; column < size; column += 1) {
      const here = at(column, row);
      const slopeX = at(column + 1, row) - here;
      const slopeY = at(column, row + 1) - here;
      const bendX = at(column + 2, row) - at(column + 1, row) - slopeX;
      const bendY = at(column, row + 2) - at(column, row + 1) - slopeY;
      for (let ray = 0; ray < CAUSTIC_RAYS ** 2; ray += 1) {
        const right = (ray % CAUSTIC_RAYS) / CAUSTIC_RAYS;
        const down = Math.floor(ray / CAUSTIC_RAYS) / CAUSTIC_RAYS;
        land(
          column + right + (slopeX + bendX * right) * reach,
          row + down + (slopeY + bendY * down) * reach,
          perRay,
        );
      }
    }
  }
  return landed.map(clamp01);
}

/** Tileable waves for every pool: the normal in the colour, the light on the bottom in the alpha. */
export function createWaterTexture(size = 256, anisotropy = 4): THREE.DataTexture {
  const height = new Float32Array(size * size);
  for (let index = 0; index < height.length; index += 1) {
    height[index] = waterHeight((index % size) / size, Math.floor(index / size) / size);
  }
  const caustics = waterCaustics(height, size);
  const pixels = new Uint8Array(size * size * 4);
  const at = (x: number, y: number) =>
    height[positiveModulo(y, size) * size + positiveModulo(x, size)]!;
  for (let index = 0; index < height.length; index += 1) {
    const x = index % size;
    const y = Math.floor(index / size);
    const dx = (at(x - 1, y) - at(x + 1, y)) * WATER_STEEPNESS;
    const dy = (at(x, y - 1) - at(x, y + 1)) * WATER_STEEPNESS;
    const length = Math.hypot(dx, dy, 1);
    pixels.set(
      [dx / length / 2 + 0.5, dy / length / 2 + 0.5, 1 / length / 2 + 0.5, caustics[index]!].map(
        toByte,
      ),
      index * 4,
    );
  }
  const texture = new THREE.DataTexture(pixels, size, size);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.anisotropy = anisotropy;
  texture.repeat.set(2, 2);
  texture.needsUpdate = true;
  return texture;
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
