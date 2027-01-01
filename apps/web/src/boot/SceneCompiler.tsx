import { useThree } from '@react-three/fiber';
import { useEffect } from 'react';
import {
  WebGLRenderTarget,
  type Camera,
  type Object3D,
  type Scene,
  type WebGLRenderer,
} from 'three';
import { onceSceneDrawn } from '../game/settings/frameCap';
import { isWebGPURenderer, withDisplayOutput } from '../game/settings/rendererBackend';
import { useEffectiveGraphicsConfig } from '../game/settings/useEffectiveGraphicsConfig';
import { useWorldStore } from '../state/useWorldStore';
import { useBootStore } from './bootStore';

const nextFrame = (): Promise<void> =>
  new Promise((resolve) => {
    onceSceneDrawn(resolve);
  });

const wait = (ms: number): Promise<void> =>
  new Promise((resolve) => {
    window.setTimeout(resolve, ms);
  });

// One compile loop per renderer and map visit: a visit that was compiled is not
// compiled again, and one that was cut short (another canvas, map or tier, or
// React StrictMode) no longer counts nor reports.
const compiledVisits = new WeakMap<object, string>();

const COMPILE_BUDGET_MS = 8000;
const SETTLE_STEP_MS = 90;

/**
 * Compiles `scene` for the pipeline that will actually draw it.
 *
 * three.js keys a program on the bound render target: drawing into a target
 * selects `NoToneMapping` and linear output, drawing to the canvas selects the
 * renderer's tone mapping and sRGB output. When the post-processing composer is
 * mounted the scene is drawn into the composer's input buffer, so a compile
 * against the canvas produced programs the frame never used, and every object
 * that was off-screen during boot (characters, distant trees) linked
 * synchronously the first time it scrolled into view (TASK-049). Binding a
 * scratch target during the synchronous part of `compileAsync` selects the
 * composer variant; the target's size and texel type do not enter the key.
 */
export function compileForPipeline(
  gl: WebGLRenderer,
  scene: Object3D,
  camera: Camera,
  target: WebGLRenderTarget | null,
  targetScene: Scene | null = null,
): Promise<unknown> {
  // `targetScene` supplies the lights when `scene` is only a subtree of it.
  if (!target) return gl.compileAsync(scene, camera, targetScene);
  const previous = gl.getRenderTarget();
  gl.setRenderTarget(target);
  try {
    return gl.compileAsync(scene, camera, targetScene);
  } finally {
    gl.setRenderTarget(previous);
  }
}

/** Programs built so far; each engine counts them in its own place. */
function countPrograms(gl: WebGLRenderer): number {
  const memory = gl.info.memory as { programs?: number };
  return gl.info.programs?.length ?? memory.programs ?? 0;
}

/**
 * Compiles the mounted map before the HUD is revealed.
 *
 * The measurement in `docs/reviews/TASK-034` shows the boot stall is shader
 * link/first-use validation, not texture generation. `WebGLRenderer.compileAsync`
 * links every material variant with `KHR_parallel_shader_compile` and waits
 * without blocking the main thread; the loop repeats until the program count is
 * stable so materials that staged after the first pass still get compiled
 * before the first interactive frame.
 */
export function SceneCompiler() {
  const gl = useThree((state) => state.gl);
  const scene = useThree((state) => state.scene);
  const camera = useThree((state) => state.camera);
  const generation = useWorldStore((state) => state.generation);
  // The composer decides which program variant the scene needs (see
  // compileForPipeline). A tier change that mounts or drops the composer
  // starts a new pass so objects that are not on screen yet are covered too.
  const postProcessing = useEffectiveGraphicsConfig().postProcessing;

  useEffect(() => {
    const visit = `${generation}:${postProcessing ? 'composer' : 'canvas'}`;
    const previousVisit = compiledVisits.get(gl);
    if (previousVisit === visit) return;
    compiledVisits.set(gl, visit);
    // Only the first pass of a map visit gates the HUD; a later pipeline
    // switch compiles in the background without touching boot progress.
    const gatesBoot = previousVisit?.split(':')[0] !== String(generation);
    // WebGPU keys pipelines on the target format, not on tone mapping, so it
    // compiles against the canvas; a WebGL target would not bind there.
    const target = postProcessing && !isWebGPURenderer(gl) ? new WebGLRenderTarget(1, 1) : null;

    let isCancelled = false;
    let isDone = false;
    const setSceneProgress = (ratio: number): void => {
      if (gatesBoot && !isCancelled) useBootStore.getState().setSceneProgress(ratio);
    };

    const run = async () => {
      // Two painted frames: the first mounts the plaza graph, the second lets
      // staged material targets register before the first compile pass.
      await nextFrame();
      await nextFrame();

      // Shader error checking is a development diagnostic in three.js; the
      // browser pays two synchronous driver round-trips per program for it.
      // eslint-disable-next-line react-hooks/immutability -- renderer debug flag is a documented three.js option, not React state.
      if (import.meta.env.PROD) gl.debug.checkShaderErrors = false;
      setSceneProgress(0.15);

      const startedAt = performance.now();
      let previousPrograms = -1;
      let stablePasses = 0;

      while (true) {
        try {
          await withDisplayOutput(gl, postProcessing, scene, () =>
            compileForPipeline(gl, scene, camera, target),
          );
        } catch {
          break;
        }
        if (isCancelled) return;
        await nextFrame();
        const programs = countPrograms(gl);
        stablePasses = programs === previousPrograms ? stablePasses + 1 : 0;
        previousPrograms = programs;
        setSceneProgress(Math.min(0.9, 0.35 + stablePasses * 0.3));
        if (stablePasses >= 2) break;
        if (performance.now() - startedAt > COMPILE_BUDGET_MS) break;
        await wait(SETTLE_STEP_MS);
      }

      // Let the compiled materials present one full frame before revealing the
      // HUD, then let the boot gate decide based on assets too.
      await nextFrame();
      await nextFrame();
      setSceneProgress(1);
      isDone = !isCancelled;
    };

    void run().finally(() => target?.dispose());
    return () => {
      isCancelled = true;
      if (isDone) return;
      if (previousVisit === undefined) compiledVisits.delete(gl);
      else compiledVisits.set(gl, previousVisit);
    };
  }, [camera, gl, scene, generation, postProcessing]);

  return null;
}
