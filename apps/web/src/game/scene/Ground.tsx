import { useThree } from '@react-three/fiber';
import { useEffect, useMemo, useState } from 'react';
import * as THREE from 'three';
import { useGameStore } from '../../state/useGameStore';
import { ParkedPBRMaterial } from '../loaders/ParkedPBRMaterial';
import { ASSET_ENTRIES, resolutionForTextureScale } from '../loaders/assetManifest';
import { getGraphicsConfig } from '../settings/GraphicsConfig';
import { getMaxAnisotropy } from '../settings/rendererBackend';
import { createGrassTexture, createPavementTextures } from '../textures';
import { propMaterialOptions } from './propMaterials';

/** World units covered by one pavement texture tile. */
const PAVEMENT_TILE = 2.4;

function usePavementMaterial(anisotropy: number, textureScale: number): THREE.MeshStandardMaterial {
  const gl = useThree((state) => state.gl);
  const textureSize = Math.max(128, Math.round(512 * textureScale));
  const textures = useMemo(
    () => createPavementTextures(textureSize, Math.min(anisotropy, getMaxAnisotropy(gl))),
    [gl, anisotropy, textureSize],
  );

  const material = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        map: textures.map,
        normalMap: textures.normalMap,
        normalScale: new THREE.Vector2(0.85, 0.85),
        roughnessMap: textures.roughnessMap,
        roughness: 0.72,
        metalness: 0.02,
        envMapIntensity: 0.55,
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

function useFlatMaterial(
  color: THREE.ColorRepresentation,
  roughness = 1,
  envMapIntensity = 0.2,
): THREE.MeshStandardMaterial {
  const material = useMemo(
    () => new THREE.MeshStandardMaterial({ color, roughness, envMapIntensity }),
    [color, envMapIntensity, roughness],
  );
  useEffect(() => () => material.dispose(), [material]);
  return material;
}

/** Flat rectangle with physical tile sizing for the pavement texture. */
function useRectGeometry(width: number, depth: number): THREE.PlaneGeometry {
  const geometry = useMemo(() => {
    const plane = new THREE.PlaneGeometry(width, depth);
    const uv = plane.getAttribute('uv');
    for (let index = 0; index < uv.count; index += 1) {
      uv.setXY(
        index,
        (uv.getX(index) * width) / PAVEMENT_TILE,
        (uv.getY(index) * depth) / PAVEMENT_TILE,
      );
    }
    uv.needsUpdate = true;
    return plane;
  }, [depth, width]);

  useEffect(() => () => geometry.dispose(), [geometry]);
  return geometry;
}

/** Ring geometry with physical tile sizing for the pavement texture. */
function useRingGeometry(inner: number, outer: number, segments = 96): THREE.RingGeometry {
  const geometry = useMemo(() => {
    const ring = new THREE.RingGeometry(inner, outer, segments);
    const uv = ring.getAttribute('uv');
    const scale = (outer * 2) / PAVEMENT_TILE;
    for (let index = 0; index < uv.count; index += 1) {
      uv.setXY(index, uv.getX(index) * scale, uv.getY(index) * scale);
    }
    uv.needsUpdate = true;
    return ring;
  }, [inner, outer, segments]);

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

/** The walkable square is 27 m wide (WORLD_BOUNDS ±13.5). */
const PLAZA_SIZE = 26.8;
/** Paving between the plaza edge and the road kerb on the south and east sides. */
const ROAD_SIDEWALK_DEPTH = 2.3;

const PLAZA_RING_KEYS = [4.45, 7.2, 10.4] as const;

export function Ground() {
  const graphics = useGameStore((state) => state.graphics);
  const config = getGraphicsConfig(graphics);
  const resolution = resolutionForTextureScale(config.textureScale);
  const proceduralPavement = usePavementMaterial(config.anisotropy, config.textureScale);
  const proceduralGrass = useProceduralGrassMaterial();
  const [pavementMaterial, setPavementMaterial] = useState<THREE.MeshStandardMaterial | null>(null);
  const [grassMaterial, setGrassMaterial] = useState<THREE.MeshStandardMaterial | null>(null);
  const [curbMaterial, setCurbMaterial] = useState<THREE.MeshStandardMaterial | null>(null);
  const [borderPavementMaterial, setBorderPavementMaterial] =
    useState<THREE.MeshStandardMaterial | null>(null);
  const [sidewalkMaterial, setSidewalkMaterial] = useState<THREE.MeshStandardMaterial | null>(null);
  const [plazaRingMaterial, setPlazaRingMaterial] = useState<THREE.MeshStandardMaterial | null>(
    null,
  );
  const [markerMaterial, setMarkerMaterial] = useState<THREE.MeshStandardMaterial | null>(null);

  // TASK-043: the plaza is a paved square (the whole walkable area), edged by a curb band and
  // a wide sidewalk on the two road sides, like the owner's reference.
  const squareGeometry = useRectGeometry(PLAZA_SIZE, PLAZA_SIZE);
  const curbLongGeometry = useRectGeometry(PLAZA_SIZE + 1, 0.5);
  const curbShortGeometry = useRectGeometry(0.5, PLAZA_SIZE);
  const roadSideZGeometry = useRectGeometry(PLAZA_SIZE + 3.4, ROAD_SIDEWALK_DEPTH);
  const roadSideXGeometry = useRectGeometry(ROAD_SIDEWALK_DEPTH, PLAZA_SIZE + 3.4);
  const plazaRing4Geometry = useRingGeometry(4.45, 4.505);
  const plazaRing7Geometry = useRingGeometry(7.2, 7.255);
  const plazaRing10Geometry = useRingGeometry(10.4, 10.455);
  const plazaRingGeometries = [plazaRing4Geometry, plazaRing7Geometry, plazaRing10Geometry];
  const markerRingGeometry = useRingGeometry(0.55, 0.62, 32);

  const curbFallback = useFlatMaterial('#cbb99f', 0.95, 0.25);
  const borderFallback = useFlatMaterial('#c7b398', 0.95, 0.2);
  const sidewalkFallback = useFlatMaterial('#ded8cb', 1, 0.2);
  const plazaRingFallback = useFlatMaterial('#bfae95', 0.95, 0.2);
  const markerFallback = useFlatMaterial('#f4e6ce', 0.8, 0.3);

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
        options={propMaterialOptions('grass', {
          resolution,
          anisotropy: config.anisotropy,
          color: '#b4f0c4',
        })}
        onMaterial={setGrassMaterial}
      />

      <mesh
        geometry={squareGeometry}
        material={pavement}
        receiveShadow
        rotation-x={-Math.PI / 2}
        position={[0, -0.015, 0]}
      />

      {(
        [
          ['curb-z-', curbLongGeometry, [-0.25, 0, -PLAZA_SIZE / 2 - 0.25]],
          ['curb-x-', curbShortGeometry, [-PLAZA_SIZE / 2 - 0.25, 0, 0]],
        ] as const
      ).map(([key, geometry, [x, , z]]) => (
        <mesh
          key={key}
          geometry={geometry}
          material={curbMaterial ?? curbFallback}
          receiveShadow
          rotation-x={-Math.PI / 2}
          position={[x, 0, z]}
        />
      ))}

      {/* Road-side sidewalks (south and east): wide paving out to the road kerb. */}
      <mesh
        geometry={roadSideZGeometry}
        material={sidewalkMaterial ?? sidewalkFallback}
        receiveShadow
        rotation-x={-Math.PI / 2}
        position={[1.7, -0.012, PLAZA_SIZE / 2 + ROAD_SIDEWALK_DEPTH / 2]}
      />
      <mesh
        geometry={roadSideXGeometry}
        material={sidewalkMaterial ?? sidewalkFallback}
        receiveShadow
        rotation-x={-Math.PI / 2}
        position={[PLAZA_SIZE / 2 + ROAD_SIDEWALK_DEPTH / 2, -0.012, 1.7]}
      />

      {plazaRingGeometries.map((geometry, index) => (
        <mesh
          key={PLAZA_RING_KEYS[index]}
          geometry={geometry}
          material={plazaRingMaterial ?? plazaRingFallback}
          receiveShadow
          rotation-x={-Math.PI / 2}
          position={[0, 0.005, 0]}
        />
      ))}

      <PathSegment
        start={[-2.2, -2.4]}
        end={[-8.9, -3.0]}
        width={2.4}
        material={pavement}
        borderMaterial={borderPavementMaterial ?? borderFallback}
      />
      <PathSegment
        start={[-3.6, 3.4]}
        end={[-8.9, 5.2]}
        width={2.2}
        material={pavement}
        borderMaterial={borderPavementMaterial ?? borderFallback}
      />
      <PathSegment
        start={[3.2, 5.0]}
        end={[6.9, 6.5]}
        width={2.0}
        material={pavement}
        borderMaterial={borderPavementMaterial ?? borderFallback}
      />

      <ParkedPBRMaterial
        asset={ASSET_ENTRIES.pavement}
        options={propMaterialOptions('pavement', {
          resolution,
          anisotropy: config.anisotropy,
          color: '#e2d4bd',
        })}
        onMaterial={setPavementMaterial}
      />
      <ParkedPBRMaterial
        asset={ASSET_ENTRIES.pavement}
        options={propMaterialOptions('pavement', {
          resolution,
          anisotropy: config.anisotropy,
          color: '#cbb99f',
        })}
        onMaterial={setCurbMaterial}
      />
      <ParkedPBRMaterial
        asset={ASSET_ENTRIES.pavement}
        options={propMaterialOptions('pavement', {
          resolution,
          anisotropy: config.anisotropy,
          color: '#c7b398',
        })}
        onMaterial={setBorderPavementMaterial}
      />
      <ParkedPBRMaterial
        asset={ASSET_ENTRIES.pavement}
        options={propMaterialOptions('pavement', {
          resolution,
          anisotropy: config.anisotropy,
          color: '#ded8cb',
        })}
        onMaterial={setSidewalkMaterial}
      />
      <ParkedPBRMaterial
        asset={ASSET_ENTRIES.pavement}
        options={propMaterialOptions('pavement', {
          resolution,
          anisotropy: config.anisotropy,
          color: '#bfae95',
        })}
        onMaterial={setPlazaRingMaterial}
      />
      <ParkedPBRMaterial
        asset={ASSET_ENTRIES.masonry}
        options={propMaterialOptions('masonry.paint', {
          resolution,
          anisotropy: config.anisotropy,
          color: '#f4e6ce',
        })}
        onMaterial={setMarkerMaterial}
      />

      <mesh
        geometry={markerRingGeometry}
        material={markerMaterial ?? markerFallback}
        receiveShadow
        rotation-x={-Math.PI / 2}
        position={[0, 0.012, 3.7]}
      />
    </group>
  );
}
