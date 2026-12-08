import { useEffect, useMemo, useState } from 'react';
import * as THREE from 'three';
import { useGameStore } from '../../state/useGameStore';
import { ParkedPBRMaterial } from '../loaders/ParkedPBRMaterial';
import { ASSET_ENTRIES, resolutionForTextureScale } from '../loaders/assetManifest';
import { getGraphicsConfig } from '../settings/GraphicsConfig';
import { TrafficCars } from './TrafficCars';

const ROAD_X = 19.2;
const ROAD_Z = 19.2;
const ROAD_WIDTH = 4.6;
/** World units covered by one road texture tile. */
const ROAD_TILE = 2.3;

interface DistantHouseProps {
  position: [number, number];
  color: string;
  rotation?: number;
}

function DistantHouse({ position, color, rotation = 0 }: DistantHouseProps) {
  return (
    <group position={[position[0], 0, position[1]]} rotation-y={rotation}>
      <mesh castShadow receiveShadow position={[0, 1.5, 0]}>
        <boxGeometry args={[3.2, 3.0, 3.4]} />
        <meshStandardMaterial color={color} roughness={0.92} />
      </mesh>
      <mesh castShadow position={[0, 3.65, 0]} rotation-y={Math.PI / 4} scale={[1.05, 1, 1.1]}>
        <coneGeometry args={[2.7, 1.35, 4]} />
        <meshStandardMaterial color="#745650" roughness={0.92} flatShading />
      </mesh>
      <mesh position={[0, 1.65, 1.71]}>
        <boxGeometry args={[0.8, 0.9, 0.06]} />
        <meshStandardMaterial color="#8fcfe2" emissive="#ffd79a" emissiveIntensity={0.2} />
      </mesh>
      <mesh position={[-0.95, 1.65, 1.71]}>
        <boxGeometry args={[0.65, 0.9, 0.06]} />
        <meshStandardMaterial color="#8fcfe2" emissive="#ffd79a" emissiveIntensity={0.2} />
      </mesh>
      <mesh castShadow position={[0, 0.4, 1.9]}>
        <boxGeometry args={[0.9, 0.8, 0.4]} />
        <meshStandardMaterial color="#d5b89b" roughness={0.95} />
      </mesh>
    </group>
  );
}

const HOUSES: readonly DistantHouseProps[] = [
  { position: [-24, 25], color: '#eed9cb' },
  { position: [-18.4, 25.5], color: '#dce9dc', rotation: 0.08 },
  { position: [-12.8, 25], color: '#f0dfc4' },
  { position: [-7.2, 25.6], color: '#e3d8e9', rotation: -0.05 },
  { position: [-1.6, 25], color: '#f2d9d2' },
  { position: [25.5, 12.8], color: '#e7ddc5', rotation: Math.PI / 2 },
  { position: [25.8, 6.5], color: '#e1d8ee', rotation: Math.PI / 2 },
  { position: [25.3, 0.2], color: '#e9d9c9', rotation: Math.PI / 2 },
  { position: [25.6, -6.1], color: '#d9e8dd', rotation: Math.PI / 2 },
  { position: [-25.2, 13.2], color: '#ebdfcd', rotation: -Math.PI / 2 },
  { position: [-25.4, 6.7], color: '#e7d7dd', rotation: -Math.PI / 2 },
  { position: [-25.2, 0.2], color: '#dce4d7', rotation: -Math.PI / 2 },
];

function useRoadGeometry(width: number, depth: number): THREE.PlaneGeometry {
  const geometry = useMemo(() => {
    const plane = new THREE.PlaneGeometry(width, depth);
    const uv = plane.getAttribute('uv');
    for (let index = 0; index < uv.count; index += 1) {
      uv.setXY(index, (uv.getX(index) * width) / ROAD_TILE, (uv.getY(index) * depth) / ROAD_TILE);
    }
    uv.needsUpdate = true;
    return plane;
  }, [depth, width]);

  useEffect(() => () => geometry.dispose(), [geometry]);
  return geometry;
}

interface RoadSurfacesProps {
  resolution: ReturnType<typeof resolutionForTextureScale>;
  anisotropy: number;
}

/**
 * Both outer road planes share one photographic material. UVs are generated
 * from the plane dimensions so one tile covers 2.3 x 2.3 world units; the
 * material keeps repeat [1,1] and never applies a conflicting transform to the
 * shared URL. The previous flat material stays attached until the maps are
 * ready, so a failed road map only loses the road detail.
 */
function RoadSurfaces({ resolution, anisotropy }: RoadSurfacesProps) {
  const horizontal = useRoadGeometry(96, ROAD_WIDTH);
  const vertical = useRoadGeometry(ROAD_WIDTH, 96);
  const [material, setMaterial] = useState<THREE.MeshStandardMaterial | null>(null);
  const fallback = useMemo(
    () => new THREE.MeshStandardMaterial({ color: '#6f757c', roughness: 0.95 }),
    [],
  );
  useEffect(() => () => fallback.dispose(), [fallback]);

  const roadMaterial = material ?? fallback;
  return (
    <>
      <mesh
        receiveShadow
        rotation-x={-Math.PI / 2}
        position={[0, -0.035, ROAD_Z]}
        geometry={horizontal}
        material={roadMaterial}
      />
      <mesh
        receiveShadow
        rotation-x={-Math.PI / 2}
        position={[ROAD_X, -0.03, 0]}
        geometry={vertical}
        material={roadMaterial}
      />
      <ParkedPBRMaterial
        asset={ASSET_ENTRIES.road}
        options={{
          resolution,
          anisotropy,
          repeat: [1, 1],
          color: '#b9d2eb',
          normalScale: 0.35,
          metalness: 0.02,
          envMapIntensity: 0.3,
        }}
        onMaterial={setMaterial}
      />
    </>
  );
}

export function DistantScene() {
  const graphics = useGameStore((state) => state.graphics);
  const graphicsConfig = getGraphicsConfig(graphics);

  return (
    <group>
      <RoadSurfaces
        resolution={resolutionForTextureScale(graphicsConfig.textureScale)}
        anisotropy={graphicsConfig.anisotropy}
      />

      {[-2.9, 2.9].map((offset) => (
        <mesh
          key={`sidewalk-z-${offset}`}
          receiveShadow
          rotation-x={-Math.PI / 2}
          position={[0, -0.02, ROAD_Z + offset]}
        >
          <planeGeometry args={[96, 1.25]} />
          <meshStandardMaterial color="#ded8cb" roughness={1} />
        </mesh>
      ))}
      {[-2.9, 2.9].map((offset) => (
        <mesh
          key={`sidewalk-x-${offset}`}
          receiveShadow
          rotation-x={-Math.PI / 2}
          position={[ROAD_X + offset, -0.02, 0]}
        >
          <planeGeometry args={[1.25, 96]} />
          <meshStandardMaterial color="#ded8cb" roughness={1} />
        </mesh>
      ))}

      {Array.from({ length: 22 }, (_, index) => {
        const offset = -44 + index * 4.2;
        return (
          <group key={index}>
            <mesh rotation-x={-Math.PI / 2} position={[offset, -0.012, ROAD_Z]}>
              <planeGeometry args={[1.8, 0.13]} />
              <meshStandardMaterial color="#f4e8ce" roughness={0.8} />
            </mesh>
            <mesh rotation-x={-Math.PI / 2} position={[ROAD_X, -0.012, offset]}>
              <planeGeometry args={[0.13, 1.8]} />
              <meshStandardMaterial color="#f4e8ce" roughness={0.8} />
            </mesh>
          </group>
        );
      })}

      {HOUSES.map((house, index) => (
        <DistantHouse key={index} {...house} />
      ))}

      <TrafficCars />
    </group>
  );
}
