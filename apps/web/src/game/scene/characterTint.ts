import {
  BOTTOM_COLORS,
  HAIR_COLORS,
  SHOE_COLORS,
  SKIN_TONES,
  TOP_COLORS,
  paletteColor,
} from '@the-simsis/game-config';
import type { AvatarAppearance } from '@the-simsis/game-types';
import * as THREE from 'three';
import { setNodePatch } from './nodePatches';

export type CharacterMeshPart = 'skin' | 'hair' | 'top' | 'bottom' | 'shoes' | 'eyes' | 'unknown';

export interface CharacterTintPalette {
  readonly skin: string;
  readonly hair: string;
  readonly top: string;
  readonly bottom: string;
  readonly shoes: string;
}

/** Original materials captured before the first tint, per cloned mesh. */
export type OriginalMaterials = WeakMap<THREE.Mesh, THREE.Material | THREE.Material[]>;

const SKIN_MESHES = new Set(['body', 'ch21body']);
const HAIR_MESHES = new Set(['hair', 'ch21hair']);
const TOP_MESHES = new Set(['tops', 'top', 'shirt', 'ch21shirt']);
const BOTTOM_MESHES = new Set(['bottoms', 'bottom', 'pants', 'ch21pants']);
const SHOE_MESHES = new Set(['shoes', 'shoe', 'ch21shoes']);
const EYE_MESHES = new Set([
  'eyes',
  'eye',
  'eyelashes',
  'eyelasshes',
  'ch21eyelashes',
  'ch21eyelasshes',
]);

const ROUGHNESS: Record<'skin' | 'hair' | 'cloth', number> = {
  skin: 0.75,
  hair: 0.65,
  cloth: 0.85,
};

/**
 * Maps a GLB mesh name to a tint bucket. Names are normalized by lowercasing
 * and removing separators, so `Ch21_Body` and `Body` share one classifier.
 */
export function classifyCharacterMesh(name: string): CharacterMeshPart {
  const normalized = name.toLowerCase().replace(/[^a-z0-9]/g, '');
  if (SKIN_MESHES.has(normalized)) return 'skin';
  if (HAIR_MESHES.has(normalized)) return 'hair';
  if (TOP_MESHES.has(normalized)) return 'top';
  if (BOTTOM_MESHES.has(normalized)) return 'bottom';
  if (SHOE_MESHES.has(normalized)) return 'shoes';
  if (EYE_MESHES.has(normalized)) return 'eyes';
  return 'unknown';
}

export function resolveCharacterTint(appearance: AvatarAppearance): CharacterTintPalette {
  return {
    skin: paletteColor(SKIN_TONES, appearance.skinTone),
    hair: paletteColor(HAIR_COLORS, appearance.hairColor),
    top: paletteColor(TOP_COLORS, appearance.topColor),
    bottom: paletteColor(BOTTOM_COLORS, appearance.bottomColor),
    shoes: paletteColor(SHOE_COLORS, appearance.shoeColor),
  };
}

export function captureOriginalMaterials(root: THREE.Object3D): OriginalMaterials {
  const originals: OriginalMaterials = new WeakMap();
  root.traverse((object) => {
    if (object instanceof THREE.Mesh) {
      originals.set(object, object.material);
    }
  });
  return originals;
}

/** Keeps the authored UV detail and cutout while applying the selected dye. */
export function tintNativeHair(material: THREE.MeshStandardMaterial, color: string): void {
  material.color.set(color);
  material.metalness = 0;
  material.roughness = 0.72;
  if (!material.map) return;

  // Both presets carry the authored coverage in their base-colour texture,
  // even where the exported GLB material declares OPAQUE.
  material.alphaTest = 0.47;
  material.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <map_fragment>',
      `#ifdef USE_MAP
        vec4 authoredHair = texture2D(map, vMapUv);
        float strandLight = dot(authoredHair.rgb, vec3(0.2126, 0.7152, 0.0722));
        diffuseColor.rgb *= clamp(0.65 + 1.65 * strandLight, 0.65, 1.22);
        diffuseColor.a *= authoredHair.a;
      #endif`,
    );
  };
  material.customProgramCacheKey = () => 'simsis-native-hair';
  setNodePatch(material, 'hair', { map: material.map });
}

function refineLashMaterial(
  name: string,
  source: THREE.Material | THREE.Material[],
): THREE.MeshStandardMaterial | null {
  if (!(source instanceof THREE.MeshStandardMaterial) || !source.map) return null;
  const normalized = name.toLowerCase().replace(/[^a-z0-9]/g, '');
  if (normalized !== 'eyelashes' && normalized !== 'ch21eyelasshes') return null;

  const lash = source.clone();
  lash.alphaTest = 0.47;
  return lash;
}

function tintMaterial(
  source: THREE.Material,
  part: Exclude<CharacterMeshPart, 'eyes' | 'unknown'>,
  palette: CharacterTintPalette,
): THREE.MeshStandardMaterial | null {
  if (!(source instanceof THREE.MeshStandardMaterial)) {
    return null;
  }

  const material = source.clone();
  material.color.set(palette[part]);
  material.metalness = 0;
  material.roughness =
    part === 'skin' ? ROUGHNESS.skin : part === 'hair' ? ROUGHNESS.hair : ROUGHNESS.cloth;

  if (part === 'skin') {
    material.normalScale.multiplyScalar(0.82);
    if (material instanceof THREE.MeshPhysicalMaterial) material.specularIntensity *= 0.78;
  } else if (part === 'hair') {
    tintNativeHair(material, palette.hair);
  } else if (material.map) {
    // Clothing keeps the normal map and uses the palette for colour.
    material.map = null;
    material.needsUpdate = true;
  }

  return material;
}

function tintMeshMaterial(
  material: THREE.Material,
  part: Exclude<CharacterMeshPart, 'eyes' | 'unknown'>,
  palette: CharacterTintPalette,
  owned: THREE.Material[],
): THREE.Material {
  const tinted = tintMaterial(material, part, palette);
  if (!tinted) {
    return material;
  }
  owned.push(tinted);
  return tinted;
}

/**
 * Clones and tints materials for one cloned character scene. The original
 * materials are never modified, so the cached GLB source stays reusable by
 * other instances. Eyeballs and unknown meshes keep the shared original material.
 * Eyelash cutouts are per-instance material clones.
 */
export function applyCharacterTint(
  root: THREE.Object3D,
  appearance: AvatarAppearance,
  originals: OriginalMaterials,
): THREE.Material[] {
  const palette = resolveCharacterTint(appearance);
  const owned: THREE.Material[] = [];

  root.traverse((object) => {
    // TASK-059 wardrobe meshes own their materials.
    if (!(object instanceof THREE.Mesh) || object.userData.wardrobe) return;

    const part = classifyCharacterMesh(object.name);
    const source = originals.get(object) ?? object.material;

    if (part === 'eyes') {
      const lash = refineLashMaterial(object.name, source);
      object.material = lash ?? source;
      if (lash) owned.push(lash);
      return;
    }

    if (part === 'unknown') {
      object.material = source;
      if (import.meta.env.DEV) {
        console.warn(`[character] no tint mapping for mesh "${object.name}"; keeping its material`);
      }
      return;
    }

    object.material = Array.isArray(source)
      ? source.map((material) => tintMeshMaterial(material, part, palette, owned))
      : tintMeshMaterial(source, part, palette, owned);
  });

  return owned;
}

export function disposeCharacterMaterials(materials: readonly THREE.Material[]): void {
  for (const material of materials) {
    material.dispose();
  }
}

/**
 * Shadow and culling setup for the full-LOD scene. Skinned bounds change with
 * animation, so they are excluded from frustum culling instead of being frozen
 * to a stale bind-pose sphere. Eyes and eyelashes receive shadows but do not
 * cast them.
 */
export function configureCharacterMeshes(root: THREE.Object3D): void {
  root.traverse((object) => {
    if (!(object instanceof THREE.Mesh) || object.userData.wardrobe) return;

    const castsShadow = classifyCharacterMesh(object.name) !== 'eyes';
    object.castShadow = castsShadow;
    object.receiveShadow = true;

    if (object instanceof THREE.SkinnedMesh) {
      object.frustumCulled = false;
    } else {
      object.geometry.computeBoundingSphere();
    }
  });
}
