import { useThree } from '@react-three/fiber';
import { useEffect, useRef } from 'react';
import { CONTEXT_LOST_CLASS, createContextLifecycle } from './contextLoss';
import { onceSceneDrawn } from './frameCap';
import { isWebGPURenderer } from './rendererBackend';

export interface WebGLContextGuardProps {
  /** Receives the new recovery revision after a real context restoration. */
  onRestored?: (revision: number) => void;
}

/**
 * Native WebGL context lifecycle guard mounted inside the Canvas.
 *
 * Three already reinitializes the renderer on restoration. This guard adds the
 * application presentation policy on top of it:
 * - on loss, hide the browser's lost-context canvas behind the existing
 *   sky-colored surface (no animation, no reload/remount loop);
 * - on restoration, publish a recovery revision so only the post-processing
 *   subtree remounts, and reveal the canvas only after the context is valid for
 *   two subsequent scene frames.
 *
 * React state is never written per frame; only discrete loss/restoration events
 * produce work. Listener and frame cleanup runs on unmount.
 */
export function WebGLContextGuard({ onRestored }: WebGLContextGuardProps) {
  const gl = useThree((state) => state.gl);
  const restoredCallback = useRef(onRestored);

  useEffect(() => {
    restoredCallback.current = onRestored;
  }, [onRestored]);

  useEffect(() => {
    // The opt-in WebGPU renderer has no WebGL context events; its device-loss
    // handling lives in `webgpu/createLiveRenderer.ts`.
    if (isWebGPURenderer(gl)) return;
    const canvas = gl.domElement;
    const context = gl.getContext();

    let cancelReveal = (): void => undefined;
    const lifecycle = createContextLifecycle({
      scheduler: {
        // The lifecycle waits for one frame at a time.
        requestFrame: (callback) => {
          cancelReveal = onceSceneDrawn(callback);
          return 1;
        },
        cancelFrame: () => cancelReveal(),
      },
      isContextLost: () => context.isContextLost(),
      onHiddenChange: (hidden) => {
        canvas.classList.toggle(CONTEXT_LOST_CLASS, hidden);
      },
      onRestored: (revision) => {
        restoredCallback.current?.(revision);
      },
    });

    const handleContextLost = (event: Event) => {
      // Idempotent with Three's own preventDefault; the context must be
      // restorable for the browser to deliver webglcontextrestored.
      event.preventDefault();
      lifecycle.handleLoss();
    };
    const handleContextRestored = () => {
      lifecycle.handleRestore();
    };

    canvas.addEventListener('webglcontextlost', handleContextLost);
    canvas.addEventListener('webglcontextrestored', handleContextRestored);
    lifecycle.sync(canvas.classList.contains(CONTEXT_LOST_CLASS));

    return () => {
      canvas.removeEventListener('webglcontextlost', handleContextLost);
      canvas.removeEventListener('webglcontextrestored', handleContextRestored);
      lifecycle.dispose();
    };
  }, [gl]);

  return null;
}
