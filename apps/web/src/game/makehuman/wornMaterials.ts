import * as THREE from 'three';
import { TINT_MEAN, getWornAsset } from './wornCatalog';
import { getTexture } from './wornLoader';

/** A tint colour for a texture whose linear mean is `TINT_MEAN`. It may exceed 1. */
export function tintColor(color: string): THREE.Color {
  return new THREE.Color(color).multiplyScalar(1 / TINT_MEAN);
}

export type WornKind = 'cloth' | 'hair' | 'jewellery' | 'glass';

const ROUGHNESS: Record<WornKind, number> = {
  cloth: 0.85,
  hair: 0.62,
  jewellery: 0.3,
  glass: 0.35,
};

/** The material of one worn item. The caller owns it; its textures are shared. */
export function createWornMaterial(
  id: string,
  kind: WornKind,
  { color, texture: fabric = id }: { readonly color?: string; readonly texture?: string } = {},
): THREE.MeshStandardMaterial {
  const texture = getWornAsset(id)?.texture;
  const material = new THREE.MeshStandardMaterial({
    name: `worn:${id}`,
    roughness: ROUGHNESS[kind],
    metalness: kind === 'jewellery' ? 0.6 : 0,
    // Community clothes are single sheets: the inside of a collar or a hem shows.
    side: THREE.DoubleSide,
    // Both faces of a sheet in the shadow map would shade it with itself.
    shadowSide: THREE.BackSide,
  });
  material.map = getTexture(fabric);
  material.normalMap = getTexture(`${id}.normal`);
  // No `alphaToCoverage`: it leaves the alpha of the edge in the picture, and the page behind the
  // canvas shines through there as white pixels (TASK-085).
  if (texture?.cutout) material.alphaTest = kind === 'hair' ? 0.35 : 0.5;
  if (color) material.color.copy(texture?.tint ? tintColor(color) : new THREE.Color(color));
  else if (texture?.color && !texture.map) material.color.set(texture.color);
  return material;
}
