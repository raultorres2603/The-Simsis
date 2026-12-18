import { useThree } from '@react-three/fiber';
import { useLayoutEffect, type RefObject } from 'react';
import { WebGLRenderTarget, type Object3D } from 'three';
import { isWebGPURenderer, withDisplayOutput } from '../settings/rendererBackend';
import { compileForPipeline } from '../../boot/SceneCompiler';
import { useEffectiveGraphicsConfig } from '../settings/useEffectiveGraphicsConfig';

/** Longest time a subtree stays hidden while its shaders link. */
export const WARM_COMPILE_REVEAL_MS = 3000;

export interface WarmCompileDeps {
  /** Links every program of the subtree without drawing it. */
  compile: (subtree: Object3D) => Promise<unknown>;
  setTimer: (callback: () => void, ms: number) => number;
  clearTimer: (id: number) => void;
}

/**
 * Hides `subtree` until its programs are linked, then shows it again.
 *
 * Content that mounts after the boot compile pass (a character GLB that
 * resolves late, a remote player joining) would otherwise link its shaders
 * synchronously on the first frame it is drawn: TASK-049 measured a 540 ms
 * stall on High when the Remy body and hair programs linked mid-walk.
 * `compileAsync` links in parallel without blocking the main thread, so the
 * subtree is drawn only once the driver is done. Maps are left to upload on
 * the first draw: uploading them ahead (all at once or one per frame) was
 * measured and only moved or multiplied the hitch. A timeout reveals it anyway
 * so a stuck driver poll can never make a character disappear for good.
 *
 * Returns a cancel function that also restores visibility.
 */
export function warmCompileSubtree(subtree: Object3D, deps: WarmCompileDeps): () => void {
  const wasVisible = subtree.visible;
  let settled = false;
  const reveal = () => {
    if (settled) return;
    settled = true;
    deps.clearTimer(timer);
    subtree.visible = wasVisible;
  };
  subtree.visible = false;
  const timer = deps.setTimer(reveal, WARM_COMPILE_REVEAL_MS);
  let pending: Promise<unknown>;
  try {
    pending = deps.compile(subtree);
  } catch {
    reveal();
    return reveal;
  }
  pending.then(reveal, reveal);
  return reveal;
}

/**
 * Compiles `subtree` for the active pipeline the first time it mounts, and
 * keeps it hidden until that finishes. Call it after the layout effects that
 * assign the subtree's final materials so the right variants are linked.
 * `version` restarts the warm-up when the caller rebuilds the subtree's
 * materials in place (a ref keeps the same object across that rebuild).
 */
export function useWarmCompile(
  subtree: Object3D | RefObject<Object3D | null>,
  version: unknown = null,
): void {
  const gl = useThree((state) => state.gl);
  const root = useThree((state) => state.scene);
  const camera = useThree((state) => state.camera);
  const postProcessing = useEffectiveGraphicsConfig().postProcessing;

  useLayoutEffect(() => {
    const node = 'current' in subtree ? subtree.current : subtree;
    // Test renderers and very old contexts have no async compile.
    if (!node || typeof gl.compileAsync !== 'function') return;
    const target = postProcessing && !isWebGPURenderer(gl) ? new WebGLRenderTarget(1, 1) : null;
    const cancel = warmCompileSubtree(node, {
      compile: (object) =>
        withDisplayOutput(gl, postProcessing, root, () =>
          compileForPipeline(gl, object, camera, target, root),
        ),
      setTimer: (callback, ms) => window.setTimeout(callback, ms),
      clearTimer: (id) => window.clearTimeout(id),
    });
    return () => {
      cancel();
      target?.dispose();
    };
    // Only a new subtree, a rebuild, or a pipeline switch needs a hidden
    // warm-up; camera moves and material tweaks on the same subtree must not
    // make it blink.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [subtree, version, postProcessing]);
}
