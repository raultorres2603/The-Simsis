import * as THREE from 'three';
import {
  ASSET_ENTRIES,
  resolutionForTextureScale,
  selectTextureVariant,
  type TextureAsset,
} from '../../loaders/assetManifest';
import {
  BOARD_WIDTH,
  boardHeight,
  boardShade,
  patternKey,
  writeNormals,
  type PatternPixels,
  type Rgb,
} from './finishPatterns';

/**
 * The textures of the finishes (TASK-077): photographs, photographs recoloured, and drawings. They
 * arrive after the finish is chosen; until then it shows its plain colour.
 */
export interface FinishMaps {
  readonly map: THREE.Texture;
  readonly normalMap: THREE.Texture | null;
  readonly roughnessMap: THREE.Texture | null;
}

export interface FinishTextureOptions {
  readonly anisotropy: number;
  /** `GraphicsConfig.textureScale`: which set of photographs. */
  readonly textureScale: number;
  /** Pixels across a drawing. A metre of wall never fills more than about 170 on the screen. */
  readonly patternSide: number;
  /** Low is flat-lit: it only needs the colour. */
  readonly relief: boolean;
}

interface PhotoFinish {
  readonly asset: TextureAsset;
  /** Metres covered by the photograph. */
  readonly metres: number;
  /** New colours: what a dark and a light pixel become. */
  readonly recolour?: readonly [dark: Rgb, light: Rgb];
  /** Stood up as this many boards, with a groove between them. */
  readonly boards?: number;
  /** The planks of the photograph run along x: a quarter turn stands them up. */
  readonly turned?: boolean;
}

const { mallMarble, mallOak, homeBrick, homeWalnut, homeHerringbone } = ASSET_ENTRIES;

const PHOTOS: Readonly<Record<string, PhotoFinish>> = {
  'brick/brick-red': { asset: homeBrick, metres: 1.4 },
  'brick/brick-white': {
    asset: homeBrick,
    metres: 1.4,
    recolour: [
      [176, 172, 164],
      [248, 246, 240],
    ],
  },
  'brick/brick-grey': {
    asset: homeBrick,
    metres: 1.4,
    recolour: [
      [58, 60, 64],
      [166, 166, 166],
    ],
  },
  'wall-wood/wood-oak': { asset: mallOak, metres: BOARD_WIDTH * 16, boards: 16, turned: true },
  'wall-wood/wood-walnut': { asset: homeWalnut, metres: BOARD_WIDTH * 14, boards: 14 },
  'parquet/oak': { asset: mallOak, metres: 2.4 },
  'parquet/walnut': { asset: homeWalnut, metres: 1.7 },
  'parquet/herringbone': { asset: homeHerringbone, metres: 3.4 },
  'marble/marble-cream': { asset: mallMarble, metres: 3 },
  'vault/brick-red': { asset: homeBrick, metres: 1.4 },
  'vault/brick-white': {
    asset: homeBrick,
    metres: 1.4,
    recolour: [
      [176, 172, 164],
      [248, 246, 240],
    ],
  },
  'beams/wood-oak': { asset: mallOak, metres: 2.4 },
  'beams/wood-walnut': { asset: homeWalnut, metres: 1.7 },
};

export function hasTexture(kind: string, variant: string): boolean {
  return `${kind}/${variant}` in PHOTOS || patternKey(kind, variant) !== null;
}

function configure(
  texture: THREE.Texture,
  size: readonly [number, number],
  anisotropy: number,
  colour: boolean,
): THREE.Texture {
  texture.colorSpace = colour ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  // The surfaces have their coordinates in metres.
  texture.repeat.set(1 / size[0], 1 / size[1]);
  texture.anisotropy = anisotropy;
  texture.needsUpdate = true;
  return texture;
}

function canvasTexture(pixels: Uint8ClampedArray<ArrayBuffer>, side: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = side;
  canvas.height = side;
  canvas.getContext('2d')?.putImageData(new ImageData(pixels, side, side), 0, 0);
  return new THREE.CanvasTexture(canvas);
}

type Drawn = PatternPixels & {
  readonly key: string;
  readonly side: number;
  readonly size: readonly [number, number];
};

let worker: Worker | null = null;
const waiting = new Map<string, ((drawn: Drawn) => void)[]>();

/** One at a time in a worker, which is started with the first drawing and kept. */
function draw(key: string, side: number): Promise<Drawn> {
  worker ??= new Worker(new URL('./finishWorker.ts', import.meta.url), { type: 'module' });
  worker.onmessage = ({ data }: MessageEvent<Drawn>) => {
    const id = `${data.key}@${data.side}`;
    const done = waiting.get(id) ?? [];
    waiting.delete(id);
    for (const resolve of done) resolve(data);
  };
  return new Promise((resolve) => {
    const id = `${key}@${side}`;
    const queue = waiting.get(id);
    if (queue) {
      queue.push(resolve);
      return;
    }
    waiting.set(id, [resolve]);
    worker!.postMessage({ key, side });
  });
}

function load(url: string): Promise<THREE.Texture> {
  return new Promise((resolve, reject) =>
    new THREE.TextureLoader().load(url, resolve, undefined, reject),
  );
}

/** A photograph with its light and dark in other colours, or stood up as boards. */
function rework(photo: THREE.Texture, { recolour, boards, turned }: PhotoFinish): THREE.Texture {
  const image = photo.image as HTMLImageElement;
  const side = Math.min(1024, image.width);
  const canvas = document.createElement('canvas');
  canvas.width = side;
  canvas.height = side;
  const context = canvas.getContext('2d', { willReadFrequently: true });
  if (!context) return photo;
  if (turned) context.setTransform(0, 1, -1, 0, side, 0);
  context.drawImage(image, 0, 0, side, side);
  const pixels = context.getImageData(0, 0, side, side);
  const { data } = pixels;
  for (let index = 0; index < data.length; index += 4) {
    let colour: Rgb = [data[index]!, data[index + 1]!, data[index + 2]!];
    if (recolour) {
      const light = (colour[0] * 0.3 + colour[1] * 0.59 + colour[2] * 0.11) / 255;
      const t = Math.min(1, Math.max(0, (light - 0.22) / 0.36));
      const [dark, bright] = recolour;
      colour = [
        dark[0] + (bright[0] - dark[0]) * t,
        dark[1] + (bright[1] - dark[1]) * t,
        dark[2] + (bright[2] - dark[2]) * t,
      ];
    }
    const by = boards
      ? boardShade((((index / 4) % side) + 0.5) * ((boards * BOARD_WIDTH) / side))
      : 1;
    data[index] = colour[0] * by;
    data[index + 1] = colour[1] * by;
    data[index + 2] = colour[2] * by;
  }
  context.putImageData(pixels, 0, 0);
  photo.dispose();
  return new THREE.CanvasTexture(canvas);
}

function boardNormals(boards: number): THREE.CanvasTexture {
  const side = 512;
  const step = (boards * BOARD_WIDTH) / side;
  const heights = Float32Array.from({ length: side * side }, (_, index) =>
    boardHeight(((index % side) + 0.5) * step),
  );
  const normal = new Uint8ClampedArray(side * side * 4);
  writeNormals(heights, side, [step, step], 1, normal);
  return canvasTexture(normal, side);
}

async function photoMaps(photo: PhotoFinish, options: FinishTextureOptions): Promise<FinishMaps> {
  const { anisotropy, textureScale, relief } = options;
  const { variant } = selectTextureVariant(photo.asset, resolutionForTextureScale(textureScale));
  const [albedo, normal, roughness] = await Promise.all([
    load(variant.albedo),
    relief && !photo.boards ? load(variant.normal) : null,
    relief && !photo.boards ? load(variant.roughness) : null,
  ]);
  const size = [photo.metres, photo.metres] as const;
  const map = photo.recolour || photo.boards ? rework(albedo, photo) : albedo;
  const normalMap = relief && photo.boards ? boardNormals(photo.boards) : normal;
  return {
    map: configure(map, size, anisotropy, true),
    normalMap: normalMap && configure(normalMap, size, anisotropy, false),
    roughnessMap: roughness && configure(roughness, size, anisotropy, false),
  };
}

/** Rejects when a photograph cannot be downloaded: the finish keeps its plain colour. */
export async function loadFinishMaps(
  kind: string,
  variant: string,
  options: FinishTextureOptions,
): Promise<FinishMaps | null> {
  const photo = PHOTOS[`${kind}/${variant}`];
  if (photo) return photoMaps(photo, options);
  const key = patternKey(kind, variant);
  if (!key) return null;
  const { colour, normal, side, size } = await draw(key, options.patternSide);
  return {
    map: configure(canvasTexture(colour, side), size, options.anisotropy, true),
    normalMap: options.relief
      ? configure(canvasTexture(normal, side), size, options.anisotropy, false)
      : null,
    roughnessMap: null,
  };
}

/** The finishes that share their textures: a gotelé is the same in every colour. */
export function textureKey(kind: string, variant: string): string {
  return patternKey(kind, variant) ?? `${kind}/${variant}`;
}
