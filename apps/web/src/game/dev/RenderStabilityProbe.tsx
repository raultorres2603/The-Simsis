import { useEnvironment, useGLTF, useTexture } from '@react-three/drei';
import { useThree } from '@react-three/fiber';
import { useCallback, useEffect, useMemo, useRef } from 'react';
import type * as THREE from 'three';
import { useGameStore, type ControlMode } from '../../state/useGameStore';
import {
  ALL_ASSET_ENTRIES,
  ASSET_ENTRIES,
  ASSET_PATHS,
  getTextureFilePaths,
} from '../loaders/assetManifest';
import type { GraphicsAdapterPreference, GraphicsSetting } from '../settings/GraphicsConfig';
import { getRendererLabelSnapshot } from '../settings/rendererInfo';

/**
 * Development-only forced-reproduction contract for TASK-014 (§8).
 *
 * The module is lazy-loaded behind `import.meta.env.DEV` and `?renderStability=1`
 * and is compiled out of production. It creates no visible UI and no
 * user-facing copy.
 */

const MODEL_PATHS: readonly string[] = ALL_ASSET_ENTRIES.flatMap((entry) =>
  entry.kind === 'model' ? [entry.path] : [],
);

const GRASS_PATHS: readonly string[] = getTextureFilePaths(ASSET_ENTRIES.grass);

interface StabilityMetrics {
  projectionUpdates: number;
  minimapWrites: number;
  contextLostEvents: number;
  contextRestoredEvents: number;
}

export interface RenderStabilitySnapshot {
  timestamp: number;
  graphics: GraphicsSetting;
  graphicsAdapter: GraphicsAdapterPreference;
  controlMode: ControlMode;
  contextLost: boolean;
  canvasVisibility: string;
  canvasId: string;
  contextLostEvents: number;
  contextRestoredEvents: number;
  projectionUpdates: number;
  minimapWrites: number;
  renderer: string | null;
}

export interface RenderStabilityApi {
  loseContext(): boolean;
  restoreContext(): boolean;
  cyclePostProcessing(): Promise<void>;
  resuspendAssets(): Promise<void>;
  resetMetrics(): void;
  getSnapshot(): RenderStabilitySnapshot;
}

declare global {
  interface Window {
    __simsisRenderStability?: RenderStabilityApi;
  }
}

const metrics: StabilityMetrics = {
  projectionUpdates: 0,
  minimapWrites: 0,
  contextLostEvents: 0,
  contextRestoredEvents: 0,
};

const canvasIds = new WeakMap<HTMLCanvasElement, string>();
let nextCanvasId = 0;

function canvasIdFor(canvas: HTMLCanvasElement): string {
  const existing = canvasIds.get(canvas);
  if (existing) return existing;
  nextCanvasId += 1;
  const id = `canvas-${nextCanvasId}`;
  canvasIds.set(canvas, id);
  return id;
}

/** Resolves after `count` animation frames have run. */
function waitAnimationFrames(count: number): Promise<void> {
  return new Promise((resolve) => {
    let remaining = count;
    const tick = () => {
      remaining -= 1;
      if (remaining <= 0) {
        resolve();
        return;
      }
      window.requestAnimationFrame(tick);
    };
    window.requestAnimationFrame(tick);
  });
}

/**
 * Wraps `camera.updateProjectionMatrix` with a dev-only counter and restores
 * the original method (own property or prototype) on cleanup.
 */
function installProjectionCounter(camera: THREE.Camera): () => void {
  const target = camera as THREE.Camera & {
    updateProjectionMatrix?: () => void;
  };
  const hadOwn = Object.prototype.hasOwnProperty.call(target, 'updateProjectionMatrix');
  const original = target.updateProjectionMatrix;
  if (!original) return () => undefined;

  const wrapped = function (this: THREE.Camera) {
    metrics.projectionUpdates += 1;
    return original.call(this);
  };
  target.updateProjectionMatrix = wrapped;

  return () => {
    if (hadOwn) {
      target.updateProjectionMatrix = original;
    } else {
      delete target.updateProjectionMatrix;
    }
  };
}

/**
 * Dev-only probe mounted inside the Canvas. It is inert unless both
 * `import.meta.env.DEV` and `?renderStability=1` are active.
 */
export function RenderStabilityProbe() {
  const gl = useThree((state) => state.gl);
  const camera = useThree((state) => state.camera);
  const retainedExtension = useRef<WEBGL_lose_context | null>(null);

  useEffect(() => {
    const canvas = gl.domElement;
    canvasIdFor(canvas);

    const onLost = () => {
      metrics.contextLostEvents += 1;
    };
    const onRestored = () => {
      metrics.contextRestoredEvents += 1;
    };

    canvas.addEventListener('webglcontextlost', onLost);
    canvas.addEventListener('webglcontextrestored', onRestored);
    return () => {
      canvas.removeEventListener('webglcontextlost', onLost);
      canvas.removeEventListener('webglcontextrestored', onRestored);
    };
  }, [gl]);

  useEffect(() => installProjectionCounter(camera), [camera]);

  useEffect(
    () =>
      useGameStore.subscribe((state, previous) => {
        if (state.localPosition !== previous.localPosition) {
          metrics.minimapWrites += 1;
        }
      }),
    [],
  );

  const loseContext = useCallback(() => {
    const context = gl.getContext();
    const extension = context.getExtension('WEBGL_lose_context');
    if (!extension) return false;
    retainedExtension.current = extension;
    extension.loseContext();
    return true;
  }, [gl]);

  const restoreContext = useCallback(() => {
    const extension = retainedExtension.current;
    if (!extension) return false;
    extension.restoreContext();
    return true;
  }, []);

  const cyclePostProcessing = useCallback(async () => {
    const original = useGameStore.getState().graphics;
    const temporary = original === 'low' ? 'medium' : 'low';
    useGameStore.getState().setGraphics(temporary);
    await waitAnimationFrames(2);
    useGameStore.getState().setGraphics(original);
    await waitAnimationFrames(2);
  }, []);

  const resuspendAssets = useCallback(async () => {
    for (const path of MODEL_PATHS) {
      useGLTF.clear(path);
    }
    // The grass PBR set is cached under its array of map URLs, so clearing the
    // set requires the same array key rather than three single-path clears.
    useTexture.clear([...GRASS_PATHS]);
    useEnvironment.clear({ files: ASSET_PATHS.environment1k });

    const store = useGameStore.getState();
    const originalMode = store.controlMode;
    store.setControlMode(originalMode === 'click' ? 'keyboard' : 'click');
    await waitAnimationFrames(2);
    useGameStore.getState().setControlMode(originalMode);
    await waitAnimationFrames(2);
  }, []);

  const resetMetrics = useCallback(() => {
    metrics.projectionUpdates = 0;
    metrics.minimapWrites = 0;
    metrics.contextLostEvents = 0;
    metrics.contextRestoredEvents = 0;
  }, []);

  const getSnapshot = useCallback((): RenderStabilitySnapshot => {
    const canvas = gl.domElement;
    const state = useGameStore.getState();
    return {
      timestamp: Date.now(),
      graphics: state.graphics,
      graphicsAdapter: state.graphicsAdapter,
      controlMode: state.controlMode,
      contextLost: gl.getContext().isContextLost(),
      canvasVisibility: window.getComputedStyle(canvas).visibility,
      canvasId: canvasIdFor(canvas),
      contextLostEvents: metrics.contextLostEvents,
      contextRestoredEvents: metrics.contextRestoredEvents,
      projectionUpdates: metrics.projectionUpdates,
      minimapWrites: metrics.minimapWrites,
      renderer: getRendererLabelSnapshot(),
    };
  }, [gl]);

  const api = useMemo<RenderStabilityApi>(
    () => ({
      loseContext,
      restoreContext,
      cyclePostProcessing,
      resuspendAssets,
      resetMetrics,
      getSnapshot,
    }),
    [cyclePostProcessing, getSnapshot, loseContext, resetMetrics, resuspendAssets, restoreContext],
  );

  useEffect(() => {
    window.__simsisRenderStability = api;
    return () => {
      if (window.__simsisRenderStability === api) {
        delete window.__simsisRenderStability;
      }
    };
  }, [api]);

  return null;
}
