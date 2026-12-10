/**
 * TASK-024 GLB foliage/prop model keys, fits, envelopes, palette roles, and
 * budgets.
 *
 * Pure data and arithmetic only: no React, no loader, no network. The scene
 * consumes these values; tests pin the authored mapping, target heights,
 * hidden canopy sets, composite envelopes, instance-matrix storage, and
 * resource ceilings.
 */

import { GREEN_CANOPIES, PINK_CANOPIES } from './foliage';

export type GLBModelKey =
  | 'cherryBlossom'
  | 'oliveTree'
  | 'figTree'
  | 'shrubClump'
  | 'parkSwingSet'
  | 'parkSeesaw'
  | 'parkLampPost'
  | 'circularFlowerBed';

export type GLBFoliageModelKey = 'cherryBlossom' | 'oliveTree' | 'figTree' | 'shrubClump';

/** Models whose canopy mesh is hidden at render and replaced by the composite. */
export type CompositeModelKey = 'oliveTree' | 'figTree' | 'shrubClump';

/** Tiers that mount the composite; Low stays fully procedural. */
export type CanopyTier = 'medium' | 'high' | 'ultra';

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
  /** Final height after the authored placement scale and the world sink. */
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
  oliveTree: {
    min: [-1.7565334187158024, -0.00001801289901104397, -1.8971693515777588],
    max: [1.6974182472833073, 3.6004204922724776, 1.9884225130081177],
  },
  figTree: {
    min: [-1.7643359641543923, 0, -1.7270232439041138],
    max: [1.2660234908572732, 2.90365332837442, 1.6038206815719604],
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

/**
 * Canopy-mesh bounds in source units, exactly as classified by
 * `scripts/canopy-probe.mjs`. Literals only: no Box3, no geometry traversal,
 * and no per-frame work. The cherry has no composite and no entry.
 */
export const CANOPY_ENVELOPE: Readonly<Record<CompositeModelKey, Bounds3>> = {
  oliveTree: {
    min: [-1.7565334187158024, 1.6563794440220778, -1.8971693515777588],
    max: [1.6974182472833073, 3.6004204922724776, 1.9884225130081177],
  },
  figTree: {
    min: [-1.7643359641543923, 1.1989427161659854, -1.7270232439041138],
    max: [1.2660234908572732, 2.90365332837442, 1.6038206815719604],
  },
  shrubClump: {
    min: [-0.7470517158508301, 0.013326937112502768, -0.7449014465191193],
    max: [0.8960000276565552, 0.9729730526325181, 0.5860572139599152],
  },
};

/**
 * Canopy material names hidden at render. Probe-derived, not heuristic:
 * `scripts/test-canopy-probe.mjs` proves each canopy name is the `materialName`
 * of a mesh the probe classifies as canopy for the shipped file.
 *
 * `oliveTree.stone` is the section 13 item 6 remedy, applied on 2026-12-10
 * because the section 4.9 walk-under check failed: at the nearest walkable
 * point the avatar clipped the olive kerb ring for `west-2`, `north-east`, and
 * `north-west`, where the fitted kerb radius exceeded the trunk-to-bounds
 * distance. The hidden set is per model, so `west-1` loses the kerb too.
 */
export const HIDDEN_CANOPY_MATERIALS: Readonly<Record<GLBModelKey, readonly string[]>> = {
  cherryBlossom: [],
  oliveTree: ['leaf', 'stone'],
  figTree: ['leaf'],
  shrubClump: ['grass'],
  parkSwingSet: [],
  parkSeesaw: [],
  parkLampPost: [],
  circularFlowerBed: [],
};

export function isHiddenCanopyMaterial(model: GLBModelKey, materialName: string | null): boolean {
  return HIDDEN_CANOPY_MATERIALS[model].includes(materialName ?? '');
}

/** Models whose readiness also requires the staged composite materials. */
export const COMPOSITE_MODELS: ReadonlySet<GLBModelKey> = new Set<GLBModelKey>([
  'oliveTree',
  'figTree',
  'shrubClump',
]);

export function isCompositeModel(model: GLBModelKey): model is CompositeModelKey {
  return COMPOSITE_MODELS.has(model);
}

/** Composite cluster/card shape family per model. */
export const COMPOSITE_KIND: Readonly<Record<CompositeModelKey, 'tree' | 'shrub'>> = {
  oliveTree: 'tree',
  figTree: 'tree',
  shrubClump: 'shrub',
};

/** Base target heights before the authored placement scale. */
export const FOLIAGE_TARGET_HEIGHT: Readonly<Record<GLBFoliageModelKey, number>> = {
  cherryBlossom: 3.6185,
  oliveTree: 3.3825,
  figTree: 2.8,
  shrubClump: 0.915,
};

/**
 * World-space ground sink per model. The grass plane sits at `Y = -0.09`, so
 * without a sink a new model would hover above the ground. Cherry and shrub
 * stay at `0` so their accepted grounding does not regress.
 */
export const FOLIAGE_GROUND_SINK: Readonly<Record<GLBFoliageModelKey, number>> = {
  cherryBlossom: 0,
  oliveTree: 0.09,
  figTree: 0.09,
  shrubClump: 0,
};

/** The exact nine-tree mapping from the approved specification. */
export const TREE_MODEL_MAP: Readonly<Record<string, GLBFoliageModelKey>> = {
  'cherry-west': 'cherryBlossom',
  'west-1': 'oliveTree',
  'west-2': 'oliveTree',
  'east-1': 'figTree',
  'east-2': 'figTree',
  'north-east': 'oliveTree',
  'north-west': 'oliveTree',
  'south-center': 'cherryBlossom',
  'south-west': 'figTree',
};

/** Every bush uses the same source; bush-2 uses the pink leaf variant. */
export const BUSH_MODEL_KEY = 'shrubClump' as const;

export function modelForTree(key: string): GLBFoliageModelKey | null {
  return TREE_MODEL_MAP[key] ?? null;
}

export function bushLeafVariant(index: number, pink: boolean): 'green' | 'pink' {
  return pink || index === 2 ? 'pink' : 'green';
}

/**
 * Uniform fit: target height, XZ centring, Y grounding, and an optional
 * world-space sink. With `sink = 0` the behaviour is the pre-TASK-024 one.
 */
export function computeFit(
  bounds: Bounds3,
  targetHeight: number,
  authoredScale = 1,
  sink = 0,
): FitTransform {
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
    offsetY: -bounds.min[1] * scale - sink / authoredScale,
    offsetZ: -centerZ * scale,
    finalHeight: targetHeight * authoredScale - sink,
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
  if (!model) return 0;
  return FOLIAGE_TARGET_HEIGHT[model] * authoredScale - FOLIAGE_GROUND_SINK[model];
}

export function bushFinalHeight(authoredScale: number): number {
  return FOLIAGE_TARGET_HEIGHT.shrubClump * authoredScale - FOLIAGE_GROUND_SINK.shrubClump;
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

/* ------------------------------------------------------------------ *
 * Composite canopy constants (spec section 4.4, locked).
 * ------------------------------------------------------------------ */

/** Card edge as a fraction of the envelope mean radius. */
export const CANOPY_CARD_EDGE_RATIO: Readonly<Record<CompositeModelKey, number>> = {
  oliveTree: 0.32,
  figTree: 0.32,
  shrubClump: 0.4,
};

/** Deterministic tilt bound about a horizontal axis, in radians. */
export const CARD_TILT_MAX = 0.35;

/**
 * `1 + sin(CARD_TILT_MAX)` as a literal so the derived geometry is bit-identical
 * across engines. A unit test asserts the two agree within `1e-3`.
 */
export const CANOPY_CARD_REACH_FACTOR = 1.3429;

/** Mass shells per cluster. */
export const CANOPY_SHELL_COUNT = 4;

/** Shell radius factors, outermost first. */
export const CANOPY_SHELL_RADIUS_FACTORS: readonly number[] = [1.0, 0.78, 0.56, 0.36];

/** Core lump radius as a fraction of its cluster radius. */
export const COMPOSITE_CORE_SCALE = 0.62;

/** Cards per placement per tier, by composite shape family. */
export const CANOPY_CARD_COUNTS: Readonly<
  Record<'tree' | 'shrub', Readonly<Record<CanopyTier, number>>>
> = {
  tree: { medium: 84, high: 120, ultra: 150 },
  shrub: { medium: 48, high: 64, ultra: 80 },
};

/** Clusters per placement, by composite shape family. */
export const CANOPY_CLUSTER_COUNT: Readonly<Record<'tree' | 'shrub', number>> = {
  tree: 6,
  shrub: 4,
};

/** Allowed authored coverage ratio band. */
export const CANOPY_COVERAGE_BAND: readonly [number, number] = [1.0, 2.6];

/** Per-model 32-bit hash seed; the only model-specific hash input. */
export const MODEL_SEED: Readonly<Record<CompositeModelKey, number>> = {
  oliveTree: 0x0240_0001,
  figTree: 0x0240_0002,
  shrubClump: 0x0240_0003,
};

/**
 * Maximum instance-matrix storage at authored capacity: cherry 2x3, olive
 * 4x2, fig 3x1, shrub 7x1, lamps 4x2, flower beds 4x6, composite cards
 * 7x150 + 7x80, composite cores 7x6 + 7x4; 16 floats per 4x4 matrix.
 */
export const INSTANCE_CAPACITY = {
  cherryBlossom: 2 * 3,
  oliveTree: 4 * 2,
  figTree: 3 * 1,
  shrubClump: 7 * 1,
  parkLampPost: 4 * 2,
  circularFlowerBed: 4 * 6,
  compositeCards: 7 * 150 + 7 * 80,
  compositeCores: 7 * 6 + 7 * 4,
} as const;

/** Authored placement counts per leaf variant, used for batch capacities. */
export const PLACEMENT_CAPACITY: Readonly<
  Record<GLBModelKey, { readonly green: number; readonly pink: number }>
> = {
  cherryBlossom: { green: 2, pink: 0 },
  oliveTree: { green: 4, pink: 0 },
  figTree: { green: 3, pink: 0 },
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

/** Per-instance colour storage for the two composite batches. */
export const COMPOSITE_INSTANCE_COLOR_BYTES =
  (INSTANCE_CAPACITY.compositeCards + INSTANCE_CAPACITY.compositeCores) * 12;

export const RESOURCE_BUDGET = {
  sourceGeometries: 28,
  nonDepthMaterialVariants: 25,
  uniqueTextures: 6,
  instanceMatrixBytes: 111_104,
} as const;

/** Three 512x512 RGBA8+mip textures added by the two new models. */
export const GLB_TEXTURE_BUDGET_BYTES = 3 * Math.ceil(512 * 512 * 4 * (4 / 3));
export const TEXTURE_STEADY_BOUND_BYTES = 183_151_318;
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
  /**
   * When true a material that already carries a base-colour texture keeps its
   * source `color` factor and `map`; only untextured materials take the role
   * colour. False for every pre-existing model.
   */
  readonly preserveSourceColorWhenTextured: boolean;
}

/** Material-name role maps from the validated intake, not heuristics. */
export const MODEL_ROLES: Readonly<Record<GLBModelKey, ModelRoleTable>> = {
  cherryBlossom: {
    materials: { timber: 'bark', blossom: 'blossomPrimary', concrete: 'pavement' },
    shadows: { timber: 'cast', blossom: 'cast', concrete: 'receive-only' },
    preserveSourceColorWhenTextured: false,
  },
  oliveTree: {
    // `leaf` is hidden at render (HIDDEN_CANOPY_MATERIALS); its role is kept so
    // the section 13 remedy that un-hides a mesh stays a one-line change.
    materials: { oak: 'bark', stone: 'pavement', leaf: 'broadleaf' },
    shadows: { oak: 'cast', stone: 'receive-only', leaf: 'cast' },
    preserveSourceColorWhenTextured: true,
  },
  figTree: {
    materials: { oak: 'bark', leaf: 'broadleaf' },
    shadows: { oak: 'cast', leaf: 'cast' },
    preserveSourceColorWhenTextured: true,
  },
  shrubClump: {
    materials: { grass: 'shrubGreen', charcoal: 'shrubWoody' },
    shadows: { grass: 'cast', charcoal: 'cast' },
    preserveSourceColorWhenTextured: false,
  },
  parkSwingSet: {
    materials: {
      azure: 'preserve',
      steel: 'preserve',
      sunflower: 'preserve',
      charcoal: 'preserve',
    },
    shadows: { azure: 'cast', steel: 'cast', sunflower: 'cast', charcoal: 'cast' },
    preserveSourceColorWhenTextured: false,
  },
  parkSeesaw: {
    materials: {
      charcoal: 'preserve',
      steel: 'preserve',
      sunflower: 'preserve',
      poppy: 'preserve',
    },
    shadows: { charcoal: 'cast', steel: 'cast', sunflower: 'cast', poppy: 'cast' },
    preserveSourceColorWhenTextured: false,
  },
  parkLampPost: {
    materials: { charcoal: 'preserve', sunflower: 'lens' },
    shadows: { charcoal: 'cast', sunflower: 'receive-only' },
    preserveSourceColorWhenTextured: false,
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
    preserveSourceColorWhenTextured: false,
  },
};

export function roleForMaterial(
  model: GLBModelKey,
  materialName: string | null,
  variant: 'green' | 'pink' = 'green',
): MaterialPaletteRole {
  return roleForMaterialIn(MODEL_ROLES[model], materialName, variant);
}

export function shadowRoleForMaterial(model: GLBModelKey, materialName: string | null): ShadowRole {
  return shadowRoleForMaterialIn(MODEL_ROLES[model], materialName);
}

/** TASK-021 additive form: resolve roles from any explicit role table. */
export function roleForMaterialIn(
  table: { readonly materials: Readonly<Record<string, MaterialPaletteRole>> },
  materialName: string | null,
  variant: 'green' | 'pink' = 'green',
): MaterialPaletteRole {
  const role = table.materials[materialName ?? ''] ?? 'preserve';
  if (role === 'shrubGreen' && variant === 'pink') return 'shrubPink';
  return role;
}

export function shadowRoleForMaterialIn(
  table: { readonly shadows: Readonly<Record<string, ShadowRole>> },
  materialName: string | null,
): ShadowRole {
  return table.shadows[materialName ?? ''] ?? 'cast';
}

/** Every accepted source mesh casts or receives according to its model role. */
export function isReceiveOnly(model: GLBModelKey, materialName: string | null): boolean {
  return shadowRoleForMaterial(model, materialName) === 'receive-only';
}

/** Whether a textured material keeps its source colour instead of a role tint. */
export function preservesSourceColorWhenTextured(model: GLBModelKey): boolean {
  return MODEL_ROLES[model].preserveSourceColorWhenTextured;
}
