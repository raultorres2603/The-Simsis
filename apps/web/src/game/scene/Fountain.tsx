import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import * as THREE from 'three';

const STONE = '#d9cdbb';
const STONE_DARK = '#c3b39d';
const RINGS = [0, 1, 2];
const DROPLETS = Array.from({ length: 9 }, (_, index) => index);

export function Fountain() {
  const rings = useRef<Array<THREE.Mesh | null>>([]);
  const droplets = useRef<Array<THREE.Mesh | null>>([]);

  const waterMaterial = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: '#66c4e6',
        emissive: '#2a7f9e',
        emissiveIntensity: 0.12,
        roughness: 0.18,
        metalness: 0.08,
        transparent: true,
        opacity: 0.82,
      }),
    [],
  );

  useFrame(({ clock }) => {
    const time = clock.getElapsedTime();

    rings.current.forEach((ring, index) => {
      if (!ring) return;
      const progress = (time * 0.28 + index / rings.current.length) % 1;
      ring.scale.setScalar(0.75 + progress * 2.4);
      const material = ring.material as THREE.MeshStandardMaterial;
      material.opacity = 0.34 * (1 - progress);
    });

    droplets.current.forEach((droplet, index) => {
      if (!droplet) return;
      const phase = (time * 0.65 + index / DROPLETS.length) % 1;
      const angle = (index / DROPLETS.length) * Math.PI * 2 + time * 0.12;
      const radius = 0.2 + phase * 1.55;
      droplet.position.set(
        Math.cos(angle) * radius,
        2.72 - phase * 1.55 + Math.sin(phase * Math.PI) * 0.35,
        Math.sin(angle) * radius,
      );
      droplet.scale.setScalar(0.7 + Math.sin(phase * Math.PI) * 0.5);
    });
  });

  return (
    <group position={[0, 0, 0]}>
      <mesh castShadow receiveShadow position={[0, 0.24, 0]}>
        <cylinderGeometry args={[3.5, 3.62, 0.48, 48]} />
        <meshStandardMaterial color={STONE} roughness={0.95} />
      </mesh>
      <mesh receiveShadow rotation-x={-Math.PI / 2} position={[0, 0.49, 0]}>
        <ringGeometry args={[3.0, 3.45, 48]} />
        <meshStandardMaterial color={STONE_DARK} roughness={0.92} />
      </mesh>
      <mesh rotation-x={-Math.PI / 2} position={[0, 0.5, 0]}>
        <circleGeometry args={[3.02, 48]} />
        <primitive object={waterMaterial} attach="material" />
      </mesh>

      {RINGS.map((index) => (
        <mesh
          key={index}
          ref={(mesh) => {
            rings.current[index] = mesh;
          }}
          rotation-x={-Math.PI / 2}
          position={[0, 0.515, 0]}
        >
          <torusGeometry args={[1, 0.018, 6, 36]} />
          <meshStandardMaterial color="#d9f5ff" transparent opacity={0.32} roughness={0.1} />
        </mesh>
      ))}

      <mesh castShadow position={[0, 0.74, 0]}>
        <cylinderGeometry args={[1.05, 1.25, 0.5, 24]} />
        <meshStandardMaterial color={STONE_DARK} roughness={0.95} />
      </mesh>
      <mesh castShadow receiveShadow position={[0, 1.02, 0]}>
        <cylinderGeometry args={[2.05, 1.55, 0.2, 36]} />
        <meshStandardMaterial color={STONE} roughness={0.9} />
      </mesh>
      <mesh rotation-x={-Math.PI / 2} position={[0, 1.13, 0]}>
        <circleGeometry args={[1.86, 36]} />
        <primitive object={waterMaterial} attach="material" />
      </mesh>

      <mesh castShadow position={[0, 1.62, 0]}>
        <cylinderGeometry args={[0.32, 0.44, 1.0, 18]} />
        <meshStandardMaterial color={STONE} roughness={0.9} />
      </mesh>
      <mesh castShadow position={[0, 2.18, 0]}>
        <cylinderGeometry args={[1.08, 0.72, 0.18, 28]} />
        <meshStandardMaterial color={STONE} roughness={0.9} />
      </mesh>
      <mesh rotation-x={-Math.PI / 2} position={[0, 2.27, 0]}>
        <circleGeometry args={[0.93, 28]} />
        <primitive object={waterMaterial} attach="material" />
      </mesh>

      <mesh castShadow position={[0, 2.62, 0]}>
        <cylinderGeometry args={[0.14, 0.2, 0.62, 14]} />
        <meshStandardMaterial color={STONE_DARK} roughness={0.9} />
      </mesh>
      <mesh castShadow position={[0, 2.98, 0]}>
        <sphereGeometry args={[0.2, 16, 12]} />
        <meshStandardMaterial color={STONE} roughness={0.8} />
      </mesh>

      <mesh position={[0, 2.82, 0]}>
        <cylinderGeometry args={[0.035, 0.06, 0.9, 8]} />
        <primitive object={waterMaterial} attach="material" />
      </mesh>

      {DROPLETS.map((index) => (
        <mesh
          key={index}
          ref={(mesh) => {
            droplets.current[index] = mesh;
          }}
          position={[0, 2.7, 0]}
        >
          <sphereGeometry args={[0.055, 8, 8]} />
          <primitive object={waterMaterial} attach="material" />
        </mesh>
      ))}
    </group>
  );
}
