import foliageSource from './foliage.ts?raw';
import { describe, expect, it } from 'vitest';
import { GREEN_CANOPIES, PINK_CANOPIES } from './foliage';
import {
  CANOPY_CARD_COUNTS,
  CANOPY_CARD_EDGE_RATIO,
  CANOPY_CARD_REACH_FACTOR,
  CANOPY_CLUSTER_COUNT,
  CANOPY_CLUSTER_LAYOUT,
  CANOPY_COVERAGE_BAND,
  CANOPY_SHELL_COUNT,
  CANOPY_SHELL_RADIUS_FACTORS,
  CARD_TILT_MAX,
  COMPOSITE_CORE_SCALE,
  MODEL_SEED,
  canopyBoundingBox,
  canopyCardCount,
  canopyClusterInstances,
  canopyCoverageRatio,
  canopyEnvelope,
  canopyHash,
} from './canopyComposite';
import {
  CANOPY_ENVELOPE,
  COMPOSITE_KIND,
  type CanopyTier,
  type CompositeModelKey,
} from './glbModels';

const MODELS: readonly CompositeModelKey[] = ['oliveTree', 'figTree', 'shrubClump'];
const TIERS: readonly CanopyTier[] = ['medium', 'high', 'ultra'];

/** The axes on which each extreme cluster must satisfy `|u_i| + s_i = 1`. */
const EXTREME_AXES: Readonly<Record<'tree' | 'shrub', readonly { index: number; axis: number }[]>> =
  {
    tree: [
      { index: 1, axis: 0 },
      { index: 2, axis: 0 },
      { index: 3, axis: 1 },
      { index: 4, axis: 2 },
      { index: 5, axis: 2 },
    ],
    shrub: [
      { index: 1, axis: 0 },
      { index: 1, axis: 2 },
      { index: 2, axis: 0 },
      { index: 2, axis: 2 },
      { index: 3, axis: 1 },
    ],
  };

describe('TASK-024 composite constants (section 4.4)', () => {
  it('pins every locked composite constant', () => {
    expect(CANOPY_CARD_EDGE_RATIO).toEqual({ oliveTree: 0.32, figTree: 0.32, shrubClump: 0.4 });
    expect(CANOPY_CARD_REACH_FACTOR).toBe(1.3429);
    expect(CARD_TILT_MAX).toBe(0.35);
    expect(CANOPY_SHELL_COUNT).toBe(4);
    expect(CANOPY_SHELL_RADIUS_FACTORS).toEqual([1.0, 0.78, 0.56, 0.36]);
    expect(COMPOSITE_CORE_SCALE).toBe(0.62);
    expect(CANOPY_CARD_COUNTS).toEqual({
      tree: { medium: 84, high: 120, ultra: 150 },
      shrub: { medium: 48, high: 64, ultra: 80 },
    });
    expect(CANOPY_CLUSTER_COUNT).toEqual({ tree: 6, shrub: 4 });
    expect(CANOPY_COVERAGE_BAND).toEqual([1.0, 2.6]);
    expect(MODEL_SEED).toEqual({
      oliveTree: 0x0240_0001,
      figTree: 0x0240_0002,
      shrubClump: 0x0240_0003,
    });
  });

  it('derives the reach factor from the tilt bound', () => {
    expect(Math.abs(CANOPY_CARD_REACH_FACTOR - (1 + Math.sin(CARD_TILT_MAX)))).toBeLessThan(1e-3);
  });

  it('keeps every cluster inside the normalized inner envelope', () => {
    for (const kind of ['tree', 'shrub'] as const) {
      const layout = CANOPY_CLUSTER_LAYOUT[kind];
      expect(layout).toHaveLength(CANOPY_CLUSTER_COUNT[kind]);
      layout.forEach((cluster) => {
        for (let axis = 0; axis < 3; axis += 1) {
          expect(Math.abs(cluster.u[axis]!) + cluster.s[axis]!).toBeLessThanOrEqual(1 + 1e-12);
          expect(cluster.s[axis]!).toBeGreaterThan(0);
        }
      });
      for (const { index, axis } of EXTREME_AXES[kind]) {
        const cluster = layout[index]!;
        expect(Math.abs(cluster.u[axis]!) + cluster.s[axis]!).toBeCloseTo(1, 12);
      }
    }
  });

  it('derives the locked card edges and keeps inner radii positive', () => {
    const expected = { oliveTree: 0.495125, figTree: 0.430182, shrubClump: 0.262244 } as const;
    for (const model of MODELS) {
      const envelope = canopyEnvelope(CANOPY_ENVELOPE[model], CANOPY_CARD_EDGE_RATIO[model]);
      expect(envelope.cardEdge).toBeCloseTo(expected[model], 5);
      for (const radius of envelope.innerRadii) expect(radius).toBeGreaterThan(0);
      expect(envelope.reach).toBeCloseTo((envelope.cardEdge / 2) * CANOPY_CARD_REACH_FACTOR, 12);
    }
  });
});

describe('TASK-024 composite determinism (section 4.4 / AC-07)', () => {
  it('pins the hash golden values and keeps them in [0, 1)', () => {
    expect(canopyHash('oliveTree', 0, 0)).toBe(0.14347130665555596);
    expect(canopyHash('figTree', 3, 17)).toBe(0.000993620604276657);
    expect(canopyHash('shrubClump', 1, 5)).toBe(0.7726279771886766);
    for (const model of MODELS) {
      for (let cluster = 0; cluster < 6; cluster += 1) {
        for (let card = 0; card < 40; card += 1) {
          const value = canopyHash(model, cluster, card);
          expect(value).toBeGreaterThanOrEqual(0);
          expect(value).toBeLessThan(1);
          expect(canopyHash(model, cluster, card)).toBe(value);
        }
      }
    }
  });

  it('uses only Math.imul and bit operations for the hash', () => {
    // A structural guard: the module source must not reach for Math.random,
    // Math.sin-based hashing, Date, or performance.
    const source = canopyHash.toString();
    expect(source).not.toMatch(/Math\.random|Math\.sin|Date|performance/);
    expect(source).toMatch(/Math\.imul/);
  });

  it('keeps card direction, yaw, and tilt identical across tiers', () => {
    for (const model of MODELS) {
      const medium = canopyClusterInstances(model, 'medium', 'green');
      const ultra = canopyClusterInstances(model, 'ultra', 'green');
      medium.cards.forEach((card, index) => {
        const other = ultra.cards[index]!;
        expect(other.position).toEqual(card.position);
        expect(other.quaternion).toEqual(card.quaternion);
        expect(other.scale).toEqual(card.scale);
        expect(other.color).toBe(card.color);
      });
    }
  });

  it('makes each tier a strict prefix of the next', () => {
    for (const model of MODELS) {
      const medium = canopyClusterInstances(model, 'medium', 'green').cards;
      const high = canopyClusterInstances(model, 'high', 'green').cards;
      const ultra = canopyClusterInstances(model, 'ultra', 'green').cards;
      expect(medium.length).toBeLessThan(high.length);
      expect(high.length).toBeLessThan(ultra.length);
      expect(high.slice(0, medium.length)).toEqual(medium);
      expect(ultra.slice(0, high.length)).toEqual(high);
    }
  });

  it('builds deep-equal instance arrays on consecutive calls', () => {
    for (const model of MODELS) {
      for (const tier of TIERS) {
        for (const variant of ['green', 'pink'] as const) {
          expect(canopyClusterInstances(model, tier, variant)).toEqual(
            canopyClusterInstances(model, tier, variant),
          );
        }
      }
    }
  });
});

describe('TASK-024 card counts, shells, coverage, and containment (AC-08)', () => {
  it('writes exactly the locked card and core counts', () => {
    for (const model of MODELS) {
      const kind = COMPOSITE_KIND[model];
      for (const tier of TIERS) {
        const { cards, cores } = canopyClusterInstances(model, tier, 'green');
        expect(cards).toHaveLength(CANOPY_CARD_COUNTS[kind][tier]);
        expect(canopyCardCount(model, tier)).toBe(CANOPY_CARD_COUNTS[kind][tier]);
        expect(cores).toHaveLength(CANOPY_CLUSTER_COUNT[kind]);
        // Cards divide evenly across clusters.
        expect(cards.length % CANOPY_CLUSTER_COUNT[kind]).toBe(0);
      }
    }
  });

  it('keeps the authored coverage proxy inside the band', () => {
    const expected = {
      oliveTree: { medium: 1.369, high: 1.956, ultra: 2.445 },
      figTree: { medium: 1.369, high: 1.956, ultra: 2.445 },
      shrubClump: { medium: 1.222, high: 1.63, ultra: 2.037 },
    } as const;
    for (const model of MODELS) {
      for (const tier of TIERS) {
        const ratio = canopyCoverageRatio(model, tier);
        expect(ratio).toBeGreaterThanOrEqual(CANOPY_COVERAGE_BAND[0]);
        expect(ratio).toBeLessThanOrEqual(CANOPY_COVERAGE_BAND[1]);
        expect(ratio).toBeCloseTo(expected[model][tier], 3);
      }
    }
  });

  it('keeps the composite inside the canopy envelope on every model and tier', () => {
    for (const model of MODELS) {
      const envelope = CANOPY_ENVELOPE[model];
      for (const tier of TIERS) {
        const box = canopyBoundingBox(model, tier);
        for (let axis = 0; axis < 3; axis += 1) {
          expect(box.min[axis]!).toBeGreaterThanOrEqual(envelope.min[axis]! - 1e-6);
          expect(box.max[axis]!).toBeLessThanOrEqual(envelope.max[axis]! + 1e-6);
        }
        // The crown reaches the fitted height; the residual is the card-reach
        // spread of an untitled/tilted card.
        expect(box.max[1]!).toBeGreaterThanOrEqual(envelope.max[1]! - 0.15);
        expect(box.min[1]!).toBeGreaterThanOrEqual(envelope.min[1]! - 1e-6);
      }
    }
  });
});

describe('TASK-024 palette roles (section 4.7 / AC-09)', () => {
  it('uses only the existing canopy arrays with the outer shell lighter', () => {
    const allowed = new Set<string>([
      GREEN_CANOPIES[0],
      GREEN_CANOPIES[1],
      PINK_CANOPIES[0],
      PINK_CANOPIES[1],
    ]);
    for (const model of MODELS) {
      for (const tier of TIERS) {
        const green = canopyClusterInstances(model, tier, 'green');
        const pink = canopyClusterInstances(model, tier, 'pink');
        for (const card of [...green.cards, ...pink.cards]) {
          expect(allowed.has(card.color)).toBe(true);
        }
        for (const core of [...green.cores, ...pink.cores]) {
          expect(allowed.has(core.color)).toBe(true);
        }
        // Cores take the darker entry.
        expect(green.cores.every((core) => core.color === GREEN_CANOPIES[0])).toBe(true);
        expect(pink.cores.every((core) => core.color === PINK_CANOPIES[0])).toBe(true);
      }
    }
  });

  it('puts the lighter entry on the outermost shell only', () => {
    for (const model of MODELS) {
      const { cards } = canopyClusterInstances(model, 'high', 'green');
      const clusterCount = CANOPY_CLUSTER_COUNT[COMPOSITE_KIND[model]];
      cards.forEach((card, index) => {
        const shellIndex = Math.floor(index / clusterCount) % CANOPY_SHELL_COUNT;
        expect(card.color).toBe(shellIndex === 0 ? GREEN_CANOPIES[1] : GREEN_CANOPIES[0]);
      });
    }
  });
});

describe('TASK-024 golden-angle coupling with the procedural path', () => {
  it('keeps the card rotation step identical to the foliage.ts literal', () => {
    // `foliage.ts` keeps `CARD_ROTATION_STEP` module-private, so the composite
    // repeats the literal. Reading the source turns the comment-level coupling
    // into a checked one: editing either file alone fails this test.
    expect(foliageSource).toContain('const CARD_ROTATION_STEP = 2.399963229728653;');

    // Card 1 sits on cluster 1's outermost shell, so its azimuth is the step.
    const envelope = canopyEnvelope(CANOPY_ENVELOPE.oliveTree, CANOPY_CARD_EDGE_RATIO.oliveTree);
    const cluster = CANOPY_CLUSTER_LAYOUT.tree[1]!;
    const center = [
      envelope.center[0] + cluster.u[0] * envelope.innerRadii[0],
      envelope.center[1] + cluster.u[1] * envelope.innerRadii[1],
      envelope.center[2] + cluster.u[2] * envelope.innerRadii[2],
    ];
    const radii = [
      cluster.s[0] * envelope.innerRadii[0],
      cluster.s[1] * envelope.innerRadii[1],
      cluster.s[2] * envelope.innerRadii[2],
    ];
    const card = canopyClusterInstances('oliveTree', 'medium', 'green').cards[1]!;
    const dx = (card.position[0] - center[0]!) / radii[0]!;
    const dz = (card.position[2] - center[2]!) / radii[2]!;
    expect(Math.atan2(dz, dx)).toBeCloseTo(2.399963229728653, 9);
  });
});
