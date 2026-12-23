/**
 * Adaptive graphics quality (TASK-046).
 *
 * The user's preset is the ceiling. When observed frame times stay above the
 * preset's budget, the controller steps down a fixed ladder of cheap runtime
 * reductions, one rung at a time; when frames are comfortably inside the budget
 * for long enough it steps back up. Only knobs that change without reloading a
 * texture, model or material program are adapted: device pixel ratio, SSAO,
 * shadow-map size, bloom, LOD distances and the planar reflection. Texture resolution, material
 * quality and scene detail always follow the preset.
 *
 * This module is pure (no React, no DOM, no three.js) so its decisions are
 * unit-tested with synthetic frame times.
 */
import { MAX_FPS } from './frameCap';
import type { GraphicsConfig } from './GraphicsConfig';

/** One runtime reduction. Ids are stable: they appear in URLs and evidence. */
export type AdaptiveOpId =
  | 'dpr-step'
  | 'reflection-off'
  | 'ssao-off'
  | 'dpr-1'
  | 'shadow-half'
  | 'bloom-off'
  // A/B-only reductions: never part of the automatic ladder, but valid in a
  // forced `?gfxOps=` list. `lod-near` was measured in TASK-046 and saved no
  // frame time on the Intel iGPU while visibly coarsening trees in view; the
  // others change the look too much.
  | 'lod-near'
  | 'vignette-off'
  | 'hdri-off'
  | 'post-off';

const MIN_SHADOW_MAP = 512;
const LOD_SCALE = 0.75;

type Mutable<T> = { -readonly [K in keyof T]: T[K] };

const OPS: Record<AdaptiveOpId, (config: Mutable<GraphicsConfig>) => void> = {
  'dpr-step': (c) => {
    c.dprCap = Math.max(1, Math.round((c.dprCap - 0.25) * 100) / 100);
  },
  'reflection-off': (c) => {
    c.planarReflectionSize = 0;
  },
  'ssao-off': (c) => {
    c.ssao = 'off';
  },
  'dpr-1': (c) => {
    c.dprCap = 1;
  },
  'shadow-half': (c) => {
    c.shadowMapSize = Math.max(MIN_SHADOW_MAP, c.shadowMapSize / 2);
  },
  'bloom-off': (c) => {
    c.bloom = 'off';
  },
  'lod-near': (c) => {
    c.lodDistances = [c.lodDistances[0] * LOD_SCALE, c.lodDistances[1] * LOD_SCALE];
    // Only the full-rig radius shrinks; the far threshold that hides a character
    // stays, so nobody disappears from the world because of a slow GPU.
    const [near, far] = c.characterLodDistances;
    if (far > 0) c.characterLodDistances = [Math.max(4, near * LOD_SCALE), far];
  },
  'vignette-off': (c) => {
    c.vignette = 'off';
  },
  'hdri-off': (c) => {
    c.hdrEnabled = false;
  },
  'post-off': (c) => {
    c.postProcessing = false;
    c.ssao = 'off';
    c.bloom = 'off';
    c.vignette = 'off';
  },
};

export const ADAPTIVE_OP_IDS = Object.freeze(Object.keys(OPS) as AdaptiveOpId[]);

/**
 * Automatic ladder, ordered by visual loss per millisecond saved: resolution
 * first (barely visible on a dense HiDPI panel), then the planar reflection (a
 * second scene render; surfaces fall back to environment reflections,
 * TASK-058), then SSAO (the most expensive full-screen pass), then the
 * remaining resolution, shadow texels and bloom.
 */
export const ADAPTIVE_LADDER: readonly AdaptiveOpId[] = Object.freeze([
  'dpr-step',
  'reflection-off',
  'ssao-off',
  'dpr-1',
  'shadow-half',
  'bloom-off',
]);

/** Frame-rate goal of every preset: the cap, because no canvas draws faster (TASK-075). */
export const ADAPTIVE_TARGET_FPS = MAX_FPS;

export function isAdaptiveOpId(value: string): value is AdaptiveOpId {
  return (ADAPTIVE_OP_IDS as readonly string[]).includes(value);
}

function applyOps(base: GraphicsConfig, ops: readonly AdaptiveOpId[]): GraphicsConfig {
  const next: Mutable<GraphicsConfig> = {
    ...base,
    lodDistances: [...base.lodDistances] as [number, number],
    characterLodDistances: [...base.characterLodDistances] as [number, number],
  };
  for (const op of ops) OPS[op](next);
  Object.freeze(next.lodDistances);
  Object.freeze(next.characterLodDistances);
  return Object.freeze(next);
}

function sameConfig(a: GraphicsConfig, b: GraphicsConfig): boolean {
  return (Object.keys(a) as (keyof GraphicsConfig)[]).every((key) => {
    const left = a[key];
    const right = b[key];
    if (Array.isArray(left) && Array.isArray(right)) {
      return left.length === right.length && left.every((value, i) => value === right[i]);
    }
    return left === right;
  });
}

/**
 * The rungs that actually change something for this preset. Low already
 * renders at DPR 1 with a 512 shadow map and no SSAO or bloom, so its ladder
 * is empty and adaptive quality never changes it.
 */
export function adaptiveLadderFor(base: GraphicsConfig): readonly AdaptiveOpId[] {
  const ladder: AdaptiveOpId[] = [];
  let current = base;
  for (const op of ADAPTIVE_LADDER) {
    const next = applyOps(current, [op]);
    if (!sameConfig(current, next)) {
      ladder.push(op);
      current = next;
    }
  }
  return Object.freeze(ladder);
}

const derivedCache = new WeakMap<GraphicsConfig, Map<string, GraphicsConfig>>();

/**
 * Config for `level` rungs below the preset, or for an explicit op list.
 * Results are cached per base config so consumers get a stable identity and
 * React memo dependencies do not churn.
 */
export function deriveAdaptiveConfig(
  base: GraphicsConfig,
  level: number,
  forcedOps: readonly AdaptiveOpId[] | null = null,
): GraphicsConfig {
  const ops = forcedOps ?? adaptiveLadderFor(base).slice(0, Math.max(0, Math.floor(level)));
  if (ops.length === 0) return base;
  const key = ops.join(',');
  let perBase = derivedCache.get(base);
  if (!perBase) {
    perBase = new Map();
    derivedCache.set(base, perBase);
  }
  const cached = perBase.get(key);
  if (cached) return cached;
  const derived = applyOps(base, ops);
  perBase.set(key, derived);
  return derived;
}

export interface AdaptiveControllerOptions {
  /** Frame-rate goal; the budget is `1000 / targetFps` ms. */
  targetFps: number;
  /** Deepest rung allowed (the ladder length for the preset). */
  maxLevel: number;
  /** Shallowest rung allowed; 0 is the preset itself. */
  minLevel?: number;
  /** Maximum samples in the rolling window. */
  windowSize?: number;
  /**
   * The window is also usable once it spans this many ms (with at least
   * `minSamples` frames), so a 5 fps device is not judged 18 s late.
   */
  windowMs?: number;
  minSamples?: number;
  /**
   * Median above `budget * degradeRatio` counts as slow. The margin covers 48 and 50 Hz screens,
   * where most capped frames last two refreshes (up to 41.7 ms) on a machine that keeps up.
   */
  degradeRatio?: number;
  /** Median at or below this many ms counts as fast. */
  recoverMs?: number;
  /** How long frames must stay slow before one step down. */
  degradeHoldMs?: number;
  /** How long frames must stay fast before one step up. */
  recoverHoldMs?: number;
  /** Minimum time between any two changes. */
  cooldownMs?: number;
  /** A drop within this time of a recovery marks that recovery as failed. */
  oscillationWindowMs?: number;
  /** Ceiling for the per-level recovery backoff. */
  maxRecoverHoldMs?: number;
}

/**
 * Frames longer than this are stalls, not load. Hidden tabs are handled by a
 * reset on `visibilitychange`; a single upload hitch is absorbed by the median.
 */
export const MAX_VALID_FRAME_MS = 1000;

/**
 * Rolling-window frame-time controller with hysteresis, cooldowns and
 * exponential backoff against oscillation. Feed it one frame delta per frame;
 * it returns the new level only when it decides to change, otherwise `null`.
 */
export class AdaptiveQualityController {
  readonly budgetMs: number;
  readonly degradeMs: number;
  readonly recoverMs: number;
  private readonly options: Required<Omit<AdaptiveControllerOptions, 'recoverMs'>>;
  private readonly samples: Float64Array;
  private readonly scratch: Float64Array;
  private count = 0;
  private cursor = 0;
  private spanMs = 0;
  private levelValue: number;
  private slowSince: number | null = null;
  private fastSince: number | null = null;
  private lastChangeAt = Number.NEGATIVE_INFINITY;
  private lastRecoveryAt = Number.NEGATIVE_INFINITY;
  /** Recovery hold per target level; doubled each time a recovery to it fails. */
  private readonly recoverHold = new Map<number, number>();

  constructor(options: AdaptiveControllerOptions) {
    const targetFps = options.targetFps > 0 ? options.targetFps : 30;
    this.options = {
      targetFps,
      maxLevel: Math.max(0, Math.floor(options.maxLevel)),
      minLevel: Math.max(0, Math.floor(options.minLevel ?? 0)),
      windowSize: options.windowSize ?? 90,
      windowMs: options.windowMs ?? 1500,
      minSamples: options.minSamples ?? 12,
      degradeRatio: options.degradeRatio ?? 1.3,
      degradeHoldMs: options.degradeHoldMs ?? 2000,
      recoverHoldMs: options.recoverHoldMs ?? 6000,
      cooldownMs: options.cooldownMs ?? 3000,
      oscillationWindowMs: options.oscillationWindowMs ?? 15000,
      maxRecoverHoldMs: options.maxRecoverHoldMs ?? 60000,
    };
    this.budgetMs = 1000 / targetFps;
    this.degradeMs = this.budgetMs * this.options.degradeRatio;
    // Frames are never shorter than the cap or the vsync interval, so there is no headroom to
    // see: "fast" means "at the budget", and the backoff handles a recovery that does not hold.
    this.recoverMs = options.recoverMs ?? this.budgetMs * 1.05;
    this.samples = new Float64Array(this.options.windowSize);
    this.scratch = new Float64Array(this.options.windowSize);
    this.levelValue = this.options.minLevel;
  }

  get level(): number {
    return this.levelValue;
  }

  /** Clears the window and timers, e.g. after a map change or a hidden tab. */
  reset(level = this.levelValue): void {
    this.levelValue = Math.min(this.options.maxLevel, Math.max(this.options.minLevel, level));
    this.clearWindow();
  }

  private clearWindow(): void {
    this.count = 0;
    this.cursor = 0;
    this.spanMs = 0;
    this.slowSince = null;
    this.fastSince = null;
  }

  /** Median of the current window, or null until the window is usable. */
  median(): number | null {
    const full = this.count >= this.options.windowSize;
    const longEnough =
      this.spanMs >= this.options.windowMs && this.count >= this.options.minSamples;
    if (!full && !longEnough) return null;
    const sorted = this.scratch.subarray(0, this.count);
    sorted.set(this.samples.subarray(0, this.count));
    sorted.sort();
    const mid = this.count >> 1;
    const upper = sorted[mid] ?? 0;
    return this.count % 2 === 0 ? ((sorted[mid - 1] ?? upper) + upper) / 2 : upper;
  }

  /**
   * Records one frame. `frameMs` is the frame delta, `nowMs` a monotonic clock.
   * Returns the new level when it changed on this frame, otherwise null.
   */
  sample(frameMs: number, nowMs: number): number | null {
    if (!Number.isFinite(frameMs) || !Number.isFinite(nowMs)) return null;
    if (frameMs <= 0 || frameMs > MAX_VALID_FRAME_MS) return null;

    if (this.count === this.options.windowSize) this.spanMs -= this.samples[this.cursor] ?? 0;
    else this.count++;
    this.samples[this.cursor] = frameMs;
    this.spanMs += frameMs;
    this.cursor = (this.cursor + 1) % this.options.windowSize;

    const median = this.median();
    if (median === null) return null;

    const slow = median > this.degradeMs;
    const fast = median <= this.recoverMs;
    this.slowSince = slow ? (this.slowSince ?? nowMs) : null;
    this.fastSince = fast ? (this.fastSince ?? nowMs) : null;

    if (nowMs - this.lastChangeAt < this.options.cooldownMs) return null;

    if (
      slow &&
      this.slowSince !== null &&
      nowMs - this.slowSince >= this.options.degradeHoldMs &&
      this.levelValue < this.options.maxLevel
    ) {
      // A drop soon after a recovery means that recovery did not hold: make the
      // next attempt to return to the shallower level wait twice as long.
      if (nowMs - this.lastRecoveryAt < this.options.oscillationWindowMs) {
        const failedLevel = this.levelValue;
        const hold = this.recoverHold.get(failedLevel) ?? this.options.recoverHoldMs;
        this.recoverHold.set(failedLevel, Math.min(this.options.maxRecoverHoldMs, hold * 2));
      }
      return this.change(this.levelValue + 1, nowMs);
    }

    if (fast && this.fastSince !== null && this.levelValue > this.options.minLevel) {
      const target = this.levelValue - 1;
      const hold = this.recoverHold.get(target) ?? this.options.recoverHoldMs;
      if (nowMs - this.fastSince >= hold) {
        this.lastRecoveryAt = nowMs;
        return this.change(target, nowMs);
      }
    }
    return null;
  }

  private change(level: number, nowMs: number): number {
    this.levelValue = level;
    this.lastChangeAt = nowMs;
    // The window describes the previous level; measure the new one afresh.
    this.clearWindow();
    return level;
  }
}

export interface AdaptiveUrlOverrides {
  /** `?adaptive=0|1` forces the controller off or on for this page load. */
  enabled: boolean | null;
  /** `?gfxLevel=N` pins a ladder level and disables the controller. */
  level: number | null;
  /** `?gfxOps=ssao-off,bloom-off` applies exactly these ops (A/B testing). */
  ops: readonly AdaptiveOpId[] | null;
}

/** Parses the diagnostic URL overrides used by benchmarks and A/B captures. */
export function parseAdaptiveUrlOverrides(search: string): AdaptiveUrlOverrides {
  const params = new URLSearchParams(search);
  const adaptive = params.get('adaptive');
  const levelRaw = params.get('gfxLevel');
  const opsRaw = params.get('gfxOps');
  const level = levelRaw !== null && /^\d{1,2}$/.test(levelRaw) ? Number(levelRaw) : null;
  const ops =
    opsRaw === null
      ? null
      : Object.freeze(
          opsRaw
            .split(',')
            .map((part) => part.trim())
            .filter(isAdaptiveOpId),
        );
  return {
    enabled: adaptive === '0' ? false : adaptive === '1' ? true : null,
    level,
    ops,
  };
}
