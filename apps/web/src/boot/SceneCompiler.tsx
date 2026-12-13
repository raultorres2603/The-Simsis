import { useThree } from '@react-three/fiber';
import { useEffect } from 'react';
import { useWorldStore } from '../state/useWorldStore';
import { useBootStore } from './bootStore';

const nextFrame = (): Promise<void> =>
  new Promise((resolve) => {
    requestAnimationFrame(() => resolve());
  });

const wait = (ms: number): Promise<void> =>
  new Promise((resolve) => {
    window.setTimeout(resolve, ms);
  });

// One compile loop per renderer and map visit. React StrictMode mounts the
// effect twice and an adapter change deliberately remounts the Canvas; keying
// by renderer plus the world generation keeps a single compile pass for the
// live context while allowing a new context, or a new map, to start its own.
const compiledVisits = new WeakMap<object, number>();

const COMPILE_BUDGET_MS = 8000;
const SETTLE_STEP_MS = 90;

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

  useEffect(() => {
    if (compiledVisits.get(gl) === generation) return;
    compiledVisits.set(gl, generation);

    const setSceneProgress = useBootStore.getState().setSceneProgress;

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
          await gl.compileAsync(scene, camera);
        } catch {
          break;
        }
        await nextFrame();
        const programs = gl.info.programs?.length ?? 0;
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
    };

    void run();
  }, [camera, gl, scene, generation]);

  return null;
}
