import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useSurfaceMaterial } from '../textures';

interface SwingProps {
  x: number;
  phase: number;
}

function Swing({ x, phase }: SwingProps) {
  const pivot = useRef<THREE.Group>(null);

  useFrame(({ clock }) => {
    if (!pivot.current) return;
    pivot.current.rotation.x = Math.sin(clock.getElapsedTime() * 1.25 + phase) * 0.3;
  });

  return (
    <group ref={pivot} position={[x, 2.45, 0]}>
      {[-0.26, 0.26].map((ropeX) => (
        <group key={ropeX} position={[ropeX, 0, 0]}>
          <mesh position={[0, -0.72, 0]}>
            <cylinderGeometry args={[0.018, 0.018, 1.44, 5]} />
            <meshStandardMaterial
              color="#6a7178"
              metalness={0.45}
              roughness={0.42}
              envMapIntensity={0.7}
            />
          </mesh>
          <mesh position={[0, -0.02, 0]}>
            <sphereGeometry args={[0.035, 8, 8]} />
            <meshStandardMaterial color="#4b525a" metalness={0.4} roughness={0.45} />
          </mesh>
        </group>
      ))}
      <mesh castShadow position={[0, -1.44, 0]}>
        <boxGeometry args={[0.78, 0.09, 0.32]} />
        <meshStandardMaterial color="#c95048" roughness={0.72} envMapIntensity={0.3} />
      </mesh>
      {[-0.3, 0.3].map((boltX) => (
        <mesh key={boltX} position={[boltX, -1.44, 0.17]}>
          <cylinderGeometry args={[0.025, 0.025, 0.02, 8]} />
          <meshStandardMaterial color="#3c434c" metalness={0.45} roughness={0.4} />
        </mesh>
      ))}
    </group>
  );
}

function SwingSet() {
  const posts = [
    [-1.7, 0.7],
    [-1.7, -0.7],
    [1.7, 0.7],
    [1.7, -0.7],
  ] as const;

  return (
    <group>
      {posts.map(([x, z], index) => (
        <group key={index}>
          <mesh castShadow position={[x, 1.25, z]} rotation-x={z > 0 ? -0.28 : 0.28}>
            <cylinderGeometry args={[0.07, 0.08, 2.6, 8]} />
            <meshStandardMaterial
              color="#c34f47"
              roughness={0.65}
              metalness={0.12}
              envMapIntensity={0.45}
            />
          </mesh>
          <mesh castShadow position={[x, 2.56, z]}>
            <sphereGeometry args={[0.085, 8, 6]} />
            <meshStandardMaterial
              color="#d96a5f"
              roughness={0.6}
              metalness={0.15}
              envMapIntensity={0.5}
            />
          </mesh>
        </group>
      ))}
      <mesh castShadow position={[0, 2.48, 0]} rotation-z={Math.PI / 2}>
        <cylinderGeometry args={[0.07, 0.07, 3.7, 8]} />
        <meshStandardMaterial
          color="#c34f47"
          roughness={0.65}
          metalness={0.12}
          envMapIntensity={0.45}
        />
      </mesh>
      {[-1.55, 1.55].map((x) => (
        <mesh key={x} castShadow position={[x, 2.48, 0]}>
          <boxGeometry args={[0.16, 0.14, 0.16]} />
          <meshStandardMaterial color="#5b6d7c" metalness={0.35} roughness={0.5} />
        </mesh>
      ))}
      <Swing x={-0.8} phase={0} />
      <Swing x={0.8} phase={1.6} />
    </group>
  );
}

function Seesaw() {
  return (
    <group position={[-0.2, 0, -1.45]} rotation-y={0.25}>
      <mesh castShadow position={[0, 0.45, 0]}>
        <boxGeometry args={[2.4, 0.1, 0.35]} />
        <meshStandardMaterial color="#d9ab48" roughness={0.7} envMapIntensity={0.35} />
      </mesh>
      <mesh castShadow position={[0, 0.23, 0]}>
        <boxGeometry args={[0.25, 0.46, 0.5]} />
        <meshStandardMaterial color="#526373" roughness={0.8} metalness={0.1} />
      </mesh>
      <mesh position={[0, 0.5, 0.27]}>
        <cylinderGeometry args={[0.08, 0.08, 0.03, 12]} />
        <meshStandardMaterial color="#8e969e" metalness={0.5} roughness={0.35} />
      </mesh>
      {[-1.0, 1.0].map((x) => (
        <group key={x}>
          <mesh castShadow position={[x, 0.55, 0]}>
            <cylinderGeometry args={[0.04, 0.04, 0.22, 6]} />
            <meshStandardMaterial color="#843c35" roughness={0.8} />
          </mesh>
          <mesh position={[x, 0.64, 0]} rotation-z={Math.PI / 2}>
            <cylinderGeometry args={[0.035, 0.035, 0.55, 6]} />
            <meshStandardMaterial color="#843c35" roughness={0.8} />
          </mesh>
          <mesh position={[x, 0.64, 0]}>
            <cylinderGeometry args={[0.05, 0.05, 0.16, 8]} />
            <meshStandardMaterial color="#2f343a" roughness={0.9} />
          </mesh>
          <mesh position={[x, 0.52, 0]}>
            <boxGeometry args={[0.22, 0.04, 0.38]} />
            <meshStandardMaterial color="#6d5a48" roughness={0.9} />
          </mesh>
        </group>
      ))}
      <mesh position={[0, 0.56, 0]}>
        <boxGeometry args={[2.42, 0.02, 0.3]} />
        <meshStandardMaterial color="#e6c572" roughness={0.75} />
      </mesh>
    </group>
  );
}

export function Playground() {
  const sandMaterial = useSurfaceMaterial('plaster', 61, '#ecd9ad', {
    envMapIntensity: 0.2,
    normalScale: 0.8,
    repeat: 3,
  });
  const woodMaterial = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: '#a77652',
        roughness: 0.88,
        metalness: 0,
        envMapIntensity: 0.3,
      }),
    [],
  );
  useEffect(() => () => woodMaterial.dispose(), [woodMaterial]);

  return (
    <group position={[10.1, 0, 7.5]}>
      <mesh receiveShadow position={[0, 0.02, 0]} material={sandMaterial}>
        <cylinderGeometry args={[2.75, 2.85, 0.1, 32]} />
      </mesh>
      <mesh
        receiveShadow
        rotation-x={-Math.PI / 2}
        position={[0, 0.075, 0]}
        material={sandMaterial}
      >
        <circleGeometry args={[2.72, 32]} />
      </mesh>

      {Array.from({ length: 18 }, (_, index) => {
        const angle = (index / 18) * Math.PI * 2;
        return (
          <group
            key={index}
            position={[Math.cos(angle) * 2.8, 0.16, Math.sin(angle) * 2.8]}
            rotation-y={-angle}
          >
            <mesh castShadow receiveShadow material={woodMaterial}>
              <boxGeometry args={[0.22, 0.28, 0.9]} />
            </mesh>
            <mesh position={[0, 0.17, 0]}>
              <boxGeometry args={[0.24, 0.02, 0.92]} />
              <meshStandardMaterial color="#c39a70" roughness={0.82} />
            </mesh>
            <mesh position={[0, 0.08, 0.42]}>
              <sphereGeometry args={[0.035, 6, 6]} />
              <meshStandardMaterial color="#6f5a45" roughness={0.7} metalness={0.25} />
            </mesh>
          </group>
        );
      })}

      <SwingSet />
      <Seesaw />
    </group>
  );
}
