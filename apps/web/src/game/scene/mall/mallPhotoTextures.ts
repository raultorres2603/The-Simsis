import * as THREE from 'three';
import {
  ASSET_ENTRIES,
  resolutionForTextureScale,
  selectTextureVariant,
  type PBRTextureVariant,
  type TextureAsset,
} from '../../loaders/assetManifest';
import type { MaterialQuality } from '../../settings/GraphicsConfig';

/**
 * Photographic floors of the shopping center (TASK-044).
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

export interface MallPhotoFloors {
  readonly tileFloor: THREE.Material;
  readonly plankFloor: THREE.Material;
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

function applyMaps(
  material: THREE.Material,
  maps: Maps,
  values: { roughness: number; normalScale: number },
): void {
  const standard = material as THREE.MeshStandardMaterial;
  standard.map = maps.albedo;
  standard.normalMap = maps.normal;
  standard.normalScale.set(values.normalScale, values.normalScale);
  standard.roughnessMap = maps.roughness;
  standard.roughness = values.roughness;
  standard.color.set('#ffffff');
  standard.needsUpdate = true;
}

/**
 * Starts loading the photographic floors and returns a disposer that cancels pending work and
 * frees every texture it created. The disposer must run before the floor materials are disposed;
 * it never disposes the materials themselves.
 */
export function applyMallPhotoTextures(
  floors: MallPhotoFloors,
  options: MallPhotoOptions,
): () => void {
  if (options.quality === 'basic') return () => undefined;

  const load = options.load ?? defaultLoad;
  const resolution = resolutionForTextureScale(options.textureScale);
  const marble = selectTextureVariant(options.marble ?? ASSET_ENTRIES.mallMarble, resolution);
  const oak = selectTextureVariant(options.oak ?? ASSET_ENTRIES.mallOak, resolution);
  const physical = options.quality === 'physical';
  const owned: THREE.Texture[] = [];
  let cancelled = false;

  const keep = (textures: readonly THREE.Texture[]): void => {
    if (cancelled) {
      for (const texture of textures) texture.dispose();
    } else {
      owned.push(...textures);
    }
  };

  const marbleRepeat = 1 / MARBLE_TILE_METRES;
  void loadMaps(marble.variant, load)
    .then((maps) => {
      const textures = configure(maps, [marbleRepeat, marbleRepeat], options.anisotropy);
      keep(textures);
      if (cancelled) return;
      applyMaps(floors.tileFloor, maps, {
        roughness: physical ? 0.55 : 0.8,
        normalScale: physical ? 0.5 : 0.6,
      });
    })
    .catch(() => undefined);

  void loadMaps(oak.variant, load)
    .then((maps) => {
      const textures = configure(maps, OAK_REPEAT, options.anisotropy);
      keep(textures);
      if (cancelled) return;
      applyMaps(floors.plankFloor, maps, {
        roughness: physical ? 0.6 : 0.85,
        normalScale: 0.5,
      });
    })
    .catch(() => undefined);

  return () => {
    cancelled = true;
    for (const texture of owned) texture.dispose();
    owned.length = 0;
  };
}
