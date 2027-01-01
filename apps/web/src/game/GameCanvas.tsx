import { useStore, useThree } from '@react-three/fiber';
import { Canvas } from '@react-three/fiber';
import {
  Suspense,
  lazy,
  useEffect,
  useLayoutEffect,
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
import { useBootStore } from '../boot/bootStore';
import { SceneCompiler } from '../boot/SceneCompiler';
import { publishLiveEngine, readLiveEngine } from './settings/rendererInfo';
import {
  getWebGPUFallback,
  readForcedRenderer,
  resolveRendererBackend,
  subscribeWebGPUFallback,
} from './settings/rendererBackend';
import { liveRendererProps } from './liveRendererFactory';
import { localPlayerRuntime } from './systems/localPlayer';
import { attachSceneAction, type ScenePoint } from './systems/sceneAction';
import { floorUnder, targetUnder, type SceneTarget } from './systems/sceneTarget';
import { isBodyHeld } from './world/bathroom';
import { isSettled } from './world/bed';
import { remindRightClick, requestWardrobe } from './world/homeActivity';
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

/** Tells Settings which engine draws. */
function LiveEngineProbe({ revision }: { revision: number }) {
  const gl = useThree((state) => state.gl);

  useEffect(() => {
    const engine = readLiveEngine(gl);
    gl.domElement.dataset.renderer ??= engine.backend;
    publishLiveEngine(engine);
    return () => publishLiveEngine(null);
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

/** A fade, a travel, a shop dialog, the home editor or the bathroom owns the character: clicks wait. */
function worldInputBlocked(): boolean {
  const world = useWorldStore.getState();
  return world.busy || world.shopId !== null || world.homeEditor !== null || isBodyHeld();
}

/** Whether a click on the scene is for the character. */
function takesInput(): boolean {
  const { panel, actionMenu } = useGameStore.getState();
  return panel === null && actionMenu === null && !worldInputBlocked();
}

/** Does what a right click asks for (TASK-087). */
function applyTarget(
  target: SceneTarget,
  { clientX: screenX, clientY: screenY }: ScenePoint,
): void {
  const { openPanel, openActionMenu } = useGameStore.getState();
  switch (target.kind) {
    case 'boxes':
      return openPanel('boxes');
    case 'fridge':
      return openPanel('kitchen');
    case 'wardrobe':
      return requestWardrobe(target.itemId);
    case 'dish':
      return openActionMenu({ target: { kind: 'dish', id: target.dish.id }, screenX, screenY });
    case 'bathroom':
      return openActionMenu({ target: { kind: 'bathroom', id: target.itemId }, screenX, screenY });
    case 'plate':
      return openActionMenu({ target: { kind: 'plate', id: target.plate.id }, screenX, screenY });
  }
  // A seated character stands up first: seats and doors are asked for again.
  if (isSettled()) {
    if (localPlayerRuntime.transition !== 'standing-up') requestStandUp();
    return;
  }
  if (target.kind === 'place') return requestWorldTarget(target.target);
  cancelPendingPlace();
  cancelPendingSit();
  localPlayerRuntime.clickTarget = null;
  localPlayerRuntime.activePath = null;
  localPlayerRuntime.running = false;
  openActionMenu({ target: { kind: 'object', id: target.object.id }, screenX, screenY });
}

/** Walks to a point, from a seat too. */
function walkTo(point: { readonly x: number; readonly z: number }, running: boolean): void {
  // A positional transition owns the body: the walk waits for it, or cancels the way down.
  if (isSettled()) {
    requestStandUp(point, running);
    return;
  }
  cancelPendingSit();
  cancelPendingPlace();
  if (useGameStore.getState().controlMode !== 'click') return;
  localPlayerRuntime.running = running;
  localPlayerRuntime.clickTarget = { ...point };
}

/**
 * The mouse and the fingers on the scene: the left button walks and the right one acts (TASK-087). It reads
 * the live camera from the R3F subtree and writes the target directly to the mutable `localPlayerRuntime`,
 * so nothing renders again.
 */
function SceneInput() {
  const camera = useThree((state) => state.camera);
  const gl = useThree((state) => state.gl);
  const lastClickAt = useRef<number>(0);

  useEffect(() => {
    if (!(camera instanceof THREE.OrthographicCamera)) return undefined;
    const canvas = gl.domElement;

    const onAction = (point: ScenePoint): void => {
      if (!takesInput()) return;
      const target = targetUnder(point, camera, canvas);
      if (target) applyTarget(target, point);
    };

    const onClick = (event: MouseEvent): void => {
      if (!takesInput()) return;
      const point = floorUnder(event, camera, canvas);
      if (!point) return;
      const previousClick = lastClickAt.current;
      const isDouble =
        previousClick > 0 && event.timeStamp - previousClick <= DOUBLE_CLICK_WINDOW_MS;
      // A single click while already running goes back to walking.
      const running = isDouble && !localPlayerRuntime.running;
      lastClickAt.current = running ? 0 : event.timeStamp;
      walkTo(point, running);
      remindRightClick(() => targetUnder(event, camera, canvas) !== null);
    };

    const onDoubleClick = (event: MouseEvent): void => {
      if (!takesInput()) return;
      const point = floorUnder(event, camera, canvas);
      if (!point) return;
      // Browsers fire two `click` events followed by `dblclick`. Reset the timer so the next single
      // click does not get misclassified.
      lastClickAt.current = 0;
      walkTo(point, true);
    };

    if (import.meta.env.DEV) {
      // For browser checks: the page coordinates of a point of the world.
      const project = (x: number, y: number, z: number) => {
        const { left, top, width, height } = canvas.getBoundingClientRect();
        const point = new THREE.Vector3(x, y, z).project(camera);
        return { x: left + ((point.x + 1) / 2) * width, y: top + ((1 - point.y) / 2) * height };
      };
      Object.assign(window, { __simsisProject: project });
    }

    const detach = attachSceneAction(canvas, onAction);
    canvas.addEventListener('click', onClick);
    canvas.addEventListener('dblclick', onDoubleClick);
    return () => {
      detach();
      canvas.removeEventListener('click', onClick);
      canvas.removeEventListener('dblclick', onDoubleClick);
    };
  }, [camera, gl]);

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
  const rendererPreference = useGameStore((state) => state.rendererPreference);
  // WebGPU when it was chosen or asked for. When it fails, WebGL takes over, on a new canvas if this
  // one already holds a WebGPU context.
  const webgpuFallback = useSyncExternalStore(subscribeWebGPUFallback, getWebGPUFallback);
  const { search } = window.location;
  const backend = resolveRendererBackend(search, rendererPreference, webgpuFallback);
  const isForced = readForcedRenderer(search) !== null;
  const canvasKey = `scene-${graphicsAdapter}-${webgpuFallback.remounts}`;
  const drawnCanvas = useRef(canvasKey);
  useLayoutEffect(() => {
    if (drawnCanvas.current === canvasKey) return;
    drawnCanvas.current = canvasKey;
    useBootStore.getState().restartScene();
  }, [canvasKey]);

  return (
    <>
      <Canvas
        key={canvasKey}
        className={`scene-canvas${controlMode === 'click' ? ' scene-canvas--click' : ''}`}
        orthographic
        camera={{ position: [23, 27, 23], zoom: 48, near: 0.1, far: 200 }}
        // Three r186+ removed PCFSoftShadowMap. "percentage" maps to the
        // supported PCFShadowMap while "basic" keeps the hard tier distinct.
        shadows={config.shadowType === 'hard' ? 'basic' : 'percentage'}
        dpr={[1, effectiveConfig.dprCap]}
        frameloop="never"
        gl={liveRendererProps(backend, powerPreference, isForced)}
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
        <LiveEngineProbe revision={contextRestoreRevision} />
        <AdaptiveQualityMonitor />
        <SceneInput />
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
