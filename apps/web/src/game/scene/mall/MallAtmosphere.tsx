import { Lightformer } from '@react-three/drei';
import { createPortal, useThree } from '@react-three/fiber';
import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import * as THREE from 'three';
import type { GraphicsConfig } from '../../settings/GraphicsConfig';

/** Warm local lights; the tier still caps their count and none casts a shadow. */
function MallLights({ config, floor }: { config: GraphicsConfig; floor: 0 | 1 }) {
  if (!config.pointLights || config.maxPointLights === 0) return null;
  const spots: [number, number, number, string, number][] = [
    [-19, 2.8, 14.5, '#ffcf8a', 18],
    [0, 3.4, 4.5, '#fff0d4', 14],
    [13, 3, 5, '#ffd9a0', 12],
    [27, 3, 0, '#e8f4d8', 10],
    [-8, 3, 1.4, '#d8f0ff', 10],
  ];
  return (
    <>
      {spots.slice(0, config.maxPointLights).map(([x, y, z, colour, intensity]) => (
        <pointLight
          key={`${floor}-${x}-${z}`}
          position={[x, y, z]}
          color={colour}
          intensity={intensity}
          distance={18}
          decay={2}
        />
      ))}
    </>
  );
}

const ENVIRONMENT_RESOLUTION = 256;
let sharedEnvironmentTarget: THREE.WebGLCubeRenderTarget | null = null;

/**
 * One cube target for the whole session. three.js caches the PMREM of a
 * render-target environment per texture object and never frees it when that
 * texture is disposed, so drei's `<Environment>` (a new target per mount)
 * leaked one PMREM target per mall visit (TASK-048). Reusing the same texture
 * makes three re-filter into the PMREM target it already has.
 */
function environmentTarget(): THREE.WebGLCubeRenderTarget {
  if (!sharedEnvironmentTarget) {
    sharedEnvironmentTarget = new THREE.WebGLCubeRenderTarget(ENVIRONMENT_RESOLUTION, {
      type: THREE.HalfFloatType,
    });
  }
  return sharedEnvironmentTarget;
}

function renderCubeOnce(gl: THREE.WebGLRenderer, camera: THREE.CubeCamera, source: THREE.Scene) {
  const autoClear = gl.autoClear;
  gl.autoClear = true;
  camera.update(gl, source);
  gl.autoClear = autoClear;
}

/** Sets the scene environment and returns a function that restores the previous one. */
function applyEnvironment(scene: THREE.Scene, texture: THREE.Texture, intensity: number) {
  const previous = scene.environment;
  const previousIntensity = scene.environmentIntensity;
  scene.environment = texture;
  scene.environmentIntensity = intensity;
  return () => {
    scene.environment = previous;
    scene.environmentIntensity = previousIntensity;
  };
}

/** Renders `children` into the shared cube target once and uses it as the scene environment. */
function SharedCubeEnvironment({
  intensity,
  children,
}: {
  intensity: number;
  children: ReactNode;
}) {
  const gl = useThree((state) => state.gl);
  const scene = useThree((state) => state.scene);
  const [virtualScene] = useState(() => new THREE.Scene());
  const camera = useRef<THREE.CubeCamera>(null);
  const target = environmentTarget();

  useLayoutEffect(() => {
    if (camera.current) renderCubeOnce(gl, camera.current, virtualScene);
    return applyEnvironment(scene, target.texture, intensity);
  }, [gl, scene, target, virtualScene, intensity]);

  return createPortal(
    <>
      {children}
      <cubeCamera ref={camera} args={[0.1, 1000, target]} />
    </>,
    virtualScene,
  );
}

/** Procedural soft boxes and ceiling strips reflected by polished stone, glass and metal. */
export function MallEnvironment({ intensity }: { intensity: number }) {
  return (
    <SharedCubeEnvironment intensity={intensity}>
      <Lightformer
        form="rect"
        intensity={2.2}
        color="#fff4e0"
        position={[0, 9, 0]}
        rotation-x={Math.PI / 2}
        scale={[30, 14, 1]}
      />
      {[-18, -6, 6, 18].map((x) => (
        <Lightformer
          key={x}
          form="rect"
          intensity={1.25}
          color="#fff9ed"
          position={[x, 7, 1]}
          rotation-x={Math.PI / 2}
          scale={[2.4, 18, 1]}
        />
      ))}
      <Lightformer
        form="rect"
        intensity={1.5}
        color="#dfeaff"
        position={[-14, 4, 6]}
        rotation-y={Math.PI / 2}
        scale={[16, 6, 1]}
      />
      <Lightformer
        form="rect"
        intensity={1.25}
        color="#ffe0b8"
        position={[14, 4, -6]}
        rotation-y={-Math.PI / 2}
        scale={[16, 6, 1]}
      />
      <Lightformer form="ring" intensity={0.85} color="#ffffff" position={[0, 3, 12]} scale={6} />
    </SharedCubeEnvironment>
  );
}

/** Shared by gameplay and the no-login visual probe so both show the same material response. */
export function MallAtmosphere({ config, floor }: { config: GraphicsConfig; floor: 0 | 1 }) {
  return (
    <>
      {config.hdrEnabled ? (
        <MallEnvironment intensity={config.materialQuality === 'physical' ? 0.62 : 0.45} />
      ) : null}
      <MallLights config={config} floor={floor} />
    </>
  );
}
