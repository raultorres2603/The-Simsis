/**
 * Canonical photographic material presets for every visible non-character
 * surface (TASK-017 section 4.1).
 *
 * A preset owns the values that must not diverge between consumers:
 * the texture asset (and therefore its shared URLs), the canonical repeat and
 * wrapping, normal scale, roughness multiplier, metalness, environment
 * intensity, and flat shading. Per-element color, emissive color/intensity, and
 * emissive-pattern values remain caller inputs because the existing palette is
 * authoritative.
 *
 * The coverage table maps every row of the specification's visible-element
 * inventory to its preset(s) or to its documented non-textured/excluded path.
 */

import {
  Color,
  DoubleSide,
  MeshStandardMaterial,
  type ColorRepresentation,
  type Side,
} from 'three';
import { useEffect, useMemo } from 'react';
import { ASSET_ENTRIES, type TextureAsset, type TextureResolution } from '../loaders/assetManifest';
import type { UsePBRMaterialOptions } from '../loaders/usePBRMaterial';

export type PropPresetId =
  | 'grass'
  | 'road'
  | 'pavement'
  | 'facade'
  | 'building.stucco'
  | 'building.render'
  | 'building.glass'
  | 'bark'
  | 'foliageCard'
  | 'carPaint'
  | 'roof'
  | 'wood.raw'
  | 'wood.trim'
  | 'wood.playground'
  | 'masonry.mineral'
  | 'masonry.ceramic'
  | 'masonry.paint'
  | 'metal.structural'
  | 'metal.playground'
  | 'metal.rubber'
  | 'metal.fastener'
  | 'metal.handle'
  | 'metal.chrome'
  | 'fabric'
  | 'soil'
  | 'sand'
  | 'sand.pastry'
  | 'garden'
  | 'carPaint.glass'
  | 'carPaint.lens';

export interface PropMaterialPreset {
  readonly id: PropPresetId;
  readonly asset: TextureAsset;
  readonly normalScale: number;
  /** Multiplier on the sampled roughness map. */
  readonly roughness: number;
  readonly metalness: number;
  readonly envMapIntensity: number;
  readonly flatShading: boolean;
  readonly alphaTest?: number;
  readonly side?: Side;
}

function preset(
  id: PropPresetId,
  asset: TextureAsset,
  values: Omit<PropMaterialPreset, 'id' | 'asset'>,
): PropMaterialPreset {
  return { id, asset, ...values };
}

export const PROP_MATERIAL_PRESETS: Readonly<Record<PropPresetId, PropMaterialPreset>> = {
  // TASK-016 maps that stay in charge of their existing surfaces.
  grass: preset('grass', ASSET_ENTRIES.grass, {
    normalScale: 1,
    roughness: 1,
    metalness: 0,
    envMapIntensity: 1,
    flatShading: false,
  }),
  road: preset('road', ASSET_ENTRIES.road, {
    normalScale: 0.35,
    roughness: 1,
    metalness: 0.02,
    envMapIntensity: 0.3,
    flatShading: false,
  }),
  pavement: preset('pavement', ASSET_ENTRIES.pavement, {
    normalScale: 0.48,
    roughness: 0.62,
    metalness: 0.02,
    envMapIntensity: 0.7,
    flatShading: false,
  }),
  facade: preset('facade', ASSET_ENTRIES.facade, {
    normalScale: 0.45,
    roughness: 1,
    metalness: 0,
    envMapIntensity: 1,
    flatShading: false,
  }),
  // TASK-038 building surfaces (mapped in metres by `buildingSurface.ts`).
  'building.stucco': preset('building.stucco', ASSET_ENTRIES.buildingStucco, {
    normalScale: 0.7,
    roughness: 1,
    metalness: 0,
    envMapIntensity: 0.6,
    flatShading: false,
  }),
  'building.render': preset('building.render', ASSET_ENTRIES.buildingRender, {
    normalScale: 0.8,
    roughness: 1,
    metalness: 0,
    envMapIntensity: 0.6,
    flatShading: false,
  }),
  // TASK-058: dielectric (metalness 0), so windows reflect with Fresnel like
  // glass instead of the old half-metal mirror; glassSurface.ts adds the rest.
  'building.glass': preset('building.glass', ASSET_ENTRIES.carPaint, {
    normalScale: 0.02,
    roughness: 0.06,
    metalness: 0,
    // The sky alone reflects far less than the photographed sun did (TASK-083).
    envMapIntensity: 5,
    flatShading: false,
    side: DoubleSide,
  }),
  bark: preset('bark', ASSET_ENTRIES.bark, {
    normalScale: 0.9,
    roughness: 1,
    metalness: 0,
    envMapIntensity: 0.2,
    flatShading: false,
  }),
  foliageCard: preset('foliageCard', ASSET_ENTRIES.foliage, {
    normalScale: 1,
    roughness: 1,
    metalness: 0,
    envMapIntensity: 0.2,
    flatShading: false,
    alphaTest: 0.45,
    side: DoubleSide,
  }),
  carPaint: preset('carPaint', ASSET_ENTRIES.carPaint, {
    normalScale: 0.18,
    roughness: 1,
    metalness: 0.45,
    envMapIntensity: 0.5,
    flatShading: false,
  }),

  // TASK-017 photographic groups.
  roof: preset('roof', ASSET_ENTRIES.roof, {
    normalScale: 0.65,
    roughness: 1,
    metalness: 0,
    envMapIntensity: 0.3,
    flatShading: true,
  }),
  'wood.raw': preset('wood.raw', ASSET_ENTRIES.wood, {
    normalScale: 0.35,
    roughness: 1,
    metalness: 0,
    envMapIntensity: 0.3,
    flatShading: false,
  }),
  'wood.trim': preset('wood.trim', ASSET_ENTRIES.wood, {
    normalScale: 0.22,
    roughness: 1,
    metalness: 0,
    envMapIntensity: 0.3,
    flatShading: false,
  }),
  'wood.playground': preset('wood.playground', ASSET_ENTRIES.wood, {
    normalScale: 0.55,
    roughness: 1,
    metalness: 0,
    envMapIntensity: 0.25,
    flatShading: false,
  }),
  'masonry.mineral': preset('masonry.mineral', ASSET_ENTRIES.masonry, {
    normalScale: 0.55,
    roughness: 1,
    metalness: 0,
    envMapIntensity: 0.4,
    flatShading: false,
  }),
  'masonry.ceramic': preset('masonry.ceramic', ASSET_ENTRIES.masonry, {
    normalScale: 0.25,
    roughness: 0.35,
    metalness: 0,
    envMapIntensity: 0.35,
    flatShading: false,
  }),
  'masonry.paint': preset('masonry.paint', ASSET_ENTRIES.masonry, {
    normalScale: 0.12,
    roughness: 1,
    metalness: 0,
    envMapIntensity: 0.35,
    flatShading: false,
  }),
  'metal.structural': preset('metal.structural', ASSET_ENTRIES.metal, {
    normalScale: 0.25,
    roughness: 1,
    metalness: 0.35,
    envMapIntensity: 0.55,
    flatShading: false,
  }),
  'metal.playground': preset('metal.playground', ASSET_ENTRIES.metal, {
    normalScale: 0.25,
    roughness: 1,
    metalness: 0.12,
    envMapIntensity: 0.45,
    flatShading: false,
  }),
  'metal.rubber': preset('metal.rubber', ASSET_ENTRIES.metal, {
    normalScale: 0.25,
    roughness: 1,
    metalness: 0.05,
    envMapIntensity: 0.45,
    flatShading: false,
  }),
  'metal.fastener': preset('metal.fastener', ASSET_ENTRIES.metal, {
    normalScale: 0.2,
    roughness: 1,
    metalness: 0.45,
    envMapIntensity: 0.6,
    flatShading: false,
  }),
  'metal.handle': preset('metal.handle', ASSET_ENTRIES.metal, {
    normalScale: 0.2,
    roughness: 1,
    metalness: 0.55,
    envMapIntensity: 0.6,
    flatShading: false,
  }),
  'metal.chrome': preset('metal.chrome', ASSET_ENTRIES.metal, {
    normalScale: 0.2,
    roughness: 0.5,
    metalness: 0.7,
    envMapIntensity: 0.6,
    flatShading: false,
  }),
  fabric: preset('fabric', ASSET_ENTRIES.fabric, {
    normalScale: 0.35,
    roughness: 1,
    metalness: 0,
    envMapIntensity: 0.25,
    flatShading: false,
  }),
  soil: preset('soil', ASSET_ENTRIES.soil, {
    normalScale: 0.75,
    roughness: 1,
    metalness: 0,
    envMapIntensity: 0.2,
    flatShading: false,
  }),
  sand: preset('sand', ASSET_ENTRIES.sand, {
    normalScale: 0.65,
    roughness: 1,
    metalness: 0,
    envMapIntensity: 0.2,
    flatShading: false,
  }),
  'sand.pastry': preset('sand.pastry', ASSET_ENTRIES.sand, {
    normalScale: 0.2,
    roughness: 1,
    metalness: 0,
    envMapIntensity: 0.2,
    flatShading: false,
  }),
  garden: preset('garden', ASSET_ENTRIES.garden, {
    normalScale: 0.35,
    roughness: 1,
    metalness: 0,
    envMapIntensity: 0.2,
    flatShading: false,
    alphaTest: 0,
  }),
  'carPaint.glass': preset('carPaint.glass', ASSET_ENTRIES.carPaint, {
    normalScale: 0.03,
    roughness: 0.25,
    metalness: 0.12,
    envMapIntensity: 1,
    flatShading: false,
    side: DoubleSide,
  }),
  'carPaint.lens': preset('carPaint.lens', ASSET_ENTRIES.carPaint, {
    normalScale: 0.03,
    roughness: 0.75,
    metalness: 0.1,
    envMapIntensity: 0.7,
    flatShading: false,
  }),
};

export interface PropMaterialParams {
  readonly resolution: TextureResolution;
  readonly anisotropy: number;
  readonly color: ColorRepresentation;
  readonly emissive?: ColorRepresentation;
  readonly emissiveIntensity?: number;
}

/**
 * Expands a preset into the loader options. The repeat and clamp values come
 * from the preset's asset, so no consumer can silently give a shared URL a
 * conflicting transform, and no texture has to be cloned to vary tiling.
 */
export function propMaterialOptions(
  presetId: PropPresetId,
  params: PropMaterialParams,
): UsePBRMaterialOptions {
  const value = PROP_MATERIAL_PRESETS[presetId];
  return {
    resolution: params.resolution,
    anisotropy: params.anisotropy,
    repeat: value.asset.repeat,
    clamp: value.asset.wrap === 'clamp',
    color: params.color,
    normalScale: value.normalScale,
    roughness: value.roughness,
    metalness: value.metalness,
    envMapIntensity: value.envMapIntensity,
    flatShading: value.flatShading,
    alphaTest: value.alphaTest,
    side: value.side,
    emissive: params.emissive,
    emissiveIntensity: params.emissiveIntensity,
  };
}

/**
 * Coverage of the specification's visible-element inventory (section 2.3).
 * Every row resolves to at least one preset or to one documented non-textured
 * path; the unit test keeps this table and the preset registry in sync.
 */
export const PROP_COVERAGE = [
  { key: 'ground-photos', presets: ['grass', 'pavement', 'road'] },
  { key: 'ground-borders', presets: ['pavement', 'masonry.paint'] },
  { key: 'road-markings', presets: ['masonry.paint'] },
  { key: 'distant-houses', presets: ['facade', 'roof', 'carPaint.glass', 'masonry.mineral'] },
  { key: 'cafe-shell', presets: ['building.render', 'building.stucco', 'roof', 'masonry.mineral'] },
  { key: 'cafe-trim', presets: ['wood.trim', 'wood.raw'] },
  { key: 'cafe-awning', presets: ['fabric', 'metal.structural', 'carPaint.lens'] },
  {
    key: 'cafe-terrace',
    presets: [
      'masonry.ceramic',
      'masonry.mineral',
      'wood.raw',
      'metal.structural',
      'fabric',
      'sand.pastry',
    ],
  },
  { key: 'menu-board', presets: ['wood.raw', 'masonry.ceramic'] },
  { key: 'residence-masonry', presets: ['building.stucco', 'masonry.mineral'] },
  {
    key: 'residence-trim',
    presets: ['wood.trim', 'wood.raw', 'building.glass', 'metal.structural'],
  },
  { key: 'residence-metal', presets: ['metal.structural', 'metal.handle', 'metal.chrome'] },
  { key: 'house-masonry', presets: ['building.stucco', 'masonry.mineral'] },
  { key: 'house-roofs', presets: ['roof'] },
  {
    key: 'house-trim',
    presets: ['wood.trim', 'wood.raw', 'metal.handle', 'building.glass', 'carPaint.lens'],
  },
  { key: 'fountain-stone', presets: ['masonry.mineral'] },
  { key: 'fountain-water', presets: [] },
  { key: 'playground-sand', presets: ['sand'] },
  { key: 'playground-timber', presets: ['wood.playground', 'metal.fastener'] },
  {
    key: 'playground-equipment',
    presets: ['metal.playground', 'metal.rubber', 'wood.raw', 'metal.fastener'],
  },
  { key: 'benches', presets: ['wood.raw', 'metal.structural'] },
  { key: 'street-lamps', presets: ['metal.structural', 'carPaint.lens'] },
  { key: 'flower-beds', presets: ['masonry.mineral', 'soil'] },
  { key: 'decorative-vegetation', presets: ['garden'] },
  { key: 'trees-and-bushes', presets: ['bark', 'foliageCard', 'garden'] },
  { key: 'instanced-flowers-grass', presets: ['garden'] },
  {
    key: 'traffic-cars',
    presets: ['carPaint', 'carPaint.glass', 'metal.rubber', 'metal.chrome', 'carPaint.lens'],
  },
  { key: 'cafe-sign-lettering', presets: ['wood.raw'] },
  { key: 'lighting-hdri', presets: [] },
  { key: 'characters-and-hud', presets: [] },
] as const satisfies readonly {
  readonly key: string;
  readonly presets: readonly PropPresetId[];
}[];

/** Total texture users per asset, useful for the probe and tests. */
export function presetIdsForAsset(asset: TextureAsset): PropPresetId[] {
  return (Object.keys(PROP_MATERIAL_PRESETS) as PropPresetId[]).filter(
    (id) => PROP_MATERIAL_PRESETS[id].asset === asset,
  );
}

/**
 * Creates one per-element tint variant of a staged preset material.
 *
 * Clones share the staged material's texture objects (no texture clone, no URL
 * transform change) and are disposed when the base changes or the consumer
 * unmounts. The base material stays owned by `ParkedPBRMaterial`, which keeps
 * the shared URL users alive until the last consumer releases them.
 */
function sameTint(
  base: MeshStandardMaterial | null,
  color: ColorRepresentation,
  emissive?: ColorRepresentation,
  emissiveIntensity?: number,
): boolean {
  if (!base) return false;
  if (base.color.getHex() !== new Color(color).getHex()) return false;
  if (emissive !== undefined) {
    if (base.emissive.getHex() !== new Color(emissive).getHex()) return false;
  } else if (base.emissive.getHex() !== 0) {
    return false;
  }
  if (emissiveIntensity !== undefined) {
    if (Math.abs(base.emissiveIntensity - emissiveIntensity) > 1e-6) return false;
  } else if (base.emissive.getHex() !== 0 && base.emissiveIntensity !== 1) {
    return false;
  }
  return true;
}

export function useTintedMaterial(
  base: MeshStandardMaterial | null,
  color: ColorRepresentation,
  emissive?: ColorRepresentation,
  emissiveIntensity?: number,
  enabled = true,
): MeshStandardMaterial | null {
  const material = useMemo(() => {
    if (!base || !enabled) return null;
    const clone = base.clone();
    clone.color.set(color);
    if (emissive !== undefined) clone.emissive.set(emissive);
    if (emissiveIntensity !== undefined) clone.emissiveIntensity = emissiveIntensity;
    return clone;
  }, [base, color, emissive, emissiveIntensity, enabled]);

  useEffect(() => () => material?.dispose(), [material]);
  return material;
}

/**
 * Resolves one element's material: the staged preset tint when ready, otherwise
 * the previous flat/procedural tint. The unused side is not cloned, and a color
 * that already matches a base color reuses that base instead of cloning it.
 */
export function useStagedTint(
  staged: MeshStandardMaterial | null,
  fallbackBase: MeshStandardMaterial,
  color: ColorRepresentation,
  emissive?: ColorRepresentation,
  emissiveIntensity?: number,
): MeshStandardMaterial {
  const stagedMatches = sameTint(staged, color, emissive, emissiveIntensity);
  const fallbackMatches = sameTint(fallbackBase, color, emissive, emissiveIntensity);
  const stagedTint = useTintedMaterial(staged, color, emissive, emissiveIntensity, !stagedMatches);
  const fallbackTint = useTintedMaterial(
    fallbackBase,
    color,
    emissive,
    emissiveIntensity,
    staged === null && !fallbackMatches,
  );
  if (stagedTint) return stagedTint;
  if (stagedMatches && staged) return staged;
  if (fallbackTint) return fallbackTint;
  return fallbackBase;
}

export interface FlatMaterialParameters {
  roughness?: number;
  metalness?: number;
  envMapIntensity?: number;
  flatShading?: boolean;
  emissive?: ColorRepresentation;
  emissiveIntensity?: number;
}

/** Owned flat fallback material for a subsystem that is still staging. */
export function useFlatMaterial(
  color: ColorRepresentation,
  parameters: FlatMaterialParameters = {},
): MeshStandardMaterial {
  const {
    roughness = 1,
    metalness = 0,
    envMapIntensity = 0.2,
    flatShading = false,
    // three.js warns on an explicit `undefined`; black is its own default.
    emissive = '#000000',
    emissiveIntensity = 1,
  } = parameters;
  const material = useMemo(
    () =>
      new MeshStandardMaterial({
        color,
        roughness,
        metalness,
        envMapIntensity,
        flatShading,
        emissive,
        emissiveIntensity,
      }),
    [color, emissive, emissiveIntensity, envMapIntensity, flatShading, metalness, roughness],
  );
  useEffect(() => () => material.dispose(), [material]);
  return material;
}
