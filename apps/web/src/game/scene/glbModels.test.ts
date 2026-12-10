import { describe, expect, it } from 'vitest';
import {
  BUSHES,
  TREES,
  assignFoliageLevels,
  createFoliageLayout,
  resolveFoliageLod,
} from './foliage';
import { getGraphicsConfig, type GraphicsSetting } from '../settings/GraphicsConfig';
import {
  BUSH_MODEL_KEY,
  CANOPY_CARD_EDGE_RATIO,
  CANOPY_ENVELOPE,
  COMPOSITE_INSTANCE_COLOR_BYTES,
  COMPOSITE_MODELS,
  FOLIAGE_GROUND_SINK,
  FOLIAGE_TARGET_HEIGHT,
  GLB_TEXTURE_BUDGET_BYTES,
  HIDDEN_CANOPY_MATERIALS,
  INSTANCE_CAPACITY,
  INSTANCE_MATRIX_BYTES,
  LOW_TEXTURE_BASELINE_BYTES,
  MODEL_ROLES,
  PALETTE_MATERIALS,
  PLACEMENT_CAPACITY,
  PROP_FITS,
  RESOURCE_BUDGET,
  SOURCE_BOUNDS,
  TASK_019_ANIMATION_MIXER_COUNT,
  TEXTURE_STEADY_BOUND_BYTES,
  TREE_MODEL_MAP,
  isCompositeModel,
  isHiddenCanopyMaterial,
  preservesSourceColorWhenTextured,
  type Bounds3,
  bushFinalHeight,
  bushLeafVariant,
  computeFit,
  computeFlowerBedFit,
  lampFacingRotation,
  modelForTree,
  nearFoliageSelection,
  placementMatrix,
  roleForMaterial,
  shadowRoleForMaterial,
  treeFinalHeight,
} from './glbModels';

const FOLLOW = { x: 0.8 * 0.32, z: 5.4 * 0.32 } as const;

/** TASK-023 section 4.4 footprint rule, reused by TASK-024 section 4.6. */
const WORLD_BOUNDS = 13.5;
const EAST_ROAD_INNER_EDGE = 16.9;
const SOUTH_ROAD_INNER_EDGE = 16.9;

function transformPoint(elements: readonly number[], point: readonly [number, number, number]) {
  const [x, y, z] = point;
  return [
    elements[0]! * x + elements[4]! * y + elements[8]! * z + elements[12]!,
    elements[1]! * x + elements[5]! * y + elements[9]! * z + elements[13]!,
    elements[2]! * x + elements[6]! * y + elements[10]! * z + elements[14]!,
  ] as const;
}

function levelsFor(tier: GraphicsSetting) {
  const layout = createFoliageLayout(TREES, BUSHES);
  const config = getGraphicsConfig(tier);
  return assignFoliageLevels(layout, FOLLOW.x, FOLLOW.z, config.lodDistances, null);
}

/** Fitted ground-footprint half-extents and the G1/G2 guard values. */
function footprint(key: string) {
  const tree = TREES.find((candidate) => candidate.key === key)!;
  const model = modelForTree(key)!;
  const bounds = SOURCE_BOUNDS[model];
  const authoredScale = tree.scale ?? 1;
  const fit = computeFit(
    bounds,
    FOLIAGE_TARGET_HEIGHT[model],
    authoredScale,
    FOLIAGE_GROUND_SINK[model],
  );
  const totalScale = authoredScale * fit.scale;
  const halfX = ((bounds.max[0] - bounds.min[0]) / 2) * totalScale;
  const halfZ = ((bounds.max[2] - bounds.min[2]) / 2) * totalScale;
  const [x, z] = tree.position;
  return {
    halfX,
    halfZ,
    g1x: Math.max(0, halfX - Math.abs(Math.abs(x) - WORLD_BOUNDS)),
    g1z: Math.max(0, halfZ - Math.abs(Math.abs(z) - WORLD_BOUNDS)),
    g2: EAST_ROAD_INNER_EDGE - (x + halfX),
    southRoad: SOUTH_ROAD_INNER_EDGE - (z + halfZ),
  };
}

describe('TASK-024 authored tree and bush mapping', () => {
  it('maps the seven broadleaf placements exactly as the section 4.6 table', () => {
    expect(TREE_MODEL_MAP).toEqual({
      'cherry-west': 'cherryBlossom',
      'west-1': 'oliveTree',
      'west-2': 'oliveTree',
      'east-1': 'figTree',
      'east-2': 'figTree',
      'north-east': 'oliveTree',
      'north-west': 'oliveTree',
      'south-center': 'cherryBlossom',
      'south-west': 'figTree',
    });
    expect(TREES.filter((tree) => tree.pink).map((tree) => tree.key)).toEqual([
      'cherry-west',
      'south-center',
    ]);
  });

  it('computes every section 4.6 final height exactly', () => {
    const expected = {
      'cherry-west': 4.884975,
      'west-1': 3.63075,
      'west-2': 4.138125,
      'east-1': 3.27,
      'east-2': 2.85,
      'north-east': 3.799875,
      'north-west': 4.138125,
      'south-center': 3.6185,
      'south-west': 3.27,
    } as const;
    for (const tree of TREES) {
      expect(treeFinalHeight(tree.key, tree.scale ?? 1)).toBeCloseTo(
        expected[tree.key as keyof typeof expected],
        6,
      );
    }
    const bushHeights = [0.77775, 0.915, 0.6588, 0.8235, 0.732, 0.68625, 0.59475];
    BUSHES.forEach((bush, index) => {
      expect(bushFinalHeight(bush.scale ?? 1)).toBeCloseTo(bushHeights[index]!, 6);
    });
  });

  it('uses the locked base targets, ground sinks, and the pink bush variant', () => {
    expect(FOLIAGE_TARGET_HEIGHT).toEqual({
      cherryBlossom: 3.6185,
      oliveTree: 3.3825,
      figTree: 2.8,
      shrubClump: 0.915,
    });
    expect(FOLIAGE_GROUND_SINK).toEqual({
      cherryBlossom: 0,
      oliveTree: 0.09,
      figTree: 0.09,
      shrubClump: 0,
    });
    expect(BUSH_MODEL_KEY).toBe('shrubClump');
    expect(bushLeafVariant(2, false)).toBe('pink');
    expect(bushLeafVariant(2, true)).toBe('pink');
    expect(bushLeafVariant(0, false)).toBe('green');
    expect(BUSHES[2]?.pink).toBe(true);
  });

  it('centres the XZ footprint and grounds the lowest point at the sink', () => {
    const bounds: Bounds3 = SOURCE_BOUNDS.oliveTree;
    const fit = computeFit(bounds, FOLIAGE_TARGET_HEIGHT.oliveTree, 1.1, 0.09);
    const matrix = placementMatrix(fit, [-15.4, 3.8], 1.8, 1.1);
    const centerX = (bounds.min[0] + bounds.max[0]) / 2;
    const centerZ = (bounds.min[2] + bounds.max[2]) / 2;
    const centre = transformPoint(matrix.elements, [centerX, bounds.min[1], centerZ]);
    expect(centre[0]).toBeCloseTo(-15.4, 6);
    expect(centre[1]).toBeCloseTo(-0.09, 6);
    expect(centre[2]).toBeCloseTo(3.8, 6);
    expect(fit.finalHeight).toBeCloseTo(3.63075, 6);
    // Uniform fit: the rotated horizontal basis has the same scale as Y.
    expect(Math.hypot(matrix.elements[0]!, matrix.elements[2]!)).toBeCloseTo(
      matrix.elements[5]!,
      10,
    );
  });

  it('keeps the sink-0 behaviour identical for the cherry', () => {
    const bounds: Bounds3 = SOURCE_BOUNDS.cherryBlossom;
    const fit = computeFit(bounds, FOLIAGE_TARGET_HEIGHT.cherryBlossom, 1.35);
    const matrix = placementMatrix(fit, [-14.2, -1.1], 0.4, 1.35);
    const centre = transformPoint(matrix.elements, [0, bounds.min[1], 0]);
    expect(centre[1]).toBeCloseTo(0, 6);
    expect(fit.finalHeight).toBeCloseTo(4.884975, 6);
  });

  it('keeps the prop fits and lamp facing rule', () => {
    expect(PROP_FITS.parkLampPost.targetHeight).toBe(3.93);
    expect(PROP_FITS.parkSwingSet.targetHeight).toBe(2.645);
    expect(PROP_FITS.parkSeesaw.targetHeight).toBe(0.675);
    expect(PROP_FITS.parkSeesaw.localPosition).toEqual([-0.2, 0, -1.45]);
    expect(PROP_FITS.parkSeesaw.rotation).toBeCloseTo(Math.PI / 2 + 0.25, 10);
    expect(PROP_FITS.circularFlowerBed.footprint).toBe(2.48);
    expect(lampFacingRotation([8.8, 8.8])).toBeCloseTo(Math.atan2(-8.8, -8.8), 10);
    const lampFit = computeFit(SOURCE_BOUNDS.parkLampPost, PROP_FITS.parkLampPost.targetHeight);
    expect(lampFit.finalHeight).toBeCloseTo(3.93, 10);
    const bedFit = computeFlowerBedFit(
      SOURCE_BOUNDS.circularFlowerBed,
      PROP_FITS.circularFlowerBed.footprint,
    );
    expect(SOURCE_BOUNDS.circularFlowerBed.max[0] - SOURCE_BOUNDS.circularFlowerBed.min[0]).toBe(3);
    expect(bedFit.scale).toBeCloseTo(2.48 / 3, 10);
    expect(bedFit.finalHeight).toBeCloseTo(0.736104 * (2.48 / 3), 6);
  });
});

describe('TASK-024 hidden canopy set and composite models', () => {
  it('pins the probe-derived hidden material names', () => {
    expect(HIDDEN_CANOPY_MATERIALS).toEqual({
      cherryBlossom: [],
      oliveTree: ['leaf', 'stone'],
      figTree: ['leaf'],
      shrubClump: ['grass'],
      parkSwingSet: [],
      parkSeesaw: [],
      parkLampPost: [],
      circularFlowerBed: [],
    });
    expect(isHiddenCanopyMaterial('oliveTree', 'leaf')).toBe(true);
    expect(isHiddenCanopyMaterial('oliveTree', 'oak')).toBe(false);
    expect(isHiddenCanopyMaterial('oliveTree', 'stone')).toBe(true);
    expect(isHiddenCanopyMaterial('figTree', 'leaf')).toBe(true);
    expect(isHiddenCanopyMaterial('shrubClump', 'grass')).toBe(true);
    expect(isHiddenCanopyMaterial('shrubClump', 'charcoal')).toBe(false);
    expect(isHiddenCanopyMaterial('cherryBlossom', 'blossom')).toBe(false);
    expect(isHiddenCanopyMaterial('oliveTree', null)).toBe(false);
  });

  it('names the composite models and leaves the cherry out', () => {
    expect([...COMPOSITE_MODELS].sort()).toEqual(['figTree', 'oliveTree', 'shrubClump']);
    expect(isCompositeModel('oliveTree')).toBe(true);
    expect(isCompositeModel('figTree')).toBe(true);
    expect(isCompositeModel('shrubClump')).toBe(true);
    expect(isCompositeModel('cherryBlossom')).toBe(false);
    expect(isCompositeModel('parkLampPost')).toBe(false);
  });

  it('pins the section 4.4 canopy envelopes', () => {
    expect(CANOPY_ENVELOPE.oliveTree).toEqual({
      min: [-1.7565334187158024, 1.6563794440220778, -1.8971693515777588],
      max: [1.6974182472833073, 3.6004204922724776, 1.9884225130081177],
    });
    expect(CANOPY_ENVELOPE.figTree).toEqual({
      min: [-1.7643359641543923, 1.1989427161659854, -1.7270232439041138],
      max: [1.2660234908572732, 2.90365332837442, 1.6038206815719604],
    });
    expect(CANOPY_ENVELOPE.shrubClump).toEqual({
      min: [-0.7470517158508301, 0.013326937112502768, -0.7449014465191193],
      max: [0.8960000276565552, 0.9729730526325181, 0.5860572139599152],
    });
    expect(CANOPY_CARD_EDGE_RATIO).toEqual({ oliveTree: 0.32, figTree: 0.32, shrubClump: 0.4 });
  });
});

describe('TASK-024 footprint guards (section 4.6)', () => {
  it('holds G1 walkable intrusion and G2 east-road clearance', () => {
    const expected = {
      'west-1': { g1x: 0, g1z: 0 },
      'west-2': { g1x: 0.928, g1z: 1.181 },
      'east-1': { g1x: 0.653, g1z: 0 },
      'east-2': { g1x: 0, g1z: 0.386 },
      'north-east': { g1x: 0, g1z: 1.299 },
      'north-west': { g1x: 0, g1z: 1.181 },
      'south-west': { g1x: 0.053, g1z: 0 },
    } as const;
    let worstG1 = 0;
    for (const [key, values] of Object.entries(expected)) {
      const guard = footprint(key);
      expect(guard.g1x).toBeCloseTo(values.g1x, 3);
      expect(guard.g1z).toBeCloseTo(values.g1z, 3);
      worstG1 = Math.max(worstG1, guard.g1x, guard.g1z);
    }
    expect(worstG1).toBeLessThanOrEqual(1.35);
    expect(worstG1).toBeCloseTo(1.299, 3);
  });

  it('holds the locked east-road clearances and the west-2 south-road distance', () => {
    expect(footprint('east-1').g2).toBeCloseTo(0.547, 3);
    expect(footprint('east-2').g2).toBeCloseTo(0.266, 3);
    expect(footprint('east-2').g2).toBeGreaterThanOrEqual(0.25);
    expect(footprint('west-2').southRoad).toBeCloseTo(2.219, 3);
    for (const key of ['west-1', 'west-2', 'north-east', 'north-west']) {
      expect(footprint(key).g2).toBeGreaterThan(9);
    }
  });
});

describe('TASK-024 near LOD partitions', () => {
  it('matches the locked Medium/High/Ultra near and mid counts at spawn', () => {
    const layout = createFoliageLayout(TREES, BUSHES);

    const low = levelsFor('low');
    expect(low.levels.filter((level) => level === 'near')).toHaveLength(2);
    const lowSelection = nearFoliageSelection(layout.placements, low.levels);
    expect(lowSelection.treeKeys).toEqual([]);
    expect(lowSelection.bushIndices).toEqual([0, 2]);

    const medium = levelsFor('medium');
    const mediumSelection = nearFoliageSelection(layout.placements, medium.levels);
    expect(mediumSelection.treeKeys).toHaveLength(3);
    expect(
      mediumSelection.treeKeys.filter((key) => modelForTree(key) === 'cherryBlossom'),
    ).toHaveLength(2);
    expect(
      mediumSelection.treeKeys.filter((key) => modelForTree(key) === 'oliveTree'),
    ).toHaveLength(0);
    expect(mediumSelection.treeKeys.filter((key) => modelForTree(key) === 'figTree')).toHaveLength(
      1,
    );
    expect(medium.levels.filter((level) => level === 'mid')).toHaveLength(6);
    expect(medium.levels.filter((level) => level === 'far')).toHaveLength(0);
    expect(mediumSelection.bushIndices).toHaveLength(7);

    const high = levelsFor('high');
    const highSelection = nearFoliageSelection(layout.placements, high.levels);
    expect(highSelection.treeKeys).toHaveLength(8);
    expect(
      highSelection.treeKeys.filter((key) => modelForTree(key) === 'cherryBlossom'),
    ).toHaveLength(2);
    expect(highSelection.treeKeys.filter((key) => modelForTree(key) === 'oliveTree')).toHaveLength(
      4,
    );
    expect(highSelection.treeKeys.filter((key) => modelForTree(key) === 'figTree')).toHaveLength(2);
    const highMid = high.levels
      .map((level, index) => ({ level, placement: layout.placements[index]! }))
      .filter((entry) => entry.level === 'mid');
    expect(highMid).toHaveLength(1);
    expect(highMid[0]?.placement.key).toBe('south-west');
    expect(highSelection.bushIndices).toHaveLength(7);

    const ultra = levelsFor('ultra');
    const ultraSelection = nearFoliageSelection(layout.placements, ultra.levels);
    expect(ultraSelection.treeKeys).toHaveLength(9);
    expect(ultraSelection.treeKeys.filter((key) => modelForTree(key) === 'figTree')).toHaveLength(
      3,
    );
    expect(ultra.levels.filter((level) => level === 'mid')).toHaveLength(0);
    expect(ultraSelection.bushIndices).toHaveLength(7);
  });

  it('does not oscillate inside the two-unit hysteresis band', () => {
    const config = getGraphicsConfig('medium');
    const [near, far] = config.lodDistances;
    expect(near).toBe(15);
    expect(far).toBe(30);
    let level = resolveFoliageLod(near, null, config.lodDistances);
    expect(level).toBe('near');
    for (const distance of [near + 0.1, near + 1.9, near + 0.4, near + 1.99, near + 0.2]) {
      level = resolveFoliageLod(distance, level, config.lodDistances);
      expect(level).toBe('near');
    }
    const swapped = resolveFoliageLod(near + 2.1, level, config.lodDistances);
    expect(swapped).toBe('mid');

    let farLevel = resolveFoliageLod(far + 1, null, config.lodDistances);
    expect(farLevel).toBe('far');
    for (const distance of [far - 0.1, far - 1.9, far - 0.4, far - 1.99]) {
      farLevel = resolveFoliageLod(distance, farLevel, config.lodDistances);
      expect(farLevel).toBe('far');
    }
  });
});

describe('TASK-024 instance and resource budgets', () => {
  it('uses exactly 111,104 bytes of maximum instance-matrix storage', () => {
    expect(INSTANCE_CAPACITY).toEqual({
      cherryBlossom: 6,
      oliveTree: 8,
      figTree: 3,
      shrubClump: 7,
      parkLampPost: 8,
      circularFlowerBed: 24,
      compositeCards: 1_610,
      compositeCores: 70,
    });
    expect(INSTANCE_MATRIX_BYTES).toBe(111_104);
    expect(COMPOSITE_INSTANCE_COLOR_BYTES).toBe(20_160);
    expect(RESOURCE_BUDGET).toEqual({
      sourceGeometries: 28,
      nonDepthMaterialVariants: 25,
      uniqueTextures: 6,
      instanceMatrixBytes: 111_104,
    });
    expect(PLACEMENT_CAPACITY.cherryBlossom).toEqual({ green: 2, pink: 0 });
    expect(PLACEMENT_CAPACITY.oliveTree).toEqual({ green: 4, pink: 0 });
    expect(PLACEMENT_CAPACITY.figTree).toEqual({ green: 3, pink: 0 });
    expect(PLACEMENT_CAPACITY.shrubClump).toEqual({ green: 6, pink: 1 });
    expect(PLACEMENT_CAPACITY.parkLampPost).toEqual({ green: 4, pink: 0 });
    expect(PLACEMENT_CAPACITY.circularFlowerBed).toEqual({ green: 4, pink: 0 });
  });

  it('reproduces the three-texture 512 bound and steady ceilings', () => {
    expect(GLB_TEXTURE_BUDGET_BYTES).toBe(4_194_306);
    expect(GLB_TEXTURE_BUDGET_BYTES).toBe(3 * Math.ceil(512 * 512 * 4 * (4 / 3)));
    expect(TEXTURE_STEADY_BOUND_BYTES).toBe(183_151_318);
    expect(LOW_TEXTURE_BASELINE_BYTES).toBe(144_354_004);
    expect(TEXTURE_STEADY_BOUND_BYTES).toBeLessThan(196_782_804);
  });

  it('creates no TASK-019/TASK-024 animation mixer', () => {
    expect(TASK_019_ANIMATION_MIXER_COUNT).toBe(0);
  });
});

describe('TASK-024 palette and shadow roles', () => {
  it('maps the validated material names to the locked palette roles', () => {
    expect(roleForMaterial('cherryBlossom', 'timber')).toBe('bark');
    expect(roleForMaterial('cherryBlossom', 'blossom')).toBe('blossomPrimary');
    expect(roleForMaterial('cherryBlossom', 'concrete')).toBe('pavement');
    expect(roleForMaterial('oliveTree', 'oak')).toBe('bark');
    expect(roleForMaterial('oliveTree', 'stone')).toBe('pavement');
    expect(roleForMaterial('figTree', 'oak')).toBe('bark');
    expect(roleForMaterial('shrubClump', 'grass', 'green')).toBe('shrubGreen');
    expect(roleForMaterial('shrubClump', 'grass', 'pink')).toBe('shrubPink');
    expect(roleForMaterial('shrubClump', 'charcoal', 'pink')).toBe('shrubWoody');
    expect(roleForMaterial('parkLampPost', 'sunflower')).toBe('lens');
    expect(roleForMaterial('parkLampPost', 'charcoal')).toBe('preserve');
    expect(roleForMaterial('circularFlowerBed', 'paving')).toBe('preserve');
    expect(roleForMaterial('parkSwingSet', 'azure')).toBe('preserve');
    expect(roleForMaterial('parkSeesaw', 'poppy')).toBe('preserve');
  });

  it('reuses the existing canopy arrays and marks receive-only collars', () => {
    expect(PALETTE_MATERIALS.bark.color).toBe('#7b5a43');
    expect(PALETTE_MATERIALS.broadleaf.color).toBe('#6fa564');
    expect(PALETTE_MATERIALS.shrubGreen.color).toBe('#6fa564');
    expect(PALETTE_MATERIALS.shrubPink.color).toBe('#f2a9bd');
    expect(PALETTE_MATERIALS.blossomPrimary.color).toBe('#f2a9bd');
    expect(PALETTE_MATERIALS.blossomSecondary.color).toBe('#f7c2cf');
    expect(PALETTE_MATERIALS.grassCollar.color).toBe('#8cb873');
    expect(PALETTE_MATERIALS.pavement.color).toBe('#d8c5aa');
    expect(PALETTE_MATERIALS.lens.emissive).toBe('#ffc76a');
    expect(PALETTE_MATERIALS.lens.emissiveIntensity).toBe(1.6);
    expect(shadowRoleForMaterial('cherryBlossom', 'concrete')).toBe('receive-only');
    expect(shadowRoleForMaterial('oliveTree', 'stone')).toBe('receive-only');
    // The kerb is hidden by the section 13 item 6 remedy, so its role is authored
    // but unexercised.
    expect(isHiddenCanopyMaterial('oliveTree', 'stone')).toBe(true);
    expect(shadowRoleForMaterial('oliveTree', 'oak')).toBe('cast');
    expect(shadowRoleForMaterial('figTree', 'oak')).toBe('cast');
    expect(shadowRoleForMaterial('parkLampPost', 'sunflower')).toBe('receive-only');
    expect(shadowRoleForMaterial('cherryBlossom', 'blossom')).toBe('cast');
    expect(Object.keys(MODEL_ROLES)).toHaveLength(8);
  });

  it('enables source-colour preservation for the two trunk models only', () => {
    expect(preservesSourceColorWhenTextured('oliveTree')).toBe(true);
    expect(preservesSourceColorWhenTextured('figTree')).toBe(true);
    for (const model of [
      'cherryBlossom',
      'shrubClump',
      'parkSwingSet',
      'parkSeesaw',
      'parkLampPost',
      'circularFlowerBed',
    ] as const) {
      expect(preservesSourceColorWhenTextured(model)).toBe(false);
    }
  });
});
