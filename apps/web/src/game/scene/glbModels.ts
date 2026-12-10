/**
 * TASK-019 GLB foliage/prop model keys, fits, palette roles, and budgets.
 *
 * Pure data and arithmetic only: no React, no loader, no network. The scene
 * consumes these values; tests pin the authored mapping, target heights,
 * instance-matrix storage, and resource ceilings.
 */

import { GREEN_CANOPIES, PINK_CANOPIES } from './foliage';

export type GLBModelKey =
  | 'cherryBlossom'
  | 'paddockTree'
  | 'shrubClump'
  | 'parkSwingSet'
  | 'parkSeesaw'
  | 'parkLampPost'
  | 'circularFlowerBed';

export type GLBFoliageModelKey = 'cherryBlossom' | 'paddockTree' | 'shrubClump';

export interface Bounds3 {
  readonly min: readonly [number, number, number];
  readonly max: readonly [number, number, number];
}

export interface FitTransform {
  /** Uniform source-to-target scale before the authored placement scale. */
  readonly scale: number;
  /** XZ centring and Y grounding offsets, already multiplied by scale. */
  readonly offsetX: number;
  readonly offsetY: number;
  readonly offsetZ: number;
  /** Final height after the authored placement scale. */
  readonly finalHeight: number;
}

export interface PlacementMatrix {
  readonly elements: readonly [
    number,
    number,
    number,
    number,
    number,
    number,
    number,
    number,
    number,
    number,
    number,
    number,
    number,
    number,
    number,
    number,
  ];
}

/**
 * Catalogue/source bounds from the validated intake. Each accepted model is
 * fitted once from these immutable values; no per-frame Box3 work is needed.
 */
export const SOURCE_BOUNDS: Readonly<Record<GLBModelKey, Bounds3>> = {
  cherryBlossom: {
    min: [-2.1063544750213623, 0, -1.9521758470907238],
    max: [1.9845643043518066, 4.560077512042692, 2.1362459574117687],
  },
  paddockTree: {
    min: [-2.0412678718566895, 0, -1.688967186545243],
    max: [1.9888206720352173, 4.6800084654294665, 1.6169427219380041],
  },
  shrubClump: {
    min: [-0.7470517158508301, 0.00000534224677135875, -0.7449014465191193],
    max: [0.8960000276565552, 0.9729730526325181, 0.5860572139599152],
  },
  parkSwingSet: {
    min: [-1.8799999952316284, 0.000059162900631681836, -0.8451580945691726],
    max: [1.8799999952316284, 2.4749617162875546, 0.8451580945691726],
  },
  parkSeesaw: {
    min: [-0.44999998807907104, 0.000004378186447495658, -1.600000023841858],
    max: [0.44999998807907104, 0.9443060905616976, 1.600000023841858],
  },
  parkLampPost: {
    min: [-0.23999999463558197, 0, -0.21998961878962692],
    max: [0.23999999463558197, 4.96999979019165, 0.21998961878962692],
  },
  circularFlowerBed: {
    min: [-1.5, -0.00006927940069631489, -1.5],
    max: [1.5, 0.7360345593265907, 1.5],
  },
};

/** Base target heights before the authored placement scale. */
export const FOLIAGE_TARGET_HEIGHT: Readonly<Record<GLBFoliageModelKey, number>> = {
  cherryBlossom: 3.6185,
  paddockTree: 3.3825,
  shrubClump: 0.915,
};

/**
 * Near-LOD GLB substitution. Only the two cherry placements mount a GLB near
 * tier; the seven broadleaf placements deliberately keep the procedural
 * textured leaf-card + core path until the TASK-024 hybrid foliage ships.
 * The `paddockTree` source, fit, palette roles, and capacity stay authored for
 * that follow-up, but it is never substituted at runtime here.
 */
export const TREE_MODEL_MAP: Readonly<Record<string, GLBFoliageModelKey>> = {
  'cherry-west': 'cherryBlossom',
  'south-center': 'cherryBlossom',
};

/** Every bush uses the same source; bush-2 uses the pink leaf variant. */
export const BUSH_MODEL_KEY = 'shrubClump' as const;

export function modelForTree(key: string): GLBFoliageModelKey | null {
  return TREE_MODEL_MAP[key] ?? null;
}

export function bushLeafVariant(index: number, pink: boolean): 'green' | 'pink' {
  return pink || index === 2 ? 'pink' : 'green';
}

/** Uniform fit: target height, XZ centring, and Y grounding. */
export function computeFit(bounds: Bounds3, targetHeight: number, authoredScale = 1): FitTransform {
  const sourceHeight = bounds.max[1] - bounds.min[1];
  if (!(sourceHeight > 0.0001) || !(targetHeight > 0) || !(authoredScale > 0)) {
    return { scale: 1, offsetX: 0, offsetY: 0, offsetZ: 0, finalHeight: 0 };
  }
  const scale = targetHeight / sourceHeight;
  const centerX = (bounds.min[0] + bounds.max[0]) / 2;
  const centerZ = (bounds.min[2] + bounds.max[2]) / 2;
  return {
    scale,
    offsetX: -centerX * scale,
    offsetY: -bounds.min[1] * scale,
    offsetZ: -centerZ * scale,
    finalHeight: targetHeight * authoredScale,
  };
}

/** Fit the square flower bed from its XZ footprint instead of its height. */
export function computeFlowerBedFit(bounds: Bounds3, footprint: number): FitTransform {
  const sourceWidth = Math.max(bounds.max[0] - bounds.min[0], bounds.max[2] - bounds.min[2]);
  if (!(sourceWidth > 0.0001) || !(footprint > 0)) {
    return { scale: 1, offsetX: 0, offsetY: 0, offsetZ: 0, finalHeight: 0 };
  }
  const scale = footprint / sourceWidth;
  return {
    scale,
    offsetX: -((bounds.min[0] + bounds.max[0]) / 2) * scale,
    offsetY: -bounds.min[1] * scale,
    offsetZ: -((bounds.min[2] + bounds.max[2]) / 2) * scale,
    finalHeight: (bounds.max[1] - bounds.min[1]) * scale,
  };
}

/**
 * Column-major placement matrix:
 * `T(anchor) * R_y(rotation) * S(authoredScale) * S(fit.scale) * T(centring)`.
 * The uniform scales commute with the Y rotation, so the translation is
 * rotated once and the basis is simply scale-multiplied.
 */
export function placementMatrix(
  fit: FitTransform,
  anchor: readonly [number, number],
  rotation: number,
  authoredScale = 1,
): PlacementMatrix {
  const scale = authoredScale * fit.scale;
  const cos = Math.cos(rotation);
  const sin = Math.sin(rotation);
  const offsetX = fit.offsetX * authoredScale;
  const offsetZ = fit.offsetZ * authoredScale;
  return {
    elements: [
      cos * scale,
      0,
      -sin * scale,
      0,
      0,
      scale,
      0,
      0,
      sin * scale,
      0,
      cos * scale,
      0,
      anchor[0] + cos * offsetX + sin * offsetZ,
      fit.offsetY * authoredScale,
      anchor[1] - sin * offsetX + cos * offsetZ,
      1,
    ],
  };
}

export function treeFinalHeight(key: string, authoredScale: number): number {
  const model = modelForTree(key);
  return model ? FOLIAGE_TARGET_HEIGHT[model] * authoredScale : 0;
}

export function bushFinalHeight(authoredScale: number): number {
  return FOLIAGE_TARGET_HEIGHT.shrubClump * authoredScale;
}

export interface NearFoliageSelection {
  readonly treeKeys: readonly string[];
  readonly bushIndices: readonly number[];
}

/** Near placements that receive a GLB on Medium/High/Ultra. */
export function nearFoliageSelection(
  placements: readonly { readonly key: string; readonly kind: 'tree' | 'bush' }[],
  levels: readonly string[],
): NearFoliageSelection {
  const treeKeys: string[] = [];
  const bushIndices: number[] = [];
  placements.forEach((placement, index) => {
    if (levels[index] !== 'near') return;
    if (placement.kind === 'tree') treeKeys.push(placement.key);
    else {
      const value = Number.parseInt(placement.key.replace('bush-', ''), 10);
      if (Number.isInteger(value)) bushIndices.push(value);
    }
  });
  return { treeKeys, bushIndices };
}

export type PropPlacementKey = 'lamps' | 'flowerBeds' | 'swing' | 'seesaw';

export const LAMP_POSITIONS = [
  [-8.8, -8.8],
  [8.8, -8.8],
  [-8.8, 8.8],
  [8.8, 8.8],
] as const;

export const FLOWER_BED_POSITIONS = [
  [-4.8, -4.8],
  [4.8, -4.8],
  [-4.8, 4.8],
  [4.8, 4.8],
] as const;

export const PROP_FITS = {
  parkLampPost: { targetHeight: 3.93 },
  parkSwingSet: { targetHeight: 2.645, localPosition: [0, 0, 0] as const, rotation: 0 },
  parkSeesaw: {
    targetHeight: 0.675,
    localPosition: [-0.2, 0, -1.45] as const,
    rotation: Math.PI / 2 + 0.25,
  },
  circularFlowerBed: { footprint: 2.48 },
} as const;

/** Local +Z of each lamp faces the plaza centre. */
export function lampFacingRotation(position: readonly [number, number]): number {
  return Math.atan2(-position[0], -position[1]);
}

export const SWING_SEAT_PIVOTS = ['seat-left', 'seat-right'] as const;
export const SWING_SINE_FACTOR = 1.25;
export const SWING_SINE_AMPLITUDE = 0.3;
export const SWING_SEAT_PHASES = [0, 1.6] as const;
export const SEESAW_BEAM_PIVOT = 'beam';
export const TASK_019_ANIMATION_MIXER_COUNT = 0;

/**
 * Maximum instance-matrix storage at authored capacity:
 * cherry 2x3, paddock 7x3, shrub 7x2 (wood + one leaf variant per placement),
 * lamps 4x2, flower beds 4x6; 16 floats per 4x4 matrix.
 */
export const INSTANCE_CAPACITY = {
  cherryBlossom: 2 * 3,
  paddockTree: 7 * 3,
  shrubClump: 7 * 2,
  parkLampPost: 4 * 2,
  circularFlowerBed: 4 * 6,
} as const;

/** Authored placement counts per leaf variant, used for batch capacities. */
export const PLACEMENT_CAPACITY: Readonly<
  Record<GLBModelKey, { readonly green: number; readonly pink: number }>
> = {
  cherryBlossom: { green: 2, pink: 0 },
  paddockTree: { green: 7, pink: 0 },
  shrubClump: { green: 6, pink: 1 },
  parkSwingSet: { green: 1, pink: 0 },
  parkSeesaw: { green: 1, pink: 0 },
  parkLampPost: { green: 4, pink: 0 },
  circularFlowerBed: { green: 4, pink: 0 },
};

export const INSTANCE_MATRIX_FLOATS = 16;
export const INSTANCE_MATRIX_BYTES =
  Object.values(INSTANCE_CAPACITY).reduce((sum, count) => sum + count, 0) *
  INSTANCE_MATRIX_FLOATS *
  Float32Array.BYTES_PER_ELEMENT;

export const RESOURCE_BUDGET = {
  sourceGeometries: 28,
  nonDepthMaterialVariants: 25,
  uniqueTextures: 3,
  instanceMatrixBytes: 4_672,
} as const;

export const GLB_TEXTURE_BUDGET_BYTES = 3 * 1024 * 1024 * 4 * (4 / 3);
export const TEXTURE_STEADY_BOUND_BYTES = 196_782_804;
export const LOW_TEXTURE_BASELINE_BYTES = 144_354_004;

export type MaterialPaletteRole =
  | 'bark'
  | 'blossomPrimary'
  | 'blossomSecondary'
  | 'broadleaf'
  | 'grassCollar'
  | 'pavement'
  | 'shrubGreen'
  | 'shrubPink'
  | 'shrubWoody'
  | 'lens'
  | 'preserve';

export interface PaletteMaterialSpec {
  readonly color: string;
  readonly roughness: number;
  readonly metalness: number;
  readonly envMapIntensity: number;
  readonly emissive?: string;
  readonly emissiveIntensity?: number;
}

/** Role palette. Colours reuse the existing canopy arrays; no new array. */
export const PALETTE_MATERIALS: Readonly<
  Record<Exclude<MaterialPaletteRole, 'preserve'>, PaletteMaterialSpec>
> = {
  bark: { color: '#7b5a43', roughness: 0.92, metalness: 0, envMapIntensity: 0.2 },
  blossomPrimary: {
    color: PINK_CANOPIES[0],
    roughness: 0.9,
    metalness: 0,
    envMapIntensity: 0.22,
  },
  blossomSecondary: {
    color: PINK_CANOPIES[1],
    roughness: 0.9,
    metalness: 0,
    envMapIntensity: 0.22,
  },
  broadleaf: { color: GREEN_CANOPIES[0], roughness: 0.9, metalness: 0, envMapIntensity: 0.22 },
  grassCollar: { color: '#8cb873', roughness: 0.95, metalness: 0, envMapIntensity: 0.2 },
  pavement: { color: '#d8c5aa', roughness: 0.9, metalness: 0, envMapIntensity: 0.2 },
  shrubGreen: { color: GREEN_CANOPIES[0], roughness: 0.9, metalness: 0, envMapIntensity: 0.22 },
  shrubPink: { color: PINK_CANOPIES[0], roughness: 0.9, metalness: 0, envMapIntensity: 0.22 },
  shrubWoody: { color: '#7b5a43', roughness: 0.92, metalness: 0, envMapIntensity: 0.2 },
  lens: {
    color: '#ffe5ae',
    roughness: 0.3,
    metalness: 0,
    envMapIntensity: 0.7,
    emissive: '#ffc76a',
    emissiveIntensity: 1.6,
  },
};

export type ShadowRole = 'cast' | 'receive-only';

interface ModelRoleTable {
  readonly materials: Readonly<Record<string, MaterialPaletteRole>>;
  readonly shadows: Readonly<Record<string, ShadowRole>>;
}

/** Material-name role maps from the validated intake, not heuristics. */
export const MODEL_ROLES: Readonly<Record<GLBModelKey, ModelRoleTable>> = {
  cherryBlossom: {
    materials: { timber: 'bark', blossom: 'blossomPrimary', concrete: 'pavement' },
    shadows: { timber: 'cast', blossom: 'cast', concrete: 'receive-only' },
  },
  paddockTree: {
    materials: { timber: 'bark', green: 'broadleaf', turfDark: 'grassCollar' },
    shadows: { timber: 'cast', green: 'cast', turfDark: 'receive-only' },
  },
  shrubClump: {
    materials: { grass: 'shrubGreen', charcoal: 'shrubWoody' },
    shadows: { grass: 'cast', charcoal: 'cast' },
  },
  parkSwingSet: {
    materials: {
      azure: 'preserve',
      steel: 'preserve',
      sunflower: 'preserve',
      charcoal: 'preserve',
    },
    shadows: { azure: 'cast', steel: 'cast', sunflower: 'cast', charcoal: 'cast' },
  },
  parkSeesaw: {
    materials: {
      charcoal: 'preserve',
      steel: 'preserve',
      sunflower: 'preserve',
      poppy: 'preserve',
    },
    shadows: { charcoal: 'cast', steel: 'cast', sunflower: 'cast', poppy: 'cast' },
  },
  parkLampPost: {
    materials: { charcoal: 'preserve', sunflower: 'lens' },
    shadows: { charcoal: 'cast', sunflower: 'receive-only' },
  },
  circularFlowerBed: {
    materials: {
      paving: 'preserve',
      charcoal: 'preserve',
      grass: 'preserve',
      poppy: 'preserve',
      sunflower: 'preserve',
      azure: 'preserve',
    },
    shadows: {
      paving: 'cast',
      charcoal: 'cast',
      grass: 'cast',
      poppy: 'cast',
      sunflower: 'cast',
      azure: 'cast',
    },
  },
};

export function roleForMaterial(
  model: GLBModelKey,
  materialName: string | null,
  variant: 'green' | 'pink' = 'green',
): MaterialPaletteRole {
  const role = MODEL_ROLES[model].materials[materialName ?? ''] ?? 'preserve';
  if (role === 'shrubGreen' && variant === 'pink') return 'shrubPink';
  return role;
}

export function shadowRoleForMaterial(model: GLBModelKey, materialName: string | null): ShadowRole {
  return MODEL_ROLES[model].shadows[materialName ?? ''] ?? 'cast';
}

/** Every accepted source mesh casts or receives according to its model role. */
export function isReceiveOnly(model: GLBModelKey, materialName: string | null): boolean {
  return shadowRoleForMaterial(model, materialName) === 'receive-only';
}
