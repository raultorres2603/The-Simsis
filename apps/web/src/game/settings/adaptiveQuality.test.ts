import { describe, expect, it } from 'vitest';
import { FrameGate, MAX_FPS } from './frameCap';
import {
  ADAPTIVE_TARGET_FPS,
  AdaptiveQualityController,
  MAX_VALID_FRAME_MS,
  adaptiveLadderFor,
  deriveAdaptiveConfig,
  parseAdaptiveUrlOverrides,
} from './adaptiveQuality';
import { GRAPHICS_SETTINGS, getGraphicsConfig } from './GraphicsConfig';

interface Change {
  at: number;
  level: number;
}

/** Feeds constant frames for `durationMs`, starting at `start`. */
function feed(
  controller: AdaptiveQualityController,
  frameMs: number | ((index: number) => number),
  durationMs: number,
  start = 0,
): { changes: Change[]; end: number } {
  const changes: Change[] = [];
  let now = start;
  let index = 0;
  while (now - start < durationMs) {
    const ms = typeof frameMs === 'function' ? frameMs(index) : frameMs;
    now += ms;
    index++;
    const next = controller.sample(ms, now);
    if (next !== null) changes.push({ at: now, level: next });
  }
  return { changes, end: now };
}

function controllerFor(
  options: Partial<ConstructorParameters<typeof AdaptiveQualityController>[0]> = {},
) {
  return new AdaptiveQualityController({ targetFps: 60, maxLevel: 6, ...options });
}

describe('adaptive ladder', () => {
  it('only keeps rungs that change something for each preset', () => {
    expect(adaptiveLadderFor(getGraphicsConfig('low'))).toEqual([]);
    expect(adaptiveLadderFor(getGraphicsConfig('medium'))).toEqual([
      'dpr-step',
      'ssao-off',
      'shadow-half',
      'bloom-off',
    ]);
    for (const tier of ['high', 'ultra'] as const) {
      expect(adaptiveLadderFor(getGraphicsConfig(tier))).toEqual([
        'dpr-step',
        'reflection-off',
        'ssao-off',
        'dpr-1',
        'shadow-half',
        'bloom-off',
      ]);
    }
  });

  it('never goes above the preset and keeps every bound on the deepest rung', () => {
    for (const tier of GRAPHICS_SETTINGS) {
      const base = getGraphicsConfig(tier);
      const deepest = deriveAdaptiveConfig(base, adaptiveLadderFor(base).length);
      expect(deepest.dprCap).toBeGreaterThanOrEqual(1);
      expect(deepest.dprCap).toBeLessThanOrEqual(base.dprCap);
      expect(deepest.shadowMapSize).toBeGreaterThanOrEqual(512);
      expect(deepest.shadowMapSize).toBeLessThanOrEqual(base.shadowMapSize);
      // LOD distances are not on the automatic ladder (measured: no gain).
      expect(deepest.lodDistances).toEqual(base.lodDistances);
      expect(deepest.characterLodDistances).toEqual(base.characterLodDistances);
      // Texture, material and detail settings are never adapted.
      expect(deepest.textureScale).toBe(base.textureScale);
      expect(deepest.anisotropy).toBe(base.anisotropy);
      expect(deepest.characterCountCap).toBe(base.characterCountCap);
      expect(deepest.hdrEnabled).toBe(base.hdrEnabled);
      expect(deepest.postProcessing).toBe(base.postProcessing);
      // The planar reflection is the only reflection knob the ladder touches.
      expect(deepest.planarReflectionSize).toBe(0);
      expect(deepest.planarFloors).toBe(base.planarFloors);
    }
  });

  it('turns the planar reflection off at the second rung and never raises it (TASK-058)', () => {
    for (const tier of ['high', 'ultra'] as const) {
      const base = getGraphicsConfig(tier);
      expect(deriveAdaptiveConfig(base, 1).planarReflectionSize).toBe(base.planarReflectionSize);
      expect(deriveAdaptiveConfig(base, 2).planarReflectionSize).toBe(0);
      for (let level = 0; level <= adaptiveLadderFor(base).length; level++) {
        const derived = deriveAdaptiveConfig(base, level);
        expect(derived.planarReflectionSize).toBeLessThanOrEqual(base.planarReflectionSize);
        expect(derived.planarReflectionInterval).toBe(base.planarReflectionInterval);
      }
    }
    // Medium has no planar pass, so the rung is skipped there.
    expect(adaptiveLadderFor(getGraphicsConfig('medium'))).not.toContain('reflection-off');
  });

  it('never changes Low, whose ladder is empty', () => {
    const base = getGraphicsConfig('low');
    expect(deriveAdaptiveConfig(base, 3)).toBe(base);
  });

  it('keeps capsule-only characters capsule-only and the far radius when lod-near is forced', () => {
    const low = getGraphicsConfig('low');
    expect(deriveAdaptiveConfig(low, 0, ['lod-near']).characterLodDistances).toEqual(
      low.characterLodDistances,
    );
    const high = getGraphicsConfig('high');
    const near = deriveAdaptiveConfig(high, 0, ['lod-near']);
    expect(near.lodDistances[0]).toBeLessThan(high.lodDistances[0]);
    expect(near.characterLodDistances[1]).toBe(high.characterLodDistances[1]);
  });

  it('returns the preset at level 0 and a stable frozen copy otherwise', () => {
    const base = getGraphicsConfig('high');
    expect(deriveAdaptiveConfig(base, 0)).toBe(base);
    const one = deriveAdaptiveConfig(base, 1);
    expect(one).not.toBe(base);
    expect(deriveAdaptiveConfig(base, 1)).toBe(one);
    expect(Object.isFrozen(one)).toBe(true);
    expect(Object.isFrozen(one.lodDistances)).toBe(true);
    expect(one.dprCap).toBe(1.25);
    expect(base.dprCap).toBe(1.5);
    // Levels past the ladder clamp to the deepest rung.
    expect(deriveAdaptiveConfig(base, 99)).toBe(deriveAdaptiveConfig(base, 6));
  });

  it('applies an explicit op list for A/B captures', () => {
    const base = getGraphicsConfig('ultra');
    const config = deriveAdaptiveConfig(base, 0, ['vignette-off', 'hdri-off']);
    expect(config.vignette).toBe('off');
    expect(config.hdrEnabled).toBe(false);
    expect(config.ssao).toBe(base.ssao);
    const post = deriveAdaptiveConfig(base, 0, ['post-off']);
    expect(post.postProcessing).toBe(false);
    expect([post.ssao, post.bloom, post.vignette]).toEqual(['off', 'off', 'off']);
  });

  it('does not lower the quality because of the frame-rate cap, and recovers under it', () => {
    // Frame times of a machine that keeps up on 48, 50, 60, 75 and 144 Hz screens.
    for (const hz of [48, 50, 60, 75, 144]) {
      const controller = controllerFor({ targetFps: ADAPTIVE_TARGET_FPS });
      const gate = new FrameGate(MAX_FPS);
      let previous = 0;
      for (let i = 1; i < hz * 60; i++) {
        const now = (i * 1000) / hz;
        if (!gate.accept(now)) continue;
        controller.sample(now - previous, now);
        previous = now;
      }
      expect(controller.level, `${hz} Hz`).toBe(0);
    }
    const degraded = controllerFor({ targetFps: ADAPTIVE_TARGET_FPS });
    degraded.reset(1);
    feed(degraded, 1000 / MAX_FPS, 10_000);
    expect(degraded.level).toBe(0);
  });
});

describe('AdaptiveQualityController', () => {
  it('steps down one level after sustained slow frames', () => {
    const controller = controllerFor();
    const { changes } = feed(controller, 30, 4000);
    expect(changes).toHaveLength(1);
    expect(changes[0]?.level ?? Number.NaN).toBe(1);
    // Window (1.5 s) plus the 2 s hold.
    expect(changes[0]?.at ?? Number.NaN).toBeGreaterThanOrEqual(3500);
  });

  it('keeps stepping down gradually, one rung per cooldown', () => {
    const controller = controllerFor({ maxLevel: 3 });
    const { changes } = feed(controller, 30, 30_000);
    expect(changes.map((change) => change.level)).toEqual([1, 2, 3]);
    for (let i = 1; i < changes.length; i++) {
      expect(
        (changes[i]?.at ?? Number.NaN) - (changes[i - 1]?.at ?? Number.NaN),
      ).toBeGreaterThanOrEqual(3000);
    }
    expect(controller.level).toBe(3);
  });

  it('ignores isolated spikes', () => {
    const controller = controllerFor();
    const { changes } = feed(controller, (i) => (i % 20 === 0 ? 200 : 15), 60_000);
    expect(changes).toEqual([]);
    expect(controller.level).toBe(0);
  });

  it('ignores a short slow burst shorter than the hold', () => {
    const controller = controllerFor();
    let { end } = feed(controller, 15, 3000);
    ({ end } = feed(controller, 30, 1500, end));
    const { changes } = feed(controller, 15, 10_000, end);
    expect(controller.level).toBe(0);
    expect(changes).toEqual([]);
  });

  it('recovers one level after sustained fast frames', () => {
    const controller = controllerFor();
    controller.reset(2);
    const { changes } = feed(controller, 16, 20_000);
    expect(changes.map((change) => change.level)).toEqual([1, 0]);
    expect(changes[0]?.at ?? Number.NaN).toBeGreaterThanOrEqual(6000);
  });

  it('holds its level inside the hysteresis band', () => {
    const controller = controllerFor();
    controller.reset(1);
    // 18 ms is slower than the 17.5 ms recovery line but faster than 21.7 ms.
    const { changes } = feed(controller, 18, 60_000);
    expect(changes).toEqual([]);
    expect(controller.level).toBe(1);
  });

  it('backs off after a recovery that did not hold', () => {
    const controller = controllerFor();
    let { changes, end } = feed(controller, 30, 4000);
    expect(changes.map((c) => c.level)).toEqual([1]);
    ({ changes, end } = feed(controller, 16, 8000, end));
    expect(changes.map((c) => c.level)).toEqual([0]);
    const recoveredAt = changes[0]?.at ?? Number.NaN;
    ({ changes, end } = feed(controller, 30, 5000, end));
    expect(changes.map((c) => c.level)).toEqual([1]);
    expect((changes[0]?.at ?? Number.NaN) - recoveredAt).toBeLessThan(15_000);
    // The second recovery now needs 12 s of fast frames instead of 6 s.
    const fastStart = end;
    ({ changes } = feed(controller, 16, 20_000, end));
    expect(changes.map((c) => c.level)).toEqual([0]);
    expect((changes[0]?.at ?? Number.NaN) - fastStart).toBeGreaterThanOrEqual(12_000);
  });

  it('never leaves its min and max bounds', () => {
    const slow = controllerFor({ maxLevel: 2 });
    feed(slow, 40, 60_000);
    expect(slow.level).toBe(2);
    const fast = controllerFor({ minLevel: 1 });
    expect(fast.level).toBe(1);
    feed(fast, 10, 60_000);
    expect(fast.level).toBe(1);
    const none = controllerFor({ maxLevel: 0 });
    expect(feed(none, 40, 30_000).changes).toEqual([]);
  });

  it('ignores invalid and stalled readings', () => {
    const controller = controllerFor();
    for (const value of [Number.NaN, Number.POSITIVE_INFINITY, -5, 0, MAX_VALID_FRAME_MS + 1]) {
      for (let i = 0; i < 200; i++) expect(controller.sample(value, i * 16)).toBeNull();
    }
    expect(controller.median()).toBeNull();
    expect(controller.level).toBe(0);
  });

  it('reacts within seconds on a very slow device', () => {
    const controller = controllerFor({ targetFps: 30 });
    const { changes } = feed(controller, 200, 6000);
    expect(changes.map((c) => c.level)).toEqual([1]);
  });

  it('reset clears the window and clamps the level', () => {
    const controller = controllerFor({ maxLevel: 3 });
    feed(controller, 30, 1600);
    expect(controller.median()).not.toBeNull();
    controller.reset();
    expect(controller.median()).toBeNull();
    controller.reset(9);
    expect(controller.level).toBe(3);
    controller.reset(-2);
    expect(controller.level).toBe(0);
  });
});

describe('parseAdaptiveUrlOverrides', () => {
  it('reads the diagnostic overrides', () => {
    expect(parseAdaptiveUrlOverrides('')).toEqual({ enabled: null, level: null, ops: null });
    expect(parseAdaptiveUrlOverrides('?adaptive=0').enabled).toBe(false);
    expect(parseAdaptiveUrlOverrides('?adaptive=1').enabled).toBe(true);
    expect(parseAdaptiveUrlOverrides('?adaptive=yes').enabled).toBeNull();
    expect(parseAdaptiveUrlOverrides('?gfxLevel=3').level).toBe(3);
    expect(parseAdaptiveUrlOverrides('?gfxLevel=-1').level).toBeNull();
    expect(parseAdaptiveUrlOverrides('?gfxLevel=abc').level).toBeNull();
    expect(parseAdaptiveUrlOverrides('?gfxOps=ssao-off,%20bloom-off,nope').ops).toEqual([
      'ssao-off',
      'bloom-off',
    ]);
  });
});
