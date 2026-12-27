import {
  findNearestInteractable,
  getWorldTargetAt,
  isOutside,
  type InteractableObject,
} from '@the-simsis/game-config';
import { useStore, useThree } from '@react-three/fiber';
import { Canvas } from '@react-three/fiber';
import {
  Suspense,
  lazy,
  useCallback,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react';
import * as THREE from 'three';
import { useGameStore } from '../state/useGameStore';
import { useWorldStore } from '../state/useWorldStore';
import { requestStandUp } from './interactions/actionExecutor';
import { cancelPendingSit } from './interactions/localActions';
import { fogStart } from './scene/sunlight';
import { WorldScene } from './scene/WorldScene';
import { AdaptiveQualityMonitor } from './settings/AdaptiveQualityMonitor';
import { getAdapterPowerPreference, getGraphicsConfig } from './settings/GraphicsConfig';
import { useEffectiveGraphicsConfig } from './settings/useEffectiveGraphicsConfig';
import { GraphicsEffects } from './settings/GraphicsEffects';
import { CappedFrameLoop } from './settings/CappedFrameLoop';
import { redrawOnResize } from './settings/redrawOnResize';
import { WebGLContextGuard } from './settings/WebGLContextGuard';
import { SceneCompiler } from '../boot/SceneCompiler';
import { parseRendererLabel, publishRendererLabel } from './settings/rendererInfo';
import {
  getWebGPUFallback,
  isWebGPURenderer,
  resolveRendererBackend,
  subscribeWebGPUFallback,
} from './settings/rendererBackend';
import { liveRendererProps } from './liveRendererFactory';
import { localPlayerRuntime } from './systems/localPlayer';
import { screenRay, screenToWorld } from './systems/clickToMove';
import { getActiveInteractables, getActiveWorld } from './world/activeWorld';
import { openBoxes } from '../home/homeAssembly';
import { stopAtFacade } from './scene/home/facade';
import { facadeView } from './scene/home/facadeView';
import { pieceUnderRay } from './scene/home/homeGeometry';
import { requestWorldTarget } from './world/placeActions';
import { cancelPendingPlace } from './world/placeState';

const SKY_COLOR = '#cfe6f3';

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
  useEffect(() => redrawOnResize(store, () => useGameStore.getState().panel === 'avatar'), [store]);
  return null;
}

const DOUBLE_CLICK_WINDOW_MS = 300;

/** Where a click goes: a place to walk to, and the seat or bed that is there. */
interface Pointed {
  readonly world: { readonly x: number; readonly z: number };
  readonly object: InteractableObject | null;
}

/** Each map has its own seating and fixtures. Null when the pointer is out of the world. */
function pointedAt(
  { clientX, clientY }: MouseEvent,
  camera: THREE.OrthographicCamera,
  canvas: HTMLElement,
): Pointed | null {
  const floor = screenToWorld(clientX, clientY, camera, canvas);
  if (!floor) return null;
  const objects = getActiveInteractables();
  if (useWorldStore.getState().mapId !== 'house') {
    return { world: floor, object: findNearestInteractable(objects, floor.x, floor.z) };
  }
  // At home, a click on the wall of the terrace is not one on what is behind it.
  const ray = facadeView.isDown ? null : screenRay(clientX, clientY, camera, canvas);
  const foot = ray && stopAtFacade(ray);
  const outside = !foot && isOutside(floor);
  const sameSide = objects.filter((object) => isOutside(object.position) === outside);
  return {
    world: foot ?? floor,
    object: findNearestInteractable(sameSide, floor.x, floor.z),
  };
}

/** The box of a piece to put together under the pointer (TASK-084). They may be tall: it is not the floor. */
function isOnBox(
  event: MouseEvent,
  camera: THREE.OrthographicCamera,
  canvas: HTMLElement,
): boolean {
  const { mapId, delivery } = useWorldStore.getState();
  const items = useGameStore.getState().home?.items;
  if (mapId !== 'house' || !items) return false;
  const boxes = openBoxes(items, delivery?.missing);
  const ray = boxes.length > 0 ? screenRay(event.clientX, event.clientY, camera, canvas) : null;
  if (!ray) return false;
  // The wall of the terrace hides the ones outside, whose cells are negative.
  const isWall = !facadeView.isDown && stopAtFacade(ray) !== null;
  const seen = isWall ? boxes.filter(({ at }) => at !== null && at.x >= 0) : boxes;
  return pieceUnderRay(ray, seen) !== null;
}

/** A fade, a travel, a shop dialog or the home editor owns the screen: the character waits. */
function worldInputBlocked(): boolean {
  const world = useWorldStore.getState();
  return world.busy || world.shopId !== null || world.homeEditor !== null;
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
    (event: MouseEvent): Pointed | null => {
      if (!(camera instanceof THREE.OrthographicCamera)) return null;
      // `pointedAt` measures the canvas itself, so the click is mapped with
      // CSS pixels and stays under the cursor on high-DPR displays.
      return pointedAt(event, camera, gl.domElement);
    },
    [camera, gl],
  );

  const handleClick = useCallback(
    (event: MouseEvent) => {
      const state = useGameStore.getState();
      if (state.panel !== null || state.actionMenu !== null || worldInputBlocked()) return;

      const pointed = resolveWorldTarget(event);
      if (!pointed) return;
      const { world, object } = pointed;

      // A positional transition owns the body. A ground click is queued (stand)
      // or cancels the sit and resumes walking; object clicks are ignored until
      // the character has finished standing.
      if (localPlayerRuntime.transition) {
        if (localPlayerRuntime.transition === 'standing-up') {
          if (!object) requestStandUp(world);
        } else {
          requestStandUp(object ? undefined : world);
        }
        return;
      }

      // Seated characters cannot walk; any ground click stands first.
      if (localPlayerRuntime.seated) {
        requestStandUp(object ? undefined : world);
        return;
      }

      const placeTarget = getWorldTargetAt(getActiveWorld(), world.x, world.z);
      if (placeTarget) {
        requestWorldTarget(placeTarget);
        return;
      }

      if (isOnBox(event, camera as THREE.OrthographicCamera, gl.domElement)) {
        state.openPanel('boxes');
        return;
      }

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
    [resolveWorldTarget, camera, gl],
  );

  const handleDoubleClick = useCallback(
    (event: MouseEvent) => {
      const state = useGameStore.getState();
      if (state.panel !== null || state.actionMenu !== null || worldInputBlocked()) return;

      const pointed = resolveWorldTarget(event);
      if (!pointed) return;
      const { world, object } = pointed;

      if (localPlayerRuntime.transition) {
        if (localPlayerRuntime.transition === 'standing-up' && !object) {
          requestStandUp(world, true);
        }
        if (localPlayerRuntime.transition === 'sitting-down') {
          requestStandUp(object ? undefined : world, true);
        }
        return;
      }
      if (localPlayerRuntime.seated) {
        requestStandUp(object ? undefined : world, true);
        return;
      }
      if (object) return;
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
  const mapId = useWorldStore((state) => state.mapId);
  const debugFps = isDebugFpsRequested();
  const debugPath = isDebugPathRequested();
  const debugRenderStability = isRenderStabilityRequested();
  const powerPreference = getAdapterPowerPreference(graphicsAdapter);
  // `?renderer=webgpu` opts in; a failed WebGPU start switches to WebGL and,
  // when the canvas already holds a WebGPU context, replaces the canvas.
  const webgpuFallback = useSyncExternalStore(subscribeWebGPUFallback, getWebGPUFallback);
  const backend = resolveRendererBackend(window.location.search, webgpuFallback);

  return (
    <>
      <Canvas
        key={`scene-${graphicsAdapter}-${webgpuFallback.remounts}`}
        className={`scene-canvas${controlMode === 'click' ? ' scene-canvas--click' : ''}`}
        orthographic
        camera={{ position: [23, 27, 23], zoom: 48, near: 0.1, far: 200 }}
        // Three r186+ removed PCFSoftShadowMap. "percentage" maps to the
        // supported PCFShadowMap while "basic" keeps the hard tier distinct.
        shadows={config.shadowType === 'hard' ? 'basic' : 'percentage'}
        dpr={[1, effectiveConfig.dprCap]}
        frameloop="never"
        gl={liveRendererProps(backend, powerPreference)}
      >
        <color attach="background" args={[SKY_COLOR]} />
        <fog
          attach="fog"
          args={[SKY_COLOR, fogStart(mapId, config.materialQuality), config.fogFar]}
        />
        <WebGLContextGuard onRestored={setContextRestoreRevision} />
        <CappedFrameLoop paused={creatorOpen} />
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
