/**
 * TASK-021 ground-module keys, measured source constants, locked corridor and
 * run arithmetic, placement generator, role tables, and budgets.
 *
 * Pure data and arithmetic only: no React, no loader, no network. Every
 * geometric constant is either a locked spec section 4.4.2 value or a
 * measured fact from the accepted intake records
 * (`docs/reviews/TASK-021/source-selection.json`); deviations from the
 * planning assumptions are recorded in that file's `gateEvidence`.
 */

import type { PlacementMatrix, ShadowRole } from './glbModels';

export type GroundModuleKey = 'streetRoadSection' | 'streetRoadGully';

export function isGroundModuleKey(model: string): model is GroundModuleKey {
  return model === 'streetRoadSection' || model === 'streetRoadGully';
}

/** Uniform scale locked by spec section 4.4.2 and confirmed by gate 1. */
export const GROUND_MODULE_SCALE = 0.92;

/** The retained road centres (`ROAD_X` / `ROAD_Z` in `DistantScene.tsx`). */
export const GROUND_CORRIDOR_C = 19.2;

/** Measured source geometry (accepted intake records, both models identical). */
export const GROUND_SOURCE = {
  /** Full X extent along the street; `|sourceX| − 4.0006| ≤ 0.01` holds. */
  xExtent: 4.00061037018952,
  /** Cross-section half-width of the flat carriageway (source Z). */
  carriagewayHalfWidth: 2.5,
  /** Exposed carriageway surface level in source units. */
  carriagewayTopY: 0.10005035628569343,
  /** Kerb top level in source units. */
  kerbTopY: 0.37004410118334374,
  /** Pavement top level in source units (the kerb sits 0.15 m higher). */
  pavementTopY: 0.22013718263724558,
  /** Underside level in source units. */
  undersideY: -0.00005035479557733563,
} as const;

/**
 * Instance Y offset: the locked section 4.4.2 rule
 * `offsetY = −carriagewayTopY_source × s` puts the carriageway surface exactly
 * at world `y = 0`, where the decorative cars keep their contact. The planning
 * guess `offsetY = 0` is superseded by this measured value.
 */
export const GROUND_OFFSET_Y = -GROUND_SOURCE.carriagewayTopY * GROUND_MODULE_SCALE;

/** Derived world cross-section (half-widths from the road centre). */
export const GROUND_CARRIAGEWAY_HALF = GROUND_SOURCE.carriagewayHalfWidth * GROUND_MODULE_SCALE;
export const GROUND_KERB_TOP =
  (GROUND_SOURCE.kerbTopY - GROUND_SOURCE.carriagewayTopY) * GROUND_MODULE_SCALE;
export const GROUND_PAVEMENT_TOP =
  (GROUND_SOURCE.pavementTopY - GROUND_SOURCE.carriagewayTopY) * GROUND_MODULE_SCALE;

/** Module length along the street and the junction square. */
export const GROUND_MODULE_LENGTH = GROUND_SOURCE.xExtent * GROUND_MODULE_SCALE;
export const GROUND_ENVELOPE_HALF = 4 * GROUND_MODULE_SCALE;
export const GROUND_JUNCTION_MIN = GROUND_CORRIDOR_C - GROUND_ENVELOPE_HALF;
export const GROUND_JUNCTION_MAX = GROUND_CORRIDOR_C + GROUND_ENVELOPE_HALF;

export type GroundRunId = 'horizontalA' | 'horizontalB' | 'verticalA' | 'verticalB';

export interface GroundSlot {
  readonly model: GroundModuleKey;
  readonly run: GroundRunId;
  readonly index: number;
  readonly centreX: number;
  readonly centreZ: number;
  readonly rotation: number;
}

/** Locked run formula, evaluated with `c = 19.2`, `h = 3.68`, `L`. */
export const GROUND_RUN_COUNTS: Readonly<Record<'A' | 'B', number>> = {
  A: Math.ceil((GROUND_CORRIDOR_C - GROUND_ENVELOPE_HALF + 48) / GROUND_MODULE_LENGTH),
  B: Math.ceil((48 - (GROUND_CORRIDOR_C + GROUND_ENVELOPE_HALF)) / GROUND_MODULE_LENGTH),
};

/** The four gully slots: horizontal and vertical run A at index 3 and 9. */
const GULLY_SLOTS: ReadonlySet<string> = new Set(
  [
    ['horizontalA', 3],
    ['horizontalA', 9],
    ['verticalA', 3],
    ['verticalA', 9],
  ].map(([run, index]) => `${run}:${index}`),
);

export function isGullySlot(run: GroundRunId, index: number): boolean {
  return GULLY_SLOTS.has(`${run}:${index}`);
}

/**
 * All 50 locked slots in the deterministic order: horizontal run A, horizontal
 * run B, vertical run A, vertical run B, ascending index. Rotation `π/2` maps
 * source `+X → world −Z`, so each road's run A (toward the plaza) keeps the
 * source `-Z` gully side facing the plaza on both roads.
 */
export function groundModuleSlots(): readonly GroundSlot[] {
  const slots: GroundSlot[] = [];
  const length = GROUND_MODULE_LENGTH;
  for (let index = 0; index < GROUND_RUN_COUNTS.A; index += 1) {
    const centre = GROUND_JUNCTION_MIN - (index + 0.5) * length;
    slots.push({
      model: 'streetRoadSection',
      run: 'horizontalA',
      index,
      centreX: centre,
      centreZ: GROUND_CORRIDOR_C,
      rotation: 0,
    });
  }
  for (let index = 0; index < GROUND_RUN_COUNTS.B; index += 1) {
    const centre = GROUND_JUNCTION_MAX + (index + 0.5) * length;
    slots.push({
      model: 'streetRoadSection',
      run: 'horizontalB',
      index,
      centreX: centre,
      centreZ: GROUND_CORRIDOR_C,
      rotation: 0,
    });
  }
  for (let index = 0; index < GROUND_RUN_COUNTS.A; index += 1) {
    const centre = GROUND_JUNCTION_MIN - (index + 0.5) * length;
    slots.push({
      model: 'streetRoadSection',
      run: 'verticalA',
      index,
      centreX: GROUND_CORRIDOR_C,
      centreZ: centre,
      rotation: Math.PI / 2,
    });
  }
  for (let index = 0; index < GROUND_RUN_COUNTS.B; index += 1) {
    const centre = GROUND_JUNCTION_MAX + (index + 0.5) * length;
    slots.push({
      model: 'streetRoadSection',
      run: 'verticalB',
      index,
      centreX: GROUND_CORRIDOR_C,
      centreZ: centre,
      rotation: Math.PI / 2,
    });
  }
  return slots.map((slot) =>
    isGullySlot(slot.run, slot.index) ? { ...slot, model: 'streetRoadGully' } : slot,
  );
}

/**
 * Column-major `T(centreX, offsetY, centreZ) · R_y(rotation) · S(s)` instance
 * matrix; `InstancedGLB` multiplies the parsed node's own matrix afterwards.
 */
export function groundModuleMatrix(
  centreX: number,
  centreZ: number,
  rotation: number,
): PlacementMatrix {
  const scale = GROUND_MODULE_SCALE;
  const cos = Math.cos(rotation);
  const sin = Math.sin(rotation);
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
      centreX,
      GROUND_OFFSET_Y,
      centreZ,
      1,
    ],
  };
}

/** Authored instancing capacity per model; stable across tiers. */
export const GROUND_PLACEMENT_CAPACITY: Readonly<Record<GroundModuleKey, number>> = {
  streetRoadSection: 50,
  streetRoadGully: 4,
};

/**
 * Runtime placement split. The plain section always fills its 46 locked
 * slots; a not-yet-ready (or rejected) gully leaves those four slots on the
 * plain section, so the corridor is never partially covered.
 */
export function groundModulePlacements(gullyMounted: boolean): {
  readonly plain: readonly PlacementMatrix[];
  readonly gully: readonly PlacementMatrix[];
} {
  const plain: PlacementMatrix[] = [];
  const gully: PlacementMatrix[] = [];
  for (const slot of groundModuleSlots()) {
    const matrix = groundModuleMatrix(slot.centreX, slot.centreZ, slot.rotation);
    if (slot.model === 'streetRoadGully' && gullyMounted) gully.push(matrix);
    else plain.push(matrix);
  }
  return { plain, gully };
}

/**
 * Shadow-role tables authored from the accepted intake records
 * (`gateEvidence.roles`): the flat carriageway is receive-only, every other
 * mesh (kerbs, pavements, buried marking band, gully grate, inspection cover)
 * casts. No palette tint is applied, so `materials` stays empty and every
 * material resolves to `preserve`.
 */
export const GROUND_MODULE_ROLES: Readonly<
  Record<GroundModuleKey, { readonly shadows: Readonly<Record<string, ShadowRole>> }>
> = {
  streetRoadSection: {
    shadows: { tarmac: 'receive-only', render: 'cast', concrete: 'cast' },
  },
  streetRoadGully: {
    shadows: {
      tarmac: 'receive-only',
      render: 'cast',
      concrete: 'cast',
      tile: 'cast',
      steel: 'cast',
    },
  },
};

/* ------------------------------------------------------------------ *
 * Budgets: spec section 4.8 planning arithmetic and section 15 caps.
 * ------------------------------------------------------------------ */

export const GROUND_SOURCE_TRIANGLES: Readonly<Record<GroundModuleKey, number>> = {
  streetRoadSection: 512,
  streetRoadGully: 768,
};

/** Plain 46 + gully 4 instances (50/0 when the gully is rejected). */
export const GROUND_PLAIN_INSTANCES = 46;
export const GROUND_GULLY_INSTANCES = 4;

/** Batches: plain 3 meshes + gully 5 meshes, per geometry+material+role. */
export const GROUND_BATCHES = 8;
export const GROUND_INSTANCE_MATRICES = GROUND_PLAIN_INSTANCES * 3 + GROUND_GULLY_INSTANCES * 5;
export const GROUND_INSTANCE_MATRIX_BYTES = GROUND_INSTANCE_MATRICES * 16 * 4;

/** Conservative whole-frame planning deltas (main + one shadow pass). */
export const GROUND_MAIN_PASS_TRIANGLES =
  GROUND_PLAIN_INSTANCES * GROUND_SOURCE_TRIANGLES.streetRoadSection +
  GROUND_GULLY_INSTANCES * GROUND_SOURCE_TRIANGLES.streetRoadGully;
export const GROUND_WHOLE_FRAME_TRIANGLES = GROUND_MAIN_PASS_TRIANGLES * 2;
export const GROUND_WHOLE_FRAME_CALL_DELTA = GROUND_BATCHES * 2;

/** Byte caps from the accepted §4.1 records. */
export const GROUND_FILE_LIMITS: Readonly<Record<GroundModuleKey, number>> = {
  streetRoadSection: 120_200,
  streetRoadGully: 132_796,
};
export const GROUND_GROUP_CAP_BYTES =
  GROUND_FILE_LIMITS.streetRoadSection + GROUND_FILE_LIMITS.streetRoadGully;

/**
 * Section 15.4 texture ceiling: the enforced steady scene-attached bound and
 * the headroom left for this task's module textures above the measured
 * post-TASK-023/024 baseline (181,753,216 B). Both module models embed the
 * same two 512² WebP images, so the combined RGBA8+mip bound is two images.
 */
export const TASK_021_TEXTURE_STEADY_BOUND_BYTES = 195_734_228;
export const TASK_021_TEXTURE_BASELINE_BYTES = 181_753_216;
export const TASK_021_TEXTURE_HEADROOM_BYTES =
  TASK_021_TEXTURE_STEADY_BOUND_BYTES - TASK_021_TEXTURE_BASELINE_BYTES;
export const GROUND_UNIQUE_TEXTURES = 2;
export const GROUND_TEXTURE_BOUND_BYTES =
  GROUND_UNIQUE_TEXTURES * Math.ceil(512 * 512 * 4 * (4 / 3));

/** Section 15.3 superseded per-tier caps. */
export const GROUND_TIER_TRIANGLE_CAPS = {
  low: 177_654,
  medium: 1_079_391,
  high: 1_088_197,
  ultra: 1_094_723,
} as const;
export const GROUND_TIER_CALL_CAPS = {
  low: 942,
  medium: 1_523,
  high: 1_519,
  ultra: 1_516,
} as const;
