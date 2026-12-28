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
import type { BodyTextures } from '../makehuman/bodyTextures';
import { tintColor } from '../makehuman/wornMaterials';
import { setNodePatch } from './nodePatches';
import { applySkinSurface } from './subsurface';

export type CharacterMeshPart =
  'skin' | 'hair' | 'brows' | 'top' | 'bottom' | 'shoes' | 'eyes' | 'mouth' | 'unknown';

export interface CharacterTintPalette {
  readonly skin: string;
  readonly hair: string;
  readonly top: string;
  readonly bottom: string;
  readonly shoes: string;
}

/** Original materials captured before the first tint, per cloned mesh. */
export type OriginalMaterials = WeakMap<THREE.Mesh, THREE.Material | THREE.Material[]>;

const SKIN_MESHES = new Set(['body', 'ch21body', 'face']);
/** Seen only while the mouth is open (TASK-089). */
const MOUTH_MESHES = new Set(['teeth', 'tongue']);
const HAIR_MESHES = new Set(['hair', 'ch21hair']);
const BROW_MESHES = new Set(['eyebrows']);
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
  if (BROW_MESHES.has(normalized)) return 'brows';
  if (TOP_MESHES.has(normalized)) return 'top';
  if (BOTTOM_MESHES.has(normalized)) return 'bottom';
  if (SHOE_MESHES.has(normalized)) return 'shoes';
  if (EYE_MESHES.has(normalized)) return 'eyes';
  if (MOUTH_MESHES.has(normalized)) return 'mouth';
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

/**
 * The plaza sun clips a light palette tone to white, so skin is drawn darker and a
 * little warmer than its swatch, more so the lighter the tone. The film curve crushes
 * the darkest tones instead, so those get some of it back or the face cannot be read;
 * less in red, or they turn orange.
 */
export function skinTint(tone: string): THREE.Color {
  const color = new THREE.Color(tone);
  const luma = 0.2126 * color.r + 0.7152 * color.g + 0.0722 * color.b;
  const dark = Math.exp(-luma / 0.1);
  const tint = tintColor(tone);
  return tint.setRGB(
    tint.r * (0.79 - 0.12 * luma + 0.75 * dark),
    tint.g * (0.67 - 0.19 * luma + 0.95 * dark),
    tint.b * (0.6 - 0.22 * luma + 1.3 * dark),
  );
}

/**
 * TASK-062: the MakeHuman body file carries no textures. Each part takes its
 * detail texture once it has loaded and the plain palette colour until then.
 */
function bodyMaterial(
  source: THREE.Material,
  name: string,
  part: Exclude<CharacterMeshPart, 'unknown' | 'hair'>,
  palette: CharacterTintPalette,
  textures: BodyTextures,
): THREE.MeshStandardMaterial {
  const material = source.clone() as THREE.MeshStandardMaterial;
  material.metalness = 0;
  if (part === 'eyes' || part === 'brows') {
    const lashes = /lash/i.test(name);
    material.map = part === 'brows' ? textures.brows : lashes ? textures.lashes : textures.eyes;
    if (part === 'eyes' && !lashes) {
      material.roughness = 0.12;
      // Until the iris is here the eyeball is plain white, not a hole.
      material.alphaTest = material.map ? 0.2 : 0;
      return material;
    }
    // Without its cutout a lash card would be a solid strip.
    material.visible = material.map !== null;
    material.transparent = true;
    material.depthWrite = false;
    material.roughness = 0.9;
    material.side = THREE.DoubleSide;
    if (part === 'brows') material.color.copy(tintColor(palette.hair)).multiplyScalar(0.7);
    return material;
  }
  if (part === 'mouth') {
    const teeth = /teeth/i.test(name);
    material.map = teeth ? textures.teeth : null;
    material.color.set(teeth ? '#fff8ec' : '#a5554f');
    material.roughness = 0.35;
    return material;
  }
  if (part === 'skin') {
    material.map = textures.skin;
    material.roughness = ROUGHNESS.skin;
    applySkinSurface(material);
  } else {
    material.map = textures[part].map;
    material.normalMap = textures[part].normalMap;
    material.roughness = ROUGHNESS.cloth;
    material.side = THREE.DoubleSide;
    material.shadowSide = THREE.BackSide;
  }
  if (material.map) {
    material.color.copy(part === 'skin' ? skinTint(palette.skin) : tintColor(palette[part]));
  } else {
    material.color.set(palette[part]);
  }
  return material;
}

function tintMaterial(
  source: THREE.Material,
  part: Exclude<CharacterMeshPart, 'eyes' | 'brows' | 'mouth' | 'unknown'>,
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
    applySkinSurface(material);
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
  part: Exclude<CharacterMeshPart, 'eyes' | 'brows' | 'mouth' | 'unknown'>,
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
  /** Detail textures of a MakeHuman body; omitted for a model with its own textures. */
  textures?: BodyTextures,
): THREE.Material[] {
  const palette = resolveCharacterTint(appearance);
  const owned: THREE.Material[] = [];

  root.traverse((object) => {
    // TASK-059 wardrobe meshes own their materials.
    if (!(object instanceof THREE.Mesh) || object.userData.wardrobe) return;

    const part = classifyCharacterMesh(object.name);
    const source = originals.get(object) ?? object.material;

    if (textures && part !== 'unknown' && part !== 'hair' && !Array.isArray(source)) {
      const material = bodyMaterial(source, object.name, part, palette, textures);
      object.material = material;
      owned.push(material);
      return;
    }

    if (part === 'eyes' || part === 'brows') {
      const lash = refineLashMaterial(object.name, source);
      object.material = lash ?? source;
      if (lash) owned.push(lash);
      return;
    }

    if (part === 'mouth') {
      object.material = source;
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

    const part = classifyCharacterMesh(object.name);
    const castsShadow = part !== 'eyes' && part !== 'brows' && part !== 'mouth';
    object.castShadow = castsShadow;
    object.receiveShadow = true;

    if (object instanceof THREE.SkinnedMesh) {
      object.frustumCulled = false;
    } else {
      object.geometry.computeBoundingSphere();
    }
  });
}
