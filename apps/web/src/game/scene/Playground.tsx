import { useFrame } from '@react-three/fiber';
import { useRef } from 'react';
import type * as THREE from 'three';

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
        <mesh key={ropeX} position={[ropeX, -0.72, 0]}>
          <cylinderGeometry args={[0.018, 0.018, 1.44, 5]} />
          <meshStandardMaterial color="#6a7178" metalness={0.35} roughness={0.5} />
        </mesh>
      ))}
      <mesh castShadow position={[0, -1.44, 0]}>
        <boxGeometry args={[0.78, 0.09, 0.32]} />
        <meshStandardMaterial color="#c95048" roughness={0.8} />
      </mesh>
    </group>
  );
}

function SwingSet() {
  const legPositions = [
    [-1.7, 0.7],
    [-1.7, -0.7],
    [1.7, 0.7],
    [1.7, -0.7],
  ] as const;

  return (
    <group>
      {legPositions.map(([x, z], index) => (
        <mesh key={index} castShadow position={[x, 1.25, z]} rotation-x={z > 0 ? -0.28 : 0.28}>
          <cylinderGeometry args={[0.07, 0.08, 2.6, 8]} />
          <meshStandardMaterial color="#d0574e" roughness={0.72} />
        </mesh>
      ))}
      <mesh castShadow position={[0, 2.48, 0]} rotation-z={Math.PI / 2}>
        <cylinderGeometry args={[0.07, 0.07, 3.7, 8]} />
        <meshStandardMaterial color="#d0574e" roughness={0.72} />
      </mesh>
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
        <meshStandardMaterial color="#e0b44f" roughness={0.8} />
      </mesh>
      <mesh castShadow position={[0, 0.23, 0]}>
        <boxGeometry args={[0.25, 0.46, 0.5]} />
        <meshStandardMaterial color="#5b6d7c" roughness={0.85} />
      </mesh>
      {[-1.0, 1.0].map((x) => (
        <group key={x}>
          <mesh castShadow position={[x, 0.55, 0]}>
            <cylinderGeometry args={[0.04, 0.04, 0.22, 6]} />
            <meshStandardMaterial color="#873f38" roughness={0.85} />
          </mesh>
          <mesh position={[x, 0.64, 0]} rotation-z={Math.PI / 2}>
            <cylinderGeometry args={[0.035, 0.035, 0.55, 6]} />
            <meshStandardMaterial color="#873f38" roughness={0.85} />
          </mesh>
        </group>
      ))}
    </group>
  );
}

export function Playground() {
  return (
    <group position={[10.1, 0, 7.5]}>
      <mesh receiveShadow position={[0, 0.02, 0]}>
        <cylinderGeometry args={[2.75, 2.85, 0.1, 32]} />
        <meshStandardMaterial color="#e7d3a5" roughness={1} />
      </mesh>
      <mesh receiveShadow rotation-x={-Math.PI / 2} position={[0, 0.075, 0]}>
        <circleGeometry args={[2.72, 32]} />
        <meshStandardMaterial color="#ecd9ad" roughness={1} />
      </mesh>

      {Array.from({ length: 18 }, (_, index) => {
        const angle = (index / 18) * Math.PI * 2;
        return (
          <mesh
            key={index}
            castShadow
            position={[Math.cos(angle) * 2.8, 0.16, Math.sin(angle) * 2.8]}
            rotation-y={-angle}
          >
            <boxGeometry args={[0.22, 0.28, 0.9]} />
            <meshStandardMaterial color="#a77652" roughness={0.95} />
          </mesh>
        );
      })}

      <SwingSet />
      <Seesaw />
    </group>
  );
}
