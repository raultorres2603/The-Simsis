import { useEffect, useMemo, useState } from 'react';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { useGameStore } from '../../state/useGameStore';
import { ParkedPBRMaterial } from '../loaders/ParkedPBRMaterial';
import { ASSET_ENTRIES, resolutionForTextureScale } from '../loaders/assetManifest';
import { getGraphicsConfig } from '../settings/GraphicsConfig';
import { FlowerInstances, type FlowerCluster } from './Nature';
import { useLeafSurface } from './foliageSurface/leafSurface';
import { propMaterialOptions, useFlatMaterial, useStagedTint } from './propMaterials';

/**
 * Decorative plaza edge (TASK-043): white picket fences, trimmed hedge rows and
 * a notice board that frame the neighbourhood the way the reference image does.
 * Everything sits outside the walkable bounds, so it adds no colliders.
 */

interface Run {
  readonly x1: number;
  readonly z1: number;
  readonly x2: number;
  readonly z2: number;
}

const FENCE_RUNS: readonly Run[] = [
  { x1: -17.2, z1: -13.2, x2: -17.2, z2: 15.5 },
  { x1: -17.2, z1: -13.2, x2: 15.2, z2: -13.2 },
  // Low playground enclosure on the road side (east and south edges).
  { x1: 13.1, z1: 4.9, x2: 13.1, z2: 10.2 },
  { x1: 7.0, z1: 10.2, x2: 13.1, z2: 10.2 },
];

const HEDGE_RUNS: readonly Run[] = [
  { x1: -16.5, z1: -12.6, x2: -16.5, z2: 15.2 },
  { x1: -16.5, z1: -12.6, x2: 14.8, z2: -12.6 },
];

interface Lawn {
  readonly cx: number;
  readonly cz: number;
  readonly width: number;
  readonly depth: number;
}

/** Walkable grass patches set into the paving, like the garden beds in the reference. */
const LAWNS: readonly Lawn[] = [
  { cx: -3.8, cz: 12.9, width: 5.6, depth: 3.8 },
  { cx: -9.9, cz: 9.0, width: 6.8, depth: 8.8 },
  { cx: 10.2, cz: 0.2, width: 5.4, depth: 4.2 },
];

const LAWN_FLOWERS: readonly FlowerCluster[] = [
  { x: -5.2, z: 12.2, radius: 0.9, count: 22, baseY: 0.03, seed: 21 },
  { x: -2.4, z: 13.4, radius: 0.8, count: 18, baseY: 0.03, seed: 23 },
  { x: -12.2, z: 12.2, radius: 0.8, count: 16, baseY: 0.03, seed: 25 },
  { x: 11.6, z: 1.4, radius: 0.8, count: 16, baseY: 0.03, seed: 27 },
  { x: 8.7, z: -1.0, radius: 0.7, count: 14, baseY: 0.03, seed: 29 },
];

const GROUND_SIZE = 96;

/** Plane whose UVs follow the 96 x 96 ground plane so a lawn continues the ground grass. */
function createLawnGeometry(lawn: Lawn): THREE.PlaneGeometry {
  const plane = new THREE.PlaneGeometry(lawn.width, lawn.depth);
  const uv = plane.getAttribute('uv');
  const position = plane.getAttribute('position');
  for (let index = 0; index < uv.count; index += 1) {
    const worldX = lawn.cx + position.getX(index);
    const localY = position.getY(index);
    uv.setXY(
      index,
      (worldX + GROUND_SIZE / 2) / GROUND_SIZE,
      (localY - lawn.cz + GROUND_SIZE / 2) / GROUND_SIZE,
    );
  }
  uv.needsUpdate = true;
  return plane;
}

function Lawns() {
  const graphics = useGameStore((state) => state.graphics);
  const config = getGraphicsConfig(graphics);
  const resolution = resolutionForTextureScale(config.textureScale);
  const [grass, setGrass] = useState<THREE.MeshStandardMaterial | null>(null);
  const fallback = useFlatMaterial('#6a9f55', { roughness: 1, envMapIntensity: 0.2 });
  const geometries = useMemo(() => LAWNS.map(createLawnGeometry), []);
  useEffect(
    () => () => {
      for (const geometry of geometries) geometry.dispose();
    },
    [geometries],
  );
  return (
    <group>
      <ParkedPBRMaterial
        asset={ASSET_ENTRIES.grass}
        options={propMaterialOptions('grass', {
          resolution,
          anisotropy: config.anisotropy,
          color: '#b4f0c4',
        })}
        onMaterial={setGrass}
      />
      {LAWNS.map((lawn, index) => (
        <mesh
          key={`${lawn.cx}-${lawn.cz}`}
          receiveShadow
          rotation-x={-Math.PI / 2}
          position={[lawn.cx, 0.025, lawn.cz]}
          geometry={geometries[index]}
          material={grass ?? fallback}
        />
      ))}
      <FlowerInstances clusters={LAWN_FLOWERS} />
    </group>
  );
}

function random01(seed: number): number {
  const value = Math.sin(seed * 12.9898) * 43758.5453;
  return value - Math.floor(value);
}

function createFenceGeometry(runs: readonly Run[]): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  for (const run of runs) {
    const dx = run.x2 - run.x1;
    const dz = run.z2 - run.z1;
    const length = Math.hypot(dx, dz);
    const angle = Math.atan2(-dz, dx);
    const count = Math.floor(length / 0.3);
    const place = (geometry: THREE.BufferGeometry, along: number, y: number) => {
      geometry.translate(along, y, 0);
      geometry.rotateY(angle);
      geometry.translate(run.x1, 0, run.z1);
      parts.push(geometry);
    };
    for (let index = 0; index <= count; index += 1) {
      const picket = new THREE.BoxGeometry(0.12, 0.92, 0.04);
      place(picket, (index / count) * length, 0.46);
      const tip = new THREE.ConeGeometry(0.085, 0.12, 4);
      tip.rotateY(Math.PI / 4);
      place(tip, (index / count) * length, 0.98);
    }
    for (const y of [0.28, 0.7]) {
      const rail = new THREE.BoxGeometry(length, 0.07, 0.05);
      place(rail, length / 2, y);
    }
    for (let index = 0; index <= Math.floor(length / 2.4); index += 1) {
      const post = new THREE.BoxGeometry(0.12, 1.08, 0.12);
      place(post, Math.min(length, index * 2.4), 0.54);
    }
  }
  const merged = mergeGeometries(
    parts.map((part) => (part.index ? part.toNonIndexed() : part)),
    false,
  );
  for (const part of parts) part.dispose();
  if (!merged) throw new Error('Could not build picket fence');
  return merged;
}

function createHedgeGeometry(runs: readonly Run[], detail: number): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  let seed = 11;
  for (const run of runs) {
    const dx = run.x2 - run.x1;
    const dz = run.z2 - run.z1;
    const length = Math.hypot(dx, dz);
    const count = Math.floor(length / 0.7);
    for (let index = 0; index <= count; index += 1) {
      seed += 1;
      const t = index / count;
      const blob = new THREE.IcosahedronGeometry(0.62, detail);
      blob.scale(1, 0.82 + random01(seed) * 0.2, 1);
      blob.translate(
        run.x1 + dx * t + (random01(seed + 1) - 0.5) * 0.12,
        0.5 + random01(seed + 2) * 0.1,
        run.z1 + dz * t + (random01(seed + 3) - 0.5) * 0.12,
      );
      parts.push(blob);
    }
  }
  const merged = mergeGeometries(parts, false);
  for (const part of parts) part.dispose();
  if (!merged) throw new Error('Could not build hedge');
  return merged;
}

function Hedges() {
  const graphics = useGameStore((state) => state.graphics);
  const config = getGraphicsConfig(graphics);
  const resolution = resolutionForTextureScale(config.textureScale);
  const [garden, setGarden] = useState<THREE.MeshStandardMaterial | null>(null);
  const fallback = useFlatMaterial('#4f8a43', { roughness: 1, envMapIntensity: 0.15 });
  const material = useLeafSurface(useStagedTint(garden, fallback, '#5c9a4c'), graphics);
  const detail = config.detail === 'low' ? 0 : 1;
  const geometry = useMemo(() => createHedgeGeometry(HEDGE_RUNS, detail), [detail]);
  useEffect(() => () => geometry.dispose(), [geometry]);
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
      <mesh geometry={geometry} material={material} castShadow receiveShadow />
    </group>
  );
}

function PicketFence() {
  const geometry = useMemo(() => createFenceGeometry(FENCE_RUNS), []);
  const material = useFlatMaterial('#f4f0e6', { roughness: 0.75, envMapIntensity: 0.3 });
  useEffect(() => () => geometry.dispose(), [geometry]);
  return <mesh geometry={geometry} material={material} castShadow receiveShadow />;
}

/** Wooden notice board with cork panel and paper notes (no text, so no copy to translate). */
function NoticeBoard() {
  const wood = useFlatMaterial('#8a5a34', { roughness: 0.85 });
  const cork = useFlatMaterial('#c89a62', { roughness: 1 });
  const paper = useFlatMaterial('#f6f1e4', { roughness: 0.9 });
  const accent = useFlatMaterial('#e9c46a', { roughness: 0.9 });
  const roof = useFlatMaterial('#a23b2a', { roughness: 0.7 });
  return (
    <group position={[-3.4, 0.03, 13.9]} rotation-y={0}>
      {[-0.9, 0.9].map((x) => (
        <mesh key={x} castShadow position={[x, 0.85, 0]} material={wood}>
          <boxGeometry args={[0.12, 1.7, 0.12]} />
        </mesh>
      ))}
      <mesh castShadow receiveShadow position={[0, 1.25, 0.02]} material={wood}>
        <boxGeometry args={[1.9, 1.05, 0.1]} />
      </mesh>
      <mesh position={[0, 1.25, 0.085]} material={cork}>
        <boxGeometry args={[1.72, 0.87, 0.03]} />
      </mesh>
      {(
        [
          [-0.55, 1.4, 0.4, 0.5, paper],
          [0.0, 1.25, 0.38, 0.52, accent],
          [0.52, 1.38, 0.36, 0.46, paper],
          [-0.3, 1.0, 0.42, 0.3, accent],
          [0.35, 1.04, 0.4, 0.3, paper],
        ] as const
      ).map(([x, y, w, h, mat], index) => (
        <mesh key={index} position={[x, y, 0.11]} rotation-z={(index - 2) * 0.05} material={mat}>
          <boxGeometry args={[w, h, 0.01]} />
        </mesh>
      ))}
      <mesh castShadow position={[0, 1.88, 0.02]} rotation-z={0} material={roof}>
        <boxGeometry args={[2.2, 0.1, 0.5]} />
      </mesh>
    </group>
  );
}

export function PlazaEdge() {
  return (
    <group>
      <Lawns />
      <PicketFence />
      <Hedges />
      <NoticeBoard />
    </group>
  );
}
