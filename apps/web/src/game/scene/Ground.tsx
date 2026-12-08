import { useThree } from '@react-three/fiber';
import { useEffect, useMemo, useState } from 'react';
import * as THREE from 'three';
import { useGameStore } from '../../state/useGameStore';
import { ParkedPBRMaterial } from '../loaders/ParkedPBRMaterial';
import { ASSET_ENTRIES, resolutionForTextureScale } from '../loaders/assetManifest';
import { getGraphicsConfig } from '../settings/GraphicsConfig';
import { createGrassTexture, createPavementTextures } from '../textures';

/** World units covered by one pavement texture tile. */
const PAVEMENT_TILE = 2.4;

function usePavementMaterial(anisotropy: number, textureScale: number): THREE.MeshStandardMaterial {
  const gl = useThree((state) => state.gl);
  const textureSize = Math.max(128, Math.round(512 * textureScale));
  const textures = useMemo(
    () =>
      createPavementTextures(textureSize, Math.min(anisotropy, gl.capabilities.getMaxAnisotropy())),
    [gl, anisotropy, textureSize],
  );

  const material = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        map: textures.map,
        normalMap: textures.normalMap,
        normalScale: new THREE.Vector2(1.1, 1.1),
        roughnessMap: textures.roughnessMap,
        roughness: 1,
        metalness: 0.02,
        envMapIntensity: 0.35,
      }),
    [textures],
  );

  useEffect(
    () => () => {
      material.dispose();
      textures.dispose();
    },
    [material, textures],
  );

  return material;
}

/** Procedural grass used until the photographic set is ready (or if it fails). */
function useProceduralGrassMaterial(): THREE.MeshStandardMaterial {
  const texture = useMemo(() => createGrassTexture(), []);
  const material = useMemo(
    () => new THREE.MeshStandardMaterial({ map: texture, color: '#ffffff', roughness: 1 }),
    [texture],
  );

  useEffect(
    () => () => {
      material.dispose();
      texture.dispose();
    },
    [material, texture],
  );

  return material;
}

function useCircleGeometry(radius: number): THREE.CircleGeometry {
  const geometry = useMemo(() => {
    const circle = new THREE.CircleGeometry(radius, 96);
    const uv = circle.getAttribute('uv');
    const scale = (radius * 2) / PAVEMENT_TILE;
    for (let index = 0; index < uv.count; index += 1) {
      uv.setXY(index, uv.getX(index) * scale, uv.getY(index) * scale);
    }
    uv.needsUpdate = true;
    return circle;
  }, [radius]);

  useEffect(() => () => geometry.dispose(), [geometry]);
  return geometry;
}

interface PathSegmentProps {
  start: readonly [number, number];
  end: readonly [number, number];
  width: number;
  material: THREE.Material;
  borderMaterial: THREE.Material;
  y?: number;
}

/**
 * Paved strip between two world points. UVs are scaled by the strip size so
 * every path shares one pavement material without stretching the brick scale.
 * A slightly wider border sits 2 mm lower and reads as a curb.
 */
function PathSegment({
  start,
  end,
  width,
  material,
  borderMaterial,
  y = -0.004,
}: PathSegmentProps) {
  const dx = end[0] - start[0];
  const dz = end[1] - start[1];
  const length = Math.hypot(dx, dz);
  const centerX = (start[0] + end[0]) / 2;
  const centerZ = (start[1] + end[1]) / 2;
  const angle = Math.atan2(-dx, -dz);

  const geometry = useMemo(() => {
    const plane = new THREE.PlaneGeometry(width, length);
    const uv = plane.getAttribute('uv');
    for (let index = 0; index < uv.count; index += 1) {
      uv.setXY(
        index,
        (uv.getX(index) * width) / PAVEMENT_TILE,
        (uv.getY(index) * length) / PAVEMENT_TILE,
      );
    }
    uv.needsUpdate = true;
    return plane;
  }, [length, width]);

  useEffect(() => () => geometry.dispose(), [geometry]);

  return (
    <group>
      <mesh
        geometry={geometry}
        material={borderMaterial}
        receiveShadow
        position={[centerX, y - 0.002, centerZ]}
        rotation={[-Math.PI / 2, 0, angle]}
        scale={[1 + 0.28 / width, 1 + 0.28 / length, 1]}
      />
      <mesh
        geometry={geometry}
        material={material}
        receiveShadow
        position={[centerX, y, centerZ]}
        rotation={[-Math.PI / 2, 0, angle]}
      />
    </group>
  );
}

export function Ground() {
  const graphics = useGameStore((state) => state.graphics);
  const config = getGraphicsConfig(graphics);
  const resolution = resolutionForTextureScale(config.textureScale);
  const proceduralPavement = usePavementMaterial(config.anisotropy, config.textureScale);
  const proceduralGrass = useProceduralGrassMaterial();
  const [pavementMaterial, setPavementMaterial] = useState<THREE.MeshStandardMaterial | null>(null);
  const [grassMaterial, setGrassMaterial] = useState<THREE.MeshStandardMaterial | null>(null);

  const circleGeometry = useCircleGeometry(13.4);
  const borderMaterial = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: '#c7b398',
        roughness: 0.95,
        metalness: 0,
        envMapIntensity: 0.2,
      }),
    [],
  );
  useEffect(() => () => borderMaterial.dispose(), [borderMaterial]);

  const pavement = pavementMaterial ?? proceduralPavement;

  return (
    <group>
      <mesh
        receiveShadow
        rotation-x={-Math.PI / 2}
        position={[0, -0.09, 0]}
        material={grassMaterial ?? proceduralGrass}
      >
        <planeGeometry args={[96, 96]} />
      </mesh>
      <ParkedPBRMaterial
        asset={ASSET_ENTRIES.grass}
        options={{
          resolution,
          anisotropy: config.anisotropy,
          repeat: [32, 32],
          color: '#b4f0c4',
        }}
        onMaterial={setGrassMaterial}
      />

      <mesh
        geometry={circleGeometry}
        material={pavement}
        receiveShadow
        rotation-x={-Math.PI / 2}
        position={[0, -0.015, 0]}
      />

      <mesh receiveShadow rotation-x={-Math.PI / 2} position={[0, 0, 0]}>
        <ringGeometry args={[13.4, 13.9, 96]} />
        <meshStandardMaterial color="#cbb99f" roughness={0.95} envMapIntensity={0.25} />
      </mesh>

      <mesh receiveShadow rotation-x={-Math.PI / 2} position={[0, -0.02, 0]}>
        <ringGeometry args={[13.9, 14.8, 96]} />
        <meshStandardMaterial color="#ded8cb" roughness={1} envMapIntensity={0.2} />
      </mesh>

      {[4.45, 7.2, 10.4].map((radius) => (
        <mesh key={radius} receiveShadow rotation-x={-Math.PI / 2} position={[0, 0.005, 0]}>
          <ringGeometry args={[radius, radius + 0.055, 96]} />
          <meshStandardMaterial color="#bfae95" roughness={0.95} envMapIntensity={0.2} />
        </mesh>
      ))}

      <PathSegment
        start={[0, 12.3]}
        end={[0, 16.9]}
        width={3.4}
        material={pavement}
        borderMaterial={borderMaterial}
        y={-0.005}
      />
      <PathSegment
        start={[12.3, 0]}
        end={[16.9, 0]}
        width={3.4}
        material={pavement}
        borderMaterial={borderMaterial}
        y={-0.005}
      />

      <PathSegment
        start={[-2.2, -2.4]}
        end={[-8.9, -3.0]}
        width={2.4}
        material={pavement}
        borderMaterial={borderMaterial}
      />
      <PathSegment
        start={[-3.6, 3.4]}
        end={[-8.9, 5.2]}
        width={2.2}
        material={pavement}
        borderMaterial={borderMaterial}
      />
      <PathSegment
        start={[3.2, 5.0]}
        end={[6.9, 6.5]}
        width={2.0}
        material={pavement}
        borderMaterial={borderMaterial}
      />

      <ParkedPBRMaterial
        asset={ASSET_ENTRIES.pavement}
        options={{
          resolution,
          anisotropy: config.anisotropy,
          repeat: [1, 1],
          color: '#d8c5aa',
          normalScale: 0.55,
          metalness: 0.02,
          envMapIntensity: 0.35,
        }}
        onMaterial={setPavementMaterial}
      />

      <mesh receiveShadow rotation-x={-Math.PI / 2} position={[0, 0.012, 3.7]}>
        <ringGeometry args={[0.55, 0.62, 32]} />
        <meshStandardMaterial color="#f4e6ce" roughness={0.8} envMapIntensity={0.3} />
      </mesh>
    </group>
  );
}
