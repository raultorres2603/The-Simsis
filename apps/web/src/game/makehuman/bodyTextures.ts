import type { AvatarAppearance } from '@the-simsis/game-types';
import type * as THREE from 'three';
import {
  EYE_TEXTURES,
  bodySex,
  defaultOutfit,
  getWornAsset,
  skinTextureName,
  texturePath,
} from './wornCatalog';
import { getTexture } from './wornLoader';

/** Detail textures of the body file's own meshes. A missing one is still loading. */
export interface BodyTextures {
  readonly skin: THREE.Texture | null;
  readonly eyes: THREE.Texture | null;
  readonly lashes: THREE.Texture | null;
  readonly brows: THREE.Texture | null;
  readonly teeth: THREE.Texture | null;
  readonly top: GarmentTextures;
  readonly bottom: GarmentTextures;
  readonly shoes: GarmentTextures;
}

export interface GarmentTextures {
  readonly map: THREE.Texture | null;
  readonly normalMap: THREE.Texture | null;
}

interface BodyTextureNames {
  readonly skin: string;
  readonly eyes: string;
  readonly top: string;
  readonly bottom: string;
  readonly shoes: string;
}

function names(appearance: AvatarAppearance): BodyTextureNames {
  const sex = bodySex(appearance.characterModel);
  const eye = EYE_TEXTURES[appearance.eyeColor ?? 0] ?? EYE_TEXTURES[0];
  return { skin: skinTextureName(sex, appearance.skinTone), eyes: eye, ...defaultOutfit(sex) };
}

export function bodyTexturePaths(appearance: AvatarAppearance): string[] {
  const { skin, eyes, top, bottom, shoes } = names(appearance);
  const paths = [skin, eyes, 'lashes', 'brows', 'teeth'].map(texturePath);
  for (const id of [top, bottom, shoes]) {
    const texture = getWornAsset(id)?.texture;
    if (texture?.map) paths.push(texturePath(id));
    if (texture?.normal) paths.push(texturePath(`${id}.normal`));
  }
  return paths;
}

/** What has loaded so far for this appearance. */
export function readBodyTextures(appearance: AvatarAppearance): BodyTextures {
  const { skin, eyes, top, bottom, shoes } = names(appearance);
  const garment = (id: string): GarmentTextures => ({
    map: getTexture(id),
    normalMap: getTexture(`${id}.normal`),
  });
  return {
    skin: getTexture(skin),
    eyes: getTexture(eyes),
    lashes: getTexture('lashes'),
    brows: getTexture('brows'),
    teeth: getTexture('teeth'),
    top: garment(top),
    bottom: garment(bottom),
    shoes: garment(shoes),
  };
}
