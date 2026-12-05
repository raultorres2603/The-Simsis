import { Canvas } from '@react-three/fiber';
import { Suspense } from 'react';
import { PlazaScene } from './scene/PlazaScene';

export function GameCanvas() {
  return (
    <Canvas
      className="scene-canvas"
      orthographic
      camera={{ position: [23, 27, 23], zoom: 48, near: 0.1, far: 200 }}
      shadows="soft"
      dpr={[1, 1.75]}
      gl={{ antialias: true, powerPreference: 'high-performance' }}
    >
      <color attach="background" args={['#cfe6f3']} />
      <fog attach="fog" args={['#cfe6f3', 55, 115]} />
      <Suspense fallback={null}>
        <PlazaScene />
      </Suspense>
    </Canvas>
  );
}
