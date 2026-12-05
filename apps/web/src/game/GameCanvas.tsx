import { Canvas } from '@react-three/fiber';
import { Suspense, lazy } from 'react';
import { useGameStore } from '../state/useGameStore';
import { PlazaScene } from './scene/PlazaScene';
import { getGraphicsConfig } from './settings/GraphicsConfig';
import { GraphicsEffects } from './settings/GraphicsEffects';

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

function isDebugFpsRequested(): boolean {
  return import.meta.env.DEV && new URLSearchParams(window.location.search).get('debugFps') === '1';
}

export function GameCanvas() {
  const graphics = useGameStore((state) => state.graphics);
  const config = getGraphicsConfig(graphics);
  const debugFps = isDebugFpsRequested();

  return (
    <>
      <Canvas
        className="scene-canvas"
        orthographic
        camera={{ position: [23, 27, 23], zoom: 48, near: 0.1, far: 200 }}
        // Three r186+ removed PCFSoftShadowMap. "percentage" maps to the
        // supported PCFShadowMap while "basic" keeps the hard tier distinct.
        shadows={config.shadowType === 'hard' ? 'basic' : 'percentage'}
        dpr={[1, config.dprCap]}
        gl={{ antialias: true, powerPreference: 'high-performance' }}
      >
        <color attach="background" args={[SKY_COLOR]} />
        <fog attach="fog" args={[SKY_COLOR, FOG_NEAR, config.fogFar]} />
        <Suspense fallback={null}>
          <PlazaScene />
        </Suspense>
        <GraphicsEffects />
        {debugFps && DebugFpsCounter ? (
          <Suspense fallback={null}>
            <DebugFpsCounter />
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
