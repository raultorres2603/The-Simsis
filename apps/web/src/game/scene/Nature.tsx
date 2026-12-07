import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useSurfaceMaterial } from '../textures';

interface TreeProps {
  position: [number, number];
  scale?: number;
  rotation?: number;
  pink?: boolean;
}

interface TreeDefinition extends TreeProps {
  key: string;
}

const GREEN_CANOPIES = ['#6fa564', '#7fb36f', '#5f9558', '#8cbc77', '#77aa66'] as const;
const PINK_CANOPIES = ['#f2a9bd', '#f7c2cf', '#eb92ab', '#f9d3dc', '#e88aa6', '#fbdde5'] as const;
const TUFT_COLORS = ['#6b9c58', '#7aab64', '#5f9150', '#86b56f', '#6f9e5d'] as const;
const FLOWER_COLORS = ['#f4a7b9', '#f6d37a', '#c7a7e8', '#f08b7e', '#f4c4d4'] as const;

const TREES: readonly TreeDefinition[] = [
  { key: 'cherry-west', position: [-14.2, -1.1], scale: 1.35, rotation: 0.4, pink: true },
  { key: 'west-1', position: [-15.4, 3.8], scale: 1.1, rotation: 1.8 },
  { key: 'west-2', position: [-14.6, 12.4], scale: 1.25, rotation: 0.9 },
  { key: 'east-1', position: [14.6, 0.8], scale: 1.2, rotation: 2.3 },
  { key: 'east-2', position: [15.1, 12.2], scale: 1.05, rotation: 1.2 },
  { key: 'north-east', position: [5.2, -14.3], scale: 1.15, rotation: 2.9 },
  { key: 'north-west', position: [-4.5, -14.6], scale: 1.25, rotation: 0.2 },
  { key: 'south-center', position: [3.1, 15.2], scale: 1.0, rotation: 1.4, pink: true },
  { key: 'south-west', position: [-15.2, 17.8], scale: 1.2, rotation: 2.2 },
];

const BUSHES: readonly { position: [number, number]; scale: number; pink?: boolean }[] = [
  { position: [-5.2, -3.7], scale: 0.85 },
  { position: [-12.6, 3.2], scale: 1.0 },
  { position: [6.2, 4.1], scale: 0.72, pink: true },
  { position: [13.9, 4.6], scale: 0.9 },
  { position: [-7.4, 11.6], scale: 0.8 },
  { position: [4.8, 12.9], scale: 0.75 },
  { position: [12.4, -2.6], scale: 0.65 },
];

interface CanopyCluster {
  position: [number, number, number];
  scale: [number, number, number];
  material: number;
}

const SHADE_CLUSTERS: readonly CanopyCluster[] = [
  { position: [0, 2.28, 0], scale: [1.05, 0.95, 1], material: 0 },
  { position: [0.72, 2.55, 0.18], scale: [0.8, 0.75, 0.8], material: 1 },
  { position: [-0.62, 2.42, -0.18], scale: [0.76, 0.72, 0.74], material: 2 },
  { position: [0.06, 2.98, -0.05], scale: [0.7, 0.65, 0.7], material: 3 },
  { position: [0.32, 2.0, -0.62], scale: [0.62, 0.58, 0.6], material: 4 },
  { position: [-0.34, 1.96, 0.56], scale: [0.56, 0.52, 0.54], material: 1 },
];

const CHERRY_CLUSTERS: readonly CanopyCluster[] = [
  { position: [0, 2.32, 0], scale: [1.08, 1.0, 1.05], material: 5 },
  { position: [0.72, 2.6, 0.18], scale: [0.84, 0.8, 0.84], material: 6 },
  { position: [-0.66, 2.46, -0.18], scale: [0.82, 0.78, 0.8], material: 7 },
  { position: [0.1, 3.06, -0.06], scale: [0.76, 0.7, 0.76], material: 8 },
  { position: [0.38, 2.06, -0.62], scale: [0.64, 0.6, 0.62], material: 9 },
  { position: [-0.46, 2.12, 0.58], scale: [0.62, 0.58, 0.6], material: 10 },
  { position: [0.96, 2.16, 0.5], scale: [0.52, 0.5, 0.52], material: 6 },
  { position: [-0.94, 2.96, 0.14], scale: [0.46, 0.44, 0.46], material: 8 },
  { position: [0.56, 3.26, 0.04], scale: [0.42, 0.4, 0.42], material: 9 },
  { position: [-0.18, 3.4, -0.1], scale: [0.38, 0.36, 0.38], material: 10 },
];

interface TreeVisualProps extends TreeProps {
  canopyGeometry: THREE.BufferGeometry;
  trunkGeometry: THREE.BufferGeometry;
  branchGeometry: THREE.BufferGeometry;
  leafMaterials: readonly THREE.Material[];
  barkMaterial: THREE.Material;
}

function Tree({
  position,
  scale = 1,
  rotation = 0,
  pink = false,
  canopyGeometry,
  trunkGeometry,
  branchGeometry,
  leafMaterials,
  barkMaterial,
}: TreeVisualProps) {
  const clusters = pink ? CHERRY_CLUSTERS : SHADE_CLUSTERS;

  return (
    <group position={[position[0], 0, position[1]]} rotation-y={rotation} scale={scale}>
      <mesh
        castShadow
        receiveShadow
        geometry={trunkGeometry}
        material={barkMaterial}
        position={[0, 0.9, 0]}
      />
      <mesh
        castShadow
        geometry={branchGeometry}
        material={barkMaterial}
        position={[0.16, 1.6, 0]}
        rotation-z={-0.55}
        scale={[0.85, 0.95, 0.85]}
      />
      <mesh
        castShadow
        geometry={branchGeometry}
        material={barkMaterial}
        position={[-0.18, 1.55, 0.05]}
        rotation-z={0.65}
        rotation-x={0.2}
        scale={[0.8, 0.85, 0.8]}
      />
      <mesh
        castShadow
        geometry={branchGeometry}
        material={barkMaterial}
        position={[0, 1.48, -0.18]}
        rotation-x={0.72}
        scale={[0.7, 0.75, 0.7]}
      />

      {clusters.map((cluster, index) => (
        <mesh
          key={index}
          castShadow
          receiveShadow
          geometry={canopyGeometry}
          material={leafMaterials[cluster.material]!}
          position={cluster.position}
          scale={cluster.scale}
        />
      ))}
    </group>
  );
}

interface BushProps {
  position: [number, number];
  scale?: number;
  pink?: boolean;
  rotation?: number;
  canopyGeometry: THREE.BufferGeometry;
  leafMaterials: readonly THREE.Material[];
}

function Bush({
  position,
  scale = 1,
  pink = false,
  rotation = 0,
  canopyGeometry,
  leafMaterials,
}: BushProps) {
  const offset = pink ? 5 : 0;
  return (
    <group position={[position[0], 0, position[1]]} rotation-y={rotation} scale={scale}>
      <mesh
        castShadow
        receiveShadow
        geometry={canopyGeometry}
        material={leafMaterials[offset]!}
        position={[0, 0.34, 0]}
        scale={[1.1, 0.8, 1]}
      />
      <mesh
        castShadow
        receiveShadow
        geometry={canopyGeometry}
        material={leafMaterials[offset + 1]!}
        position={[0.38, 0.3, 0.12]}
        scale={[0.85, 0.7, 0.8]}
      />
      <mesh
        castShadow
        receiveShadow
        geometry={canopyGeometry}
        material={leafMaterials[offset + 2]!}
        position={[-0.32, 0.26, -0.08]}
        scale={[0.8, 0.65, 0.75]}
      />
      <mesh
        castShadow
        geometry={canopyGeometry}
        material={leafMaterials[offset + 1]!}
        position={[0.05, 0.56, -0.18]}
        scale={[0.56, 0.5, 0.56]}
      />
    </group>
  );
}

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
  const flowers = useMemo(() => buildFlowers(clusters), [clusters]);
  const stems = useRef<THREE.InstancedMesh>(null);
  const heads = useRef<THREE.InstancedMesh>(null);
  const centers = useRef<THREE.InstancedMesh>(null);

  const geometries = useMemo(
    () => ({
      stem: new THREE.CylinderGeometry(0.014, 0.018, 1, 5),
      head: new THREE.IcosahedronGeometry(0.075, 0),
      center: new THREE.SphereGeometry(0.028, 6, 6),
    }),
    [],
  );

  const materials = useMemo(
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

  useEffect(
    () => () => {
      geometries.stem.dispose();
      geometries.head.dispose();
      geometries.center.dispose();
      materials.stem.dispose();
      materials.head.dispose();
      materials.center.dispose();
    },
    [geometries, materials],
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
  }, [flowers]);

  if (flowers.length === 0) return null;

  return (
    <group>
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
  const count = 160;
  const mesh = useRef<THREE.InstancedMesh>(null);
  const geometry = useMemo(() => new THREE.ConeGeometry(0.08, 0.32, 4), []);
  const material = useMemo(
    () => new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 1, envMapIntensity: 0.15 }),
    [],
  );

  useEffect(
    () => () => {
      geometry.dispose();
      material.dispose();
    },
    [geometry, material],
  );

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
  }, [count]);

  return <instancedMesh ref={mesh} args={[geometry, material, count]} castShadow receiveShadow />;
}

const FLOWER_AREAS: readonly FlowerCluster[] = [
  { x: -13.7, z: -4.3, radius: 0.75, count: 18, baseY: -0.07, seed: 3 },
  { x: -14.0, z: 6.4, radius: 0.7, count: 16, baseY: -0.07, seed: 5 },
  { x: -5.9, z: 12.2, radius: 0.8, count: 18, baseY: -0.07, seed: 7 },
];

export function Nature() {
  const canopyGeometry = useMemo(() => new THREE.IcosahedronGeometry(1, 1), []);
  const trunkGeometry = useMemo(() => new THREE.CylinderGeometry(0.17, 0.27, 1.8, 8), []);
  const branchGeometry = useMemo(() => new THREE.CylinderGeometry(0.07, 0.13, 1, 6), []);
  const leafMaterials = useMemo(
    () =>
      [...GREEN_CANOPIES, ...PINK_CANOPIES].map(
        (color) =>
          new THREE.MeshStandardMaterial({
            color,
            roughness: 0.88,
            metalness: 0,
            envMapIntensity: 0.25,
          }),
      ),
    [],
  );
  const barkMaterial = useSurfaceMaterial('stone', 41, '#7b5a43', {
    envMapIntensity: 0.2,
    normalScale: 1.3,
    repeat: 3,
  });

  useEffect(
    () => () => {
      canopyGeometry.dispose();
      trunkGeometry.dispose();
      branchGeometry.dispose();
      for (const material of leafMaterials) material.dispose();
    },
    [branchGeometry, canopyGeometry, leafMaterials, trunkGeometry],
  );

  return (
    <group>
      {TREES.map(({ key, ...tree }) => (
        <Tree
          key={key}
          {...tree}
          canopyGeometry={canopyGeometry}
          trunkGeometry={trunkGeometry}
          branchGeometry={branchGeometry}
          leafMaterials={leafMaterials}
          barkMaterial={barkMaterial}
        />
      ))}
      {BUSHES.map((bush, index) => (
        <Bush
          key={index}
          {...bush}
          rotation={index * 0.9}
          canopyGeometry={canopyGeometry}
          leafMaterials={leafMaterials}
        />
      ))}

      <GrassTufts />
      <FlowerInstances clusters={FLOWER_AREAS} />
    </group>
  );
}
