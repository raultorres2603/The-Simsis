import { useStore } from '@react-three/fiber';
import { useEffect } from 'react';
import { FrameGate, parseMaxFps } from './frameCap';

/**
 * Draws the canvas at most `MAX_FPS` times per second (TASK-075). Mount it inside a `<Canvas>` with
 * `frameloop="never"`, so nothing else draws. While paused, the clock of the scene stands still.
 */
export function CappedFrameLoop({ paused = false }: { paused?: boolean }) {
  const store = useStore();

  useEffect(() => {
    if (paused) return;
    const gate = new FrameGate(parseMaxFps(window.location.search));
    let previous: number | null = null;
    let handle = 0;
    const loop = (now: number) => {
      handle = window.requestAnimationFrame(loop);
      const state = store.getState();
      if (!state.internal.active || !gate.accept(now)) return;
      const delta = previous === null ? 0 : (now - previous) / 1000;
      previous = now;
      // With `frameloop="never"` R3F takes the scene time in seconds and derives the delta from it.
      state.advance(state.clock.elapsedTime + delta);
    };
    handle = window.requestAnimationFrame(loop);
    return () => window.cancelAnimationFrame(handle);
  }, [paused, store]);

  return null;
}
