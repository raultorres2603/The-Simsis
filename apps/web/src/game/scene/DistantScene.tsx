import { useEffect, useMemo, useState } from 'react';
import * as THREE from 'three';
import { useGameStore } from '../../state/useGameStore';
import { ParkedPBRMaterial } from '../loaders/ParkedPBRMaterial';
import { ASSET_ENTRIES, resolutionForTextureScale } from '../loaders/assetManifest';
import { getGraphicsConfig } from '../settings/GraphicsConfig';
import { propMaterialOptions, useTintedMaterial } from './propMaterials';
import { getDistantHouseDetail } from './distantHouseGeometry';
import { TrafficCars } from './TrafficCars';

const ROAD_X = 19.2;
const ROAD_Z = 19.2;
const ROAD_WIDTH = 4.6;
/** World units covered by one road texture tile. */
const ROAD_TILE = 2.3;
/** World units covered by one pavement texture tile. */
const PAVEMENT_TILE = 2.4;

interface DistantMaterialSet {
  readonly resolution: ReturnType<typeof resolutionForTextureScale>;
  readonly anisotropy: number;
  readonly wallBase: THREE.MeshStandardMaterial | null;
  readonly roof: THREE.MeshStandardMaterial | null;
  readonly glass: THREE.MeshStandardMaterial | null;
  readonly stoop: THREE.MeshStandardMaterial | null;
  readonly wallFallback: THREE.MeshStandardMaterial;
  readonly roofFallback: THREE.MeshStandardMaterial;
  readonly glassFallback: THREE.MeshStandardMaterial;
  readonly stoopFallback: THREE.MeshStandardMaterial;
  readonly trim: THREE.MeshStandardMaterial;
  readonly door: THREE.MeshStandardMaterial;
}

interface DistantHouseProps {
  position: [number, number];
  color: string;
  rotation?: number;
  materials: DistantMaterialSet;
}

/**
 * Distant house. TASK-043 added the detail that makes the cottages read as
 * houses next to the plaza: eave overhang, door with step, framed windows with
 * sills, corner trim, and a chimney. Silhouette stays one wall box plus a hip roof.
 */
function DistantHouse({ position, color, rotation = 0, materials }: DistantHouseProps) {
  const wallTint = useTintedMaterial(materials.wallBase, color);
  const wallFallbackTint = useTintedMaterial(materials.wallFallback, color);
  const wall = wallTint ?? wallFallbackTint ?? materials.wallFallback;
  const glass = materials.glass ?? materials.glassFallback;
  const { trim, door } = materials;
  const detail = getDistantHouseDetail();

  return (
    <group position={[position[0], 0, position[1]]} rotation-y={rotation}>
      <mesh castShadow receiveShadow position={[0, 1.5, 0]} material={wall}>
        <boxGeometry args={[3.2, 3.0, 3.4]} />
      </mesh>
      <mesh
        castShadow
        position={[0, 3.72, 0]}
        rotation-y={Math.PI / 4}
        scale={[1.1, 1, 1.15]}
        material={materials.roof ?? materials.roofFallback}
      >
        <coneGeometry args={[2.7, 1.5, 4]} />
      </mesh>
      <mesh castShadow geometry={detail.trim} material={trim} />
      <mesh geometry={detail.glass} material={glass} />
      <mesh geometry={detail.door} material={door} />
      <mesh
        castShadow
        geometry={detail.masonry}
        material={materials.stoop ?? materials.stoopFallback}
      />
    </group>
  );
}

const HOUSES: readonly Omit<DistantHouseProps, 'materials'>[] = [
  // West row facing the plaza (TASK-043): picket-fenced cottages like the reference image.
  { position: [-21, -9.8], color: '#f2dfc8', rotation: Math.PI / 2 },
  { position: [-21, -3.4], color: '#e9d4d0', rotation: Math.PI / 2 },
  { position: [-21, 3.0], color: '#dfe8d8', rotation: Math.PI / 2 },
  { position: [-21, 9.4], color: '#efe2c3', rotation: Math.PI / 2 },
  { position: [-21, 15.8], color: '#e0d9ec', rotation: Math.PI / 2 },
  // North row behind the cafe.
  { position: [-14.5, -21], color: '#f0dfc4' },
  { position: [-7.8, -21.4], color: '#e3d8e9', rotation: 0.04 },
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

function useTiledPlaneGeometry(width: number, depth: number, tile: number): THREE.PlaneGeometry {
  const geometry = useMemo(() => {
    const plane = new THREE.PlaneGeometry(width, depth);
    const uv = plane.getAttribute('uv');
    for (let index = 0; index < uv.count; index += 1) {
      uv.setXY(index, (uv.getX(index) * width) / tile, (uv.getY(index) * depth) / tile);
    }
    uv.needsUpdate = true;
    return plane;
  }, [depth, tile, width]);

  useEffect(() => () => geometry.dispose(), [geometry]);
  return geometry;
}

function useFlatMaterial(
  color: THREE.ColorRepresentation,
  roughness = 1,
  envMapIntensity = 0.2,
  flatShading = false,
  // three.js warns on an explicit `undefined`; black is its own default.
  emissive: THREE.ColorRepresentation = '#000000',
  emissiveIntensity = 1,
): THREE.MeshStandardMaterial {
  const material = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color,
        roughness,
        envMapIntensity,
        flatShading,
        emissive,
        emissiveIntensity,
      }),
    [color, emissive, emissiveIntensity, envMapIntensity, flatShading, roughness],
  );
  useEffect(() => () => material.dispose(), [material]);
  return material;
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
  const horizontal = useTiledPlaneGeometry(96, ROAD_WIDTH, ROAD_TILE);
  const vertical = useTiledPlaneGeometry(ROAD_WIDTH, 96, ROAD_TILE);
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
        options={propMaterialOptions('road', {
          resolution,
          anisotropy,
          color: '#b9d2eb',
        })}
        onMaterial={setMaterial}
      />
    </>
  );
}

export function DistantScene() {
  const graphics = useGameStore((state) => state.graphics);
  const graphicsConfig = getGraphicsConfig(graphics);
  const resolution = resolutionForTextureScale(graphicsConfig.textureScale);
  const anisotropy = graphicsConfig.anisotropy;

  const [wallBase, setWallBase] = useState<THREE.MeshStandardMaterial | null>(null);
  const [roof, setRoof] = useState<THREE.MeshStandardMaterial | null>(null);
  const [glass, setGlass] = useState<THREE.MeshStandardMaterial | null>(null);
  const [stoop, setStoop] = useState<THREE.MeshStandardMaterial | null>(null);
  const [sidewalk, setSidewalk] = useState<THREE.MeshStandardMaterial | null>(null);
  const [lanePaint, setLanePaint] = useState<THREE.MeshStandardMaterial | null>(null);

  const wallFallback = useFlatMaterial('#ffffff', 0.92);
  const roofFallback = useFlatMaterial('#745650', 0.92, 0.2, true);
  const glassFallback = useFlatMaterial('#8fcfe2', 0.1, 0.9, false, '#ffd79a', 0.2);
  const stoopFallback = useFlatMaterial('#d5b89b', 0.95);
  const trim = useFlatMaterial('#f6f2e8', 0.75, 0.25);
  const door = useFlatMaterial('#7a3b2e', 0.7, 0.25);
  const sidewalkFallback = useFlatMaterial('#ded8cb', 1, 0.2);
  const laneFallback = useFlatMaterial('#f4e8ce', 0.8, 0.2);

  const horizontalSidewalk = useTiledPlaneGeometry(96, 1.25, PAVEMENT_TILE);
  const verticalSidewalk = useTiledPlaneGeometry(1.25, 96, PAVEMENT_TILE);

  const materials: DistantMaterialSet = useMemo(
    () => ({
      resolution,
      anisotropy,
      wallBase,
      roof,
      glass,
      stoop,
      wallFallback,
      roofFallback,
      glassFallback,
      stoopFallback,
      trim,
      door,
    }),
    [
      anisotropy,
      glass,
      glassFallback,
      resolution,
      roof,
      roofFallback,
      stoop,
      stoopFallback,
      trim,
      door,
      wallBase,
      wallFallback,
    ],
  );

  return (
    <group>
      <RoadSurfaces resolution={resolution} anisotropy={anisotropy} />

      {[ROAD_Z - 2.9, ROAD_Z + 2.9].map((z) => (
        <mesh
          key={`sidewalk-z-${z}`}
          receiveShadow
          rotation-x={-Math.PI / 2}
          position={[0, -0.02, z]}
          geometry={horizontalSidewalk}
          material={sidewalk ?? sidewalkFallback}
        />
      ))}
      {[ROAD_X - 2.9, ROAD_X + 2.9].map((x) => (
        <mesh
          key={`sidewalk-x-${x}`}
          receiveShadow
          rotation-x={-Math.PI / 2}
          position={[x, -0.02, 0]}
          geometry={verticalSidewalk}
          material={sidewalk ?? sidewalkFallback}
        />
      ))}
      <ParkedPBRMaterial
        asset={ASSET_ENTRIES.pavement}
        options={propMaterialOptions('pavement', {
          resolution,
          anisotropy,
          color: '#ded8cb',
        })}
        onMaterial={setSidewalk}
      />

      {Array.from({ length: 22 }, (_, index) => {
        const offset = -44 + index * 4.2;
        return (
          <group key={index}>
            <mesh
              rotation-x={-Math.PI / 2}
              position={[offset, -0.012, ROAD_Z]}
              material={lanePaint ?? laneFallback}
            >
              <planeGeometry args={[1.8, 0.13]} />
            </mesh>
            <mesh
              rotation-x={-Math.PI / 2}
              position={[ROAD_X, -0.012, offset]}
              material={lanePaint ?? laneFallback}
            >
              <planeGeometry args={[0.13, 1.8]} />
            </mesh>
          </group>
        );
      })}
      {Array.from({ length: 7 }, (_, index) => {
        const offset = (index - 3) * 0.62;
        return (
          <group key={`crosswalk-${index}`}>
            <mesh
              rotation-x={-Math.PI / 2}
              position={[-4.2 + offset, -0.011, ROAD_Z]}
              material={lanePaint ?? laneFallback}
            >
              <planeGeometry args={[0.38, ROAD_WIDTH - 0.5]} />
            </mesh>
            <mesh
              rotation-x={-Math.PI / 2}
              position={[ROAD_X, -0.011, 4 + offset]}
              material={lanePaint ?? laneFallback}
            >
              <planeGeometry args={[ROAD_WIDTH - 0.5, 0.38]} />
            </mesh>
          </group>
        );
      })}
      <ParkedPBRMaterial
        asset={ASSET_ENTRIES.masonry}
        options={propMaterialOptions('masonry.paint', {
          resolution,
          anisotropy,
          color: '#f4e8ce',
        })}
        onMaterial={setLanePaint}
      />

      <ParkedPBRMaterial
        asset={ASSET_ENTRIES.facade}
        options={propMaterialOptions('facade', {
          resolution,
          anisotropy,
          color: '#ffffff',
        })}
        onMaterial={setWallBase}
      />
      <ParkedPBRMaterial
        asset={ASSET_ENTRIES.roof}
        options={propMaterialOptions('roof', {
          resolution,
          anisotropy,
          color: '#745650',
        })}
        onMaterial={setRoof}
      />
      <ParkedPBRMaterial
        asset={ASSET_ENTRIES.carPaint}
        options={propMaterialOptions('carPaint.glass', {
          resolution,
          anisotropy,
          color: '#8fcfe2',
          emissive: '#ffd79a',
          emissiveIntensity: 0.2,
        })}
        onMaterial={setGlass}
      />
      <ParkedPBRMaterial
        asset={ASSET_ENTRIES.masonry}
        options={propMaterialOptions('masonry.mineral', {
          resolution,
          anisotropy,
          color: '#d5b89b',
        })}
        onMaterial={setStoop}
      />

      {HOUSES.map((house, index) => (
        <DistantHouse key={index} {...house} materials={materials} />
      ))}

      <TrafficCars />
    </group>
  );
}
