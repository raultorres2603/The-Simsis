import * as THREE from 'three';
import {
  ASSET_ENTRIES,
  resolutionForTextureScale,
  selectTextureVariant,
  type PBRTextureVariant,
  type TextureAsset,
  type TextureResolution,
} from '../../loaders/assetManifest';
import type { MaterialQuality } from '../../settings/GraphicsConfig';

/**
 * Photographic floors of the shopping center (TASK-044) and lawn of every garden bed (TASK-083).
 *
 * The mall is built from procedural canvas textures, which stay as the instant first look and the
 * fallback. On Medium, High and Ultra this module loads the CC0 Poly Haven marble (concourse) and
 * oak plank (café and shop) sets at the resolution the tier asks for (512 / 1K / 2K) and swaps them
 * onto the two floor materials in place, so nothing re-renders in React and a failed or slow
 * download simply leaves the procedural floor visible. Low (`basic`) never loads any file.
 */

/** Metres covered by one repeat of the marble texture (the slabs read ~1.2 m across). */
export const MARBLE_TILE_METRES = 3;
/** UV repeats of the oak planks over the 0..1 UVs of the café and shop floor planes. */
export const OAK_REPEAT: readonly [number, number] = [4, 3];

/** Metres covered by one repeat of the lawn; garden beds have their UVs in metres. */
export const LAWN_TILE_METRES = 1.7;

export interface MallPhotoFloors {
  readonly tileFloor: THREE.Material;
  readonly plankFloor: THREE.Material;
  readonly slots: { readonly lawn: THREE.Material };
}

export interface MallPhotoOptions {
  readonly quality: MaterialQuality;
  readonly anisotropy: number;
  readonly textureScale: number;
  /** Injectable for tests; defaults to a THREE.TextureLoader. */
  readonly load?: (url: string) => Promise<THREE.Texture>;
  readonly marble?: TextureAsset;
  readonly oak?: TextureAsset;
}

type Maps = { albedo: THREE.Texture; normal: THREE.Texture; roughness: THREE.Texture };

function defaultLoad(url: string): Promise<THREE.Texture> {
  const loader = new THREE.TextureLoader();
  return new Promise((resolve, reject) => loader.load(url, resolve, undefined, reject));
}

function configure(
  maps: Maps,
  repeat: readonly [number, number],
  anisotropy: number,
): readonly THREE.Texture[] {
  const list: [THREE.Texture, THREE.ColorSpace][] = [
    [maps.albedo, THREE.SRGBColorSpace],
    [maps.normal, THREE.NoColorSpace],
    [maps.roughness, THREE.NoColorSpace],
  ];
  for (const [texture, colorSpace] of list) {
    texture.colorSpace = colorSpace;
    texture.wrapS = THREE.RepeatWrapping;
    texture.wrapT = THREE.RepeatWrapping;
    texture.repeat.set(repeat[0], repeat[1]);
    texture.anisotropy = anisotropy;
    texture.needsUpdate = true;
  }
  return list.map(([texture]) => texture);
}

async function loadMaps(
  variant: PBRTextureVariant,
  load: (url: string) => Promise<THREE.Texture>,
): Promise<Maps> {
  const [albedo, normal, roughness] = await Promise.all([
    load(variant.albedo),
    load(variant.normal),
    load(variant.roughness),
  ]);
  return { albedo, normal, roughness };
}

/** A material and the photograph that takes the place of its drawing. */
interface PhotoSurface {
  readonly material: THREE.Material;
  readonly asset: TextureAsset;
  readonly resolution: TextureResolution;
  readonly repeat: readonly [number, number];
  readonly roughness: number;
  readonly normalScale: number;
  readonly color: string;
  /** Over 1 for a photograph that is darker than the real thing. */
  readonly brightness?: number;
}

function applyMaps(surface: PhotoSurface, maps: Maps): void {
  const standard = surface.material as THREE.MeshStandardMaterial;
  standard.map = maps.albedo;
  standard.normalMap = maps.normal;
  standard.normalScale.set(surface.normalScale, surface.normalScale);
  standard.roughnessMap = maps.roughness;
  standard.roughness = surface.roughness;
  standard.color.set(surface.color).multiplyScalar(surface.brightness ?? 1);
  standard.needsUpdate = true;
}

/**
 * Loads each photograph and swaps it in. The function it returns cancels what is pending and frees
 * every texture it created; it must run before the materials are disposed, which it never does.
 */
function swapPhotos(
  surfaces: readonly PhotoSurface[],
  { anisotropy, load = defaultLoad }: Pick<MallPhotoOptions, 'anisotropy' | 'load'>,
): () => void {
  const owned: THREE.Texture[] = [];
  let cancelled = false;
  for (const surface of surfaces) {
    void loadMaps(selectTextureVariant(surface.asset, surface.resolution).variant, load)
      .then((maps) => {
        const textures = configure(maps, surface.repeat, anisotropy);
        if (cancelled) {
          for (const texture of textures) texture.dispose();
          return;
        }
        owned.push(...textures);
        applyMaps(surface, maps);
      })
      .catch(() => undefined);
  }
  return () => {
    cancelled = true;
    for (const texture of owned) texture.dispose();
    owned.length = 0;
  };
}

/** The grass of the plaza. The smallest set is already finer than the closest zoom can show. */
function lawnSurface(lawn: THREE.Material): PhotoSurface {
  return {
    material: lawn,
    asset: ASSET_ENTRIES.grass,
    resolution: '512',
    repeat: [1 / LAWN_TILE_METRES, 1 / LAWN_TILE_METRES],
    roughness: 1,
    normalScale: 1,
    color: '#bdf79c',
    brightness: 1.45,
  };
}

/** Swaps in the photographic floors and lawn of a mall floor; see `swapPhotos` for the disposer. */
export function applyMallPhotoTextures(
  floors: MallPhotoFloors,
  options: MallPhotoOptions,
): () => void {
  if (options.quality === 'basic') return () => undefined;
  const resolution = resolutionForTextureScale(options.textureScale);
  const physical = options.quality === 'physical';
  const marbleRepeat = 1 / MARBLE_TILE_METRES;
  return swapPhotos(
    [
      {
        material: floors.tileFloor,
        asset: options.marble ?? ASSET_ENTRIES.mallMarble,
        resolution,
        repeat: [marbleRepeat, marbleRepeat],
        roughness: physical ? 0.55 : 0.8,
        normalScale: physical ? 0.5 : 0.6,
        color: '#ffffff',
      },
      {
        material: floors.plankFloor,
        asset: options.oak ?? ASSET_ENTRIES.mallOak,
        resolution,
        repeat: OAK_REPEAT,
        roughness: physical ? 0.6 : 0.85,
        normalScale: 0.5,
        color: '#ffffff',
      },
      lawnSurface(floors.slots.lawn),
    ],
    options,
  );
}

/** Only the lawn, for the beds of the street. */
export function applyLawnPhoto(
  lawn: THREE.Material,
  options: Pick<MallPhotoOptions, 'quality' | 'anisotropy' | 'load'>,
): () => void {
  return options.quality === 'basic' ? () => undefined : swapPhotos([lawnSurface(lawn)], options);
}
