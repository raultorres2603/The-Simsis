import { getInteractableAt, getWorldTargetAt } from '@the-simsis/game-config';
import { useStore, useThree } from '@react-three/fiber';
import { Canvas, type CanvasProps } from '@react-three/fiber';
import { Suspense, lazy, useCallback, useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { useGameStore } from '../state/useGameStore';
import { useWorldStore } from '../state/useWorldStore';
import { requestStandUp } from './interactions/actionExecutor';
import { cancelPendingSit } from './interactions/localActions';
import { WorldScene } from './scene/WorldScene';
import { AdaptiveQualityMonitor } from './settings/AdaptiveQualityMonitor';
import { getAdapterPowerPreference, getGraphicsConfig } from './settings/GraphicsConfig';
import { useEffectiveGraphicsConfig } from './settings/useEffectiveGraphicsConfig';
import { GraphicsEffects } from './settings/GraphicsEffects';
import { redrawOnResize } from './settings/redrawOnResize';
import { WebGLContextGuard } from './settings/WebGLContextGuard';
import { SceneCompiler } from '../boot/SceneCompiler';
import { parseRendererLabel, publishRendererLabel } from './settings/rendererInfo';
import { isWebGPURenderer, readRendererRequest } from './settings/rendererBackend';
import { localPlayerRuntime } from './systems/localPlayer';
import { screenToWorld } from './systems/clickToMove';
import { getActiveWorld } from './world/activeWorld';
import { requestWorldTarget } from './world/placeActions';
import { cancelPendingPlace } from './world/placeState';

const SKY_COLOR = '#cfe6f3';
const FOG_NEAR = 55;

// The debug counter is compiled out of production builds and only requested
// with ?debugFps=1. The DOM half lives outside the Canvas because the R3F
// renderer cannot create DOM nodes; the sampler half runs inside it.
const DebugFpsCounter = import.meta.env.DEV
  ? lazy(() => import('./dev/FpsCounter').then((module) => ({ default: module.FpsCounter })))
  : null;
const DebugFpsOverlay = import.meta.env.DEV
  ? lazy(() => import('./dev/FpsCounter').then((module) => ({ default: module.FpsOverlay })))
  : null;
const DebugTravelHook = import.meta.env.DEV
  ? lazy(() => import('./dev/TravelHook').then((module) => ({ default: module.TravelHook })))
  : null;
const DebugPathOverlayComponent = import.meta.env.DEV
  ? lazy(() =>
      import('./scene/DebugPathOverlay').then((module) => ({
        default: module.DebugPathOverlay,
      })),
    )
  : null;
const DebugRenderStabilityProbe = import.meta.env.DEV
  ? lazy(() =>
      import('./dev/RenderStabilityProbe').then((module) => ({
        default: module.RenderStabilityProbe,
      })),
    )
  : null;

function isDebugFpsRequested(): boolean {
  return import.meta.env.DEV && new URLSearchParams(window.location.search).get('debugFps') === '1';
}

function isRenderStabilityRequested(): boolean {
  return (
    import.meta.env.DEV &&
    new URLSearchParams(window.location.search).get('renderStability') === '1'
  );
}

function isDebugPathRequested(): boolean {
  return (
    import.meta.env.DEV && new URLSearchParams(window.location.search).get('debugPath') === '1'
  );
}

/**
 * Reads the live WebGL context once per Canvas mount and publishes the
 * renderer label to the external store. Runs inside the R3F Canvas subtree.
 * Returns null — no DOM, no React state, no per-frame work.
 */
function RendererInfoProbe({ revision }: { revision: number }) {
  const gl = useThree((state) => state.gl);

  useEffect(() => {
    // WebGPU has no GL context to read the vendor string from.
    if (isWebGPURenderer(gl)) {
      publishRendererLabel(null);
      return;
    }
    try {
      const label = parseRendererLabel(gl.getContext());
      publishRendererLabel(label);
    } catch {
      publishRendererLabel(null);
    }
  }, [gl, revision]);

  return null;
}

/** See `redrawOnResize`: no black or blank frame when the canvas is resized. */
function ResizeRedraw() {
  const store = useStore();
  useEffect(() => redrawOnResize(store), [store]);
  return null;
}

const DOUBLE_CLICK_WINDOW_MS = 300;

/** Furniture lookup for the map the player is in; each map has its own seating and fixtures. */
function objectAt(x: number, z: number): ReturnType<typeof getInteractableAt> {
  return getInteractableAt(x, z, useWorldStore.getState().mapId);
}

/** A fade, a travel, or an open shop dialog owns the screen: scene clicks wait. */
function worldInputBlocked(): boolean {
  const world = useWorldStore.getState();
  return world.busy || world.shopId !== null;
}

/**
 * Click-to-move handler. Subscribes to the store, reads the live camera from
 * the R3F subtree, and writes the target/running flag directly to the mutable
 * `localPlayerRuntime` (no React re-renders per frame).
 */
function ClickToMoveInput() {
  const camera = useThree((state) => state.camera);
  const gl = useThree((state) => state.gl);
  const lastClickAt = useRef<number>(0);

  const resolveWorldTarget = useCallback(
    (event: MouseEvent): { x: number; z: number } | null => {
      if (!(camera instanceof THREE.OrthographicCamera)) return null;
      // screenToWorld measures the canvas itself, so the click is mapped with
      // CSS pixels and stays under the cursor on high-DPR displays.
      return screenToWorld(event.clientX, event.clientY, camera, gl.domElement);
    },
    [camera, gl],
  );

  const handleClick = useCallback(
    (event: MouseEvent) => {
      const state = useGameStore.getState();
      if (state.panel !== null || state.actionMenu !== null || worldInputBlocked()) return;

      const world = resolveWorldTarget(event);
      if (!world) return;

      // A positional transition owns the body. A ground click is queued (stand)
      // or cancels the sit and resumes walking; object clicks are ignored until
      // the character has finished standing.
      if (localPlayerRuntime.transition) {
        const object = objectAt(world.x, world.z);
        if (localPlayerRuntime.transition === 'standing-up') {
          if (!object) requestStandUp(world);
        } else {
          requestStandUp(object ? undefined : world);
        }
        return;
      }

      // Seated characters cannot walk; any ground click stands first.
      if (localPlayerRuntime.seated) {
        const object = objectAt(world.x, world.z);
        requestStandUp(object ? undefined : world);
        return;
      }

      const placeTarget = getWorldTargetAt(getActiveWorld(), world.x, world.z);
      if (placeTarget) {
        requestWorldTarget(placeTarget);
        return;
      }

      const object = objectAt(world.x, world.z);
      if (object) {
        cancelPendingPlace();
        cancelPendingSit();
        localPlayerRuntime.clickTarget = null;
        localPlayerRuntime.activePath = null;
        localPlayerRuntime.running = false;
        state.openActionMenu({
          objectId: object.id,
          screenX: event.clientX,
          screenY: event.clientY,
        });
        return;
      }

      cancelPendingSit();
      cancelPendingPlace();
      if (state.controlMode !== 'click') return;

      const now = event.timeStamp;
      const previousClick = lastClickAt.current;
      lastClickAt.current = now;

      if (localPlayerRuntime.running) {
        // A single click while already running cancels the run.
        localPlayerRuntime.running = false;
      } else if (previousClick > 0 && now - previousClick <= DOUBLE_CLICK_WINDOW_MS) {
        // Double-click detected: run to the new target.
        localPlayerRuntime.running = true;
        lastClickAt.current = 0;
      } else {
        localPlayerRuntime.running = false;
      }

      localPlayerRuntime.clickTarget = world;
    },
    [resolveWorldTarget],
  );

  const handleDoubleClick = useCallback(
    (event: MouseEvent) => {
      const state = useGameStore.getState();
      if (state.panel !== null || state.actionMenu !== null || worldInputBlocked()) return;

      const world = resolveWorldTarget(event);
      if (!world) return;

      if (localPlayerRuntime.transition) {
        if (localPlayerRuntime.transition === 'standing-up' && !objectAt(world.x, world.z)) {
          requestStandUp(world, true);
        }
        if (localPlayerRuntime.transition === 'sitting-down') {
          requestStandUp(objectAt(world.x, world.z) ? undefined : world, true);
        }
        return;
      }
      if (localPlayerRuntime.seated) {
        requestStandUp(objectAt(world.x, world.z) ? undefined : world, true);
        return;
      }
      if (objectAt(world.x, world.z)) return;
      if (getWorldTargetAt(getActiveWorld(), world.x, world.z)) return;
      if (state.controlMode !== 'click') return;

      // Browsers fire two `click` events followed by `dblclick`. Reset the
      // timer so the next single click does not get misclassified.
      lastClickAt.current = 0;
      localPlayerRuntime.running = true;
      localPlayerRuntime.clickTarget = world;
    },
    [resolveWorldTarget],
  );

  useEffect(() => {
    const canvas = gl.domElement;
    canvas.addEventListener('click', handleClick);
    canvas.addEventListener('dblclick', handleDoubleClick);
    return () => {
      canvas.removeEventListener('click', handleClick);
      canvas.removeEventListener('dblclick', handleDoubleClick);
    };
  }, [gl, handleClick, handleDoubleClick]);

  return null;
}

/**
 * Opt-in WebGPU renderer (`?renderer=webgpu`, `docs/specs/webgpu-live-effects.md`).
 * The factory is imported lazily so the default WebGL bundle stays unchanged.
 */
function liveRendererProps(powerPreference: 'high-performance' | 'low-power'): CanvasProps['gl'] {
  if (readRendererRequest(window.location.search) !== 'webgpu') {
    return { antialias: true, powerPreference };
  }
  return async ({ canvas }) => {
    const { createLiveRenderer } = await import('./webgpu/createLiveRenderer');
    // R3F types `gl` as WebGLRenderer; `settings/rendererBackend.ts` covers the gaps.
    return (await createLiveRenderer(canvas, powerPreference)) as unknown as THREE.WebGLRenderer;
  };
}

export function GameCanvas() {
  const graphics = useGameStore((state) => state.graphics);
  const graphicsAdapter = useGameStore((state) => state.graphicsAdapter);
  const controlMode = useGameStore((state) => state.controlMode);
  // The character creator mounts its own preview canvas. Pausing the plaza loop
  // keeps exactly one R3F scene rendering while that modal is open; the last
  // plaza frame stays visible behind the blurred backdrop.
  const creatorOpen = useGameStore((state) => state.panel === 'avatar');
  const [contextRestoreRevision, setContextRestoreRevision] = useState(0);
  const config = getGraphicsConfig(graphics);
  // Only the DPR ceiling adapts here; the shadow type and fog stay on the preset.
  const effectiveConfig = useEffectiveGraphicsConfig();
  const debugFps = isDebugFpsRequested();
  const debugPath = isDebugPathRequested();
  const debugRenderStability = isRenderStabilityRequested();
  const powerPreference = getAdapterPowerPreference(graphicsAdapter);

  return (
    <>
      <Canvas
        key={`scene-${graphicsAdapter}`}
        className={`scene-canvas${controlMode === 'click' ? ' scene-canvas--click' : ''}`}
        orthographic
        camera={{ position: [23, 27, 23], zoom: 48, near: 0.1, far: 200 }}
        // Three r186+ removed PCFSoftShadowMap. "percentage" maps to the
        // supported PCFShadowMap while "basic" keeps the hard tier distinct.
        shadows={config.shadowType === 'hard' ? 'basic' : 'percentage'}
        dpr={[1, effectiveConfig.dprCap]}
        frameloop={creatorOpen ? 'never' : 'always'}
        gl={liveRendererProps(powerPreference)}
      >
        <color attach="background" args={[SKY_COLOR]} />
        <fog attach="fog" args={[SKY_COLOR, FOG_NEAR, config.fogFar]} />
        <WebGLContextGuard onRestored={setContextRestoreRevision} />
        <ResizeRedraw />
        <WorldScene />
        <SceneCompiler />
        <GraphicsEffects key={`effects-${contextRestoreRevision}`} />
        <RendererInfoProbe revision={contextRestoreRevision} />
        <AdaptiveQualityMonitor />
        <ClickToMoveInput />
        {debugPath && DebugPathOverlayComponent ? (
          <Suspense fallback={null}>
            <DebugPathOverlayComponent />
          </Suspense>
        ) : null}
        {debugFps && DebugFpsCounter ? (
          <Suspense fallback={null}>
            <DebugFpsCounter />
          </Suspense>
        ) : null}
        {debugFps && DebugTravelHook ? (
          <Suspense fallback={null}>
            <DebugTravelHook />
          </Suspense>
        ) : null}
        {debugRenderStability && DebugRenderStabilityProbe ? (
          <Suspense fallback={null}>
            <DebugRenderStabilityProbe />
          </Suspense>
        ) : null}
      </Canvas>
      {debugFps && DebugFpsOverlay ? (
        <Suspense fallback={null}>
          <DebugFpsOverlay />
        </Suspense>
      ) : null}
    </>
  );
}
