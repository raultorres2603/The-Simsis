/* eslint-disable react-hooks/immutability -- The debug overlay must save and restore the renderer's gl.info.autoReset flag; mutating the renderer returned by useThree is the supported Three/R3F pattern, not React state. */
import { useFrame, useThree } from '@react-three/fiber';
import { useCallback, useEffect, useMemo, useRef, type CSSProperties } from 'react';
import { createPortal } from 'react-dom';
import * as THREE from 'three';
import { useGameStore } from '../../state/useGameStore';
import { createMaterialAudit, type MaterialAudit } from './materialAudit';
import {
  ASSET_MANIFEST,
  resolutionForTextureScale,
  selectTextureVariant,
} from '../loaders/assetManifest';
import { sampleTrafficSnapshot } from '../scene/trafficGeometry';
import { getGraphicsConfig, isGraphicsSetting } from '../settings/GraphicsConfig';
import { getRendererLabelSnapshot } from '../settings/rendererInfo';
import {
  captureVisualFidelitySnapshot,
  collectSceneTextures,
  formatMiB,
  summarizeTextureInventory,
  type VisualFidelitySnapshot,
} from './renderStats';

const SAMPLE_WINDOW_SECONDS = 0.5;
const SMOOTHING_FACTOR = 0.2;
/** Guards the sampling window when a frame arrives after a background tab stall. */
const MAX_SAMPLE_DELTA_SECONDS = 0.25;

interface OverlayTargets {
  fps: HTMLSpanElement | null;
  calls: HTMLSpanElement | null;
  triangles: HTMLSpanElement | null;
  geometries: HTMLSpanElement | null;
  textures: HTMLSpanElement | null;
  memory: HTMLSpanElement | null;
}

declare global {
  interface Window {
    /**
     * Development-only visual-fidelity snapshot. Present only while
     * `?debugFps=1` is active in a development build; never shipped.
     */
    __simsisVisualFidelity?: {
      getSnapshot(): VisualFidelitySnapshot;
      /**
       * Evidence-only helper for scripted lifecycle checks: applies an existing
       * graphics tier through the normal store setter. Returns false when the
       * value is not a declared tier.
       */
      setTier(tier: string): boolean;
      /**
       * Evidence-only helper for matched before/after captures: stops the R3F
       * clock at an exact elapsed time so decorative traffic and the idle
       * animation pose are identical between builds.
       */
      freezeAt(elapsedSeconds: number): boolean;
      /** Temporary AC-18 investigation helpers (removed before commit). */
      getMaterialAudit(): MaterialAudit;
      setMaterialMaps(options: {
        normal?: boolean;
        roughness?: boolean;
        group?: string | null;
        restore?: boolean;
      }): MaterialAudit;
      setDistantShadows(enabled: boolean): number;
      setAllShadows(enabled: boolean): number;
      setDistantMaps(options: {
        normal?: boolean;
        roughness?: boolean;
        restore?: boolean;
      }): MaterialAudit;
      setRingMaps(options: {
        normal?: boolean;
        roughness?: boolean;
        restore?: boolean;
      }): MaterialAudit;
    };
  }
}

/**
 * Mutable DOM handles shared by the two halves of the debug counter. The
 * sampler updates text content directly, so no React state is written per
 * frame and the overlay never re-renders on its own.
 */
const overlayTargets: OverlayTargets = {
  fps: null,
  calls: null,
  triangles: null,
  geometries: null,
  textures: null,
  memory: null,
};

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
 * and writes the smoothed FPS, draw-call, triangle, geometry, texture, and
 * estimated texture-memory figures into the overlay refs. It also installs
 * `window.__simsisVisualFidelity` for scripted evidence capture.
 *
 * The renderer normally resets `gl.info` after every render, so a composer
 * pipeline would report only its final fullscreen pass. This sampler disables
 * that auto-reset, reads the completed frame's accumulated counts at the start
 * of the next frame (priority 0), and resets them before the frame's own
 * scene/shadow/composer passes. The prior `autoReset` value is restored on
 * cleanup so repeated mounts cannot change renderer state permanently.
 *
 * Texture inventory enumeration is deliberately not per frame: it runs once
 * after mount, again whenever the renderer's texture count changes (load or
 * tier swap), and on demand through `getSnapshot()`.
 */
export function FpsCounter() {
  const gl = useThree((state) => state.gl);
  const scene = useThree((state) => state.scene);
  const camera = useThree((state) => state.camera);
  const clock = useThree((state) => state.clock);
  const sample = useRef({ elapsed: 0, frames: 0, smoothedFps: 0 });
  const lastCalls = useRef(0);
  const lastTriangles = useRef(0);
  const previousAutoReset = useRef<boolean | null>(null);
  const lastTextureCount = useRef(-1);
  const needsInventoryScan = useRef(true);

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

  // A tier change replaces the selected variants; refresh the memory estimate
  // once the new set has uploaded instead of traversing the scene per frame.
  useEffect(
    () =>
      useGameStore.subscribe((state, previous) => {
        if (state.graphics !== previous.graphics) {
          needsInventoryScan.current = true;
        }
      }),
    [],
  );

  useFrame((_, delta) => {
    const current = sample.current;
    current.frames += 1;
    current.elapsed += Math.min(delta, MAX_SAMPLE_DELTA_SECONDS);

    // Runs before the priority-1/2 render callbacks: read the preceding
    // frame's complete count, then clear it for the current frame.
    lastCalls.current = gl.info.render.calls;
    lastTriangles.current = gl.info.render.triangles;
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
    if (overlayTargets.triangles)
      overlayTargets.triangles.textContent = String(lastTriangles.current);
    if (overlayTargets.geometries)
      overlayTargets.geometries.textContent = String(gl.info.memory.geometries);
    if (overlayTargets.textures)
      overlayTargets.textures.textContent = String(gl.info.memory.textures);

    if (needsInventoryScan.current || lastTextureCount.current !== gl.info.memory.textures) {
      needsInventoryScan.current = false;
      lastTextureCount.current = gl.info.memory.textures;
      const inventory = summarizeTextureInventory(
        collectSceneTextures(scene, [
          scene.environment,
          scene.background instanceof THREE.Texture ? scene.background : null,
        ]),
      );
      if (overlayTargets.memory)
        overlayTargets.memory.textContent = formatMiB(inventory.estimatedBytes);
    }
  });

  const setTier = useCallback((tier: string): boolean => {
    if (!isGraphicsSetting(tier)) return false;
    useGameStore.getState().setGraphics(tier);
    return true;
  }, []);

  const freezeAt = useCallback(
    (elapsedSeconds: number): boolean => {
      if (!Number.isFinite(elapsedSeconds) || elapsedSeconds < 0) return false;
      // autoStart must be disabled first, otherwise Three's next getDelta()
      // restarts the clock and resets elapsedTime to zero.
      clock.autoStart = false;
      clock.stop();
      clock.elapsedTime = elapsedSeconds;
      return true;
    },
    [clock],
  );

  const getSnapshot = useCallback((): VisualFidelitySnapshot => {
    const state = useGameStore.getState();
    const config = getGraphicsConfig(state.graphics);
    const resolution = resolutionForTextureScale(config.textureScale);
    const selectedResolutions: Record<string, string> = {};
    for (const [key, asset] of Object.entries(ASSET_MANIFEST.textures)) {
      selectedResolutions[key] = selectTextureVariant(asset, resolution).resolution;
    }

    return captureVisualFidelitySnapshot({
      gl,
      scene,
      renderer: getRendererLabelSnapshot(),
      tier: state.graphics,
      selectedResolutions,
      traffic: sampleTrafficSnapshot(clock.getElapsedTime()),
      scope: 'full-scene',
    });
  }, [clock, gl, scene]);

  const materialAudit = useMemo(
    () => createMaterialAudit(scene, gl, camera),
    [camera, gl, scene],
  );

  useEffect(() => {
    window.__simsisVisualFidelity = {
      getSnapshot,
      setTier,
      freezeAt,
      getMaterialAudit: materialAudit.getAudit,
      setMaterialMaps: materialAudit.setMaps,
      setDistantShadows: materialAudit.setDistantShadows,
      setAllShadows: materialAudit.setAllShadows,
      setDistantMaps: materialAudit.setDistantMaps,
      setRingMaps: materialAudit.setRingMaps,
    };
    return () => {
      if (window.__simsisVisualFidelity?.getSnapshot === getSnapshot) {
        delete window.__simsisVisualFidelity;
      }
    };
  }, [freezeAt, getSnapshot, materialAudit, setTier]);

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
  const trianglesRef = useRef<HTMLSpanElement>(null);
  const geometriesRef = useRef<HTMLSpanElement>(null);
  const texturesRef = useRef<HTMLSpanElement>(null);
  const memoryRef = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    overlayTargets.fps = fpsRef.current;
    overlayTargets.calls = callsRef.current;
    overlayTargets.triangles = trianglesRef.current;
    overlayTargets.geometries = geometriesRef.current;
    overlayTargets.textures = texturesRef.current;
    overlayTargets.memory = memoryRef.current;

    return () => {
      overlayTargets.fps = null;
      overlayTargets.calls = null;
      overlayTargets.triangles = null;
      overlayTargets.geometries = null;
      overlayTargets.textures = null;
      overlayTargets.memory = null;
    };
  }, []);

  return createPortal(
    <div style={overlayStyle} title="Dev-only counters; texture memory is an RGBA8 + mip estimate">
      <span>FPS </span>
      <span ref={fpsRef}>--</span>
      <span> · calls </span>
      <span ref={callsRef}>--</span>
      <span> · tris </span>
      <span ref={trianglesRef}>--</span>
      <span> · geo </span>
      <span ref={geometriesRef}>--</span>
      <span> · tex </span>
      <span ref={texturesRef}>--</span>
      <span> · mem </span>
      <span ref={memoryRef}>--</span>
    </div>,
    document.body,
  );
}
