/**
 * Effective graphics config = the user's preset minus the current adaptive
 * level (TASK-046). The level lives in a tiny external store that changes at
 * most once per controller cooldown, never per frame, so the components that
 * read it re-render only when a rung actually changes.
 */
import { useSyncExternalStore } from 'react';
import { useGameStore } from '../../state/useGameStore';
import {
  deriveAdaptiveConfig,
  parseAdaptiveUrlOverrides,
  type AdaptiveUrlOverrides,
} from './adaptiveQuality';
import { getGraphicsConfig, type GraphicsConfig } from './GraphicsConfig';

let currentLevel = 0;
const listeners = new Set<() => void>();

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function getLevel(): number {
  return currentLevel;
}

export function setAdaptiveLevel(level: number): void {
  if (level === currentLevel) return;
  currentLevel = level;
  for (const listener of listeners) listener();
}

export function getAdaptiveLevel(): number {
  return currentLevel;
}

let urlOverrides: AdaptiveUrlOverrides | null = null;

/** Read once per page load; the URL does not change while the game runs. */
export function getAdaptiveUrlOverrides(): AdaptiveUrlOverrides {
  if (urlOverrides === null) {
    urlOverrides =
      typeof window === 'undefined'
        ? { enabled: null, level: null, ops: null }
        : parseAdaptiveUrlOverrides(window.location.search);
  }
  return urlOverrides;
}

/** True when the controller should run (the user toggle, unless the URL pins it). */
export function useAdaptiveQualityActive(): boolean {
  const preference = useGameStore((state) => state.adaptiveQuality);
  const overrides = getAdaptiveUrlOverrides();
  if (overrides.ops !== null || overrides.level !== null) return false;
  return overrides.enabled ?? preference;
}

export function useAdaptiveLevel(): number {
  return useSyncExternalStore(subscribe, getLevel, getLevel);
}

/**
 * The config every adaptive consumer reads instead of `getGraphicsConfig`.
 * Only the DPR, SSAO, bloom, shadow-map size, LOD and planar reflection
 * consumers use it;
 * texture, material and detail consumers keep the preset on purpose.
 */
export function useEffectiveGraphicsConfig(): GraphicsConfig {
  const graphics = useGameStore((state) => state.graphics);
  const level = useAdaptiveLevel();
  const active = useAdaptiveQualityActive();
  const overrides = getAdaptiveUrlOverrides();
  const base = getGraphicsConfig(graphics);
  if (overrides.ops !== null) return deriveAdaptiveConfig(base, 0, overrides.ops);
  if (overrides.level !== null) return deriveAdaptiveConfig(base, overrides.level);
  return active ? deriveAdaptiveConfig(base, level) : base;
}
