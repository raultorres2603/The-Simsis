/* eslint-disable react-hooks/immutability -- The debug overlay must save and restore the renderer's gl.info.autoReset flag; mutating the renderer returned by useThree is the supported Three/R3F pattern, not React state. */
import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useRef, type CSSProperties } from 'react';
import { createPortal } from 'react-dom';

const SAMPLE_WINDOW_SECONDS = 0.5;
const SMOOTHING_FACTOR = 0.2;
/** Guards the sampling window when a frame arrives after a background tab stall. */
const MAX_SAMPLE_DELTA_SECONDS = 0.25;

interface OverlayTargets {
  fps: HTMLSpanElement | null;
  calls: HTMLSpanElement | null;
}

/**
 * Mutable DOM handles shared by the two halves of the debug counter. The
 * sampler updates text content directly, so no React state is written per
 * frame and the overlay never re-renders on its own.
 */
const overlayTargets: OverlayTargets = { fps: null, calls: null };

const overlayStyle: CSSProperties = {
  position: 'fixed',
  top: 10,
  left: 10,
  zIndex: 2147483647,
  pointerEvents: 'none',
  padding: '6px 10px',
  borderRadius: 8,
  background: 'rgba(8, 14, 20, 0.72)',
  color: '#d7f2ff',
  font: '12px/1.4 ui-monospace, SFMono-Regular, Menlo, monospace',
  whiteSpace: 'nowrap',
};

/**
 * Dev-only frame sampler. Mount inside `<Canvas>`; it reads the renderer info
 * and writes the smoothed FPS and draw-call count into the overlay refs.
 *
 * The renderer normally resets `gl.info` after every render, so a composer
 * pipeline would report only its final fullscreen pass. This sampler disables
 * that auto-reset, reads the completed frame's accumulated counts at the start
 * of the next frame (priority 0), and resets them before the frame's own
 * scene/shadow/composer passes. The prior `autoReset` value is restored on
 * cleanup so repeated mounts cannot change renderer state permanently.
 */
export function FpsCounter() {
  const gl = useThree((state) => state.gl);
  const sample = useRef({ elapsed: 0, frames: 0, smoothedFps: 0 });
  const lastCalls = useRef(0);
  const previousAutoReset = useRef<boolean | null>(null);

  useEffect(() => {
    const info = gl.info;
    previousAutoReset.current = info.autoReset;
    info.autoReset = false;
    return () => {
      if (previousAutoReset.current !== null) {
        info.autoReset = previousAutoReset.current;
      }
    };
  }, [gl]);

  useFrame((_, delta) => {
    const current = sample.current;
    current.frames += 1;
    current.elapsed += Math.min(delta, MAX_SAMPLE_DELTA_SECONDS);

    // Runs before the priority-1/2 render callbacks: read the preceding
    // frame's complete count, then clear it for the current frame.
    lastCalls.current = gl.info.render.calls;
    gl.info.reset();

    if (current.elapsed < SAMPLE_WINDOW_SECONDS) return;

    const fps = current.frames / current.elapsed;
    current.smoothedFps =
      current.smoothedFps === 0
        ? fps
        : current.smoothedFps + (fps - current.smoothedFps) * SMOOTHING_FACTOR;
    current.elapsed = 0;
    current.frames = 0;

    if (overlayTargets.fps) overlayTargets.fps.textContent = current.smoothedFps.toFixed(1);
    if (overlayTargets.calls) overlayTargets.calls.textContent = String(lastCalls.current);
  });

  return null;
}

/**
 * Dev-only DOM half of the counter. The R3F renderer cannot create DOM nodes,
 * so this half is mounted by the DOM tree and portals its fixed, pointer-
 * transparent overlay to `<body>` above the HUD.
 */
export function FpsOverlay() {
  const fpsRef = useRef<HTMLSpanElement>(null);
  const callsRef = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    overlayTargets.fps = fpsRef.current;
    overlayTargets.calls = callsRef.current;

    return () => {
      overlayTargets.fps = null;
      overlayTargets.calls = null;
    };
  }, []);

  return createPortal(
    <div style={overlayStyle}>
      <span>FPS </span>
      <span ref={fpsRef}>--</span>
      <span> · calls </span>
      <span ref={callsRef}>--</span>
    </div>,
    document.body,
  );
}
