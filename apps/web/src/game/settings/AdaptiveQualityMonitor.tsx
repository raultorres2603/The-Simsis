import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import { useGameStore } from '../../state/useGameStore';
import { useWorldStore } from '../../state/useWorldStore';
import {
  ADAPTIVE_TARGET_FPS,
  AdaptiveQualityController,
  adaptiveLadderFor,
} from './adaptiveQuality';
import { getGraphicsConfig } from './GraphicsConfig';
import {
  getAdaptiveLevel,
  getAdaptiveUrlOverrides,
  setAdaptiveLevel,
  useAdaptiveQualityActive,
} from './useEffectiveGraphicsConfig';

interface AdaptiveSnapshot {
  active: boolean;
  preset: string;
  level: number;
  ladder: readonly string[];
  forcedOps: readonly string[] | null;
  forcedLevel: number | null;
  medianMs: number | null;
  budgetMs: number;
}

declare global {
  interface Window {
    /** Read-only diagnostic so benchmarks can record which rung was active. */
    __simsisAdaptiveQuality?: () => AdaptiveSnapshot;
  }
}

/**
 * Renderless frame-time monitor (TASK-046). Feeds every frame delta to the
 * pure controller inside `useFrame` at priority 0, so it never takes over
 * rendering, and publishes a level only when the controller changes it. No
 * React state is written per frame.
 */
export function AdaptiveQualityMonitor() {
  const graphics = useGameStore((state) => state.graphics);
  const mapId = useWorldStore((state) => state.mapId);
  const active = useAdaptiveQualityActive();
  const ladder = useMemo(() => adaptiveLadderFor(getGraphicsConfig(graphics)), [graphics]);
  const controller = useMemo(
    () =>
      new AdaptiveQualityController({
        targetFps: ADAPTIVE_TARGET_FPS[graphics],
        maxLevel: ladder.length,
      }),
    [graphics, ladder],
  );
  const lastFrameAt = useRef<number | null>(null);

  // A new preset, a toggle or a new map starts again from the preset itself:
  // the old measurements describe a different scene or ceiling.
  useEffect(() => {
    controller.reset(0);
    setAdaptiveLevel(0);
    lastFrameAt.current = null;
    return () => setAdaptiveLevel(0);
  }, [controller, active, mapId]);

  // A hidden tab produces no frames and then one huge delta; drop the window.
  useEffect(() => {
    const onVisibility = () => {
      controller.reset();
      lastFrameAt.current = null;
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, [controller]);

  useEffect(() => {
    const overrides = getAdaptiveUrlOverrides();
    window.__simsisAdaptiveQuality = () => ({
      active,
      preset: graphics,
      level: getAdaptiveLevel(),
      ladder,
      forcedOps: overrides.ops,
      forcedLevel: overrides.level,
      medianMs: controller.median(),
      budgetMs: controller.budgetMs,
    });
    return () => {
      delete window.__simsisAdaptiveQuality;
    };
  }, [active, controller, graphics, ladder]);

  useFrame(() => {
    if (!active || ladder.length === 0) return;
    const now = performance.now();
    const previous = lastFrameAt.current;
    lastFrameAt.current = now;
    if (previous === null) return;
    const next = controller.sample(now - previous, now);
    if (next !== null) setAdaptiveLevel(next);
  });

  return null;
}
