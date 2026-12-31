import type { CharacterModel } from '@the-simsis/game-types';
import clothGarments from '../cloth/clothGarments.json' with { type: 'json' };
import wornAssets from './wornAssets.json' with { type: 'json' };

/**
 * TASK-062: the files `scripts/makehuman/pack.mjs` produced, as the runtime sees
 * them. Pure data, no three.js.
 */

/** The MakeHuman base mesh a preset uses. The preset ids stay `remy` and `kate` on the wire. */
export type BodySex = 'male' | 'female';

export function bodySex(model: CharacterModel | undefined): BodySex {
  return model === 'kate' ? 'female' : 'male';
}

export interface WornTexture {
  readonly map: boolean;
  readonly normal: boolean;
  /** The texture's alpha cuts the shape out (hair, lace, frames). */
  readonly cutout: boolean;
  /** Greyscale detail normalised to `TINT_MEAN`: it takes any palette colour. */
  readonly tint: boolean;
  /** Flat colour: the whole item when it has no texture, else its average (the far silhouette). */
  readonly color?: string;
}

export interface WornAsset {
  /** Bodies it was fitted to. Empty: it ships inside the body file. */
  readonly bodies: readonly BodySex[];
  readonly triangles?: number;
  readonly texture: WornTexture;
}

/** Linear mean of every tintable texture; a tint colour is divided by it. Same as in `pack.mjs`. */
export const TINT_MEAN = 0.6;

export const MAKEHUMAN_DIR = '/assets/makehuman';

const ASSETS = wornAssets as unknown as Readonly<Record<string, WornAsset>>;

export function getWornAsset(id: string): WornAsset | undefined {
  return Object.hasOwn(ASSETS, id) ? ASSETS[id] : undefined;
}

export function wornAssetIds(): string[] {
  return Object.keys(ASSETS);
}

export function bodyModelPath(sex: BodySex): string {
  return `${MAKEHUMAN_DIR}/bodies/${sex}.glb`;
}

export function wornModelPath(id: string, sex: BodySex): string {
  return `${MAKEHUMAN_DIR}/worn/${id}.${sex}.glb`;
}

const CLOTH_GARMENTS: ReadonlySet<string> = new Set(clothGarments);

/** What moves as cloth in a garment (TASK-096); null when nothing does. */
export function clothPath(id: string, sex: BodySex): string | null {
  return CLOTH_GARMENTS.has(id) ? `${MAKEHUMAN_DIR}/worn/${id}.${sex}.cloth` : null;
}

export function texturePath(name: string): string {
  return `${MAKEHUMAN_DIR}/textures/${name}.webp`;
}

/** The skin detail texture for a palette tone: the tone itself is the material colour. */
export function skinTextureName(sex: BodySex, skinTone: number): string {
  const detail = skinTone <= 1 ? 'light' : skinTone <= 3 ? 'medium' : 'deep';
  return `skin-${detail}-${sex}`;
}

/** The default outfit inside the body file, by mesh part. */
export function defaultOutfit(sex: BodySex): Readonly<Record<'top' | 'bottom' | 'shoes', string>> {
  return {
    top: 'default-top',
    bottom: sex === 'male' ? 'default-jeans-m' : 'default-jeans-f',
    shoes: 'default-shoes',
  };
}

/** The credits of every item, shipped next to the files. */
export const MAKEHUMAN_CREDITS_PATH = `${MAKEHUMAN_DIR}/ATTRIBUTION.md`;

/** Every file of the pack, as site paths. Used by the asset checks. */
export function makeHumanFilePaths(): string[] {
  const paths = (['male', 'female'] as const).map(bodyModelPath);
  for (const id of wornAssetIds()) {
    const asset = getWornAsset(id)!;
    for (const sex of asset.bodies) {
      paths.push(wornModelPath(id, sex));
      const cloth = clothPath(id, sex);
      if (cloth) paths.push(cloth);
    }
    if (asset.texture.map) paths.push(texturePath(id));
    if (asset.texture.normal) paths.push(texturePath(`${id}.normal`));
  }
  for (const sex of ['male', 'female'] as const) {
    for (const tone of [0, 2, 4]) paths.push(texturePath(skinTextureName(sex, tone)));
  }
  for (const name of EYE_TEXTURES) paths.push(texturePath(name));
  for (const { texture } of PYJAMA) paths.push(texturePath(texture));
  paths.push(texturePath('teeth'), MAKEHUMAN_CREDITS_PATH);
  return paths;
}

/**
 * What everybody sleeps in (TASK-098): the cut of two garments of the pack with a fabric of its own, made by
 * `scripts/makehuman/build-pyjama.mjs`. It is not equipment: nobody buys it, owns it or saves it.
 */
export const PYJAMA = [
  { part: 'top', asset: 'top-1800', texture: 'pyjama-top' },
  { part: 'bottom', asset: 'bottom-1809', texture: 'pyjama-bottom' },
] as const;
/** Of its fabric, for what is folded and for the simple figure. */
export const PYJAMA_COLOR = '#7e9ebe';

/** Iris textures in the order of `EYE_COLORS`. */
export const EYE_TEXTURES = [
  'eye-brown',
  'eye-brownlight',
  'eye-green',
  'eye-bluegreen',
  'eye-blue',
  'eye-lightblue',
  'eye-deepblue',
  'eye-grey',
  'eye-ice',
] as const;
