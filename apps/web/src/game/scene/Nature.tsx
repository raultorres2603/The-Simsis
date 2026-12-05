import { useMemo } from 'react';
import * as THREE from 'three';

interface TreeProps {
  position: [number, number];
  scale?: number;
  rotation?: number;
  pink?: boolean;
}

interface TreeDefinition extends TreeProps {
  key: string;
}

const GREEN_CANOPIES = ['#6fa564', '#7fb36f', '#5f9558', '#8cbc77'] as const;
const PINK_CANOPIES = ['#f2a9bd', '#f7c2cf', '#eb92ab', '#f9d3dc'] as const;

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

function Tree({ position, scale = 1, rotation = 0, pink = false }: TreeProps) {
  const colors = pink ? PINK_CANOPIES : GREEN_CANOPIES;

  return (
    <group position={[position[0], 0, position[1]]} rotation-y={rotation} scale={scale}>
      <mesh castShadow receiveShadow position={[0, 0.9, 0]}>
        <cylinderGeometry args={[0.17, 0.27, 1.8, 8]} />
        <meshStandardMaterial color="#7b5a43" roughness={1} />
      </mesh>
      <mesh castShadow position={[0.16, 1.6, 0]} rotation-z={-0.55}>
        <cylinderGeometry args={[0.08, 0.13, 0.9, 6]} />
        <meshStandardMaterial color="#7b5a43" roughness={1} />
      </mesh>
      <mesh castShadow position={[-0.18, 1.55, 0.05]} rotation-z={0.65} rotation-x={0.2}>
        <cylinderGeometry args={[0.07, 0.12, 0.8, 6]} />
        <meshStandardMaterial color="#7b5a43" roughness={1} />
      </mesh>

      <mesh castShadow receiveShadow position={[0, 2.28, 0]} scale={[1.05, 0.95, 1]}>
        <icosahedronGeometry args={[1.05, 1]} />
        <meshStandardMaterial color={colors[0]} roughness={0.92} />
      </mesh>
      <mesh castShadow receiveShadow position={[0.72, 2.55, 0.18]} scale={[0.8, 0.75, 0.8]}>
        <icosahedronGeometry args={[0.78, 1]} />
        <meshStandardMaterial color={colors[1]} roughness={0.92} />
      </mesh>
      <mesh castShadow receiveShadow position={[-0.62, 2.42, -0.18]} scale={[0.76, 0.72, 0.74]}>
        <icosahedronGeometry args={[0.8, 1]} />
        <meshStandardMaterial color={colors[2]} roughness={0.92} />
      </mesh>
      <mesh castShadow receiveShadow position={[0.06, 2.98, -0.05]} scale={[0.7, 0.65, 0.7]}>
        <icosahedronGeometry args={[0.68, 1]} />
        <meshStandardMaterial color={colors[3]} roughness={0.92} />
      </mesh>
    </group>
  );
}

interface BushProps {
  position: [number, number];
  scale?: number;
  pink?: boolean;
}

function Bush({ position, scale = 1, pink = false }: BushProps) {
  const palettes = pink ? PINK_CANOPIES : GREEN_CANOPIES;
  return (
    <group position={[position[0], 0, position[1]]} scale={scale}>
      <mesh castShadow receiveShadow position={[0, 0.34, 0]} scale={[1.1, 0.8, 1]}>
        <icosahedronGeometry args={[0.45, 1]} />
        <meshStandardMaterial color={palettes[0]} roughness={0.95} />
      </mesh>
      <mesh castShadow receiveShadow position={[0.38, 0.3, 0.12]} scale={[0.85, 0.7, 0.8]}>
        <icosahedronGeometry args={[0.38, 1]} />
        <meshStandardMaterial color={palettes[1]} roughness={0.95} />
      </mesh>
      <mesh castShadow receiveShadow position={[-0.32, 0.26, -0.08]} scale={[0.8, 0.65, 0.75]}>
        <icosahedronGeometry args={[0.38, 1]} />
        <meshStandardMaterial color={palettes[2]} roughness={0.95} />
      </mesh>
    </group>
  );
}

export function Nature() {
  const tuftGeometry = useMemo(() => new THREE.ConeGeometry(0.08, 0.32, 4), []);
  const tuftMaterial = useMemo(
    () => new THREE.MeshStandardMaterial({ color: '#6b9c58', roughness: 1 }),
    [],
  );

  return (
    <group>
      {TREES.map(({ key, ...tree }) => (
        <Tree key={key} {...tree} />
      ))}
      {BUSHES.map((bush, index) => (
        <Bush key={index} {...bush} />
      ))}

      <instancedMesh
        args={[tuftGeometry, tuftMaterial, 90]}
        castShadow
        receiveShadow
        onUpdate={(mesh) => {
          for (let index = 0; index < 90; index += 1) {
            const angle = index * 2.399;
            const radius = 15.4 + ((index * 7) % 9) * 0.7;
            const matrix = new THREE.Matrix4();
            matrix.compose(
              new THREE.Vector3(
                Math.cos(angle) * radius,
                0.12,
                Math.sin(angle) * radius * 0.72 + 1.5,
              ),
              new THREE.Quaternion().setFromEuler(
                new THREE.Euler(0, angle * 1.7, 0.08 * Math.sin(index)),
              ),
              new THREE.Vector3(1, 0.7 + (index % 4) * 0.12, 1),
            );
            mesh.setMatrixAt(index, matrix);
          }
          mesh.instanceMatrix.needsUpdate = true;
        }}
      />
    </group>
  );
}
