import * as THREE from 'three';
import { getPatternTexture } from '../cosmetics/applyCosmetics';
import type { PatternId } from '../cosmetics/cosmeticVisuals';
import { ASSET_ENTRIES, type TextureAsset } from '../loaders/assetManifest';
import { FABRICS, type FabricId, type GarmentSpec, type TrimSpec } from './garmentCatalog';
import { SLOT, SLOT_COUNT } from './garmentGeometry';
import type { WardrobeQuality } from './wardrobeQuality';

/**
 * TASK-059 PBR fabric materials.
 *
 * Every fabric has a CC0 photo-scanned albedo, normal and roughness set (512
 * px WebP). The albedo is neutral grey, so the catalog colour tints it. Tiers
 * pick the maps: Low albedo only, Medium plus the normal map, High and Ultra
 * plus roughness, cloth sheen and leather clearcoat (MeshPhysicalMaterial).
 *
 * Materials are shared across characters by (slot, fabric, colour, pattern,
 * tier, repeat) and live for the session like the cosmetic variants; only the
 * per-character skin-fill material is owned by a character.
 */

type MapKind = 'albedo' | 'normal' | 'roughness';

const FABRIC_ASSETS: Readonly<Record<FabricId, TextureAsset>> = {
  cotton_jersey: ASSET_ENTRIES.fabricCottonJersey,
  fleece: ASSET_ENTRIES.fabricFleece,
  wool_knit: ASSET_ENTRIES.fabricWoolKnit,
  denim: ASSET_ENTRIES.fabricDenim,
  wool_suiting: ASSET_ENTRIES.fabricWoolSuiting,
  leather: ASSET_ENTRIES.fabricLeather,
  synthetic: ASSET_ENTRIES.fabricSynthetic,
  linen: ASSET_ENTRIES.fabric,
};

/** Image fetch, injectable for tests (node has no DOM image loader). */
export type ImageFetcher = (url: string) => Promise<TexImageSource>;

let fetchImage: ImageFetcher | null = null;

function defaultFetcher(): ImageFetcher | null {
  if (typeof document === 'undefined') return null;
  const loader = new THREE.ImageLoader();
  return (url) =>
    new Promise((resolve, reject) => {
      loader.load(url, resolve, undefined, reject);
    });
}

/** Overrides the image fetcher (tests); `null` restores the default. */
export function setFabricImageFetcher(fetcher: ImageFetcher | null): void {
  fetchImage = fetcher;
}

const images = new Map<string, Promise<TexImageSource> | null>();

function imageFor(url: string): Promise<TexImageSource> | null {
  if (images.has(url)) return images.get(url)!;
  const fetcher = fetchImage ?? defaultFetcher();
  const pending = fetcher ? fetcher(url) : null;
  pending?.catch(() => {
    if (import.meta.env.DEV) console.warn(`[wardrobe] fabric texture failed: ${url}`);
  });
  images.set(url, pending);
  return pending;
}

export function fabricMapUrl(fabric: FabricId, kind: MapKind): string | undefined {
  return FABRIC_ASSETS[fabric].variants['512']?.[kind];
}

const textures = new Map<string, THREE.Texture>();

/**
 * One texture per (fabric, map, repeat). Textures exist at once and fill in
 * when their shared image arrives, so materials never wait on the network.
 */
function fabricTexture(fabric: FabricId, kind: MapKind, repeat: number): THREE.Texture | null {
  const url = fabricMapUrl(fabric, kind);
  if (!url) return null;
  const rounded = Math.round(repeat * 100) / 100;
  const key = `${url}|${rounded}`;
  const cached = textures.get(key);
  if (cached) return cached;
  const texture = new THREE.Texture();
  texture.name = `fabric:${fabric}:${kind}`;
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(rounded, rounded);
  texture.colorSpace = kind === 'albedo' ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  texture.anisotropy = 4;
  textures.set(key, texture);
  imageFor(url)
    ?.then((image) => {
      texture.image = image;
      texture.needsUpdate = true;
    })
    .catch(() => undefined);
  return texture;
}

export interface SlotLook {
  readonly fabric: FabricId;
  readonly color: string;
  readonly pattern?: PatternId;
  /** Texture repeats per UV unit. */
  readonly repeat: number;
  /** Pattern repeats per UV unit. */
  readonly patternRepeat: number;
  readonly roughness?: number;
}

const materials = new Map<string, THREE.MeshStandardMaterial>();

/** A shared fabric material for one slot look and tier. */
export function fabricMaterial(
  look: SlotLook,
  quality: WardrobeQuality,
): THREE.MeshStandardMaterial {
  const key = [
    look.fabric,
    look.color,
    look.pattern ?? '-',
    look.repeat.toFixed(2),
    look.patternRepeat.toFixed(2),
    look.roughness ?? '-',
    quality.fabricMaps,
    quality.physicalFabric ? 'p' : 's',
  ].join('|');
  const cached = materials.get(key);
  if (cached) return cached;

  const profile = FABRICS[look.fabric];
  const parameters: THREE.MeshStandardMaterialParameters = {
    color: new THREE.Color(look.color),
    roughness: look.roughness ?? profile.roughness,
    metalness: 0,
    vertexColors: true,
  };
  const material = quality.physicalFabric
    ? new THREE.MeshPhysicalMaterial({
        ...parameters,
        sheen: profile.sheen,
        sheenRoughness: 0.75,
        sheenColor: new THREE.Color(look.color).lerp(new THREE.Color('#ffffff'), 0.18),
        specularIntensity: profile.clearcoat > 0 ? 1 : 0.65,
        clearcoat: profile.clearcoat,
        clearcoatRoughness: 0.45,
      })
    : new THREE.MeshStandardMaterial(parameters);
  material.name = `garment:${look.fabric}`;

  if (look.pattern) {
    const pattern = getPatternTexture(look.pattern).clone();
    pattern.repeat.set(look.patternRepeat, look.patternRepeat);
    pattern.needsUpdate = true;
    material.map = pattern;
  } else {
    material.map = fabricTexture(look.fabric, 'albedo', look.repeat);
  }
  if (quality.fabricMaps !== 'albedo') {
    material.normalMap = fabricTexture(look.fabric, 'normal', look.repeat);
    material.normalScale.setScalar(profile.normalScale);
  }
  if (quality.fabricMaps === 'full') {
    material.roughnessMap = fabricTexture(look.fabric, 'roughness', look.repeat);
  }
  materials.set(key, material);
  return material;
}

const hardware = new Map<string, THREE.MeshStandardMaterial>();

/** Zips, buttons, snaps and buckles: brushed metal or horn. */
export function hardwareMaterial(kind: 'metal' | 'horn'): THREE.MeshStandardMaterial {
  const cached = hardware.get(kind);
  if (cached) return cached;
  const material =
    kind === 'metal'
      ? new THREE.MeshStandardMaterial({ color: '#b9b7b0', metalness: 0.85, roughness: 0.32 })
      : new THREE.MeshStandardMaterial({ color: '#d9d2c3', metalness: 0, roughness: 0.4 });
  material.name = `garment-hardware:${kind}`;
  hardware.set(kind, material);
  return material;
}

/** `main`, `darker` or a hex colour. */
export function resolveTrimColor(color: string, main: string): string {
  if (color === 'main') return main;
  if (color === 'darker') return `#${new THREE.Color(main).multiplyScalar(0.72).getHexString()}`;
  return color;
}

/**
 * The five slot materials of one garment. The skin slot uses the character's
 * own skin-fill material, which the caller owns.
 */
export function garmentMaterials(
  spec: GarmentSpec,
  color: string,
  pattern: PatternId | undefined,
  baseMetresPerUv: number,
  skinFill: THREE.Material,
  quality: WardrobeQuality,
): THREE.Material[] {
  const tile = FABRICS[spec.fabric].tileMetres;
  const base = fabricMaterial(
    {
      fabric: spec.fabric,
      color,
      pattern,
      repeat: Math.max(0.5, baseMetresPerUv / tile),
      patternRepeat: 4,
    },
    quality,
  );
  const loft = fabricMaterial(
    {
      fabric: spec.fabric,
      color,
      pattern,
      repeat: 1 / tile,
      patternRepeat: 4 / Math.max(0.05, baseMetresPerUv),
    },
    quality,
  );
  const out: THREE.Material[] = new Array(SLOT_COUNT);
  out[SLOT.base] = base;
  out[SLOT.loft] = loft;
  out[SLOT.skin] = skinFill;
  out[SLOT.hardware] = hardwareMaterial(
    spec.kind === 'top' && spec.closure === 'buttons' ? 'horn' : 'metal',
  );
  out[SLOT.accent] = accentMaterial(spec, color, quality);
  return out;
}

function trimLook(trim: TrimSpec, main: string): SlotLook {
  return {
    fabric: trim.fabric,
    color: resolveTrimColor(trim.color, main),
    repeat: 1 / FABRICS[trim.fabric].tileMetres,
    patternRepeat: 1,
  };
}

function accentMaterial(
  spec: GarmentSpec,
  color: string,
  quality: WardrobeQuality,
): THREE.Material {
  if (spec.kind === 'top') {
    if (spec.sleeveFabric) {
      return fabricMaterial(
        trimLook({ fabric: spec.sleeveFabric, color: spec.sleeveColor ?? 'main' }, color),
        quality,
      );
    }
    return fabricMaterial(
      trimLook(spec.trim ?? { fabric: spec.fabric, color: 'darker' }, color),
      quality,
    );
  }
  if (spec.kind === 'bottom') {
    if (spec.belt) return fabricMaterial(trimLook(spec.belt, color), quality);
    if (spec.sideStripe) {
      return fabricMaterial(
        trimLook({ fabric: spec.fabric, color: spec.sideStripe }, color),
        quality,
      );
    }
    return fabricMaterial(trimLook({ fabric: spec.fabric, color: 'darker' }, color), quality);
  }
  // Shoe soles: matte rubber, no weave.
  return fabricMaterial(
    {
      fabric: 'synthetic',
      color: spec.sole,
      repeat: 1 / FABRICS.synthetic.tileMetres,
      patternRepeat: 1,
      roughness: 0.82,
    },
    quality,
  );
}

// ---------------------------------------------------------------------------
// Skin fill
// ---------------------------------------------------------------------------

const averages = new WeakMap<object, THREE.Color>();

/** Average colour of a texture image (1×1 canvas downsample), or null without a DOM. */
function averageColor(texture: THREE.Texture | null): THREE.Color | null {
  const image = texture?.image as CanvasImageSource | undefined;
  if (!image || typeof document === 'undefined') return null;
  const cached = averages.get(image);
  if (cached) return cached;
  try {
    const canvas = document.createElement('canvas');
    canvas.width = 1;
    canvas.height = 1;
    const context = canvas.getContext('2d');
    if (!context) return null;
    context.drawImage(image, 0, 0, 1, 1);
    const [r, g, b] = context.getImageData(0, 0, 1, 1).data;
    const color = new THREE.Color().setRGB(r! / 255, g! / 255, b! / 255, THREE.SRGBColorSpace);
    averages.set(image, color);
    return color;
  } catch {
    return null;
  }
}

const skinSamples = new WeakMap<object, THREE.Color>();

/**
 * Average colour of a texture at the given UVs (glTF convention unless the
 * texture flips Y), read from a 64×64 downsample, or null without a DOM.
 */
function averageColorAt(texture: THREE.Texture | null, uvs: ArrayLike<number>): THREE.Color | null {
  const image = texture?.image as CanvasImageSource | undefined;
  if (!image || uvs.length < 2 || typeof document === 'undefined') return null;
  const cached = skinSamples.get(image);
  if (cached) return cached;
  try {
    const size = 64;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const context = canvas.getContext('2d');
    if (!context) return null;
    context.drawImage(image, 0, 0, size, size);
    const data = context.getImageData(0, 0, size, size).data;
    const sum = new THREE.Color(0, 0, 0);
    const sample = new THREE.Color();
    let count = 0;
    for (let i = 0; i + 1 < uvs.length; i += 2) {
      const u = uvs[i]! - Math.floor(uvs[i]!);
      const v = uvs[i + 1]! - Math.floor(uvs[i + 1]!);
      const x = Math.min(size - 1, Math.floor(u * size));
      const y = Math.min(size - 1, Math.floor((texture!.flipY ? 1 - v : v) * size));
      const o = (y * size + x) * 4;
      sample.setRGB(data[o]! / 255, data[o + 1]! / 255, data[o + 2]! / 255, THREE.SRGBColorSpace);
      sum.add(sample);
      count += 1;
    }
    if (count === 0) return null;
    const color = sum.multiplyScalar(1 / count);
    skinSamples.set(image, color);
    return color;
  } catch {
    return null;
  }
}

/**
 * Skin where a garment is shorter than the original clothes. A copy of the
 * character's tinted body material without the face atlas (the garment UVs do
 * not map into it), coloured by the atlas at `skinUvs` (the hands, which are
 * always bare skin) so the legs match the arms. Without samples it falls back
 * to the atlas average. The caller owns and disposes the result.
 */
export function createSkinFillMaterial(
  body: THREE.Material | undefined,
  skinUvs: ArrayLike<number> = [],
): THREE.Material {
  const source = body instanceof THREE.MeshStandardMaterial ? body : null;
  const material = source
    ? source.clone()
    : new THREE.MeshStandardMaterial({ color: '#c58c6b', roughness: 0.75 });
  if (source?.map) {
    const average = averageColorAt(source.map, skinUvs) ?? averageColor(source.map);
    if (average) material.color.multiply(average);
  }
  material.map = null;
  material.normalMap = null;
  material.vertexColors = false;
  material.name = 'garment-skin-fill';
  material.needsUpdate = true;
  return material;
}

/** Drops every shared fabric texture and material (tests and hot reload). */
export function clearFabricCaches(): void {
  for (const material of materials.values()) {
    if (material.map && material.map.name === '') material.map.dispose();
    material.dispose();
  }
  for (const texture of textures.values()) texture.dispose();
  for (const material of hardware.values()) material.dispose();
  materials.clear();
  textures.clear();
  hardware.clear();
  images.clear();
}

export function fabricCacheStats(): { materials: number; textures: number } {
  return { materials: materials.size, textures: textures.size };
}
