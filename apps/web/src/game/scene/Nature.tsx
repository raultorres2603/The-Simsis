import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { useGameStore } from '../../state/useGameStore';
import { ParkedPBRMaterial } from '../loaders/ParkedPBRMaterial';
import { ASSET_ENTRIES, resolutionForTextureScale } from '../loaders/assetManifest';
import { getGraphicsConfig } from '../settings/GraphicsConfig';
import { Foliage } from './Foliage';
import { createFlowerHeadGeometry } from './plazaDetailGeometry';
import { propMaterialOptions, useFlatMaterial, useStagedTint } from './propMaterials';

const TUFT_COLORS = ['#6b9c58', '#7aab64', '#5f9150', '#86b56f', '#6f9e5d'] as const;
const FLOWER_COLORS = ['#f4a7b9', '#f6d37a', '#c7a7e8', '#f08b7e', '#f4c4d4'] as const;

export interface FlowerCluster {
  readonly x: number;
  readonly z: number;
  readonly radius: number;
  readonly count: number;
  readonly baseY?: number;
  readonly seed?: number;
}

interface FlowerInstance {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly height: number;
  readonly scale: number;
  readonly color: THREE.Color;
}

function random01(seed: number): number {
  const value = Math.sin(seed * 12.9898) * 43758.5453;
  return value - Math.floor(value);
}

function buildFlowers(clusters: readonly FlowerCluster[]): FlowerInstance[] {
  const flowers: FlowerInstance[] = [];
  clusters.forEach((cluster, clusterIndex) => {
    const baseSeed = (cluster.seed ?? clusterIndex + 1) * 97;
    const baseY = cluster.baseY ?? 0.02;
    for (let index = 0; index < cluster.count; index += 1) {
      const seed = baseSeed + index * 13;
      const angle = random01(seed) * Math.PI * 2;
      const distance = Math.sqrt(random01(seed + 1)) * cluster.radius;
      const color = new THREE.Color(
        FLOWER_COLORS[Math.floor(random01(seed + 4) * FLOWER_COLORS.length)] ?? FLOWER_COLORS[0],
      );
      flowers.push({
        x: cluster.x + Math.cos(angle) * distance,
        y: baseY,
        z: cluster.z + Math.sin(angle) * distance,
        height: 0.24 + random01(seed + 2) * 0.16,
        scale: 0.8 + random01(seed + 3) * 0.45,
        color,
      });
    }
  });
  return flowers;
}

interface FlowerInstancesProps {
  clusters: readonly FlowerCluster[];
}

/**
 * One instanced stem, head, and center draw call for many flowers. Used by the
 * planter beds in StreetFurniture and the wild patches near the café and house.
 */
export function FlowerInstances({ clusters }: FlowerInstancesProps) {
  const graphics = useGameStore((state) => state.graphics);
  const config = getGraphicsConfig(graphics);
  const resolution = resolutionForTextureScale(config.textureScale);
  const flowers = useMemo(() => buildFlowers(clusters), [clusters]);
  const stems = useRef<THREE.InstancedMesh>(null);
  const heads = useRef<THREE.InstancedMesh>(null);
  const centers = useRef<THREE.InstancedMesh>(null);
  const [garden, setGarden] = useState<THREE.MeshStandardMaterial | null>(null);

  const geometries = useMemo(
    () => ({
      stem: new THREE.CylinderGeometry(0.014, 0.018, 1, 5),
      head: createFlowerHeadGeometry(getGraphicsConfig(graphics).detail),
      center: new THREE.SphereGeometry(0.028, 6, 6),
    }),
    [graphics],
  );

  const fallbackMaterials = useMemo(
    () => ({
      stem: new THREE.MeshStandardMaterial({ color: '#4d7f43', roughness: 1 }),
      head: new THREE.MeshStandardMaterial({
        color: '#ffffff',
        roughness: 0.88,
        envMapIntensity: 0.2,
      }),
      center: new THREE.MeshStandardMaterial({ color: '#f7df86', roughness: 0.78 }),
    }),
    [],
  );

  const materials = {
    stem: useStagedTint(garden, fallbackMaterials.stem, '#4d7f43'),
    head: useStagedTint(garden, fallbackMaterials.head, '#ffffff'),
    center: useStagedTint(garden, fallbackMaterials.center, '#f7df86'),
  };

  useEffect(
    () => () => {
      geometries.stem.dispose();
      geometries.head.dispose();
      geometries.center.dispose();
      fallbackMaterials.stem.dispose();
      fallbackMaterials.head.dispose();
      fallbackMaterials.center.dispose();
    },
    [geometries, fallbackMaterials],
  );

  useLayoutEffect(() => {
    const stemMesh = stems.current;
    const headMesh = heads.current;
    const centerMesh = centers.current;
    if (!stemMesh || !headMesh || !centerMesh) return;

    const matrix = new THREE.Matrix4();
    const position = new THREE.Vector3();
    const quaternion = new THREE.Quaternion();
    const scale = new THREE.Vector3();

    flowers.forEach((flower, index) => {
      position.set(flower.x, flower.y + flower.height / 2, flower.z);
      scale.set(flower.scale, flower.height, flower.scale);
      matrix.compose(position, quaternion, scale);
      stemMesh.setMatrixAt(index, matrix);

      position.set(flower.x, flower.y + flower.height + 0.03, flower.z);
      scale.setScalar(flower.scale);
      matrix.compose(position, quaternion, scale);
      headMesh.setMatrixAt(index, matrix);
      headMesh.setColorAt(index, flower.color);

      position.set(flower.x, flower.y + flower.height + 0.055, flower.z);
      scale.setScalar(flower.scale);
      matrix.compose(position, quaternion, scale);
      centerMesh.setMatrixAt(index, matrix);
    });

    stemMesh.instanceMatrix.needsUpdate = true;
    headMesh.instanceMatrix.needsUpdate = true;
    centerMesh.instanceMatrix.needsUpdate = true;
    if (headMesh.instanceColor) headMesh.instanceColor.needsUpdate = true;
    stemMesh.computeBoundingSphere();
    headMesh.computeBoundingSphere();
    centerMesh.computeBoundingSphere();
  }, [flowers, geometries, materials.stem, materials.head, materials.center]);

  if (flowers.length === 0) return null;

  return (
    <group>
      <ParkedPBRMaterial
        asset={ASSET_ENTRIES.garden}
        options={propMaterialOptions('garden', {
          resolution,
          anisotropy: config.anisotropy,
          color: '#ffffff',
        })}
        onMaterial={setGarden}
      />
      <instancedMesh
        ref={stems}
        args={[geometries.stem, materials.stem, flowers.length]}
        castShadow={false}
        receiveShadow
      />
      <instancedMesh
        ref={heads}
        args={[geometries.head, materials.head, flowers.length]}
        castShadow
        receiveShadow
      />
      <instancedMesh
        ref={centers}
        args={[geometries.center, materials.center, flowers.length]}
        castShadow={false}
      />
    </group>
  );
}

/** Grass tufts use one instanced draw call with per-instance color variation. */
function GrassTufts() {
  const graphics = useGameStore((state) => state.graphics);
  const config = getGraphicsConfig(graphics);
  const count = { low: 120, medium: 220, high: 320, ultra: 420 }[config.detail];
  const resolution = resolutionForTextureScale(config.textureScale);
  const mesh = useRef<THREE.InstancedMesh>(null);
  const [garden, setGarden] = useState<THREE.MeshStandardMaterial | null>(null);
  const geometry = useMemo(() => new THREE.ConeGeometry(0.08, 0.32, 4), []);
  const fallbackMaterial = useFlatMaterial('#ffffff', { roughness: 1, envMapIntensity: 0.15 });
  const material = useStagedTint(garden, fallbackMaterial, '#ffffff');

  useEffect(() => () => geometry.dispose(), [geometry]);

  useLayoutEffect(() => {
    const tufts = mesh.current;
    if (!tufts) return;
    const matrix = new THREE.Matrix4();
    const position = new THREE.Vector3();
    const quaternion = new THREE.Quaternion();
    const scale = new THREE.Vector3();
    const euler = new THREE.Euler();
    const color = new THREE.Color();

    for (let index = 0; index < count; index += 1) {
      const angle = index * 2.399;
      const radius = 15.2 + ((index * 7) % 11) * 0.62;
      position.set(Math.cos(angle) * radius, 0.12, Math.sin(angle) * radius * 0.72 + 1.5);
      euler.set(0, angle * 1.7, 0.08 * Math.sin(index));
      quaternion.setFromEuler(euler);
      scale.set(1, 0.7 + (index % 4) * 0.12, 1);
      matrix.compose(position, quaternion, scale);
      tufts.setMatrixAt(index, matrix);
      color.set(TUFT_COLORS[index % TUFT_COLORS.length] ?? TUFT_COLORS[0]);
      tufts.setColorAt(index, color);
    }

    tufts.instanceMatrix.needsUpdate = true;
    if (tufts.instanceColor) tufts.instanceColor.needsUpdate = true;
    tufts.computeBoundingSphere();
  }, [count, geometry, material]);

  return (
    <group>
      <ParkedPBRMaterial
        asset={ASSET_ENTRIES.garden}
        options={propMaterialOptions('garden', {
          resolution,
          anisotropy: config.anisotropy,
          color: '#ffffff',
        })}
        onMaterial={setGarden}
      />
      <instancedMesh ref={mesh} args={[geometry, material, count]} castShadow receiveShadow />
    </group>
  );
}

const FLOWER_AREAS: readonly FlowerCluster[] = [
  { x: -13.7, z: -4.3, radius: 0.75, count: 18, baseY: -0.07, seed: 3 },
  { x: -14.0, z: 6.4, radius: 0.7, count: 16, baseY: -0.07, seed: 5 },
  { x: -5.9, z: 12.2, radius: 0.8, count: 18, baseY: -0.07, seed: 7 },
];

/**
 * Vegetation anchor. The nine trees and seven bushes (trunks, branches,
 * canopies, and leaf cards) are rendered by `Foliage`; grass tufts and flowers
 * keep their original instanced implementations and placements.
 */
export function Nature() {
  const graphics = useGameStore((state) => state.graphics);
  const detail = getGraphicsConfig(graphics).detail;
  const multiplier = { low: 1, medium: 2, high: 3, ultra: 4 }[detail];
  const flowerAreas = useMemo(
    () => FLOWER_AREAS.map((area) => ({ ...area, count: area.count * multiplier })),
    [multiplier],
  );
  return (
    <group>
      <Foliage />
      <GrassTufts />
      <FlowerInstances clusters={flowerAreas} />
    </group>
  );
}
